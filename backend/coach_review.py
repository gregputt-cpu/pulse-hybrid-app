import json
import logging
import os
import re
from contextlib import closing
from datetime import date, timedelta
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
COACH_REVIEW_14D_KV_KEY = "weekly_coach_review_14d_v1"

_FLAX_MIX_RX = re.compile(r"flaxseed|walnut|almond|brazil nut|q10", re.IGNORECASE)
_OILY_FISH_RX = re.compile(r"salmon|mackerel|sardine|trout|tuna", re.IGNORECASE)
_WHOLE_EGG_RX = re.compile(r"\begg\b", re.IGNORECASE)
_EGG_NOODLE_RX = re.compile(r"egg\s*noodle", re.IGNORECASE)
_BERRY_FRUIT_RX = re.compile(r"blueberr|strawberr|summer fruit|berr|fruit|kiwi|orange|apple|banana", re.IGNORECASE)
_VEG_SALAD_RX = re.compile(r"mediterranean|roasting vegetables|beansprouts|carrot|salad|lentil|broccoli|spinach|veg", re.IGNORECASE)
_PROCESSED_RX = re.compile(
    r"flap\s*jack|protein bar|cheese bar|\bbar\b|whey|isolate|powder|shake|cookie|brownie|crisp|sweet|candy|chocolate|syrup|sauce|noodle|processed",
    re.IGNORECASE,
)
_STARCHY_GLYCOGEN_RX = re.compile(
    r"pasta|ravioli|tortellini|gnocchi|lasagn|rice|noodle|bread|bagel|pizza|potato|chips|fries|oats|porridge|wrap|tortilla|couscous|cereal",
    re.IGNORECASE,
)
_SALTY_FOOD_RX = re.compile(
    r"ricotta|cheese|feta|halloumi|parmesan|pasta|ravioli|tortellini|soy sauce|teriyaki|bacon|ham|sausage|cured|pizza|takeaway|soup|stock|pickle|olives|crisps|noodle",
    re.IGNORECASE,
)


def _analyze_scale_spike_context(
    recent_r: List[Dict[str, Any]],
    renpho: Dict[str, Any],
    weight_kg: Optional[float],
    today_d: date,
    mnd_days: List[Dict[str, Any]],
    nutrition_rows: List[Dict[str, Any]],
    avg_carbs: Optional[int],
    active_kcal_by_date: Dict[str, float],
    strength_dates: Any,
) -> Dict[str, Any]:
    by_date: Dict[str, float] = {}
    for r in (recent_r or []):
        d_s = str(r.get("date_str") or "")[:10]
        w_v = analytics_service._finite_float(r.get("weight_kg"))
        if len(d_s) == 10 and w_v is not None:
            by_date[d_s] = float(w_v)

    if weight_kg is not None:
        live_ts = renpho.get("weight_synced_at") or renpho.get("last_synced") if isinstance(renpho, dict) else None
        live_dt = parse_uk_ts(live_ts) if live_ts else None
        live_d = live_dt.date().isoformat() if live_dt is not None else (today_d.isoformat() if not by_date else None)
        if live_d:
            by_date[live_d] = float(weight_kg)

    daily_weights = sorted(by_date.items())
    if len(daily_weights) < 2:
        return {
            "is_spike": False,
            "latest_weight_kg": round(weight_kg, 2) if weight_kg is not None else None,
            "overnight_delta_kg": None,
            "vs_7d_avg_kg": None,
            "drivers": [],
            "culprit_foods": [],
            "explanation": "",
        }

    latest_date_s, latest_w = daily_weights[-1]
    prev_date_s, prev_w = daily_weights[-2]
    try:
        latest_dt = date.fromisoformat(latest_date_s)
        prev_dt = date.fromisoformat(prev_date_s)
    except ValueError:
        return {
            "is_spike": False,
            "latest_weight_kg": round(latest_w, 2),
            "overnight_delta_kg": None,
            "vs_7d_avg_kg": None,
            "drivers": [],
            "culprit_foods": [],
            "explanation": "",
        }

    if (today_d - latest_dt).days > 1:
        return {
            "is_spike": False,
            "latest_weight_kg": round(latest_w, 2),
            "overnight_delta_kg": None,
            "vs_7d_avg_kg": None,
            "drivers": [],
            "culprit_foods": [],
            "explanation": "",
        }

    overnight_delta_kg: Optional[float] = (
        round(latest_w - prev_w, 2) if 1 <= (latest_dt - prev_dt).days <= 3 else None
    )

    prev_7_weights: List[float] = []
    for d_s, w_v in daily_weights[:-1]:
        try:
            d_obj = date.fromisoformat(d_s)
        except ValueError:
            continue
        gap = (latest_dt - d_obj).days
        if 1 <= gap <= 10:
            prev_7_weights.append(w_v)
    prev_7_weights = prev_7_weights[-7:]
    vs_7d_avg_kg: Optional[float] = (
        round(latest_w - (sum(prev_7_weights) / len(prev_7_weights)), 2) if prev_7_weights else None
    )

    is_spike = bool(
        (overnight_delta_kg is not None and overnight_delta_kg >= 0.4)
        or (vs_7d_avg_kg is not None and vs_7d_avg_kg >= 0.5)
    )
    if not is_spike:
        return {
            "is_spike": False,
            "latest_weight_kg": round(latest_w, 2),
            "overnight_delta_kg": overnight_delta_kg,
            "vs_7d_avg_kg": vs_7d_avg_kg,
            "drivers": [],
            "culprit_foods": [],
            "explanation": "",
        }

    prior_iso = (latest_dt - timedelta(days=1)).isoformat()
    prior_mnd: Optional[Dict[str, Any]] = None
    for d in (mnd_days or []):
        if isinstance(d, dict) and str(d.get("date") or "")[:10] == prior_iso:
            prior_mnd = d
            break
    if prior_mnd is None:
        for n in (nutrition_rows or []):
            if isinstance(n, dict) and str(n.get("date_str") or "")[:10] == prior_iso:
                prior_mnd = {
                    "date": prior_iso,
                    "carbs": n.get("carbs_g"),
                    "fiber": n.get("fiber_g"),
                    "sodium": n.get("sodium_mg"),
                    "items": [],
                }
                break

    sodium_samples = [
        float(d.get("sodium") if d.get("sodium") is not None else d.get("sodium_mg"))
        for d in (mnd_days or [])
        if isinstance(d, dict)
        and (d.get("sodium") is not None or d.get("sodium_mg") is not None)
        and (analytics_service._finite_float(d.get("sodium") if d.get("sodium") is not None else d.get("sodium_mg")) or 0) > 0
    ]
    avg_sodium = round(sum(sodium_samples) / len(sodium_samples)) if sodium_samples else None

    drivers: List[str] = []
    culprit_foods: List[str] = []

    if prior_mnd:
        prior_carbs = analytics_service._finite_float(
            prior_mnd.get("carbs") if prior_mnd.get("carbs") is not None else prior_mnd.get("carbs_g")
        )
        prior_sodium = analytics_service._finite_float(
            prior_mnd.get("sodium") if prior_mnd.get("sodium") is not None else prior_mnd.get("sodium_mg")
        )
        prior_fiber = analytics_service._finite_float(
            prior_mnd.get("fiber") if prior_mnd.get("fiber") is not None else prior_mnd.get("fiber_g")
        )
        raw_items = [it for it in (prior_mnd.get("items") or []) if isinstance(it, dict) and it.get("name")]
        raw_items.sort(key=lambda x: -(analytics_service._finite_float(x.get("cals")) or 0.0))

        starchy_foods: List[str] = []
        salty_foods: List[str] = []
        for it in raw_items:
            nm = str(it.get("name") or "").strip()[:55]
            if not nm:
                continue
            if _STARCHY_GLYCOGEN_RX.search(nm) and nm not in starchy_foods:
                starchy_foods.append(nm)
            if _SALTY_FOOD_RX.search(nm) and nm not in salty_foods:
                salty_foods.append(nm)

        high_carb_day = (prior_carbs is not None and (prior_carbs >= 250.0 or (avg_carbs is not None and prior_carbs >= avg_carbs + 45)))
        if high_carb_day or starchy_foods:
            for f_nm in starchy_foods[:2]:
                if f_nm not in culprit_foods:
                    culprit_foods.append(f_nm)
            if prior_carbs is not None:
                food_tag = f", incl. {', '.join(starchy_foods[:2])}" if starchy_foods else ""
                drivers.append(f"higher carbs ({int(round(prior_carbs))}g{food_tag})")
            else:
                drivers.append(f"starchy carbs ({', '.join(starchy_foods[:2])})")

        high_sodium_day = (prior_sodium is not None and (prior_sodium >= 2600.0 or (avg_sodium is not None and prior_sodium >= avg_sodium + 500)))
        if high_sodium_day:
            for f_nm in salty_foods[:2]:
                if f_nm not in culprit_foods:
                    culprit_foods.append(f_nm)
            drivers.append(f"elevated sodium ({int(round(prior_sodium)):,} mg)")
        elif salty_foods and not drivers:
            for f_nm in salty_foods[:2]:
                if f_nm not in culprit_foods:
                    culprit_foods.append(f_nm)
            drivers.append(f"saltier meal ({', '.join(salty_foods[:2])})")

        if prior_fiber is not None and prior_fiber >= 48.0:
            drivers.append(f"high fiber/food volume ({int(round(prior_fiber))}g)")

    prior_kcal = float((active_kcal_by_date or {}).get(prior_iso, 0.0))
    if (prior_iso in (strength_dates or ())) or prior_kcal >= 450.0:
        if prior_kcal > 0:
            drivers.append(f"post-workout muscle glycogen/fluid retention ({int(round(prior_kcal))} kcal session)")
        else:
            drivers.append("post-lifting muscle fluid retention")

    if overnight_delta_kg is not None and overnight_delta_kg >= 0.4:
        delta_phrase = f"+{overnight_delta_kg:.1f}kg overnight ({latest_w:.1f}kg vs {prev_w:.1f}kg)"
    else:
        delta_phrase = f"+{vs_7d_avg_kg:.1f}kg vs 7d avg ({latest_w:.1f}kg)"

    if drivers:
        explanation = (
            f"Scale is {delta_phrase} — likely temporary water & glycogen retention from yesterday's "
            f"{'; '.join(drivers[:3])}, not fat gain. Expect it to settle in 24–48h."
        )
    else:
        explanation = (
            f"Scale is {delta_phrase} — a single-day jump of this size is temporary water, glycogen, "
            f"or gut-volume fluctuation rather than fat gain. Expect it to settle in 24–48h."
        )

    return {
        "is_spike": True,
        "latest_weight_kg": round(latest_w, 2),
        "overnight_delta_kg": overnight_delta_kg,
        "vs_7d_avg_kg": vs_7d_avg_kg,
        "drivers": drivers[:4],
        "culprit_foods": culprit_foods[:4],
        "explanation": strip_markup(explanation)[:320],
    }


