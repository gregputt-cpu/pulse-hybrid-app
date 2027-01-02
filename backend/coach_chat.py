"""In-App PULSE Performance Coach Chat (Phase 1 Live Multimodal Chat + Phase 2 Whitelisted Actions)."""

from __future__ import annotations

import base64
import copy
import json
import logging
import math
import os
import re
import threading
import time
import uuid
from collections import deque
from contextlib import closing
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

import requests
from pydantic import BaseModel, ConfigDict, Field, field_validator

import analytics_service
import autonomic_service
import db
import resilience_constants
import resilience_service
import set_matcher
import state_store
from diagnostics_safety import strip_markup
from time_utils import uk_now, uk_today_str

logger = logging.getLogger("pulse-coach-chat")

_GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
_DEFAULT_MODEL_ID = "gemini-3.5-flash-lite"
_FALLBACK_MODEL_CHAIN = (
    "gemini-3.5-flash-lite",
    "gemini-3-flash-preview",
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
)
_RETRYABLE_HTTP_STATUSES = frozenset({404, 408, 429, 500, 502, 503, 504})
_NON_RETRYABLE_HTTP_STATUSES = frozenset({400, 401, 403})
_PER_MODEL_READ_TIMEOUT_SEC = 14.0
_TOTAL_FAILOVER_BUDGET_SEC = 40.0
_MAX_IMAGE_BYTES = 4 * 1024 * 1024  # 4 MB decoded
ALLOWED_IMAGE_MIMES = frozenset({"image/jpeg", "image/png", "image/webp"})
ALLOWED_ACTION_TYPES = (
    "set_injuries",
    "set_diet_strategy",
    "set_holiday_mode",
    "log_resilience_checkin",
    "annotate_activity",
    "replace_mnd_item",
    "override_prescription",
)
_VALID_JOINTS = ("lumbar", "shoulders", "knees", "elbows", "wrists", "ankles")
_VALID_DIET_STRATEGIES = ("balanced", "lowcarb", "carbcycle", "fasting", "custom")
_VALID_MEAL_CATEGORIES = ("breakfast", "lunch", "dinner", "snacks")
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

_GLOBAL_GEMINI_WINDOW_SEC = 3600
_GLOBAL_GEMINI_MAX_CALLS = 60
_GLOBAL_GEMINI_TIMESTAMPS: deque = deque()
_GLOBAL_GEMINI_LOCK = threading.Lock()

COACH_CHAT_RESPONSE_SCHEMA: Dict[str, Any] = {
    "type": "OBJECT",
    "required": ["reply", "proposed_actions"],
    "properties": {
        "reply": {"type": "STRING"},
        "proposed_actions": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "required": ["action_type", "title", "summary", "payload_json"],
                "properties": {
                    "action_type": {"type": "STRING", "enum": list(ALLOWED_ACTION_TYPES)},
                    "title": {"type": "STRING"},
                    "summary": {"type": "STRING"},
                    "payload_json": {"type": "STRING"},
                },
            },
        },
    },
}


class CoachChatError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class CoachChatSendPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    message: str = Field(..., min_length=1, max_length=3000)
    image_base64: Optional[str] = None
    image_mime: Optional[str] = None

    @field_validator("message", mode="before")
    @classmethod
    def _clean_msg(cls, v: Any) -> str:
        s = strip_markup(str(v or "")).strip()
        if not s:
            raise ValueError("message must be non-empty")
        return s[:3000]


class CoachChatApplyActionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message_id: str = Field(..., min_length=1, max_length=128)
    action_id: str = Field(..., min_length=1, max_length=128)


def get_model_id() -> str:
    return os.environ.get("GEMINI_COACH_MODEL", _DEFAULT_MODEL_ID).strip() or _DEFAULT_MODEL_ID


def get_model_chain() -> List[str]:
    primary = get_model_id()
    env_fallbacks = os.environ.get("GEMINI_COACH_FALLBACK_MODELS", "").strip()
    if env_fallbacks:
        candidates = [m.strip() for m in env_fallbacks.split(",") if m.strip()]
    else:
        candidates = list(_FALLBACK_MODEL_CHAIN)
    chain: List[str] = []
    for m in [primary] + candidates:
        if m and m not in chain:
            chain.append(m)
    return chain


def _build_generation_config(model_id: str) -> Dict[str, Any]:
    cfg: Dict[str, Any] = {
        "temperature": 0.35,
        "responseMimeType": "application/json",
        "responseSchema": COACH_CHAT_RESPONSE_SCHEMA,
    }
    if str(model_id or "").startswith("gemini-3"):
        cfg["thinkingConfig"] = {"thinkingLevel": "LOW"}
    return cfg


def is_ai_configured() -> bool:
    return bool(os.environ.get("GEMINI_API_KEY", "").strip())


def _claim_global_gemini_slot() -> bool:
    now_ts = time.time()
    with _GLOBAL_GEMINI_LOCK:
        while _GLOBAL_GEMINI_TIMESTAMPS and (now_ts - _GLOBAL_GEMINI_TIMESTAMPS[0]) > _GLOBAL_GEMINI_WINDOW_SEC:
            _GLOBAL_GEMINI_TIMESTAMPS.popleft()
        if len(_GLOBAL_GEMINI_TIMESTAMPS) >= _GLOBAL_GEMINI_MAX_CALLS:
            return False
        _GLOBAL_GEMINI_TIMESTAMPS.append(now_ts)
        return True


