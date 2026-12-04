import json
import logging
import os
from contextlib import closing
from datetime import timedelta
from typing import Any, Dict, List, Optional

import analytics_service
import db
import diagnostics_ai
from diagnostics_safety import strip_markup
from pydantic import BaseModel, ConfigDict, Field, ValidationError
import requests
from time_utils import parse_uk_ts, uk_now

logger = logging.getLogger("pulse-coach-review")

COACH_REVIEW_KV_KEY = "weekly_coach_review_v1"


class WeeklyCoachOutputSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")
    headline: str = Field(..., min_length=5, max_length=180)
    highlights: List[str] = Field(..., min_length=3, max_length=6)
    next_week_focus: List[str] = Field(..., min_length=1, max_length=3)


GEMINI_COACH_RESPONSE_SCHEMA: Dict[str, Any] = {
    "type": "OBJECT",
    "required": ["headline", "highlights", "next_week_focus"],
    "properties": {
        "headline": {"type": "STRING"},
        "highlights": {"type": "ARRAY", "items": {"type": "STRING"}},
        "next_week_focus": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
}


def build_weekly_coach_context(
    state: Dict[str, Any],
    db_module: Any = db,
) -> Dict[str, Any]:
    safe_state = state if isinstance(state, dict) else {}
    now_dt = uk_now()
    today_d = now_dt.date()
    cutoff_7d = today_d - timedelta(days=6)

    renpho = safe_state.get("renpho") or {}
    athlete = safe_state.get("athlete") or {}
    garmin = safe_state.get("garmin") or {}
    injuries = safe_state.get("injuries") or {}

    weight_kg = analytics_service._finite_float(renpho.get("weight_kg") or athlete.get("weight_kg"))
    bf_pct = analytics_service._finite_float(renpho.get("body_fat_pct") or athlete.get("body_fat_pct"))
    lean_mass_kg = analytics_service._finite_float(renpho.get("lean_mass_kg") or athlete.get("lean_mass_kg"))
    fat_to_lose_kg = analytics_service._finite_float(renpho.get("fat_to_lose_kg") or athlete.get("fat_to_lose_kg"))

    renpho_rows: List[Dict[str, Any]] = []
    bio_rows: List[Dict[str, Any]] = []
    nutrition_rows: List[Dict[str, Any]] = []
    sessions: List[Dict[str, Any]] = []
    if db_module is not None:
        try:
            with closing(db_module.get_connection()) as conn:
                renpho_rows = db_module.get_renpho_history(days=21, conn=conn)
                bio_rows = db_module.get_daily_biometrics(days=14, conn=conn)
                nutrition_rows = db_module.get_daily_nutrition(days=14, conn=conn)
                sessions = db_module.get_workout_sessions(days=14, conn=conn)
        except Exception:
            pass

    weight_7d_delta_kg: Optional[float] = None
    recent_r = [
        r for r in renpho_rows
        if analytics_service._finite_float(r.get("weight_kg")) is not None
    ]
    if len(recent_r) >= 2:
        recent_r.sort(key=lambda r: str(r.get("date_str") or r.get("timestamp") or ""))
        latest_w = float(recent_r[-1]["weight_kg"])
        base_candidates = [
            r for r in recent_r[:-1]
            if str(r.get("date_str") or "")[:10] <= cutoff_7d.isoformat()
        ]
        ref_row = base_candidates[-1] if base_candidates else recent_r[0]
        ref_w = float(ref_row["weight_kg"])
        weight_7d_delta_kg = round(latest_w - ref_w, 2)

    # Workouts & steps over last 7 days
    recent_acts = garmin.get("recent_activities") or []
    acts_7d: List[Dict[str, Any]] = []
    strength_dates = set()
    for a in recent_acts:
        if not isinstance(a, dict):
            continue
        dt = parse_uk_ts(a.get("rawDate") or a.get("date"))
        if dt is None:
            continue
        if dt.date() < cutoff_7d:
            continue
        acts_7d.append(a)
        text = f"{a.get('name') or ''} {a.get('sub_title') or ''} {a.get('subTitle') or ''} {a.get('matched_exercises_summary') or ''}".lower()
        if "strength" in text or "barbell" in text or "kb" in text or "kettlebell" in text:
            strength_dates.add(dt.date().isoformat())

    for s in (safe_state.get("session_history") or []) + [row.get("payload") for row in sessions if isinstance(row, dict)]:
        if not isinstance(s, dict):
            continue
        dt = parse_uk_ts(s.get("date"))
        if dt is None or dt.date() < cutoff_7d:
            continue
        details = s.get("details")
        if int(s.get("setsLogged") or 0) > 0 or (isinstance(details, dict) and any(isinstance(v, dict) and v.get("logged") is not False for v in details.values())):
            if s.get("preset") in ("gym", "kb_heavy", "custom") or any(k.startswith(("barbell_", "landmine_", "kb_", "pull_")) for k in (details or {})):
                strength_dates.add(dt.date().isoformat())

    active_kcal_7d = int(round(sum(float(a.get("calories") or 0) for a in acts_7d)))

    bio_7d = [
        b for b in bio_rows
        if str(b.get("date_str") or "") >= cutoff_7d.isoformat()
    ]
    sleep_vals = [float(b["sleep_score"]) for b in bio_7d if analytics_service._finite_float(b.get("sleep_score")) is not None]
    bb_vals = [float(b["body_battery"]) for b in bio_7d if analytics_service._finite_float(b.get("body_battery")) is not None]
    tr_vals = [float(b["training_readiness"]) for b in bio_7d if analytics_service._finite_float(b.get("training_readiness")) is not None]
    rhr_vals = [float(b["resting_hr"]) for b in bio_7d if analytics_service._finite_float(b.get("resting_hr")) is not None and float(b["resting_hr"]) > 25]
    step_vals = [float(b["steps"]) for b in bio_7d if analytics_service._finite_float(b.get("steps")) is not None and float(b["steps"]) > 0]

    # Nutrition 7d from mnd_history first, falling back to daily_nutrition db rows
    mnd_days = ((safe_state.get("mnd_history") or {}).get("days") or [])
    mnd_7d = [
        d for d in mnd_days
        if isinstance(d, dict) and str(d.get("date") or "") >= cutoff_7d.isoformat() and (analytics_service._finite_float(d.get("calories")) or 0) > 0
    ]
    if not mnd_7d and nutrition_rows:
        mnd_7d = [
            {
                "date": n.get("date_str"),
                "calories": n.get("calories"),
                "protein_g": n.get("protein_g"),
                "fiber_g": n.get("fiber_g"),
                "sugar_g": n.get("sugar_g"),
            }
            for n in nutrition_rows
            if str(n.get("date_str") or "") >= cutoff_7d.isoformat() and (analytics_service._finite_float(n.get("calories")) or 0) > 0
        ]

    avg_cals_7d = round(sum(float(d.get("calories") or 0) for d in mnd_7d) / len(mnd_7d)) if mnd_7d else None
    avg_prot_7d = round(sum(float(d.get("protein_g") or d.get("protein") or 0) for d in mnd_7d) / len(mnd_7d)) if mnd_7d else None
    fiber_list = [float(d.get("fiber_g") or d.get("fiber") or 0) for d in mnd_7d if (d.get("fiber_g") is not None or d.get("fiber") is not None)]
    avg_fiber_7d = round(sum(fiber_list) / len(fiber_list), 1) if fiber_list else None
    sugar_list = [float(d.get("sugar_g") or d.get("sugar") or 0) for d in mnd_7d if (d.get("sugar_g") is not None or d.get("sugar") is not None)]
    avg_sugar_7d = round(sum(sugar_list) / len(sugar_list), 1) if sugar_list else None

    adaptive_tdee = analytics_service.compute_adaptive_tdee(safe_state, renpho_rows, nutrition_rows, today_d.isoformat())
    est_tdee = adaptive_tdee.get("estimated_tdee") if isinstance(adaptive_tdee, dict) else None
    daily_balance = (int(est_tdee) - int(avg_cals_7d)) if (est_tdee and avg_cals_7d) else None

    prescriptions = safe_state.get("strength_prescriptions") or {}
    progressed_lifts: List[str] = []
    holding_lifts: List[str] = []
    if isinstance(prescriptions, dict):
        for ex_id, sp in prescriptions.items():
            if not isinstance(sp, dict):
                continue
            st_val = str(sp.get("status") or "").lower()
            w_val = sp.get("weight")
            label = f"{ex_id.replace('_', ' ')} ({w_val}kg)" if w_val is not None else ex_id.replace("_", " ")
            if st_val == "progressed":
                progressed_lifts.append(label)
            elif st_val in ("deloaded", "holding"):
                holding_lifts.append(label)

    joint_meta = injuries.get("joint_meta") if isinstance(injuries.get("joint_meta"), dict) else {}
    active_joints = [j for j in ("lumbar", "shoulders", "knees", "elbows", "wrists", "ankles") if injuries.get(j)]
    light_retest_joints = [j for j in active_joints if isinstance(joint_meta.get(j), dict) and joint_meta[j].get("stage") == "light_retest"]

    return {
        "window_days": 7,
        "generated_date": today_d.isoformat(),
        "body": {
            "weight_kg": round(weight_kg, 2) if weight_kg is not None else None,
            "body_fat_pct": round(bf_pct, 1) if bf_pct is not None else None,
            "lean_mass_kg": round(lean_mass_kg, 2) if lean_mass_kg is not None else None,
            "fat_to_lose_kg": round(fat_to_lose_kg, 2) if fat_to_lose_kg is not None else None,
            "weight_7d_delta_kg": weight_7d_delta_kg,
        },
        "training": {
            "workouts_7d": len(acts_7d),
            "strength_days_7d": len(strength_dates),
            "active_kcal_7d": active_kcal_7d,
            "progressed_lifts": progressed_lifts[:6],
            "holding_or_deload": holding_lifts[:4],
        },
        "recovery": {
            "avg_sleep_score": round(sum(sleep_vals) / len(sleep_vals)) if sleep_vals else None,
            "avg_body_battery": round(sum(bb_vals) / len(bb_vals)) if bb_vals else None,
            "avg_readiness": round(sum(tr_vals) / len(tr_vals)) if tr_vals else None,
            "avg_rhr": round(sum(rhr_vals) / len(rhr_vals)) if rhr_vals else None,
            "avg_steps_7d": round(sum(step_vals) / len(step_vals)) if step_vals else None,
        },
        "nutrition": {
            "days_logged_7d": len(mnd_7d),
            "avg_calories_7d": avg_cals_7d,
            "avg_protein_7d": avg_prot_7d,
            "avg_fiber_7d": avg_fiber_7d,
            "avg_sugar_7d": avg_sugar_7d,
            "estimated_tdee": est_tdee,
            "daily_deficit_kcal": daily_balance,
        },
        "injuries": {
            "active_joints": active_joints,
            "light_retest_joints": light_retest_joints,
        },
    }


def generate_deterministic_weekly_review(
    ctx: Dict[str, Any],
    generated_at: Optional[str] = None,
) -> Dict[str, Any]:
    ts = generated_at or uk_now().isoformat()
    body = ctx.get("body") or {}
    tr = ctx.get("training") or {}
    rec = ctx.get("recovery") or {}
    nut = ctx.get("nutrition") or {}
    inj = ctx.get("injuries") or {}

    w_kg = body.get("weight_kg")
    bf_pct = body.get("body_fat_pct")
    ftl = body.get("fat_to_lose_kg")
    w_delta = body.get("weight_7d_delta_kg")

    if w_kg is not None and ftl is not None:
        headline = f"{w_kg}kg ({bf_pct}% BF) — {ftl}kg fat left to 15.0% target"
    elif tr.get("strength_days_7d", 0) > 0:
        headline = f"7-Day Review: {tr.get('strength_days_7d')} strength days & {tr.get('workouts_7d')} sessions logged"
    else:
        headline = "7-Day Hybrid Athlete Snapshot Ready"

    highlights: List[str] = []

    if w_kg is not None:
        delta_txt = f" ({'+' if w_delta > 0 else ''}{w_delta}kg vs 7d ago)" if w_delta is not None else ""
        lbm_txt = f" with {body['lean_mass_kg']}kg lean mass preserved" if body.get("lean_mass_kg") else ""
        highlights.append(f"Composition: {w_kg}kg{delta_txt}, {bf_pct if bf_pct is not None else '--'}% BF{lbm_txt}.")
    else:
        highlights.append("Composition: Sync Renpho scale to track weekly weight and lean-mass delta.")

    highlights.append(
        f"Training output: {tr.get('strength_days_7d', 0)}/3 strength days across {tr.get('workouts_7d', 0)} sessions ({tr.get('active_kcal_7d', 0)} kcal active burn)."
    )

    if nut.get("avg_calories_7d") is not None:
        bal = nut.get("daily_deficit_kcal")
        bal_txt = f" ({'-' + str(bal) if bal > 0 else '+' + str(abs(bal))} kcal/d vs TDEE)" if bal is not None else ""
        highlights.append(
            f"Nutrition ({nut.get('days_logged_7d', 0)}d avg): {nut['avg_calories_7d']} kcal{bal_txt}, {nut.get('avg_protein_7d', '--')}g protein, {nut.get('avg_fiber_7d', '--')}g fiber, {nut.get('avg_sugar_7d', '--')}g sugar."
        )
    else:
        highlights.append("Nutrition: Log MyNetDiary days to benchmark calorie balance and sugar drift.")

    if rec.get("avg_sleep_score") is not None or rec.get("avg_steps_7d") is not None:
        highlights.append(
            f"Recovery & NEAT: Sleep avg {rec.get('avg_sleep_score', '--')}, Readiness avg {rec.get('avg_readiness', '--')}, RHR avg {rec.get('avg_rhr', '--')} bpm, {rec.get('avg_steps_7d', '--')} avg steps/d."
        )
    else:
        highlights.append("Recovery & NEAT: Sync Garmin daily summaries for sleep, RHR, and step trends.")

    if tr.get("progressed_lifts"):
        highlights.append(f"Strength momentum: Progressed load on {', '.join(tr['progressed_lifts'][:3])}.")
    elif inj.get("active_joints"):
        highlights.append(f"Guardrail status: Protecting {', '.join(inj['active_joints'])} with joint-safe substitutions.")
    else:
        highlights.append("Guardrail status: Joints clear for normal progressive overload.")

    next_week_focus: List[str] = []
    if tr.get("strength_days_7d", 0) < 3:
        next_week_focus.append("Lock in 3 strength days using the 35m 4-lift station flow so busy mornings still complete.")
    else:
        next_week_focus.append("Maintain 3 strength sessions and bump +2.5kg only on Smooth/Solid 4x8 sets.")

    if nut.get("avg_sugar_7d") is not None and float(nut["avg_sugar_7d"]) > 65.0:
        next_week_focus.append(f"Trim evening sugar from {nut['avg_sugar_7d']}g/d toward <= 55g/d using high-protein close-out snacks.")
    elif inj.get("active_joints") and not inj.get("light_retest_joints"):
        next_week_focus.append(f"Re-check {inj['active_joints'][0]} readiness with a 70% light re-test set when stiffness drops below 2/10.")
    else:
        next_week_focus.append("Hold 200g+ protein anchor and 10k-12k daily steps to protect lean mass in the final sprint.")

    return {
        "engine": "deterministic",
        "generated_at": ts,
        "headline": strip_markup(headline)[:180],
        "highlights": [strip_markup(h)[:240] for h in highlights[:5]],
        "next_week_focus": [strip_markup(f)[:240] for f in next_week_focus[:2]],
        "metrics_snapshot": ctx,
    }


def generate_weekly_coach_review(
    state: Dict[str, Any],
    db_module: Any = db,
) -> Dict[str, Any]:
    ctx = build_weekly_coach_context(state, db_module=db_module)
    ts = uk_now().isoformat()
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    model_id = os.environ.get("GEMINI_DIAGNOSTICS_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"

    review: Optional[Dict[str, Any]] = None
    if api_key and diagnostics_ai._claim_global_gemini_slot():
        system_prompt = (
            "You are PULSE Weekly Performance Coach for a hybrid strength athlete working toward 15.0% body fat while preserving lean mass.\n"
            "RULES:\n"
            "1. Cite ONLY exact numbers present in <weekly_context_json>. Never invent missing metrics.\n"
            "2. Return PLAIN TEXT ONLY in every string (no HTML, no markdown asterisks).\n"
            "3. Provide a crisp 1-line headline, 5 concise data-backed highlights, and 2 actionable next_week_focus tweaks."
        )
        user_payload = "<weekly_context_json>\n" + json.dumps(ctx, allow_nan=False) + "\n</weekly_context_json>"
        endpoint = f"{diagnostics_ai._GEMINI_API_BASE}/{model_id}:generateContent"
        body = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_payload}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
                "responseSchema": GEMINI_COACH_RESPONSE_SCHEMA,
            },
        }
        try:
            resp = requests.post(
                endpoint,
                headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
                json=body,
                timeout=(4.0, 14.0),
            )
            if resp.status_code == 200:
                raw_json = resp.json()
                candidates = raw_json.get("candidates") or []
                parts = (((candidates[0] if candidates else {}).get("content") or {}).get("parts") or [])
                text_out = str((parts[0] if parts else {}).get("text") or "").strip()
                if text_out:
                    parsed = json.loads(text_out)
                    validated = WeeklyCoachOutputSchema.model_validate(parsed)
                    review = {
                        "engine": "gemini",
                        "generated_at": ts,
                        "headline": strip_markup(validated.headline)[:180],
                        "highlights": [strip_markup(x)[:240] for x in validated.highlights[:5] if strip_markup(x)],
                        "next_week_focus": [strip_markup(x)[:240] for x in validated.next_week_focus[:2] if strip_markup(x)],
                        "metrics_snapshot": ctx,
                    }
        except (requests.RequestException, ValueError, ValidationError, Exception) as exc:
            logger.warning(f"[CoachReview] Falling back to deterministic weekly review: {exc}")

    if review is None or not review.get("highlights"):
        review = generate_deterministic_weekly_review(ctx, generated_at=ts)

    if db_module is not None:
        try:
            db_module.set_kv(COACH_REVIEW_KV_KEY, json.dumps(review, allow_nan=False))
        except Exception as exc:
            logger.warning(f"[CoachReview] Could not persist weekly coach review: {exc}")
    return review


def get_cached_weekly_coach_review(db_module: Any = db) -> Optional[Dict[str, Any]]:
    if db_module is None:
        return None
    try:
        raw = db_module.get_kv(COACH_REVIEW_KV_KEY)
        if not raw:
            return None
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and parsed.get("headline") and isinstance(parsed.get("highlights"), list):
            return parsed
    except Exception:
        return None
    return None