def _normalize_window_days(window_days: Any = 7) -> int:
    try:
        return 14 if int(window_days) == 14 else 7
    except (TypeError, ValueError):
        return 7


def _coach_kv_key(window_days: int = 7) -> str:
    return COACH_REVIEW_14D_KV_KEY if _normalize_window_days(window_days) == 14 else COACH_REVIEW_KV_KEY


class WeeklyCoachOutputSchema(BaseModel):
    model_config = ConfigDict(extra="ignore")
    headline: str = Field(..., min_length=5, max_length=180)
    highlights: List[str] = Field(..., min_length=3, max_length=6)
    next_week_focus: List[str] = Field(..., min_length=1, max_length=3)
    status_level: Optional[str] = Field(default=None, max_length=16)
    status_label: Optional[str] = Field(default=None, max_length=80)
    status_summary: Optional[str] = Field(default=None, max_length=240)
    keep: Optional[str] = Field(default=None, max_length=240)
    add: Optional[str] = Field(default=None, max_length=240)
    dial_back: Optional[str] = Field(default=None, max_length=240)
    pillar_food: Optional[str] = Field(default=None, max_length=280)
    pillar_training: Optional[str] = Field(default=None, max_length=280)
    pillar_recovery: Optional[str] = Field(default=None, max_length=280)
    pillar_trajectory: Optional[str] = Field(default=None, max_length=360)
    scale_note: Optional[str] = Field(default=None, max_length=320)


GEMINI_COACH_RESPONSE_SCHEMA: Dict[str, Any] = {
    "type": "OBJECT",
    "required": ["headline", "highlights", "next_week_focus"],
    "properties": {
        "headline": {"type": "STRING"},
        "highlights": {"type": "ARRAY", "items": {"type": "STRING"}},
        "next_week_focus": {"type": "ARRAY", "items": {"type": "STRING"}},
        "status_level": {"type": "STRING"},
        "status_label": {"type": "STRING"},
        "status_summary": {"type": "STRING"},
        "keep": {"type": "STRING"},
        "add": {"type": "STRING"},
        "dial_back": {"type": "STRING"},
        "pillar_food": {"type": "STRING"},
        "pillar_training": {"type": "STRING"},
        "pillar_recovery": {"type": "STRING"},
        "pillar_trajectory": {"type": "STRING"},
        "scale_note": {"type": "STRING"},
    },
}