def validate_optional_image(image_base64: Optional[str], image_mime: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
    if not image_base64:
        return None, None
    raw_b64 = str(image_base64).strip()
    if not raw_b64:
        return None, None
    # Strip optional data URL prefix
    mime = str(image_mime or "").strip().lower()
    if raw_b64.startswith("data:") and ";base64," in raw_b64:
        header, raw_b64 = raw_b64.split(";base64,", 1)
        if not mime:
            mime = header[5:].strip().lower()
    if mime not in ALLOWED_IMAGE_MIMES:
        raise CoachChatError(f"Unsupported image_mime '{mime}'. Allowed: image/jpeg, image/png, image/webp", 422)
    try:
        decoded = base64.b64decode(raw_b64, validate=True)
    except Exception as exc:
        raise CoachChatError("image_base64 is not valid base64", 422) from exc
    if not decoded or len(decoded) > _MAX_IMAGE_BYTES:
        raise CoachChatError("Image exceeds maximum allowed size (4 MB)", 422)
    normalized_b64 = base64.b64encode(decoded).decode("ascii")
    return normalized_b64, mime


def _downsample_hr_samples(samples: Any, max_points: int = 20) -> List[int]:
    if not isinstance(samples, list) or not samples:
        return []
    nums: List[int] = []
    for v in samples:
        if isinstance(v, bool) or v is None:
            continue
        try:
            f = float(v)
            if math.isfinite(f) and f > 0:
                nums.append(int(round(f)))
        except (TypeError, ValueError):
            continue
    if not nums:
        return []
    if len(nums) <= max_points:
        return nums
    step = (len(nums) - 1) / float(max_points - 1)
    return [nums[int(round(i * step))] for i in range(max_points)]


def _safe_nonneg_int(val: Any, default: int = 0) -> Optional[int]:
    if val is None or isinstance(val, bool):
        return default if val is None else None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f) or f < 0:
        return None
    return int(round(f))


def _safe_float(val: Any, lo: float, hi: float) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f) or f < lo or f > hi:
        return None
    return round(f, 2)


def _valid_date_str(raw: Any) -> Optional[str]:
    s = str(raw or "").strip()[:10]
    if not _DATE_RE.match(s):
        return None
    try:
        datetime.strptime(s, "%Y-%m-%d")
        return s
    except ValueError:
        return None


# ==================== PHASE 2 ACTION VALIDATION ====================


def validate_coach_action_payload(action_type: str, raw_payload: Any) -> Optional[Dict[str, Any]]:
    """Strictly validate a whitelisted action payload. Returns cleaned dict or None if invalid."""
    if action_type not in ALLOWED_ACTION_TYPES or not isinstance(raw_payload, dict):
        return None

    if action_type == "set_injuries":
        cleaned: Dict[str, Any] = {}
        has_joint = False
        for j in _VALID_JOINTS:
            if j in raw_payload:
                if not isinstance(raw_payload[j], bool):
                    return None
                cleaned[j] = raw_payload[j]
                has_joint = True
        if "notes" in raw_payload and raw_payload["notes"] is not None:
            if not isinstance(raw_payload["notes"], str):
                return None
            cleaned["notes"] = strip_markup(raw_payload["notes"]).strip()[:500]
        if not has_joint and "notes" not in cleaned:
            return None
        return cleaned

    if action_type == "set_diet_strategy":
        strat = str(raw_payload.get("diet_strategy") or "").strip().lower()
        if strat not in _VALID_DIET_STRATEGIES:
            return None
        return {"diet_strategy": strat}

    if action_type == "set_holiday_mode":
        active = raw_payload.get("active")
        if not isinstance(active, bool):
            return None
        start_s = str(raw_payload.get("start_date") or "").strip()
        end_s = str(raw_payload.get("end_date") or "").strip()
        if start_s:
            v_start = _valid_date_str(start_s)
            if v_start is None:
                return None
            start_s = v_start
        if end_s:
            v_end = _valid_date_str(end_s)
            if v_end is None:
                return None
            end_s = v_end
        if start_s and end_s and end_s < start_s:
            return None
        label = strip_markup(str(raw_payload.get("label") or "")).strip()[:40]
        return {
            "active": active,
            "start_date": start_s,
            "end_date": end_s,
            "label": label or ("Holiday Break" if active else ""),
        }

    if action_type == "log_resilience_checkin":
        d_str = _valid_date_str(raw_payload.get("checkin_date") or raw_payload.get("date"))
        if d_str is None:
            return None
        cleaned = {"checkin_date": d_str}
        for key in resilience_constants.RESILIENCE_METRIC_KEYS:
            val = raw_payload.get(key)
            if isinstance(val, bool) or not isinstance(val, int) or val < 1 or val > 5:
                return None
            cleaned[key] = val
        raw_note = raw_payload.get("short_note")
        if raw_note is not None:
            if not isinstance(raw_note, str):
                return None
            note_clean = strip_markup(raw_note).strip()[:140]
            cleaned["short_note"] = note_clean if note_clean else None
        else:
            cleaned["short_note"] = None
        ep_flag = raw_payload.get("unlogged_episode_flag", False)
        if not isinstance(ep_flag, bool):
            return None
        cleaned["unlogged_episode_flag"] = ep_flag
        return cleaned

    if action_type == "annotate_activity":
        act_id = raw_payload.get("activity_id")
        if act_id is None or isinstance(act_id, bool):
            return None
        act_id_str = str(act_id).strip()
        if not act_id_str or len(act_id_str) > 80:
            return None
        user_text = strip_markup(str(raw_payload.get("user_text") or "")).strip()[:500]
        if not user_text:
            return None
        return {"activity_id": act_id_str, "user_text": user_text}

    if action_type == "replace_mnd_item":
        d_str = _valid_date_str(raw_payload.get("date")) or uk_today_str()
        cat = str(raw_payload.get("meal_category") or "lunch").strip().lower()
        if cat not in _VALID_MEAL_CATEGORIES:
            return None
        rm_raw = raw_payload.get("remove_item")
        add_raw = raw_payload.get("logged_item")
        rm_clean = None
        add_clean = None
        if isinstance(rm_raw, dict):
            rm_id = strip_markup(str(rm_raw.get("id") or "")).strip()[:80]
            rm_name = strip_markup(str(rm_raw.get("name") or "")).strip()[:200]
            if rm_id or rm_name:
                rm_cals = _safe_nonneg_int(rm_raw.get("cals"), 0)
                rm_p = _safe_nonneg_int(rm_raw.get("p"), 0)
                rm_c = _safe_nonneg_int(rm_raw.get("c"), 0)
                rm_f = _safe_nonneg_int(rm_raw.get("f"), 0)
                if None in (rm_cals, rm_p, rm_c, rm_f):
                    return None
                rm_clean = {
                    "id": rm_id,
                    "name": rm_name,
                    "cals": rm_cals,
                    "p": rm_p,
                    "c": rm_c,
                    "f": rm_f,
                }
        if isinstance(add_raw, dict):
            add_name = strip_markup(str(add_raw.get("name") or "")).strip()[:200]
            if add_name:
                add_cals = _safe_nonneg_int(add_raw.get("cals"), 0)
                add_p = _safe_nonneg_int(add_raw.get("p"), 0)
                add_c = _safe_nonneg_int(add_raw.get("c"), 0)
                add_f = _safe_nonneg_int(add_raw.get("f"), 0)
                if None in (add_cals, add_p, add_c, add_f):
                    return None
                add_clean = {
                    "name": add_name,
                    "cals": add_cals,
                    "p": add_p,
                    "c": add_c,
                    "f": add_f,
                }
        if rm_clean is None and add_clean is None:
            return None
        return {
            "date": d_str,
            "meal_category": cat,
            "remove_item": rm_clean,
            "logged_item": add_clean,
        }

    if action_type == "override_prescription":
        ex_id = strip_markup(str(raw_payload.get("exercise_id") or "")).strip()[:80]
        if not ex_id:
            return None
        w = _safe_float(raw_payload.get("weight"), 0.0, 500.0)
        reps_raw = raw_payload.get("reps")
        if w is None or isinstance(reps_raw, bool):
            return None
        try:
            r_int = int(round(float(reps_raw)))
        except (TypeError, ValueError):
            return None
        if r_int < 1 or r_int > 200:
            return None
        return {"exercise_id": ex_id, "weight": w, "reps": r_int}

    return None


