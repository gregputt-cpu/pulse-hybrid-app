"""Business logic for Daily Resilience Pressure Gauge, Deload Hook, and Clinical Summary."""

import csv
import io
import math
import re
from datetime import date, datetime, time as dt_time, timedelta, timezone
from typing import Any, Dict, List, Optional, Set, Tuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import autonomic_service
import db
import resilience_constants
import time_utils
from diagnostics_safety import strip_markup


DEFAULT_TZ_NAME = "Europe/London"
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class ResilienceValidationError(Exception):
    def __init__(self, errors: Dict[str, str], message: str = "Validation failed") -> None:
        super().__init__(message)
        self.errors = errors
        self.message = message


class ResilienceConflictError(Exception):
    def __init__(self, server_record: Dict[str, Any]) -> None:
        super().__init__("stale_write")
        self.server_record = server_record


def resolve_tz(tz_param: Optional[str] = None, tz_header: Optional[str] = None) -> Tuple[str, ZoneInfo]:
    """Resolve IANA timezone from query param or X-Timezone header, defaulting to Europe/London."""
    raw = (tz_param or "").strip() or (tz_header or "").strip() or DEFAULT_TZ_NAME
    try:
        return raw, ZoneInfo(raw)
    except (ZoneInfoNotFoundError, Exception) as exc:
        raise ResilienceValidationError({"tz": f"Invalid IANA timezone: {raw}"}) from exc


def validate_date_str(raw_date: Optional[str], field: str = "date") -> date:
    s = str(raw_date or "").strip()
    if not _DATE_RE.match(s):
        raise ResilienceValidationError({field: "Expected date in YYYY-MM-DD format"})
    try:
        return datetime.strptime(s, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ResilienceValidationError({field: "Invalid calendar date"}) from exc


def parse_iso_utc(raw_ts: Any) -> Optional[datetime]:
    if not raw_ts or isinstance(raw_ts, bool):
        return None
    s = str(raw_ts).strip()
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _local_today(tz_info: ZoneInfo) -> date:
    return datetime.now(tz_info).date()


def _episode_local_dt(ep: Dict[str, Any], tz_info: ZoneInfo) -> Optional[datetime]:
    onset_raw = ep.get("onset_time")
    if onset_raw:
        parsed = time_utils.parse_uk_ts(onset_raw)
        if parsed is not None:
            return parsed.astimezone(tz_info)
    d_str = str(ep.get("date_str") or "")[:10]
    if _DATE_RE.match(d_str):
        try:
            d_obj = datetime.strptime(d_str, "%Y-%m-%d").date()
            return datetime.combine(d_obj, dt_time(12, 0), tzinfo=tz_info)
        except Exception:
            return None
    return None


def _bucket_episodes_by_tz(episodes: List[Dict[str, Any]], tz_info: ZoneInfo) -> Dict[str, List[Dict[str, Any]]]:
    buckets: Dict[str, List[Dict[str, Any]]] = {}
    for ep in episodes or []:
        dt_local = _episode_local_dt(ep, tz_info)
        if dt_local is None:
            continue
        d_key = dt_local.date().isoformat()
        buckets.setdefault(d_key, []).append(ep)
    return buckets


def _load_episodes_bucketed(from_date: date, to_date: date, tz_info: ZoneInfo) -> Dict[str, List[Dict[str, Any]]]:
    padded_from = (from_date - timedelta(days=1)).isoformat()
    padded_to = (to_date + timedelta(days=1)).isoformat()
    raw_eps = db.get_paroxysmal_episodes_between(padded_from, padded_to)
    all_buckets = _bucket_episodes_by_tz(raw_eps, tz_info)
    start_s = from_date.isoformat()
    end_s = to_date.isoformat()
    return {d: eps for d, eps in all_buckets.items() if start_s <= d <= end_s}


def _opt_float(val: Any, digits: int = 1) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f):
        return None
    return round(f, digits)