def build_weekly_coach_context(
    state: Dict[str, Any],
    db_module: Any = db,
    window_days: int = 7,
) -> Dict[str, Any]:
    safe_state = state if isinstance(state, dict) else {}
    win = _normalize_window_days(window_days)
    now_dt = uk_now()
    today_d = now_dt.date()
    cutoff_d = today_d - timedelta(days=win - 1)
    cutoff_iso = cutoff_d.isoformat()

    renpho = safe_state.get("renpho") or {}
    athlete = safe_state.get("athlete") or {}
    garmin = safe_state.get("garmin") or {}
    injuries = safe_state.get("injuries") or {}
    nutrition_state = safe_state.get("nutrition") or {}

    weight_kg = analytics_service._finite_float(renpho.get("weight_kg") or athlete.get("weight_kg"))
    bf_pct = analytics_service._finite_float(renpho.get("body_fat_pct") or athlete.get("body_fat_pct"))
    lean_mass_kg = analytics_service._finite_float(renpho.get("lean_mass_kg") or athlete.get("lean_mass_kg"))
    target_weight_kg = analytics_service._finite_float(
        renpho.get("target_weight_at_15pct") or athlete.get("target_weight_kg")
    )
    fat_to_lose_kg = analytics_service._finite_float(renpho.get("fat_to_lose_kg") or athlete.get("fat_to_lose_kg"))

    renpho_rows: List[Dict[str, Any]] = []
    bio_rows: List[Dict[str, Any]] = []
    nutrition_rows: List[Dict[str, Any]] = []
    sessions: List[Dict[str, Any]] = []
    manual_acts: List[Dict[str, Any]] = []
    frequent_foods_kv: List[Dict[str, Any]] = []

    if db_module is not None:
        try:
            with closing(db_module.get_connection()) as conn:
                renpho_rows = db_module.get_renpho_history(days=max(28, win + 14), conn=conn)
                bio_rows = db_module.get_daily_biometrics(days=28, conn=conn)
                nutrition_rows = db_module.get_daily_nutrition(days=28, conn=conn)
                sessions = db_module.get_workout_sessions(days=28, conn=conn)
                if hasattr(db_module, "get_manual_activities"):
                    manual_acts = db_module.get_manual_activities(days=28, conn=conn)
                if hasattr(db_module, "get_kv"):
                    raw_freq = db_module.get_kv("mnd_frequent_foods_v1", conn=conn)
                    if raw_freq:
                        parsed_freq = json.loads(raw_freq)
                        if isinstance(parsed_freq, list):
                            frequent_foods_kv = [x for x in parsed_freq if isinstance(x, dict) and x.get("name")]
        except Exception:
            pass

    weight_delta_kg: Optional[float] = None
    lean_mass_delta_kg: Optional[float] = None
    recent_r = [
        r for r in renpho_rows
        if analytics_service._finite_float(r.get("weight_kg")) is not None
    ]
    if len(recent_r) >= 2:
        recent_r.sort(key=lambda r: str(r.get("date_str") or r.get("timestamp") or ""))
        latest_r = recent_r[-1]
        latest_w = float(latest_r["weight_kg"])
        base_candidates = [
            r for r in recent_r[:-1]
            if str(r.get("date_str") or "")[:10] <= cutoff_iso
        ]
        ref_row = base_candidates[-1] if base_candidates else recent_r[0]
        ref_w = float(ref_row["weight_kg"])
        weight_delta_kg = round(latest_w - ref_w, 2)
        latest_lbm = analytics_service._finite_float(latest_r.get("lean_mass_kg"))
        ref_lbm = analytics_service._finite_float(ref_row.get("lean_mass_kg"))
        if latest_lbm is not None and ref_lbm is not None:
            lean_mass_delta_kg = round(latest_lbm - ref_lbm, 2)

    # Workouts, modalities, HR intensity & steps over window
    recent_acts = (garmin.get("recent_activities") or []) + (garmin.get("today_activities") or [])
    seen_act_keys = set()
    acts_win: List[Dict[str, Any]] = []
    strength_dates = set()
    active_kcal_by_date: Dict[str, float] = {}

    conditioning_hiit_sessions = 0
    walk_recovery_sessions = 0
    total_duration_min = 0
    hr_samples: List[float] = []
    max_hr_samples: List[float] = []
    aero_te_samples: List[float] = []
    anaero_te_samples: List[float] = []
    high_intensity_sessions = 0
    high_intensity_dates: set[str] = set()

    for a in recent_acts:
        if not isinstance(a, dict):
            continue
        dt = parse_uk_ts(a.get("rawDate") or a.get("date"))
        if dt is None or dt.date() < cutoff_d:
            continue
        act_id = str(a.get("id") or "")
        dedup_key = act_id or f"{dt.isoformat()}_{a.get('name')}_{a.get('calories')}"
        if dedup_key in seen_act_keys:
            continue
        seen_act_keys.add(dedup_key)

        acts_win.append(a)
        d_iso = dt.date().isoformat()
        cals = analytics_service._finite_float(a.get("calories") or a.get("workout_calories")) or 0.0
        dur = analytics_service._finite_float(a.get("durationMin") or a.get("duration_min")) or 0.0
        total_duration_min += int(round(dur))
        active_kcal_by_date[d_iso] = active_kcal_by_date.get(d_iso, 0.0) + max(0.0, cals)

        text = f"{a.get('name') or ''} {a.get('sub_title') or ''} {a.get('subTitle') or ''} {a.get('matched_exercises_summary') or ''}".lower()
        is_walk = any(k in text for k in ("walk", "stroll", "stretch", "mobility", "yoga", "recovery")) and "hiit" not in text
        is_str = ("strength" in text or "barbell" in text or "kettlebell" in text or re.search(r"\bkb\b", text) is not None) and "combat" not in text
        if is_str:
            strength_dates.add(d_iso)
        elif is_walk:
            walk_recovery_sessions += 1
        else:
            conditioning_hiit_sessions += 1

        avg_hr = analytics_service._finite_float(a.get("avg_hr") or a.get("avgHr"))
        max_hr = analytics_service._finite_float(a.get("max_hr") or a.get("maxHr"))
        aero_te = analytics_service._finite_float(a.get("aerobic_te") or a.get("aerobicTE"))
        anaero_te = analytics_service._finite_float(a.get("anaerobic_te") or a.get("anaerobicTE"))

        if avg_hr is not None and avg_hr > 60 and not is_walk:
            hr_samples.append(avg_hr)
        if max_hr is not None and max_hr > 70 and not is_walk:
            max_hr_samples.append(max_hr)
        if aero_te is not None and aero_te > 0:
            aero_te_samples.append(aero_te)
        if anaero_te is not None and anaero_te > 0:
            anaero_te_samples.append(anaero_te)

        if (not is_walk) and (
            (avg_hr is not None and avg_hr >= 135)
            or (aero_te is not None and aero_te >= 3.2)
            or any(k in text for k in ("hiit", "combat", "run", "interval", "skip"))
        ):
            high_intensity_sessions += 1
            high_intensity_dates.add(d_iso)

    skipped_sore_exercises: List[str] = []
    all_pulse_sessions = [
        s for s in ((safe_state.get("session_history") or []) + [row.get("payload") for row in sessions if isinstance(row, dict)])
        if isinstance(s, dict)
    ]
    for s in all_pulse_sessions:
        dt = parse_uk_ts(s.get("date"))
        if dt is None or dt.date() < cutoff_d:
            continue
        details = s.get("details")
        if int(s.get("setsLogged") or 0) > 0 or (isinstance(details, dict) and any(isinstance(v, dict) and v.get("logged") is not False for v in details.values())):
            if s.get("preset") in ("gym", "kb_heavy", "custom") or any(k.startswith(("barbell_", "landmine_", "kb_", "pull_")) for k in (details or {})):
                strength_dates.add(dt.date().isoformat())
        for sk in (s.get("skippedExercises") or []):
            if isinstance(sk, dict) and sk.get("reason") == "sore_tight":
                nm = str(sk.get("name") or sk.get("id") or "").strip()
                if nm and nm not in skipped_sore_exercises:
                    skipped_sore_exercises.append(nm)

    active_kcal_total = int(round(sum(float(a.get("calories") or a.get("workout_calories") or 0) for a in acts_win)))
    avg_active_kcal_per_day = round(active_kcal_total / float(win)) if acts_win else 0

    acwr_res = analytics_service.compute_acwr_overreaching(
        safe_state, sessions, manual_acts, bio_rows, today_d.isoformat()
    )
    acwr_val = analytics_service._finite_float(acwr_res.get("acwr")) if isinstance(acwr_res, dict) else None
    acwr_status = str(acwr_res.get("status") or "calibrating") if isinstance(acwr_res, dict) else "calibrating"

    bio_win = [
        b for b in bio_rows
        if str(b.get("date_str") or "") >= cutoff_iso
    ]
    bio_win.sort(key=lambda b: str(b.get("date_str") or ""))
    for b in bio_win:
        d_s = str(b.get("date_str") or "")[:10]
        b_cals = analytics_service._finite_float(b.get("active_calories")) or 0.0
        if d_s and d_s not in active_kcal_by_date and b_cals > 0:
            active_kcal_by_date[d_s] = b_cals

    sleep_vals = [float(b["sleep_score"]) for b in bio_win if analytics_service._finite_float(b.get("sleep_score")) is not None]
    bb_vals = [float(b["body_battery"]) for b in bio_win if analytics_service._finite_float(b.get("body_battery")) is not None]
    morning_bb_vals = [float(b["body_battery_peak"]) for b in bio_win if analytics_service._finite_float(b.get("body_battery_peak")) is not None]
    tr_vals = [float(b["training_readiness"]) for b in bio_win if analytics_service._finite_float(b.get("training_readiness")) is not None]
    rhr_vals = [float(b["resting_hr"]) for b in bio_win if analytics_service._finite_float(b.get("resting_hr")) is not None and float(b["resting_hr"]) > 25]
    step_vals = [float(b["steps"]) for b in bio_win if analytics_service._finite_float(b.get("steps")) is not None and float(b["steps"]) > 0]

    # Incorporate live Garmin morning peak & today's values if not yet captured
    today_iso = today_d.isoformat()
    bb_debug = garmin.get("body_battery_debug") if isinstance(garmin.get("body_battery_debug"), dict) else {}
    live_morning_bb = analytics_service._finite_float(
        garmin.get("body_battery_peak")
        or garmin.get("body_battery_morning")
        or bb_debug.get("summary_at_wake")
        or bb_debug.get("summary_high")
    )
    has_today_bio_row = any(str(b.get("date_str") or "").startswith(today_iso) for b in bio_win)
    today_row_has_peak = any(
        str(b.get("date_str") or "").startswith(today_iso) and analytics_service._finite_float(b.get("body_battery_peak")) is not None
        for b in bio_win
    )
    if live_morning_bb is not None and not today_row_has_peak:
        morning_bb_vals.append(live_morning_bb)
    if not has_today_bio_row:
        g_sleep = analytics_service._finite_float(garmin.get("sleep_score"))
        g_bb = analytics_service._finite_float(garmin.get("body_battery"))
        g_tr = analytics_service._finite_float(garmin.get("training_readiness"))
        g_rhr = analytics_service._finite_float(garmin.get("resting_hr"))
        g_steps = analytics_service._finite_float(garmin.get("steps"))
        if g_sleep is not None:
            sleep_vals.append(g_sleep)
        if g_bb is not None:
            bb_vals.append(g_bb)
        if g_tr is not None:
            tr_vals.append(g_tr)
        if g_rhr is not None and g_rhr > 25:
            rhr_vals.append(g_rhr)
        if g_steps is not None and g_steps > 0:
            step_vals.append(g_steps)

    recent_3d_sleep_avg = round(sum(sleep_vals[-3:]) / len(sleep_vals[-3:])) if sleep_vals else None
    recent_3d_bb_avg = round(sum(bb_vals[-3:]) / len(bb_vals[-3:])) if bb_vals else None
    avg_morning_bb = round(sum(morning_bb_vals) / len(morning_bb_vals)) if morning_bb_vals else None
    recent_3d_morning_bb_avg = round(sum(morning_bb_vals[-3:]) / len(morning_bb_vals[-3:])) if morning_bb_vals else None
    recent_3d_rhr_avg = round(sum(rhr_vals[-3:]) / len(rhr_vals[-3:])) if rhr_vals else None

    # Nutrition over window from mnd_history first, falling back to daily_nutrition db rows
    mnd_days = ((safe_state.get("mnd_history") or {}).get("days") or [])
    mnd_win = [
        d for d in mnd_days
        if isinstance(d, dict) and str(d.get("date") or "") >= cutoff_iso and (analytics_service._finite_float(d.get("calories")) or 0) > 0
    ]
    if not mnd_win and nutrition_rows:
        mnd_win = [
            {
                "date": n.get("date_str"),
                "calories": n.get("calories"),
                "protein_g": n.get("protein_g"),
                "carbs_g": n.get("carbs_g"),
                "fat_g": n.get("fat_g"),
                "fiber_g": n.get("fiber_g"),
                "sugar_g": n.get("sugar_g"),
            }
            for n in nutrition_rows
            if str(n.get("date_str") or "") >= cutoff_iso and (analytics_service._finite_float(n.get("calories")) or 0) > 0
        ]

    n_logged = len(mnd_win)
    avg_cals = round(sum(float(d.get("calories") or 0) for d in mnd_win) / n_logged) if n_logged else None
    avg_prot = round(sum(float(d.get("protein_g") or d.get("protein") or 0) for d in mnd_win) / n_logged) if n_logged else None
    carb_list = [float(d.get("carbs_g") if d.get("carbs_g") is not None else d.get("carbs")) for d in mnd_win if (d.get("carbs_g") is not None or d.get("carbs") is not None)]
    avg_carbs = round(sum(carb_list) / len(carb_list)) if carb_list else None
    fat_list = [float(d.get("fat_g") if d.get("fat_g") is not None else d.get("fat")) for d in mnd_win if (d.get("fat_g") is not None or d.get("fat") is not None)]
    avg_fat = round(sum(fat_list) / len(fat_list), 1) if fat_list else None
    fiber_list = [float(d.get("fiber_g") if d.get("fiber_g") is not None else d.get("fiber")) for d in mnd_win if (d.get("fiber_g") is not None or d.get("fiber") is not None)]
    avg_fiber = round(sum(fiber_list) / len(fiber_list), 1) if fiber_list else None
    sugar_list = [float(d.get("sugar_g") if d.get("sugar_g") is not None else d.get("sugar")) for d in mnd_win if (d.get("sugar_g") is not None or d.get("sugar") is not None)]
    avg_sugar = round(sum(sugar_list) / len(sugar_list), 1) if sugar_list else None
    sat_fat_list = [float(d.get("sat_fat_g")) for d in mnd_win if d.get("sat_fat_g") is not None]
    avg_sat_fat = round(sum(sat_fat_list) / len(sat_fat_list), 1) if sat_fat_list else None

    base_cal_target = int(round(analytics_service._finite_float(nutrition_state.get("base_calorie_target")) or 2092.0))
    avg_adj_target_kcal: Optional[int] = None
    avg_vs_adj_target_kcal: Optional[int] = None
    if n_logged:
        adj_targets = [
            base_cal_target + max(0.0, float(active_kcal_by_date.get(str(d.get("date") or "")[:10], 0.0)))
            for d in mnd_win
        ]
        avg_adj_target_kcal = int(round(sum(adj_targets) / len(adj_targets)))
        if avg_cals is not None:
            avg_vs_adj_target_kcal = avg_cals - avg_adj_target_kcal

    # Analyze actual food items logged over the window
    total_item_cals = 0.0
    processed_item_cals = 0.0
    flax_nut_days = 0
    oily_fish_days = 0
    veg_days = 0
    berry_fruit_days = 0
    egg_days = 0
    bars_count = 0
    whey_count = 0
    food_day_sets: Dict[str, Dict[str, Any]] = {}
    days_with_items = 0

    for d in mnd_win:
        items = d.get("items") or []
        if not isinstance(items, list) or not items:
            continue
        days_with_items += 1
        d_date = str(d.get("date") or "")[:10]
        has_flax = has_fish = has_veg = has_berry = has_egg = False
        for it in items:
            if not isinstance(it, dict):
                continue
            nm = str(it.get("name") or "").strip()
            if not nm:
                continue
            c = max(0.0, analytics_service._finite_float(it.get("cals")) or 0.0)
            total_item_cals += c
            if _FLAX_MIX_RX.search(nm):
                has_flax = True
            if _OILY_FISH_RX.search(nm):
                has_fish = True
            if _VEG_SALAD_RX.search(nm):
                has_veg = True
            if _BERRY_FRUIT_RX.search(nm):
                has_berry = True
            if _WHOLE_EGG_RX.search(nm) and not _EGG_NOODLE_RX.search(nm):
                has_egg = True
            if _PROCESSED_RX.search(nm):
                processed_item_cals += c
                if re.search(r"whey|isolate", nm, re.IGNORECASE):
                    whey_count += 1
                else:
                    bars_count += 1
            norm_k = re.sub(r"\s+", " ", nm.lower())
            if "water" in norm_k and c == 0:
                continue
            entry = food_day_sets.setdefault(norm_k, {"name": nm[:55], "days": set()})
            entry["days"].add(d_date or str(days_with_items))
        if has_flax:
            flax_nut_days += 1
        if has_fish:
            oily_fish_days += 1
        if has_veg:
            veg_days += 1
        if has_berry:
            berry_fruit_days += 1
        if has_egg:
            egg_days += 1

    whole_food_pct: Optional[int] = None
    if total_item_cals > 0:
        whole_food_pct = max(0, min(100, int(round(((total_item_cals - processed_item_cals) / total_item_cals) * 100.0))))

    top_foods: List[str] = []
    if food_day_sets:
        ranked_foods = sorted(food_day_sets.values(), key=lambda x: (-len(x["days"]), x["name"]))
        top_foods = [f"{f['name']} ({len(f['days'])}d)" for f in ranked_foods[:6]]
    elif frequent_foods_kv:
        ranked_kv = sorted(frequent_foods_kv, key=lambda x: (-int(x.get("count") or 0), str(x.get("name") or "")))
        top_foods = [f"{str(f.get('name'))[:45]} ({int(f.get('count') or 1)}x)" for f in ranked_kv[:6]]

    adaptive_tdee = analytics_service.compute_adaptive_tdee(safe_state, renpho_rows, nutrition_rows, today_d.isoformat())
    est_tdee = adaptive_tdee.get("estimated_tdee") if isinstance(adaptive_tdee, dict) else None
    daily_balance = (int(est_tdee) - int(avg_cals)) if (est_tdee and avg_cals) else None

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

    autonomic_block = (safe_state.get("autonomic") or {}) if isinstance(safe_state.get("autonomic"), dict) else {}
    if not autonomic_block and getattr(analytics_service, "autonomic_service", None) is not None:
        try:
            built_auto = analytics_service.autonomic_service.build_autonomic_summary(safe_state, today_d.isoformat())
            if isinstance(built_auto, dict):
                autonomic_block = built_auto
        except Exception:
            autonomic_block = {}
    autonomic_alert_level = int(autonomic_block.get("alert_level") or 0) if autonomic_block else 0
    illness_active = bool((autonomic_block.get("illness") or {}).get("active_today")) if isinstance(autonomic_block.get("illness"), dict) else False

    scale_context = _analyze_scale_spike_context(
        recent_r=recent_r,
        renpho=renpho,
        weight_kg=weight_kg,
        today_d=today_d,
        mnd_days=mnd_days,
        nutrition_rows=nutrition_rows,
        avg_carbs=avg_carbs,
        active_kcal_by_date=active_kcal_by_date,
        strength_dates=strength_dates,
    )

    # Week-over-Week 7D comparison: current 7d [today-6..today] vs prior 7d [today-13..today-7]
    cur7_start = (today_d - timedelta(days=6)).isoformat()
    prev7_start = (today_d - timedelta(days=13)).isoformat()
    prev7_end = (today_d - timedelta(days=7)).isoformat()

    def _avg_or_none(vals: List[float], digits: int = 1) -> Optional[float]:
        if not vals:
            return None
        v = sum(vals) / len(vals)
        return round(v, digits) if digits > 0 else int(round(v))

    def _delta_or_none(cur_v: Optional[float], prev_v: Optional[float], digits: int = 1) -> Optional[float]:
        if cur_v is None or prev_v is None:
            return None
        d = cur_v - prev_v
        return round(d, digits) if digits > 0 else int(round(d))

    cur7_w = [float(r["weight_kg"]) for r in recent_r if cur7_start <= str(r.get("date_str") or "")[:10] <= today_iso]
    prev7_w = [float(r["weight_kg"]) for r in recent_r if prev7_start <= str(r.get("date_str") or "")[:10] <= prev7_end]
    if not cur7_w and weight_kg is not None:
        cur7_w = [float(weight_kg)]

    all_nut_days = [d for d in mnd_days if isinstance(d, dict) and (analytics_service._finite_float(d.get("calories")) or 0) > 0]
    if not all_nut_days and nutrition_rows:
        all_nut_days = [
            {
                "date": n.get("date_str"),
                "calories": n.get("calories"),
                "protein_g": n.get("protein_g"),
                "sugar_g": n.get("sugar_g"),
            }
            for n in nutrition_rows
            if (analytics_service._finite_float(n.get("calories")) or 0) > 0
        ]
    cur7_nut = [d for d in all_nut_days if cur7_start <= str(d.get("date") or "")[:10] <= today_iso]
    prev7_nut = [d for d in all_nut_days if prev7_start <= str(d.get("date") or "")[:10] <= prev7_end]

    cur7_p = [float(d.get("protein_g") or d.get("protein") or 0) for d in cur7_nut]
    prev7_p = [float(d.get("protein_g") or d.get("protein") or 0) for d in prev7_nut]
    cur7_sug = [float(d.get("sugar_g") if d.get("sugar_g") is not None else d.get("sugar")) for d in cur7_nut if (d.get("sugar_g") is not None or d.get("sugar") is not None)]
    prev7_sug = [float(d.get("sugar_g") if d.get("sugar_g") is not None else d.get("sugar")) for d in prev7_nut if (d.get("sugar_g") is not None or d.get("sugar") is not None)]

    cur7_str_days = set()
    prev7_str_days = set()
    for a in recent_acts:
        if not isinstance(a, dict):
            continue
        dt_a = parse_uk_ts(a.get("rawDate") or a.get("date"))
        if dt_a is None:
            continue
        d_a = dt_a.date().isoformat()
        txt_a = f"{a.get('name') or ''} {a.get('sub_title') or ''} {a.get('subTitle') or ''} {a.get('matched_exercises_summary') or ''}".lower()
        if ("strength" in txt_a or "barbell" in txt_a or "kettlebell" in txt_a or re.search(r"\bkb\b", txt_a) is not None) and "combat" not in txt_a:
            if cur7_start <= d_a <= today_iso:
                cur7_str_days.add(d_a)
            elif prev7_start <= d_a <= prev7_end:
                prev7_str_days.add(d_a)
    for sess in sessions:
        if not isinstance(sess, dict):
            continue
        d_s = str(sess.get("date") or "")[:10]
        if cur7_start <= d_s <= today_iso:
            cur7_str_days.add(d_s)
        elif prev7_start <= d_s <= prev7_end:
            prev7_str_days.add(d_s)

    cur7_bio = [b for b in bio_rows if cur7_start <= str(b.get("date_str") or "")[:10] <= today_iso]
    prev7_bio = [b for b in bio_rows if prev7_start <= str(b.get("date_str") or "")[:10] <= prev7_end]
    cur7_slp = [float(b["sleep_score"]) for b in cur7_bio if analytics_service._finite_float(b.get("sleep_score")) is not None]
    prev7_slp = [float(b["sleep_score"]) for b in prev7_bio if analytics_service._finite_float(b.get("sleep_score")) is not None]
    if not cur7_slp and analytics_service._finite_float(garmin.get("sleep_score")) is not None:
        cur7_slp = [float(garmin["sleep_score"])]
    cur7_bb = [
        float(b.get("body_battery_peak") if analytics_service._finite_float(b.get("body_battery_peak")) is not None else b.get("body_battery"))
        for b in cur7_bio
        if analytics_service._finite_float(b.get("body_battery_peak") if b.get("body_battery_peak") is not None else b.get("body_battery")) is not None
    ]
    prev7_bb = [
        float(b.get("body_battery_peak") if analytics_service._finite_float(b.get("body_battery_peak")) is not None else b.get("body_battery"))
        for b in prev7_bio
        if analytics_service._finite_float(b.get("body_battery_peak") if b.get("body_battery_peak") is not None else b.get("body_battery")) is not None
    ]
    if not cur7_bb and live_morning_bb is not None:
        cur7_bb = [float(live_morning_bb)]

    w_cur = _avg_or_none(cur7_w, 2)
    w_prev = _avg_or_none(prev7_w, 2)
    p_cur = _avg_or_none(cur7_p, 0)
    p_prev = _avg_or_none(prev7_p, 0)
    sug_cur = _avg_or_none(cur7_sug, 0)
    sug_prev = _avg_or_none(prev7_sug, 0)
    slp_cur = _avg_or_none(cur7_slp, 0)
    slp_prev = _avg_or_none(prev7_slp, 0)
    bb_cur = _avg_or_none(cur7_bb, 0)
    bb_prev = _avg_or_none(prev7_bb, 0)
    str_cur = len(cur7_str_days)
    str_prev = len(prev7_str_days)

    week_over_week = {
        "weight_kg": {"current": w_cur, "previous": w_prev, "delta": _delta_or_none(w_cur, w_prev, 2)},
        "protein_g": {"current": p_cur, "previous": p_prev, "delta": _delta_or_none(p_cur, p_prev, 0)},
        "sugar_g": {"current": sug_cur, "previous": sug_prev, "delta": _delta_or_none(sug_cur, sug_prev, 0)},
        "strength_days": {"current": str_cur, "previous": str_prev, "delta": str_cur - str_prev},
        "sleep_score": {"current": slp_cur, "previous": slp_prev, "delta": _delta_or_none(slp_cur, slp_prev, 0)},
        "morning_bb": {"current": bb_cur, "previous": bb_prev, "delta": _delta_or_none(bb_cur, bb_prev, 0)},
    }

    return {
        "window_days": win,
        "generated_date": today_d.isoformat(),
        "week_over_week": week_over_week,
        "body": {
            "weight_kg": round(weight_kg, 2) if weight_kg is not None else None,
            "body_fat_pct": round(bf_pct, 1) if bf_pct is not None else None,
            "bf_estimated": bool(
                renpho.get("bf_estimated")
                or str(renpho.get("weight_source") or renpho.get("source") or "") == "live_mynetdiary_weight"
            ),
            "lean_mass_kg": round(lean_mass_kg, 2) if lean_mass_kg is not None else None,
            "target_weight_kg": round(target_weight_kg, 2) if target_weight_kg is not None else None,
            "fat_to_lose_kg": round(fat_to_lose_kg, 2) if fat_to_lose_kg is not None else None,
            "weight_delta_kg": weight_delta_kg,
            "weight_7d_delta_kg": weight_delta_kg,
            "lean_mass_delta_kg": lean_mass_delta_kg,
            "scale_context": scale_context,
        },
        "training": {
            "window_days": win,
            "workouts": len(acts_win),
            "workouts_7d": len(acts_win),
            "strength_days": len(strength_dates),
            "strength_days_7d": len(strength_dates),
            "conditioning_hiit_sessions": conditioning_hiit_sessions,
            "walk_recovery_sessions": walk_recovery_sessions,
            "total_duration_min": total_duration_min,
            "active_kcal_total": active_kcal_total,
            "active_kcal_7d": active_kcal_total,
            "avg_active_kcal_per_day": avg_active_kcal_per_day,
            "avg_workout_hr": round(sum(hr_samples) / len(hr_samples)) if hr_samples else None,
            "peak_hr_max": round(max(max_hr_samples)) if max_hr_samples else None,
            "avg_aerobic_te": round(sum(aero_te_samples) / len(aero_te_samples), 1) if aero_te_samples else None,
            "avg_anaerobic_te": round(sum(anaero_te_samples) / len(anaero_te_samples), 1) if anaero_te_samples else None,
            "high_intensity_sessions": high_intensity_sessions,
            "high_intensity_days": len(high_intensity_dates),
            "acwr": acwr_val,
            "acwr_status": acwr_status,
            "skipped_sore_exercises": skipped_sore_exercises[:4],
            "progressed_lifts": progressed_lifts[:6],
            "holding_or_deload": holding_lifts[:4],
        },
        "recovery": {
            "avg_sleep_score": round(sum(sleep_vals) / len(sleep_vals)) if sleep_vals else None,
            "recent_3d_sleep_avg": recent_3d_sleep_avg,
            "avg_body_battery": round(sum(bb_vals) / len(bb_vals)) if bb_vals else None,
            "recent_3d_bb_avg": recent_3d_bb_avg,
            "avg_morning_body_battery": avg_morning_bb,
            "recent_3d_morning_bb_avg": recent_3d_morning_bb_avg,
            "avg_readiness": round(sum(tr_vals) / len(tr_vals)) if tr_vals else None,
            "avg_rhr": round(sum(rhr_vals) / len(rhr_vals)) if rhr_vals else None,
            "recent_3d_rhr_avg": recent_3d_rhr_avg,
            "avg_steps": round(sum(step_vals) / len(step_vals)) if step_vals else None,
            "avg_steps_7d": round(sum(step_vals) / len(step_vals)) if step_vals else None,
            "autonomic_alert_level": autonomic_alert_level,
            "illness_active": illness_active,
        },
        "nutrition": {
            "days_logged": n_logged,
            "days_logged_7d": n_logged,
            "avg_calories": avg_cals,
            "avg_calories_7d": avg_cals,
            "avg_protein": avg_prot,
            "avg_protein_7d": avg_prot,
            "avg_carbs": avg_carbs,
            "avg_fat": avg_fat,
            "avg_fiber": avg_fiber,
            "avg_fiber_7d": avg_fiber,
            "avg_sugar": avg_sugar,
            "avg_sugar_7d": avg_sugar,
            "avg_sat_fat": avg_sat_fat,
            "base_calorie_target": base_cal_target,
            "avg_exercise_adjusted_target_kcal": avg_adj_target_kcal,
            "avg_vs_adjusted_target_kcal": avg_vs_adj_target_kcal,
            "estimated_tdee": est_tdee,
            "daily_deficit_kcal": daily_balance,
            "days_with_items": days_with_items,
            "whole_food_pct": whole_food_pct,
            "flax_nut_days": flax_nut_days,
            "oily_fish_days": oily_fish_days,
            "veg_days": veg_days,
            "berry_fruit_days": berry_fruit_days,
            "egg_days": egg_days,
            "bars_count": bars_count,
            "whey_count": whey_count,
            "top_foods": top_foods,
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
    win = _normalize_window_days(ctx.get("window_days", 7))
    win_tag = f"{win}D"
    target_strength_days = 6 if win == 14 else 3
    body = ctx.get("body") or {}
    tr = ctx.get("training") or {}
    rec = ctx.get("recovery") or {}
    nut = ctx.get("nutrition") or {}
    inj = ctx.get("injuries") or {}

    w_kg = body.get("weight_kg")
    bf_pct = body.get("body_fat_pct")
    ftl = body.get("fat_to_lose_kg")
    w_delta = body.get("weight_delta_kg")
    lbm = body.get("lean_mass_kg")

    # Determine holistic status level (green / amber / red)
    acwr_val = analytics_service._finite_float(tr.get("acwr"))
    acwr_status = str(tr.get("acwr_status") or "")
    sleep_avg = rec.get("avg_sleep_score")
    morning_bb_3d = rec.get("recent_3d_morning_bb_avg")
    morning_bb_avg = rec.get("avg_morning_body_battery")
    bb_3d = rec.get("recent_3d_bb_avg")
    bb_avg = rec.get("avg_body_battery")
    rhr_avg = rec.get("avg_rhr")
    rhr_3d = rec.get("recent_3d_rhr_avg")
    sore_skips = tr.get("skipped_sore_exercises") or []
    illness_active = bool(rec.get("illness_active"))
    alert_lvl = int(rec.get("autonomic_alert_level") or 0)
    cal_diff = nut.get("avg_vs_adjusted_target_kcal")
    hiit_bouts = int(tr.get("high_intensity_sessions") or 0)
    hiit_days = int(tr.get("high_intensity_days") if tr.get("high_intensity_days") is not None else hiit_bouts)
    hiit_cap = 5 if win == 7 else 9

    needs_back_off = bool(
        illness_active
        or alert_lvl >= 2
        or acwr_status in ("deload_recommended", "overreaching", "high")
        or (acwr_val is not None and acwr_val >= 1.35)
        or (acwr_val is not None and acwr_val >= 1.30 and (alert_lvl >= 1 or hiit_days >= hiit_cap))
    )
    caution_flags: List[str] = []
    if acwr_val is not None and acwr_val >= 1.30:
        caution_flags.append(f"ACWR {acwr_val}")
    if hiit_days >= hiit_cap:
        caution_flags.append(f"{hiit_days} high-intensity days in {win}d")
    if alert_lvl >= 1:
        caution_flags.append("HRV Watch active")
    if sore_skips:
        caution_flags.append(f"sore skip ({sore_skips[0]})")
    if sleep_avg is not None and sleep_avg < 72:
        caution_flags.append(f"sleep {sleep_avg}/100")
    if morning_bb_3d is not None and morning_bb_3d < 65:
        caution_flags.append(f"3d morning Battery peak {morning_bb_3d}%")
    if rhr_avg is not None and rhr_3d is not None and (rhr_3d - rhr_avg) >= 3:
        caution_flags.append(f"RHR elevated ({rhr_3d} vs {rhr_avg} bpm)")
    if cal_diff is not None and cal_diff > 220:
        caution_flags.append(f"+{cal_diff} kcal/d over adjusted target")

    if needs_back_off:
        status_level = "red"
        status_label = "Back Off 48h"
        status_summary = f"{win_tag} strain & recovery markers signal autonomic/load debt — swap HIIT for Zone 2 walks and light mobility for 48h."
    elif caution_flags or (acwr_val is not None and acwr_val >= 1.2):
        status_level = "amber"
        status_label = "Solid Output • Trim Load"
        status_summary = f"{win_tag} momentum is productive, with {', '.join(caution_flags[:2]) or 'elevated training strain'} worth smoothing out."
    else:
        status_level = "green"
        status_label = "On Track"
        status_summary = f"Balanced {win_tag} trajectory across food quality, {tr.get('strength_days', 0)}/{target_strength_days} strength frequency, and sleep recovery."

    if w_kg is not None and ftl is not None:
        bf_str = f"{bf_pct}% est. BF" if (bf_pct is not None and body.get("bf_estimated")) else f"{bf_pct if bf_pct is not None else '--'}% BF"
        headline = f"{w_kg}kg ({bf_str}) — {ftl}kg fat left to 15.0% target"
    elif tr.get("strength_days", 0) > 0:
        headline = f"{win_tag} Review: {tr.get('strength_days')} strength days & {tr.get('workouts')} sessions logged"
    else:
        headline = f"{win_tag} Hybrid Athlete Assessment Ready"

    # Build crisp KEEP / ADD / DIAL BACK actions
    whole_pct = nut.get("whole_food_pct")
    avg_prot = nut.get("avg_protein")
    top_foods = nut.get("top_foods") or []
    fish_days = int(nut.get("oily_fish_days") or 0)
    veg_days = int(nut.get("veg_days") or 0)
    flax_days = int(nut.get("flax_nut_days") or 0)
    berry_days = int(nut.get("berry_fruit_days") or 0)
    days_items = int(nut.get("days_with_items") or nut.get("days_logged") or 0)

    if whole_pct is not None and whole_pct >= 80 and avg_prot is not None and avg_prot >= 180:
        staples_note = f" ({', '.join(top_foods[:2])})" if top_foods else ""
        keep_txt = f"{whole_pct}% whole foods and {avg_prot}g/d protein{staples_note} are anchoring lean mass cleanly."
    elif tr.get("strength_days", 0) >= target_strength_days:
        keep_txt = f"Hitting {tr.get('strength_days')}/{target_strength_days} strength days over {win}d keeps muscle retention strong."
    elif avg_prot is not None:
        keep_txt = f"Daily protein averaging {avg_prot}g/d preserves recovery while running a lean-out deficit."
    else:
        keep_txt = "Consistent Garmin + MyNetDiary tracking gives clear visibility across food and recovery."

    str_days = int(tr.get("strength_days") or 0)
    if days_items >= 4 and fish_days <= (1 if win == 7 else 2):
        add_txt = f"Oily fish logged only {fish_days}/{days_items}d — add 1–2 salmon/mackerel meals this week for omega-3s & joint recovery."
    elif days_items >= 4 and veg_days < max(3, int(round(days_items * 0.65))):
        add_txt = f"Veg appeared on {veg_days}/{days_items}d — add a daily veg/salad serving to lift micronutrients and satiety."
    elif str_days < target_strength_days:
        add_txt = f"Strength sits at {str_days}/{target_strength_days} days over {win}d — slot in a 35m Barbell or Heavy KB session when BB >= 65%."
    elif days_items >= 4 and (flax_days < max(3, int(round(days_items * 0.6))) or berry_days < max(3, int(round(days_items * 0.5)))):
        add_txt = f"Boost daily flax/nuts ({flax_days}/{days_items}d) or berries ({berry_days}/{days_items}d) for steady healthy fats & recovery."
    else:
        add_txt = "Keep protein at 200g+ and hit 10k–12k daily steps on non-lifting days to accelerate recomposition."

    avg_hr = tr.get("avg_workout_hr")
    avg_sugar = nut.get("avg_sugar")
    if needs_back_off:
        dial_back_txt = "Pause high-intensity intervals and heavy barbell grinders for 48h — stick to Zone 2 walks + mobility until Body Battery & HRV rebound."
    elif sore_skips:
        dial_back_txt = f"Respect {sore_skips[0]} soreness — keep movements joint-friendly and avoid stacking back-to-back lower/back stress."
    elif acwr_val is not None and acwr_val >= 1.25:
        dial_back_txt = f"Workload ratio ACWR is {acwr_val} with {hiit_days} high-intensity days — swap one hard finisher for Zone 2 walking."
    elif cal_diff is not None and cal_diff > 180:
        dial_back_txt = f"Intake averaged {nut.get('avg_calories')} kcal/d (+{cal_diff} above {win_tag} exercise-adjusted target) — trim ~200 kcal/d from snacks on rest days."
    elif avg_sugar is not None and float(avg_sugar) > 65.0:
        dial_back_txt = f"Sugar averaged {avg_sugar}g/d — trim evening sweets toward <= 55g/d via Greek yogurt/whey close-outs."
    elif avg_hr is not None and avg_hr >= 142 and bb_3d is not None and bb_3d < 65:
        dial_back_txt = f"Avg workout HR ran high ({avg_hr} bpm) alongside {bb_3d}% 3d Battery — cap conditioning below 130 bpm for 48h."
    else:
        dial_back_txt = "No red-flag fatigue — just respect 48h muscle recovery between heavy compound barbell days."

    # Build 4-pillar evidence summaries
    food_parts: List[str] = []
    if nut.get("avg_calories") is not None:
        adj_note = (
            f" vs {nut['avg_exercise_adjusted_target_kcal']} kcal exercise-adjusted target ({'+' if (cal_diff or 0) > 0 else ''}{cal_diff} kcal/d)"
            if nut.get("avg_exercise_adjusted_target_kcal") is not None and cal_diff is not None
            else ""
        )
        food_parts.append(
            f"{n_log_str(nut)} avg {nut['avg_calories']} kcal/d{adj_note}; "
            f"{nut.get('avg_protein', '--')}g P • {nut.get('avg_carbs', '--')}g C • {nut.get('avg_fat', '--')}g F • {nut.get('avg_fiber', '--')}g Fib"
        )
        if whole_pct is not None:
            food_parts.append(
                f"{whole_pct}% whole food (Veg {veg_days}/{days_items}d, Berries {berry_days}/{days_items}d, Flax/Nuts {flax_days}/{days_items}d, Fish {fish_days}/{days_items}d)."
            )
        if top_foods:
            food_parts.append(f"Staples: {', '.join(top_foods[:4])}.")
    else:
        food_parts.append("Log or sync MyNetDiary days to score calories, macros, and food staples.")
    pillar_food = " ".join(food_parts)

    hr_note = f", avg HR {avg_hr} bpm (peak {tr.get('peak_hr_max') or '--'} bpm)" if avg_hr is not None else ""
    te_note = f", avg Aerobic TE {tr['avg_aerobic_te']}" if tr.get("avg_aerobic_te") is not None else ""
    acwr_note = f", ACWR {acwr_val} ({acwr_status})" if acwr_val is not None else ""
    sore_note = f" Sore-skipped: {', '.join(sore_skips)}." if sore_skips else ""
    pillar_training = (
        f"{str_days}/{target_strength_days} strength days across {tr.get('workouts', 0)} sessions "
        f"({conditioning_label(tr)}, {tr.get('total_duration_min', 0)}m, {tr.get('active_kcal_total', 0)} kcal{hr_note}{te_note}{acwr_note}).{sore_note}"
    )

    bb_recovery_phrase = (
        f"Morning Battery peak avg {morning_bb_avg}% (3d {morning_bb_3d if morning_bb_3d is not None else morning_bb_avg}%)"
        if morning_bb_avg is not None
        else f"End-of-day Battery avg {bb_avg if bb_avg is not None else '--'}% (3d {bb_3d if bb_3d is not None else '--'}%)"
    )
    pillar_recovery = (
        f"Sleep avg {sleep_avg if sleep_avg is not None else '--'}/100 (3d {rec.get('recent_3d_sleep_avg', '--')}), "
        f"{bb_recovery_phrase}, "
        f"Readiness avg {rec.get('avg_readiness', '--')}, RHR {rhr_avg if rhr_avg is not None else '--'} bpm, "
        f"{rec.get('avg_steps', '--')} avg steps/d."
    )

    scale_context = body.get("scale_context") if isinstance(body.get("scale_context"), dict) else {
        "is_spike": False,
        "latest_weight_kg": w_kg,
        "overnight_delta_kg": None,
        "vs_7d_avg_kg": None,
        "drivers": [],
        "culprit_foods": [],
        "explanation": "",
    }

    if w_kg is not None:
        delta_txt = f" ({'+' if w_delta > 0 else ''}{w_delta}kg over {win}d)" if w_delta is not None else ""
        lbm_txt = f", {lbm}kg lean mass" if lbm is not None else ""
        tgt_txt = f" -> {body.get('target_weight_kg')}kg target ({ftl}kg fat left to 15.0%)" if ftl is not None else ""
        spike_suffix = f" {scale_context['explanation']}" if (scale_context.get("is_spike") and scale_context.get("explanation")) else ""
        pillar_trajectory = f"Scale {w_kg}kg{delta_txt}, {bf_pct if bf_pct is not None else '--'}% BF{lbm_txt}{tgt_txt}.{spike_suffix}"
    else:
        pillar_trajectory = "Sync Renpho scale to track body weight, BF%, and lean mass trajectory."

    # Legacy-compatible highlights & next_week_focus
    highlights: List[str] = [
        f"Composition: {pillar_trajectory}",
        f"Training & HR: {pillar_training}",
        f"Food & Macros: {pillar_food[:235]}",
        f"Sleep & Recovery: {pillar_recovery}",
    ]
    if tr.get("progressed_lifts"):
        highlights.append(f"Strength momentum: Progressed on {', '.join(tr['progressed_lifts'][:3])}.")
    elif inj.get("active_joints"):
        highlights.append(f"Guardrail status: Protecting {', '.join(inj['active_joints'])} with joint-safe substitutions.")

    next_week_focus = [
        f"Add: {add_txt}"[:235],
        f"Manage: {dial_back_txt}"[:235],
    ]

    return {
        "engine": "deterministic",
        "window_days": win,
        "generated_at": ts,
        "headline": strip_markup(headline)[:180],
        "status": {
            "level": status_level,
            "label": strip_markup(status_label)[:80],
            "summary": strip_markup(status_summary)[:240],
        },
        "actions": {
            "keep": strip_markup(keep_txt)[:240],
            "add": strip_markup(add_txt)[:240],
            "dial_back": strip_markup(dial_back_txt)[:240],
        },
        "pillars": {
            "food": strip_markup(pillar_food)[:360],
            "training": strip_markup(pillar_training)[:360],
            "recovery": strip_markup(pillar_recovery)[:360],
            "trajectory": strip_markup(pillar_trajectory)[:360],
        },
        "scale_context": scale_context,
        "week_over_week": ctx.get("week_over_week"),
        "highlights": [strip_markup(h)[:240] for h in highlights[:5]],
        "next_week_focus": [strip_markup(f)[:240] for f in next_week_focus[:2]],
        "metrics_snapshot": ctx,
    }


def n_log_str(nut: Dict[str, Any]) -> str:
    d_n = int(nut.get("days_logged") or 0)
    return f"{d_n}d" if d_n > 0 else "Logged"


def conditioning_label(tr: Dict[str, Any]) -> str:
    hiit_c = int(tr.get("conditioning_hiit_sessions") or 0)
    walk_c = int(tr.get("walk_recovery_sessions") or 0)
    return f"{hiit_c} cardio/HIIT, {walk_c} walks"


def generate_weekly_coach_review(
    state: Dict[str, Any],
    db_module: Any = db,
    window_days: int = 7,
) -> Dict[str, Any]:
    win = _normalize_window_days(window_days)
    ctx = build_weekly_coach_context(state, db_module=db_module, window_days=win)
    ts = uk_now().isoformat()
    det = generate_deterministic_weekly_review(ctx, generated_at=ts)

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    model_id = os.environ.get("GEMINI_DIAGNOSTICS_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"

    review: Optional[Dict[str, Any]] = None
    if api_key and diagnostics_ai._claim_global_gemini_slot():
        system_prompt = (
            f"You are PULSE Overall Performance Coach evaluating a {win}-day window for a 45yo hybrid strength athlete cutting toward 15.0% body fat while protecting lean mass.\n"
            "RULES:\n"
            "1. Cite ONLY exact numbers and food names present in <coach_context_json>. Never invent metrics.\n"
            "2. Return PLAIN TEXT ONLY in every string (no HTML, no markdown asterisks).\n"
            "3. Synthesize all 4 pillars: (a) Food, calories vs exercise-adjusted target, macros & food quality/staples, "
            "(b) Training volume, HR intensity, ACWR & soreness skips, (c) Sleep, Body Battery & RHR recovery, "
            "(d) Scale weight & lean mass trajectory.\n"
            "4. Fill status_level ('green', 'amber', or 'red'), status_label (2-4 words), status_summary (1 crisp sentence), "
            "keep (1 specific habit to continue), add (1 concrete addition/tweak), dial_back (1 explicit warning or 'No back-off needed'), "
            "and 4 short 1-2 line pillar summaries (pillar_food, pillar_training, pillar_recovery, pillar_trajectory), "
            "plus headline, highlights (3-5 items), and next_week_focus (2 items).\n"
            "5. If body.scale_context.is_spike is true, populate scale_note calmly explaining the overnight scale jump using the exact prior-day food, carb, sodium, fiber, or training drivers in body.scale_context — never mistake a 24h water/glycogen spike for fat gain."
        )
        user_payload = "<coach_context_json>\n" + json.dumps(ctx, allow_nan=False) + "\n</coach_context_json>"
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
                    lvl = (strip_markup(validated.status_level or "").lower() or det["status"]["level"])
                    if lvl not in ("green", "amber", "red"):
                        lvl = det["status"]["level"]
                    gem_scale_ctx = dict(det.get("scale_context") or {})
                    if gem_scale_ctx.get("is_spike") and strip_markup(validated.scale_note or ""):
                        gem_scale_ctx["explanation"] = strip_markup(validated.scale_note or "")[:320]
                    review = {
                        "engine": "gemini",
                        "window_days": win,
                        "generated_at": ts,
                        "headline": strip_markup(validated.headline)[:180],
                        "status": {
                            "level": lvl,
                            "label": (strip_markup(validated.status_label or "") or det["status"]["label"])[:80],
                            "summary": (strip_markup(validated.status_summary or "") or det["status"]["summary"])[:240],
                        },
                        "actions": {
                            "keep": (strip_markup(validated.keep or "") or det["actions"]["keep"])[:240],
                            "add": (strip_markup(validated.add or "") or det["actions"]["add"])[:240],
                            "dial_back": (strip_markup(validated.dial_back or "") or det["actions"]["dial_back"])[:240],
                        },
                        "pillars": {
                            "food": (strip_markup(validated.pillar_food or "") or det["pillars"]["food"])[:360],
                            "training": (strip_markup(validated.pillar_training or "") or det["pillars"]["training"])[:360],
                            "recovery": (strip_markup(validated.pillar_recovery or "") or det["pillars"]["recovery"])[:360],
                            "trajectory": (strip_markup(validated.pillar_trajectory or "") or det["pillars"]["trajectory"])[:360],
                        },
                        "scale_context": gem_scale_ctx,
                        "week_over_week": ctx.get("week_over_week"),
                        "highlights": [strip_markup(x)[:240] for x in validated.highlights[:5] if strip_markup(x)],
                        "next_week_focus": [strip_markup(x)[:240] for x in validated.next_week_focus[:2] if strip_markup(x)],
                        "metrics_snapshot": ctx,
                    }
        except (requests.RequestException, ValueError, ValidationError, Exception) as exc:
            logger.warning(f"[CoachReview] Falling back to deterministic weekly review: {exc}")

    if review is None or not review.get("highlights"):
        review = det

    if db_module is not None:
        try:
            db_module.set_kv(_coach_kv_key(win), json.dumps(review, allow_nan=False))
        except Exception as exc:
            logger.warning(f"[CoachReview] Could not persist weekly coach review: {exc}")
    return review


def is_cached_review_stale_for_state(
    review: Optional[Dict[str, Any]],
    state: Optional[Dict[str, Any]],
) -> bool:
    """Return True if a cached coach review no longer matches today's date or live
    scale biometrics (weight, body fat %, or estimated-vs-direct BIA status)."""
    if not isinstance(review, dict) or not isinstance(state, dict):
        return False
    snap = review.get("metrics_snapshot")
    if not isinstance(snap, dict):
        return False
    gen_date = str(snap.get("generated_date") or "").strip()[:10]
    if gen_date and gen_date != uk_now().date().isoformat():
        return True

    snap_body = snap.get("body")
    if not isinstance(snap_body, dict):
        return False

    renpho = state.get("renpho") if isinstance(state.get("renpho"), dict) else {}
    athlete = state.get("athlete") if isinstance(state.get("athlete"), dict) else {}
    live_w = analytics_service._finite_float(renpho.get("weight_kg") or athlete.get("weight_kg"))
    live_bf = analytics_service._finite_float(renpho.get("body_fat_pct") or athlete.get("body_fat_pct"))
    live_est = bool(
        renpho.get("bf_estimated")
        or str(renpho.get("weight_source") or renpho.get("source") or "") == "live_mynetdiary_weight"
    )

    snap_w = analytics_service._finite_float(snap_body.get("weight_kg"))
    snap_bf = analytics_service._finite_float(snap_body.get("body_fat_pct"))
    snap_est = snap_body.get("bf_estimated")

    if live_w is not None and (snap_w is None or abs(round(live_w, 2) - round(snap_w, 2)) >= 0.01):
        return True
    if live_bf is not None and (snap_bf is None or abs(round(live_bf, 1) - round(snap_bf, 1)) >= 0.05):
        return True
    if snap_est is not None and bool(snap_est) != live_est:
        return True
    return False


def get_cached_weekly_coach_review(
    db_module: Any = db,
    window_days: int = 7,
) -> Optional[Dict[str, Any]]:
    if db_module is None:
        return None
    win = _normalize_window_days(window_days)
    try:
        raw = db_module.get_kv(_coach_kv_key(win))
        if not raw:
            return None
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and parsed.get("headline") and isinstance(parsed.get("highlights"), list):
            parsed.setdefault("window_days", win)
            return parsed
    except Exception:
        return None
    return None