def _sanitize_proposed_actions(raw_actions: Any) -> List[Dict[str, Any]]:
    if not isinstance(raw_actions, list):
        return []
    out: List[Dict[str, Any]] = []
    for item in raw_actions:
        if len(out) >= 4 or not isinstance(item, dict):
            continue
        atype = str(item.get("action_type") or "").strip()
        if atype not in ALLOWED_ACTION_TYPES:
            continue
        raw_payload = item.get("payload")
        if raw_payload is None and isinstance(item.get("payload_json"), str):
            try:
                raw_payload = json.loads(item["payload_json"])
            except Exception:
                continue
        validated = validate_coach_action_payload(atype, raw_payload)
        if validated is None:
            continue
        title = strip_markup(str(item.get("title") or atype.replace("_", " ").title())).strip()[:70]
        summary = strip_markup(str(item.get("summary") or "")).strip()[:180]
        out.append({
            "id": f"act_{uuid.uuid4().hex[:8]}",
            "action_type": atype,
            "title": title or atype,
            "summary": summary,
            "payload": validated,
        })
    return out


# ==================== LIVE CONTEXT SNAPSHOT ====================


def build_coach_context(state: Dict[str, Any], db_module: Any = db) -> Dict[str, Any]:
    """Build a compact (~12-16 KB) live athlete telemetry snapshot for the Coach Chat."""
    safe_state = state if isinstance(state, dict) else {}
    now_uk = uk_now()
    today_d = now_uk.date()
    today_iso = today_d.isoformat()
    garmin = safe_state.get("garmin") if isinstance(safe_state.get("garmin"), dict) else {}
    renpho = safe_state.get("renpho") if isinstance(safe_state.get("renpho"), dict) else {}
    athlete = safe_state.get("athlete") if isinstance(safe_state.get("athlete"), dict) else {}
    nutrition = safe_state.get("nutrition") if isinstance(safe_state.get("nutrition"), dict) else {}

    # Preferences (diet_strategy, holiday_mode)
    diet_strategy = "balanced"
    try:
        raw_prefs = db_module.get_kv("client_preferences_v1")
        if raw_prefs:
            parsed_p = json.loads(raw_prefs)
            fields = parsed_p.get("fields") if isinstance(parsed_p, dict) else {}
            ds_ent = fields.get("diet_strategy") if isinstance(fields, dict) else None
            if isinstance(ds_ent, dict) and ds_ent.get("value"):
                diet_strategy = str(ds_ent["value"])
    except Exception:
        pass

    # Autonomic status + last 5 episodes (trimmed, no bulky HR snapshots)
    auto_compact: Dict[str, Any] = {}
    try:
        auto_full = autonomic_service.build_autonomic_summary(safe_state)
        if isinstance(auto_full, dict):
            patterns = auto_full.get("patterns") if isinstance(auto_full.get("patterns"), dict) else {}
            eps_raw = auto_full.get("recent_episodes") or []
            auto_compact = {
                "system_state": auto_full.get("system_state"),
                "alert_level": auto_full.get("alert_level"),
                "level1": {
                    k: (auto_full.get("level1") or {}).get(k)
                    for k in ("active", "sleep_avg_stress", "sleep_rest_pct", "hrv_last_night", "hrv_7d_baseline")
                },
                "prodromal_risk": patterns.get("prodromal_risk"),
                "top_triggers": (patterns.get("top_triggers") or [])[:5],
                "recent_episodes": [
                    {
                        "date_str": ep.get("date_str"),
                        "severity": ep.get("severity"),
                        "triggers": ep.get("triggers") or [],
                        "symptoms": ep.get("symptoms") or [],
                        "notes": str(ep.get("notes") or "")[:120],
                    }
                    for ep in eps_raw[:5]
                    if isinstance(ep, dict)
                ],
            }
    except Exception as exc:
        logger.warning(f"[CoachChat] Autonomic context notice: {exc}")

    # Resilience check-ins (last 14d) + missing dates in last 7d + deload status
    res_checkins: List[Dict[str, Any]] = []
    missing_7d: List[str] = []
    deload_status: Dict[str, Any] = {}
    try:
        tz_info = ZoneInfo("Europe/London")
        from_iso = (today_d - timedelta(days=13)).isoformat()
        rows = resilience_service.list_checkins(from_iso, today_iso, tz_info=tz_info)
        res_checkins = [
            {
                "date": r.get("checkin_date"),
                "score": r.get("pressure_score"),
                "band": r.get("band_label"),
                "scores": [
                    r.get("broken_sleep"),
                    r.get("deep_fatigue"),
                    r.get("push_through_urge"),
                    r.get("mask_withdrawal"),
                    r.get("brain_fog_edge"),
                    r.get("inner_critic"),
                ],
                "note": str(r.get("short_note") or "")[:140] or None,
                "episode_flag": bool(r.get("unlogged_episode_flag")),
            }
            for r in rows
            if isinstance(r, dict)
        ]
        logged_dates = {str(r.get("date") or "")[:10] for r in res_checkins}
        for i in range(6, -1, -1):
            d_chk = (today_d - timedelta(days=i)).isoformat()
            if d_chk not in logged_dates:
                missing_7d.append(d_chk)
        deload_status = resilience_service.get_deload_status(today_iso, tz_info=tz_info)
    except Exception as exc:
        logger.warning(f"[CoachChat] Resilience context notice: {exc}")

    # Analytics (overreaching / mesocycle)
    overreaching: Dict[str, Any] = {}
    mesocycle: Dict[str, Any] = {}
    try:
        summary = analytics_service.build_analytics_summary(safe_state)
        if isinstance(summary, dict):
            overreaching = summary.get("overreaching") or {}
            mesocycle = summary.get("mesocycle") or {}
    except Exception as exc:
        logger.warning(f"[CoachChat] Analytics context notice: {exc}")

    # Garmin recent activities (today + recent 10, deduped by id)
    seen_act_ids = set()
    compact_acts: List[Dict[str, Any]] = []
    for a in list(garmin.get("today_activities") or []) + list(garmin.get("recent_activities") or []):
        if not isinstance(a, dict) or len(compact_acts) >= 10:
            continue
        aid = str(a.get("id") or f"{a.get('date')}|{a.get('name')}")
        if aid in seen_act_ids:
            continue
        seen_act_ids.add(aid)
        compact_acts.append({
            "id": a.get("id"),
            "date": a.get("date"),
            "name": a.get("name"),
            "type": a.get("activity_type_key"),
            "sub_title": str(a.get("sub_title") or "")[:240],
            "user_notes": str(a.get("user_notes") or "")[:240],
            "duration_min": a.get("duration_min"),
            "calories": a.get("calories"),
            "avg_hr": a.get("avg_hr"),
            "max_hr": a.get("max_hr"),
            "aerobic_te": round(float(a["aerobic_te"]), 1) if isinstance(a.get("aerobic_te"), (int, float)) else None,
            "anaerobic_te": round(float(a["anaerobic_te"]), 1) if isinstance(a.get("anaerobic_te"), (int, float)) else None,
            "total_sets": a.get("total_sets"),
            "total_reps": a.get("total_reps"),
            "hr_zones": a.get("hr_zones"),
            "hr_trace": _downsample_hr_samples(a.get("hr_samples"), max_points=20),
            "matched_exercises_summary": str(a.get("matched_exercises_summary") or "")[:260] or None,
        })

    # Recent 5 PULSE sessions
    compact_sessions: List[Dict[str, Any]] = []
    for s in (safe_state.get("session_history") or [])[:5]:
        if not isinstance(s, dict):
            continue
        drill = s.get("conditioningDrill") if isinstance(s.get("conditioningDrill"), dict) else None
        compact_sessions.append({
            "id": s.get("id"),
            "date": str(s.get("date") or "")[:19],
            "title": s.get("title"),
            "setsLogged": s.get("setsLogged"),
            "calories": s.get("calories"),
            "notes": str(s.get("notes") or "")[:200] or None,
            "drill": {
                "id": drill.get("id"),
                "name": drill.get("name"),
                "bellWeight": drill.get("bellWeight"),
                "roundsCompleted": drill.get("roundsCompleted"),
                "durationSec": drill.get("durationSec"),
            } if drill else None,
        })

    # MND meals today + 7d history
    mnd_meals_raw = safe_state.get("mnd_meals") if isinstance(safe_state.get("mnd_meals"), dict) else {}
    mnd_meals_compact: Dict[str, Any] = {}
    for cat in _VALID_MEAL_CATEGORIES:
        block = mnd_meals_raw.get(cat) if isinstance(mnd_meals_raw.get(cat), dict) else {}
        mnd_meals_compact[cat] = {
            "calories": block.get("calories", 0),
            "protein": block.get("protein", 0),
            "items": [
                {
                    "id": it.get("id"),
                    "name": str(it.get("name") or "")[:100],
                    "cals": it.get("cals", 0),
                    "p": it.get("p", 0),
                    "c": it.get("c", 0),
                    "f": it.get("f", 0),
                }
                for it in (block.get("items") or [])[:12]
                if isinstance(it, dict)
            ],
        }

    mnd_hist_days = ((safe_state.get("mnd_history") or {}).get("days") or [])[-7:]
    mnd_hist_compact = [
        {
            "date": d.get("date"),
            "calories": d.get("calories"),
            "protein": d.get("protein"),
            "carbs": d.get("carbs"),
            "fat": d.get("fat"),
        }
        for d in mnd_hist_days
        if isinstance(d, dict)
    ]

    # Strength prescriptions with custom names
    custom_names = set_matcher.extract_custom_exercise_names(safe_state)
    rx_compact: Dict[str, Any] = {}
    for ex_id, rx in list((safe_state.get("strength_prescriptions") or {}).items())[:24]:
        if not isinstance(rx, dict):
            continue
        rx_compact[str(ex_id)] = {
            "name": custom_names.get(str(ex_id)) or str(ex_id).replace("_", " ").title(),
            "weight": rx.get("weight"),
            "reps": rx.get("reps"),
            "e1rm": rx.get("e1rm"),
            "last_w": rx.get("last_logged_weight"),
            "last_r": rx.get("last_logged_reps"),
            "status": rx.get("status"),
        }

    return {
        "today_uk": today_iso,
        "now_uk": now_uk.strftime("%Y-%m-%d %H:%M"),
        "athlete": {
            k: athlete.get(k)
            for k in ("name", "age", "height_cm", "weight_kg", "body_fat_pct", "lean_mass_kg", "target_body_fat_pct", "target_weight_kg")
        },
        "vitals_today": {
            k: garmin.get(k)
            for k in ("sleep_score", "sleep_duration", "body_battery", "training_readiness", "readiness_level", "hrv_status", "hrv_last_night", "hrv_weekly_avg", "resting_hr", "steps", "active_calories")
        },
        "autonomic": auto_compact,
        "resilience": {
            "recent_14d": res_checkins,
            "missing_dates_last_7d": missing_7d,
            "deload_status": deload_status,
        },
        "load_and_injuries": {
            "overreaching": overreaching,
            "mesocycle": mesocycle,
            "injuries": safe_state.get("injuries") or {},
        },
        "workouts_recent": {
            "garmin_activities": compact_acts,
            "pulse_sessions": compact_sessions,
        },
        "nutrition": {
            "diet_strategy": diet_strategy,
            "targets": {
                k: nutrition.get(k)
                for k in ("base_calorie_target", "calorie_target", "calories_remaining", "protein_target_g", "protein_remaining", "carbs_target_g", "fat_target_g", "plateau_trim")
            },
            "holiday_mode": nutrition.get("holiday_mode"),
            "mnd_logged_today": safe_state.get("mnd_logged") or {},
            "mnd_meals_today": mnd_meals_compact,
            "mnd_history_7d": mnd_hist_compact,
            "renpho": {
                k: renpho.get(k)
                for k in ("weight_kg", "body_fat_pct", "lean_mass_kg", "weight_synced_at")
            },
        },
        "strength_prescriptions": rx_compact,
    }