def _enrich_checkin_record(
    row: Dict[str, Any],
    linked_episode_count: int,
    bio_row: Optional[Dict[str, Any]] = None,
    next_day_deload_event: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    score = int(row["pressure_score"])
    band_key, band_label = resilience_constants.classify_pressure_score(score)
    ep_count = int(linked_episode_count or 0)
    unlogged_flag = bool(row.get("unlogged_episode_flag"))
    out = dict(row)
    out["band"] = band_key
    out["band_label"] = band_label
    out["linked_episode_count"] = ep_count
    out["episode_occurred"] = bool(ep_count > 0 or unlogged_flag)
    if bio_row is not None:
        out["hrv_overnight"] = _opt_float(bio_row.get("hrv_last_night"), 1)
        out["avg_stress"] = _opt_float(bio_row.get("avg_stress"), 1)
    if next_day_deload_event is not None:
        out["deload_overridden"] = bool(next_day_deload_event.get("deload_overridden"))
    elif bio_row is not None:
        out["deload_overridden"] = False
    return out


def _validate_checkin_payload(payload: Dict[str, Any]) -> Tuple[Dict[str, int], bool, Optional[str], str]:
    errors: Dict[str, str] = {}
    metrics: Dict[str, int] = {}

    for key in resilience_constants.RESILIENCE_METRIC_KEYS:
        val = payload.get(key)
        if val is None or isinstance(val, bool) or not isinstance(val, int) or val < 1 or val > 5:
            errors[key] = "Must be an integer between 1 and 5"
        else:
            metrics[key] = val

    raw_note = payload.get("short_note")
    short_note: Optional[str] = None
    if raw_note is not None:
        if not isinstance(raw_note, str):
            errors["short_note"] = "Must be a string"
        else:
            cleaned = strip_markup(raw_note).strip()
            if len(cleaned) > 140:
                errors["short_note"] = "Must be 140 characters or fewer"
            else:
                short_note = cleaned if cleaned else None

    raw_flag = payload.get("unlogged_episode_flag", False)
    if not isinstance(raw_flag, bool):
        errors["unlogged_episode_flag"] = "Must be a boolean"
        unlogged_flag = False
    else:
        unlogged_flag = raw_flag

    raw_ts = payload.get("client_updated_at")
    parsed_ts = parse_iso_utc(raw_ts)
    if parsed_ts is None:
        errors["client_updated_at"] = "Must be a valid ISO-8601 timestamp"
        client_ts_iso = ""
    else:
        client_ts_iso = parsed_ts.isoformat().replace("+00:00", "Z")

    if errors:
        raise ResilienceValidationError(errors)

    return metrics, unlogged_flag, short_note, client_ts_iso


def save_checkin(
    checkin_date_str: str,
    payload: Dict[str, Any],
    tz_info: ZoneInfo,
    user_id: str = "default",
) -> Tuple[Dict[str, Any], bool]:
    d_obj = validate_date_str(checkin_date_str, field="date")
    d_iso = d_obj.isoformat()
    metrics, unlogged_flag, short_note, client_ts_iso = _validate_checkin_payload(payload or {})
    incoming_dt = parse_iso_utc(client_ts_iso)

    ep_buckets = _load_episodes_bucketed(d_obj, d_obj, tz_info)
    ep_count = len(ep_buckets.get(d_iso, []))

    existing = db.get_resilience_checkin(d_iso, user_id=user_id)
    if existing is not None:
        existing_dt = parse_iso_utc(existing.get("client_updated_at"))
        if incoming_dt is not None and existing_dt is not None and incoming_dt < existing_dt:
            raise ResilienceConflictError(_enrich_checkin_record(existing, ep_count))

    saved_row, created = db.upsert_resilience_checkin(
        checkin_date=d_iso,
        metrics=metrics,
        unlogged_episode_flag=unlogged_flag,
        short_note=short_note,
        client_updated_at=client_ts_iso,
        user_id=user_id,
    )
    return _enrich_checkin_record(saved_row, ep_count), created


def quick_log_episode_for_checkin(
    checkin_date_str: str,
    payload: Dict[str, Any],
    tz_info: ZoneInfo,
    live_state: Optional[Dict[str, Any]] = None,
    user_id: str = "default",
) -> Dict[str, Any]:
    d_obj = validate_date_str(checkin_date_str, field="date")
    d_iso = d_obj.isoformat()

    raw_onset = str(payload.get("onset_time") or "").strip()
    onset_dt: Optional[datetime] = None
    if raw_onset:
        if re.match(r"^\d{2}:\d{2}$", raw_onset):
            hh, mm = map(int, raw_onset.split(":"))
            if 0 <= hh <= 23 and 0 <= mm <= 59:
                onset_dt = datetime.combine(d_obj, dt_time(hh, mm), tzinfo=tz_info)
            else:
                raise ResilienceValidationError({"onset_time": "Invalid HH:MM time"})
        else:
            parsed = parse_iso_utc(raw_onset)
            if parsed is None:
                raise ResilienceValidationError({"onset_time": "Invalid onset_time"})
            onset_dt = parsed.astimezone(tz_info)
    else:
        now_local = datetime.now(tz_info)
        if d_obj == now_local.date():
            onset_dt = now_local
        else:
            onset_dt = datetime.combine(d_obj, dt_time(21, 0), tzinfo=tz_info)

    duration_raw = payload.get("duration_mins")
    acute_end_iso: Optional[str] = None
    full_rec_iso: Optional[str] = None
    if duration_raw is not None and duration_raw != "":
        if isinstance(duration_raw, bool):
            raise ResilienceValidationError({"duration_mins": "Must be a non-negative integer"})
        try:
            dur_mins = int(duration_raw)
        except (TypeError, ValueError) as exc:
            raise ResilienceValidationError({"duration_mins": "Must be a non-negative integer"}) from exc
        if dur_mins < 0 or dur_mins > 1440:
            raise ResilienceValidationError({"duration_mins": "Must be between 0 and 1440 minutes"})
        end_dt = onset_dt + timedelta(minutes=dur_mins)
        acute_end_iso = end_dt.astimezone(time_utils.UK_TZ).isoformat()
        full_rec_iso = acute_end_iso

    severity = str(payload.get("severity") or "moderate").strip().lower()
    if severity not in ("mild", "moderate", "severe"):
        severity = "moderate"
    notes = strip_markup(str(payload.get("notes") or "")).strip()[:2000]
    client_event_id = str(payload.get("client_event_id") or "").strip() or None

    ep_payload: Dict[str, Any] = {
        "onset_time": onset_dt.astimezone(time_utils.UK_TZ).isoformat(),
        "severity": severity,
        "notes": notes,
        "client_event_id": client_event_id,
    }
    if acute_end_iso:
        ep_payload["acute_peak_end_time"] = acute_end_iso
    if full_rec_iso:
        ep_payload["full_recovery_time"] = full_rec_iso

    episode = autonomic_service.create_episode(ep_payload, live_state=live_state)
    updated_row = db.clear_resilience_unlogged_flag(d_iso, user_id=user_id)
    ep_buckets = _load_episodes_bucketed(d_obj, d_obj, tz_info)
    ep_count = len(ep_buckets.get(d_iso, []))
    checkin_out = _enrich_checkin_record(updated_row, ep_count) if updated_row else None
    return {
        "success": True,
        "episode": episode,
        "checkin": checkin_out,
    }


def list_checkins(
    from_raw: Optional[str],
    to_raw: Optional[str],
    tz_info: ZoneInfo,
    user_id: str = "default",
) -> List[Dict[str, Any]]:
    today_local = _local_today(tz_info)
    to_date = validate_date_str(to_raw, field="to") if to_raw else today_local
    from_date = validate_date_str(from_raw, field="from") if from_raw else (to_date - timedelta(days=29))
    if from_date > to_date:
        raise ResilienceValidationError({"from": "'from' date must be on or before 'to' date"})
    if (to_date - from_date).days > 366:
        raise ResilienceValidationError({"to": "Date range cannot exceed 366 days"})

    from_iso = from_date.isoformat()
    to_iso = to_date.isoformat()
    next_day_end_iso = (to_date + timedelta(days=1)).isoformat()

    checkins = db.get_resilience_checkins_range(from_iso, to_iso, user_id=user_id)
    bio_map = db.get_daily_biometrics_range(from_iso, to_iso)
    ep_buckets = _load_episodes_bucketed(from_date, to_date, tz_info)
    deload_rows = db.get_workout_deload_events_range(
        (from_date + timedelta(days=1)).isoformat(),
        next_day_end_iso,
        user_id=user_id,
    )
    deload_by_date = {r["workout_date"]: r for r in deload_rows}

    result: List[Dict[str, Any]] = []
    for row in checkins:
        d_str = row["checkin_date"]
        d_obj = datetime.strptime(d_str, "%Y-%m-%d").date()
        next_d_str = (d_obj + timedelta(days=1)).isoformat()
        ep_count = len(ep_buckets.get(d_str, []))
        enriched = _enrich_checkin_record(
            row,
            linked_episode_count=ep_count,
            bio_row=bio_map.get(d_str) or {},
            next_day_deload_event=deload_by_date.get(next_d_str),
        )
        result.append(enriched)
    return result


def get_deload_status(
    date_raw: Optional[str],
    tz_info: ZoneInfo,
    user_id: str = "default",
) -> Dict[str, Any]:
    today_local = _local_today(tz_info)
    w_date = validate_date_str(date_raw, field="date") if date_raw else today_local
    w_iso = w_date.isoformat()
    yest_date = w_date - timedelta(days=1)
    two_days_ago = w_date - timedelta(days=2)

    yest_checkin = db.get_resilience_checkin(yest_date.isoformat(), user_id=user_id)
    two_days_checkin = db.get_resilience_checkin(two_days_ago.isoformat(), user_id=user_id)

    trigger_reasons: List[str] = []
    yest_score: Optional[int] = None
    yest_band: Optional[str] = None
    yest_band_label: Optional[str] = None

    if yest_checkin is not None:
        yest_score = int(yest_checkin["pressure_score"])
        yest_band, yest_band_label = resilience_constants.classify_pressure_score(yest_score)
        if yest_score >= 20:
            trigger_reasons.append(f"Prior day pressure_score {yest_score}/30 (>= 20)")
        if int(yest_checkin["push_through_urge"]) >= 4:
            trigger_reasons.append(f"Prior day push_through_urge {yest_checkin['push_through_urge']}/5 (>= 4)")
        if int(yest_checkin["deep_fatigue"]) >= 4:
            trigger_reasons.append(f"Prior day deep_fatigue {yest_checkin['deep_fatigue']}/5 (>= 4)")

    # Trailing 48-hour episode check (in user timezone)
    padded_from = (two_days_ago - timedelta(days=1)).isoformat()
    padded_to = (w_date + timedelta(days=1)).isoformat()
    raw_eps = db.get_paroxysmal_episodes_between(padded_from, padded_to)

    if w_date == today_local:
        ref_end = datetime.now(tz_info)
        ref_start = ref_end - timedelta(hours=48)
    else:
        ref_end = datetime.combine(w_date, dt_time(23, 59, 59), tzinfo=tz_info)
        ref_start = datetime.combine(w_date, dt_time(0, 0, 0), tzinfo=tz_info) - timedelta(hours=48)

    recent_ep = False
    for ep in raw_eps:
        ep_dt = _episode_local_dt(ep, tz_info)
        if ep_dt is None:
            continue
        if ref_start <= ep_dt <= ref_end:
            recent_ep = True
            break
    if not recent_ep:
        if (yest_checkin and yest_checkin.get("unlogged_episode_flag")) or (
            two_days_checkin and two_days_checkin.get("unlogged_episode_flag")
        ):
            recent_ep = True

    if recent_ep:
        trigger_reasons.append("Episode occurred in trailing 48 hours")

    existing_event = db.get_workout_deload_event(w_iso, user_id=user_id)
    if trigger_reasons:
        event = db.upsert_workout_deload_suggestion(w_iso, trigger_reasons, user_id=user_id)
        return {
            "workout_date": w_iso,
            "deload_suggested": True,
            "deload_overridden": bool(event["deload_overridden"]),
            "overridden_at": event.get("overridden_at"),
            "trigger_reasons": trigger_reasons,
            "yesterday_pressure_score": yest_score,
            "yesterday_band": yest_band,
            "yesterday_band_label": yest_band_label,
        }

    return {
        "workout_date": w_iso,
        "deload_suggested": False,
        "deload_overridden": bool(existing_event["deload_overridden"]) if existing_event else False,
        "overridden_at": existing_event.get("overridden_at") if existing_event else None,
        "trigger_reasons": [],
        "yesterday_pressure_score": yest_score,
        "yesterday_band": yest_band,
        "yesterday_band_label": yest_band_label,
    }


def record_deload_override(workout_date_raw: Optional[str], user_id: str = "default") -> Dict[str, Any]:
    w_date = validate_date_str(workout_date_raw, field="workout_date")
    event = db.upsert_workout_deload_override(w_date.isoformat(), user_id=user_id)
    return event


def _avg_vals(vals: List[float]) -> Optional[float]:
    if not vals:
        return None
    return round(sum(vals) / len(vals), 1)


def _compute_group_averages(
    dates: List[str],
    checkin_by_date: Dict[str, Dict[str, Any]],
    bio_by_date: Dict[str, Dict[str, Any]],
) -> Dict[str, Optional[float]]:
    out: Dict[str, Optional[float]] = {}
    scores = [float(checkin_by_date[d]["pressure_score"]) for d in dates if d in checkin_by_date]
    out["pressure_score"] = _avg_vals(scores)

    for key in resilience_constants.RESILIENCE_METRIC_KEYS:
        vals = [float(checkin_by_date[d][key]) for d in dates if d in checkin_by_date]
        out[key] = _avg_vals(vals)

    hrv_vals: List[float] = []
    stress_vals: List[float] = []
    for d in dates:
        bio = bio_by_date.get(d) or {}
        hrv = _opt_float(bio.get("hrv_last_night"), 2)
        if hrv is not None:
            hrv_vals.append(hrv)
        st = _opt_float(bio.get("avg_stress"), 2)
        if st is not None:
            stress_vals.append(st)
    out["hrv_overnight"] = _avg_vals(hrv_vals)
    out["avg_stress"] = _avg_vals(stress_vals)
    return out


def build_clinical_summary(
    days_raw: Any,
    tz_name: str,
    tz_info: ZoneInfo,
    user_id: str = "default",
) -> Dict[str, Any]:
    if isinstance(days_raw, bool):
        raise ResilienceValidationError({"days": "days must be 14, 30, or 60"})
    try:
        days = int(days_raw if days_raw is not None else 30)
    except (TypeError, ValueError) as exc:
        raise ResilienceValidationError({"days": "days must be 14, 30, or 60"}) from exc
    if days not in (14, 30, 60):
        raise ResilienceValidationError({"days": "days must be 14, 30, or 60"})

    to_date = _local_today(tz_info)
    from_date = to_date - timedelta(days=days - 1)
    from_iso = from_date.isoformat()
    to_iso = to_date.isoformat()

    checkins = db.get_resilience_checkins_range(from_iso, to_iso, user_id=user_id)
    checkin_by_date = {r["checkin_date"]: r for r in checkins}
    bio_by_date = db.get_daily_biometrics_range(from_iso, to_iso)
    ep_buckets = _load_episodes_bucketed(from_date, to_date, tz_info)
    deload_events = db.get_workout_deload_events_range(from_iso, to_iso, user_id=user_id)
    deload_by_date = {r["workout_date"]: r for r in deload_events}

    # Also inspect next-day deloads for checkins up to to_date + 1
    next_day_deloads = db.get_workout_deload_events_range(
        (from_date + timedelta(days=1)).isoformat(),
        (to_date + timedelta(days=1)).isoformat(),
        user_id=user_id,
    )
    next_day_deload_map = {r["workout_date"]: r for r in next_day_deloads}

    # Episode dates E: distinct local dates in window where episode_occurred = true
    ep_date_objs: List[date] = []
    e_set: Set[str] = set()
    for cur_offset in range(days):
        cur_d = from_date + timedelta(days=cur_offset)
        cur_iso = cur_d.isoformat()
        linked_cnt = len(ep_buckets.get(cur_iso, []))
        ci = checkin_by_date.get(cur_iso)
        unlogged = bool(ci and ci.get("unlogged_episode_flag"))
        if linked_cnt > 0 or unlogged:
            e_set.add(cur_iso)
            ep_date_objs.append(cur_d)

    # Pre-episode dates P: deduplicated check-in dates d not in E where 1 <= (e - d) <= 3
    p_dates: List[str] = []
    b_dates: List[str] = []
    for ci in checkins:
        d_iso = ci["checkin_date"]
        if d_iso in e_set:
            continue
        d_obj = datetime.strptime(d_iso, "%Y-%m-%d").date()
        is_pre = any(1 <= (e_obj - d_obj).days <= 3 for e_obj in ep_date_objs)
        if is_pre:
            p_dates.append(d_iso)
        else:
            b_dates.append(d_iso)

    if len(e_set) == 0:
        analysis_status = "no_episodes"
        pre_avg = None
        base_avg = _compute_group_averages(b_dates, checkin_by_date, bio_by_date) if b_dates else None
        deltas = None
    elif len(p_dates) < 2 or len(b_dates) < 3:
        analysis_status = "insufficient_data"
        pre_avg = None
        base_avg = None
        deltas = None
    else:
        analysis_status = "ok"
        pre_avg = _compute_group_averages(p_dates, checkin_by_date, bio_by_date)
        base_avg = _compute_group_averages(b_dates, checkin_by_date, bio_by_date)
        deltas = {}
        for k in pre_avg:
            pv = pre_avg.get(k)
            bv = base_avg.get(k)
            deltas[k] = round(pv - bv, 1) if (pv is not None and bv is not None) else None

    # Top strain drivers (days rated 4-5 per metric)
    driver_counts = {key: 0 for key in resilience_constants.RESILIENCE_METRIC_KEYS}
    high_strain_days_count = 0
    for ci in checkins:
        if int(ci["pressure_score"]) >= 20:
            high_strain_days_count += 1
        for key in resilience_constants.RESILIENCE_METRIC_KEYS:
            if int(ci[key]) >= 4:
                driver_counts[key] += 1

    top_strain_drivers = sorted(
        [
            {
                "key": m["key"],
                "label": m["label"],
                "high_days_count": driver_counts[m["key"]],
                "total_checkins": len(checkins),
            }
            for m in resilience_constants.RESILIENCE_METRICS
        ],
        key=lambda item: (-item["high_days_count"], resilience_constants.RESILIENCE_METRIC_KEYS.index(item["key"])),
    )

    suggested_count = sum(1 for ev in deload_events if ev.get("deload_suggested"))
    overridden_count = sum(1 for ev in deload_events if ev.get("deload_overridden"))

    # Daily chart & export series (missing check-ins have null pressure_score -> clean breaks)
    daily_series: List[Dict[str, Any]] = []
    episode_log: List[Dict[str, Any]] = []

    for cur_offset in range(days):
        cur_d = from_date + timedelta(days=cur_offset)
        cur_iso = cur_d.isoformat()
        next_iso = (cur_d + timedelta(days=1)).isoformat()
        ci = checkin_by_date.get(cur_iso)
        bio = bio_by_date.get(cur_iso) or {}
        eps = ep_buckets.get(cur_iso, [])
        linked_cnt = len(eps)
        unlogged = bool(ci and ci.get("unlogged_episode_flag"))
        ep_occurred = bool(linked_cnt > 0 or unlogged)

        hrv_val = _opt_float(bio.get("hrv_last_night"), 1)
        stress_val = _opt_float(bio.get("avg_stress"), 1)
        deload_ev = deload_by_date.get(cur_iso)
        next_deload_ev = next_day_deload_map.get(next_iso)

        if ci is not None:
            ps = int(ci["pressure_score"])
            b_key, b_label = resilience_constants.classify_pressure_score(ps)
            entry: Dict[str, Any] = {
                "date": cur_iso,
                "has_checkin": True,
                "pressure_score": ps,
                "band": b_key,
                "band_label": b_label,
                "broken_sleep": int(ci["broken_sleep"]),
                "deep_fatigue": int(ci["deep_fatigue"]),
                "push_through_urge": int(ci["push_through_urge"]),
                "mask_withdrawal": int(ci["mask_withdrawal"]),
                "brain_fog_edge": int(ci["brain_fog_edge"]),
                "inner_critic": int(ci["inner_critic"]),
                "short_note": ci.get("short_note"),
                "unlogged_episode_flag": unlogged,
            }
        else:
            entry = {
                "date": cur_iso,
                "has_checkin": False,
                "pressure_score": None,
                "band": None,
                "band_label": None,
                "broken_sleep": None,
                "deep_fatigue": None,
                "push_through_urge": None,
                "mask_withdrawal": None,
                "brain_fog_edge": None,
                "inner_critic": None,
                "short_note": None,
                "unlogged_episode_flag": False,
            }

        entry["hrv_overnight"] = hrv_val
        entry["avg_stress"] = stress_val
        entry["linked_episode_count"] = linked_cnt
        entry["episode_occurred"] = ep_occurred
        entry["deload_overridden"] = bool(deload_ev and deload_ev.get("deload_overridden"))
        entry["next_day_deload_overridden"] = bool(next_deload_ev and next_deload_ev.get("deload_overridden"))
        entry["in_pre_episode_window"] = cur_iso in p_dates
        daily_series.append(entry)

        if ep_occurred:
            ep_notes = "; ".join(
                str(ep.get("notes") or "").strip() for ep in eps if str(ep.get("notes") or "").strip()
            )
            episode_log.append({
                "date": cur_iso,
                "linked_episode_count": linked_cnt,
                "unlogged_episode_flag": unlogged,
                "pressure_score": entry["pressure_score"],
                "band": entry["band"],
                "band_label": entry["band_label"],
                "short_note": entry["short_note"],
                "episode_notes": ep_notes or None,
                "hrv_overnight": hrv_val,
                "avg_stress": stress_val,
            })

    return {
        "days": days,
        "from_date": from_iso,
        "to_date": to_iso,
        "timezone": tz_name,
        "generated_at": datetime.now(tz_info).isoformat(),
        "metrics_catalog": resilience_constants.RESILIENCE_METRICS,
        "bands_catalog": resilience_constants.RESILIENCE_BANDS,
        "totals": {
            "checkins_count": len(checkins),
            "episode_days_count": len(e_set),
            "high_strain_days_count": high_strain_days_count,
            "deload_overridden_count": overridden_count,
        },
        "pre_episode_analysis": {
            "status": analysis_status,
            "episode_days_count": len(e_set),
            "pre_episode_days_count": len(p_dates),
            "baseline_days_count": len(b_dates),
            "pre_episode_avg": pre_avg,
            "baseline_avg": base_avg,
            "deltas": deltas,
        },
        "top_strain_drivers": top_strain_drivers,
        "deload_stats": {
            "suggested_count": suggested_count,
            "overridden_count": overridden_count,
        },
        "episode_log": episode_log,
        "daily_series": daily_series,
    }


def _csv_safe(val: Any) -> str:
    if val is None:
        return ""
    s = str(val)
    stripped = s.lstrip()
    if stripped and stripped[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


def serialize_clinical_summary_csv(summary: Dict[str, Any]) -> str:
    """Serialize clinical resilience summary to RFC-4180 CSV with canonical metric headers."""
    buf = io.StringIO()
    writer = csv.writer(buf, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    metric_headers = [m["label"] for m in resilience_constants.RESILIENCE_METRICS]
    writer.writerow([
        "Date",
        "Pressure Score",
        "Band",
        *metric_headers,
        "Garmin Overnight HRV (ms)",
        "Garmin Avg Stress",
        "Episode Occurred",
        "Linked Episode Count",
        "Deload Overridden",
        "Short Note",
    ])

    for row in summary.get("daily_series") or []:
        if not row.get("has_checkin") and not row.get("episode_occurred") and not row.get("deload_overridden"):
            continue
        metric_vals = [
            row.get(m["key"]) if row.get(m["key"]) is not None else ""
            for m in resilience_constants.RESILIENCE_METRICS
        ]
        writer.writerow([
            _csv_safe(row.get("date")),
            row.get("pressure_score") if row.get("pressure_score") is not None else "",
            _csv_safe(row.get("band_label") or ""),
            *metric_vals,
            row.get("hrv_overnight") if row.get("hrv_overnight") is not None else "",
            row.get("avg_stress") if row.get("avg_stress") is not None else "",
            "Yes" if row.get("episode_occurred") else "No",
            int(row.get("linked_episode_count") or 0),
            "Yes" if row.get("deload_overridden") else "No",
            _csv_safe(row.get("short_note") or ""),
        ])

    return buf.getvalue()