# ==================== GEMINI SYNTHESIS & FALLBACK ====================


def _build_coach_system_prompt(context: Dict[str, Any]) -> str:
    return (
        "You are the PULSE Hybrid Athlete OS Performance Coach talking directly with the athlete.\n"
        "You have their real live telemetry in <athlete_live_context_json>. Ground every number, date, HR peak, HRR drop, macro total, and recommendation STRICTLY in that JSON.\n\n"
        "COACHING RULES:\n"
        "1. Be direct, practical, supportive, and concise (no fluff).\n"
        "2. For workout assessments: analyze duration, HR peaks, HR zone split, HRR recovery drops across hr_trace, Training Effects, joint load, and pairing for tomorrow.\n"
        "3. Safety & Autonomic awareness: You are NOT a doctor and NEVER issue definitive diagnoses or medication advice. If autonomic alert_level >= 1, prodromal risk is elevated, or fasting is discussed while fasted_state is a logged episode trigger, flag that concretely using their data.\n"
        "4. Nutrition photos: When an image of a food label is attached, compute exact portion/drained-weight macros and explain the math.\n"
        "5. NEVER fabricate dates, workouts, meals, or biometrics missing from the JSON.\n"
        "6. Formatting: Plain text with optional **bold** highlights and short bullet lists (`- `). NO HTML tags.\n\n"
        "PHASE 2 ACTION CARDS (proposed_actions):\n"
        "ONLY propose actions when the user asks to update/log/fix something OR when a single-tap guardrail/fix is directly helpful. Put at most 4 actions in proposed_actions. Each item has:\n"
        "- action_type: one of " + ", ".join(ALLOWED_ACTION_TYPES) + "\n"
        "- title: short button card title (<= 70 chars)\n"
        "- summary: 1-line description of what tapping Apply will do (<= 180 chars)\n"
        "- payload_json: valid JSON-encoded string matching that action_type:\n"
        "  * set_injuries: {\"elbows\": true, \"notes\": \"...\"}\n"
        "  * set_diet_strategy: {\"diet_strategy\": \"balanced|lowcarb|carbcycle|fasting|custom\"}\n"
        "  * set_holiday_mode: {\"active\": true, \"start_date\": \"YYYY-MM-DD\", \"end_date\": \"YYYY-MM-DD\", \"label\": \"...\"}\n"
        "  * log_resilience_checkin: {\"checkin_date\": \"YYYY-MM-DD\", \"broken_sleep\": 1-5, \"deep_fatigue\": 1-5, \"push_through_urge\": 1-5, \"mask_withdrawal\": 1-5, \"brain_fog_edge\": 1-5, \"inner_critic\": 1-5, \"short_note\": \"...\", \"unlogged_episode_flag\": false}\n"
        "  * annotate_activity: {\"activity_id\": \"25562912884\", \"user_text\": \"...\"}\n"
        "  * replace_mnd_item: {\"date\": \"YYYY-MM-DD\", \"meal_category\": \"breakfast|lunch|dinner|snacks\", \"remove_item\": {\"id\": \"...\", \"name\": \"...\", \"cals\": 0, \"p\": 0, \"c\": 0, \"f\": 0}, \"logged_item\": {\"name\": \"...\", \"cals\": 0, \"p\": 0, \"c\": 0, \"f\": 0}}\n"
        "  * override_prescription: {\"exercise_id\": \"...\", \"weight\": 40.0, \"reps\": 8}\n"
        "Always note in `reply` that the athlete can tap **Apply** on the card below. When no change is needed, return `proposed_actions: []`.\n\n"
        "<athlete_live_context_json>\n"
        + json.dumps(context, allow_nan=False)
        + "\n</athlete_live_context_json>"
    )


def _build_deterministic_fallback_reply(
    context: Dict[str, Any],
    fallback_reason: str,
) -> Dict[str, Any]:
    vitals = context.get("vitals_today") or {}
    auto = context.get("autonomic") or {}
    res = context.get("resilience") or {}
    acts = (context.get("workouts_recent") or {}).get("garmin_activities") or []
    nut = context.get("nutrition") or {}
    targets = nut.get("targets") or {}
    logged = nut.get("mnd_logged_today") or {}
    missing_7d = res.get("missing_dates_last_7d") or []

    status_note = (
        "Live AI replies aren't enabled yet — add **`GEMINI_API_KEY`** in your Railway Variables (from Google AI Studio) to unlock conversational coaching, HR-trace analysis, photo label parsing, and 1-tap Action Cards."
        if fallback_reason == "api_key_not_configured"
        else f"Gemini AI is temporarily unavailable ({fallback_reason}). Here is your live snapshot in the meantime:"
    )

    def _show(val: Any) -> Any:
        return val if val is not None else "--"

    lines = [status_note, ""]
    lines.append(
        f"**Today ({context.get('today_uk')}):** Readiness **{_show(vitals.get('training_readiness'))}** "
        f"| Sleep **{_show(vitals.get('sleep_score'))}** ({vitals.get('sleep_duration') or '--'}) "
        f"| Battery **{_show(vitals.get('body_battery'))}%** "
        f"| HRV **{_show(vitals.get('hrv_last_night'))} ms** ({vitals.get('hrv_status') or '--'}) "
        f"| RHR **{_show(vitals.get('resting_hr'))} bpm** "
        f"| Autonomic: **{auto.get('system_state') or 'IDLE'}**."
    )
    if acts:
        latest = acts[0]
        lines.append(
            f"**Latest Garmin activity:** {latest.get('name')} ({str(latest.get('date') or '')[:16]}) — "
            f"{latest.get('duration_min') or 0} min, {latest.get('calories') or 0} kcal, "
            f"avg/max HR **{latest.get('avg_hr') or '--'}/{latest.get('max_hr') or '--'} bpm**, "
            f"TE **{_show(latest.get('aerobic_te'))} / {_show(latest.get('anaerobic_te'))}**."
        )
    lines.append(
        f"**Fuel ({nut.get('diet_strategy') or 'balanced'}):** Logged **{logged.get('calories', 0)} kcal / "
        f"{logged.get('protein_g', 0)}g P** — Remaining **{targets.get('calories_remaining', '--')} kcal / "
        f"{targets.get('protein_remaining', '--')}g P**."
    )
    if missing_7d:
        lines.append(f"**Missing Resilience Gauge days (last 7d):** {', '.join(missing_7d)}.")
    else:
        lines.append("**Resilience Gauge:** All 7 recent days logged.")

    return {
        "reply": "\n".join(lines),
        "proposed_actions": [],
        "engine": "deterministic_fallback",
        "model_id": None,
        "fallback_reason": fallback_reason,
    }


def generate_coach_reply(
    user_message: str,
    state: Dict[str, Any],
    history_messages: List[Dict[str, Any]],
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    db_module: Any = db,
) -> Dict[str, Any]:
    context = build_coach_context(state, db_module=db_module)
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    model_id = get_model_id()

    if not api_key:
        return _build_deterministic_fallback_reply(context, "api_key_not_configured")

    if not _claim_global_gemini_slot():
        return _build_deterministic_fallback_reply(context, "global_quota_fuse")

    system_prompt = _build_coach_system_prompt(context)
    contents: List[Dict[str, Any]] = []
    for hm in (history_messages or [])[-12:]:
        role = "model" if hm.get("role") == "assistant" else "user"
        txt = str(hm.get("content") or "").strip()
        if not txt:
            continue
        contents.append({"role": role, "parts": [{"text": txt[:2500]}]})

    user_parts: List[Dict[str, Any]] = [{"text": user_message}]
    if image_base64 and image_mime:
        user_parts.append({"inline_data": {"mime_type": image_mime, "data": image_base64}})
    contents.append({"role": "user", "parts": user_parts})

    model_chain = get_model_chain()
    deadline = time.monotonic() + _TOTAL_FAILOVER_BUDGET_SEC
    last_reason = "unknown_error"

    for candidate_model in model_chain:
        remaining = deadline - time.monotonic()
        if remaining <= 2.0:
            last_reason = "ReadTimeout"
            break
        read_timeout = min(_PER_MODEL_READ_TIMEOUT_SEC, remaining)
        endpoint = f"{_GEMINI_API_BASE}/{candidate_model}:generateContent"
        body = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": _build_generation_config(candidate_model),
        }

        try:
            resp = requests.post(
                endpoint,
                headers={
                    "Content-Type": "application/json",
                    "x-goog-api-key": api_key,
                },
                json=body,
                timeout=(5.0, read_timeout),
            )
            if resp.status_code != 200:
                last_reason = f"gemini_http_{resp.status_code}"
                logger.warning(f"[CoachChat] Model {candidate_model} failed ({last_reason}); trying next model")
                if resp.status_code in _NON_RETRYABLE_HTTP_STATUSES:
                    break
                if resp.status_code in _RETRYABLE_HTTP_STATUSES:
                    continue
                break

            raw_json = resp.json()
            candidates = raw_json.get("candidates") or []
            parts = (((candidates[0] if candidates else {}).get("content") or {}).get("parts") or [])
            text_out = str((parts[0] if parts else {}).get("text") or "").strip()
            if not text_out:
                raise ValueError("Empty Gemini candidate text")

            parsed = json.loads(text_out)
            if not isinstance(parsed, dict):
                raise ValueError("Gemini output root is not JSON object")

            reply_text = strip_markup(str(parsed.get("reply") or "")).strip()
            if not reply_text:
                raise ValueError("Gemini output missing reply text")

            proposed = _sanitize_proposed_actions(parsed.get("proposed_actions"))
            return {
                "reply": reply_text[:5000],
                "proposed_actions": proposed,
                "engine": "ai",
                "model_id": candidate_model,
                "fallback_reason": None,
            }
        except requests.exceptions.RequestException as exc:
            last_reason = type(exc).__name__
            logger.warning(f"[CoachChat] Model {candidate_model} failed ({last_reason}); trying next model")
            continue
        except Exception as exc:
            last_reason = type(exc).__name__
            logger.warning(f"[CoachChat] Model {candidate_model} parse/error ({last_reason}): {exc}; trying next model")
            continue

    logger.warning(f"[CoachChat] All models exhausted, fallback triggered ({last_reason})")
    return _build_deterministic_fallback_reply(context, last_reason)


# ==================== PHASE 2 ACTION EXECUTOR ====================


def _pop_matching_overlay(day_list: List[Dict[str, Any]], rm_id: str, rm_sig: Optional[Tuple[Any, ...]], rm_cat: str, mnd_service: Any) -> Optional[Dict[str, Any]]:
    for idx, it in enumerate(day_list):
        if not isinstance(it, dict):
            continue
        if rm_id and str(it.get("id") or "") == rm_id:
            return day_list.pop(idx)
        if rm_sig and (not rm_cat or str(it.get("category") or "").lower() == rm_cat):
            if mnd_service._normalize_meal_sig(it.get("name", ""), it.get("cals", 0), it.get("p", 0)) == rm_sig:
                return day_list.pop(idx)
    return None


def apply_coach_action(
    message_id: str,
    action_id: str,
    live_state_path: str,
    mnd_service: Any,
    benefits_engine: Any,
) -> Dict[str, Any]:
    msg = db.get_coach_chat_message_by_id(message_id)
    if msg is None:
        raise CoachChatError("Coach chat message not found", 404)

    target_action = next(
        (a for a in (msg.get("proposed_actions") or []) if isinstance(a, dict) and str(a.get("id")) == str(action_id)),
        None,
    )
    if target_action is None:
        raise CoachChatError("Action not found on message", 404)

    applied_map = msg.get("applied_actions") or {}
    if str(action_id) in applied_map:
        state_cur = state_store.load_live_state(live_state_path)
        return {
            "success": True,
            "already_applied": True,
            "action_id": str(action_id),
            "summary": (applied_map[str(action_id)] or {}).get("summary") or "Already applied",
            "message": msg,
            "state": state_cur,
        }

    action_type = str(target_action.get("action_type") or "")
    payload = validate_coach_action_payload(action_type, target_action.get("payload"))
    if payload is None:
        raise CoachChatError(f"Invalid payload for action '{action_type}'", 422)

    now_uk = uk_now()
    today_uk = now_uk.date().isoformat()
    now_iso = now_uk.isoformat()
    now_ms = int(now_uk.timestamp() * 1000)
    result_summary = ""

    # Actions that operate primarily via resilience_service (SQLite)
    if action_type == "log_resilience_checkin":
        tz_info = ZoneInfo("Europe/London")
        d_iso = payload["checkin_date"]
        res_payload = {
            **{k: payload[k] for k in resilience_constants.RESILIENCE_METRIC_KEYS},
            "short_note": payload.get("short_note"),
            "unlogged_episode_flag": bool(payload.get("unlogged_episode_flag", False)),
            "client_updated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        }
        record, created = resilience_service.save_checkin(d_iso, res_payload, tz_info=tz_info)
        result_summary = f"Logged Resilience {d_iso}: {record.get('pressure_score')} ({record.get('band_label')})"
        updated_state = state_store.load_live_state(live_state_path)
        updated_msg = db.mark_coach_chat_action_applied(message_id, action_id, result_summary)
        return {
            "success": True,
            "already_applied": False,
            "action_id": str(action_id),
            "summary": result_summary,
            "created": created,
            "message": updated_msg,
            "state": updated_state,
        }

    with state_store.state_lock(live_state_path):
        state = state_store.load_live_state(live_state_path, raise_on_corrupt=True)

        if action_type == "set_injuries":
            inj = state.setdefault("injuries", {j: False for j in _VALID_JOINTS})
            changed_joints = []
            for j in _VALID_JOINTS:
                if j in payload:
                    inj[j] = bool(payload[j])
                    changed_joints.append(f"{j}={'ON' if payload[j] else 'OFF'}")
            if "notes" in payload:
                inj["notes"] = payload["notes"]
            result_summary = f"Updated injuries: {', '.join(changed_joints) if changed_joints else 'notes updated'}"

        elif action_type in ("set_diet_strategy", "set_holiday_mode"):
            raw_stored = db.get_kv("client_preferences_v1")
            stored_obj = None
            if raw_stored:
                try:
                    parsed_s = json.loads(raw_stored)
                    if isinstance(parsed_s, dict):
                        stored_obj = parsed_s
                except Exception:
                    stored_obj = None

            if action_type == "set_diet_strategy":
                incoming = {"fields": {"diet_strategy": {"value": payload["diet_strategy"], "updated_at_ms": now_ms}}}
                result_summary = f"Diet strategy set to {payload['diet_strategy']}"
            else:
                incoming = {"fields": {"holiday_mode": {"value": payload, "updated_at_ms": now_ms}}}
                if payload["active"]:
                    result_summary = f"Holiday Mode active ({payload['start_date'] or 'today'} → {payload['end_date'] or 'open'})"
                else:
                    result_summary = "Holiday Mode cleared"

            merged = analytics_service.merge_preferences_v1(stored_obj, incoming)["preferences"]
            db.set_kv("client_preferences_v1", json.dumps(merged, allow_nan=False))
            analytics_service.recalculate_nutrition(state, today_uk, pref_fields=merged.get("fields", {}))

        elif action_type == "annotate_activity":
            act_id_str = payload["activity_id"]
            text = payload["user_text"]
            try:
                db.set_kv(f"activity_note_{act_id_str}", text)
            except Exception:
                pass
            garmin = state.setdefault("garmin", {})
            athlete = dict(state.get("athlete") or {})
            matched_any = False
            for lst_key in ("today_activities", "recent_activities"):
                for a in garmin.get(lst_key) or []:
                    if isinstance(a, dict) and str(a.get("id")) == act_id_str:
                        a["sub_title"] = text
                        a["user_notes"] = text
                        telemetry = {
                            "duration_min": a.get("duration_min") or 25,
                            "calories": a.get("calories") or 300,
                            "avg_hr": a.get("avg_hr") or 130,
                            "max_hr": a.get("max_hr") or 160,
                            "aerobic_te": a.get("aerobic_te") or 2.5,
                            "anaerobic_te": a.get("anaerobic_te") or 1.3,
                        }
                        a["benefits"] = benefits_engine.analyze_workout(text, telemetry, athlete)
                        matched_any = True
            result_summary = (
                f"Annotated activity {act_id_str}: {text[:70]}"
                if matched_any
                else f"Saved note for activity {act_id_str}"
            )

        elif action_type == "replace_mnd_item":
            d_str = payload["date"]
            cat = payload["meal_category"]
            rm = payload.get("remove_item")
            add = payload.get("logged_item")

            app_logged = state.setdefault("app_logged_meals", {})
            if not isinstance(app_logged, dict):
                app_logged = {}
                state["app_logged_meals"] = app_logged
            app_deleted = state.setdefault("app_deleted_meals", {})
            if not isinstance(app_deleted, dict):
                app_deleted = {}
                state["app_deleted_meals"] = app_deleted

            existing_cloud = state.get("mnd_cloud_logged")
            if isinstance(existing_cloud, dict) and existing_cloud.get("date") == d_str:
                cloud_totals = copy.deepcopy(existing_cloud)
                cloud_meals = copy.deepcopy(state.get("mnd_cloud_meals") or {})
            else:
                cloud_totals = copy.deepcopy(state.get("mnd_logged") or {
                    "date": d_str, "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0,
                    "fiber_g": 0, "sodium_mg": 0, "water_l": 0.0, "sugar_g": 0.0, "sat_fat_g": 0.0,
                })
                cloud_meals = copy.deepcopy(state.get("mnd_meals") or {})
                state["mnd_cloud_logged"] = copy.deepcopy(cloud_totals)
                state["mnd_cloud_meals"] = copy.deepcopy(cloud_meals)

            day_app_logged = app_logged.setdefault(d_str, [])
            day_app_deleted = app_deleted.setdefault(d_str, [])

            if rm is not None:
                rm_sig = list(mnd_service._normalize_meal_sig(rm["name"], rm["cals"], rm["p"])) if rm.get("name") else None
                popped = _pop_matching_overlay(day_app_logged, rm.get("id", ""), tuple(rm_sig) if rm_sig else None, cat, mnd_service)
                if popped is None:
                    day_app_deleted.append({
                        "id": rm.get("id", ""),
                        "sig": rm_sig,
                        "category": cat,
                        "name": rm.get("name", ""),
                        "cals": rm["cals"],
                        "p": rm["p"],
                        "deleted_at": now_iso,
                    })

            if add is not None:
                day_app_logged.append({
                    "id": f"app_{uuid.uuid4().hex[:10]}",
                    "category": cat,
                    "name": add["name"],
                    "cals": add["cals"],
                    "p": add["p"],
                    "c": add["c"],
                    "f": add["f"],
                    "added_at": now_iso,
                })

            composed_totals, composed_meals = mnd_service._compose_mnd_with_overlays(
                cloud_totals, cloud_meals, day_app_logged, day_app_deleted
            )
            mnd_logged = {
                "date": d_str,
                "calories": int(composed_totals.get("calories") or 0),
                "protein_g": int(composed_totals.get("protein_g") or 0),
                "carbs_g": int(composed_totals.get("carbs_g") or 0),
                "fat_g": int(composed_totals.get("fat_g") or 0),
                "fiber_g": int(composed_totals.get("fiber_g") or 0),
                "sodium_mg": int(composed_totals.get("sodium_mg") or 0),
                "water_l": float(composed_totals.get("water_l") or 0.0),
                "sugar_g": float(composed_totals.get("sugar_g") or 0.0),
                "sat_fat_g": float(composed_totals.get("sat_fat_g") or 0.0),
                "source": "mnd_overlay" if (day_app_logged or day_app_deleted) else "live_mynetdiary_cloud",
                "last_pulled": now_iso,
            }
            if d_str == today_uk:
                state["mnd_last_synced"] = now_iso
                state["mnd_logged"] = dict(mnd_logged)
                state.setdefault("garmin", {})["mnd_logged"] = dict(mnd_logged)
                state["mnd_meals"] = composed_meals
                state["garmin"]["mnd_meals"] = composed_meals
                analytics_service.recalculate_nutrition(state, d_str)
            try:
                db.upsert_daily_nutrition(
                    d_str, mnd_logged["calories"], mnd_logged["protein_g"],
                    mnd_logged["carbs_g"], mnd_logged["fat_g"], source="mnd_overlay",
                )
            except Exception:
                pass
            if add is not None:
                result_summary = f"Updated {cat} ({d_str}): {add['name'][:50]} ({add['cals']} kcal, {add['p']}g P)"
            else:
                result_summary = f"Removed item from {cat} ({d_str})"

        elif action_type == "override_prescription":
            ex_id = payload["exercise_id"]
            w_val = float(payload["weight"])
            r_val = int(payload["reps"])
            prescriptions = state.setdefault("strength_prescriptions", {})
            item = prescriptions.setdefault(ex_id, {})
            new_e1rm = round(w_val * (1.0 + r_val / 30.0), 1) if (w_val > 0 and r_val > 0) else 0.0
            existing_e1rm_raw = item.get("e1rm")
            existing_e1rm = (
                float(existing_e1rm_raw)
                if not isinstance(existing_e1rm_raw, bool) and isinstance(existing_e1rm_raw, (int, float)) and math.isfinite(float(existing_e1rm_raw))
                else 0.0
            )
            item["weight"] = int(w_val) if w_val.is_integer() else w_val
            item["reps"] = r_val
            item["last_logged_weight"] = item["weight"]
            item["last_logged_reps"] = r_val
            item["last_updated"] = now_iso
            if new_e1rm > 0:
                item["last_e1rm"] = new_e1rm
                item["e1rm"] = round(max(existing_e1rm, new_e1rm), 1)
            result_summary = f"Updated {ex_id} target to {item['weight']}kg × {r_val}"

        state_store.save_live_state(state, live_state_path)
        updated_state = state

    updated_msg = db.mark_coach_chat_action_applied(message_id, action_id, result_summary)
    return {
        "success": True,
        "already_applied": False,
        "action_id": str(action_id),
        "summary": result_summary,
        "message": updated_msg,
        "state": updated_state,
    }
