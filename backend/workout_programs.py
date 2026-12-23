"""Structured multi-week workout program definitions, validation, and progression helpers."""

from __future__ import annotations

import copy
import json
import math
from typing import Any, Dict, List, Optional, Tuple


COMMANDO_PROGRAM_ID = "commando-4-move-kb-protocol"

# Exact Pulse catalog IDs mapped from the program specification.
# Reused:
#   kb_russian_swing -> kb_swings
#   bw_dead_bug      -> deadbug_hold (with format="strength" override for rep-based Saturday work)
# Inserted (7):
#   kb_american_swing, kb_spiral_clean_press, kb_hang_power_snatch,
#   kb_bulgarian_split_squat, kb_cossack_squat, bw_side_plank_rotation,
#   mob_worlds_greatest_stretch
COMMANDO_4_MOVE_KB_PROGRAM: Dict[str, Any] = {
    "id": COMMANDO_PROGRAM_ID,
    "name": "Commando 4-Move Kettlebell Protocol",
    "source_url": "https://www.youtube.com/watch?v=eCpN3cgwDMg",
    "equipment": ["single_kettlebell"],
    "default_weight_kg": 20,
    "recommended_weight_range_kg": [16, 24],
    "duration_weeks": 8,
    "sessions_per_week": 4,
    "rest_days_per_week": 3,
    "overuse_warning": (
        "Spread the 4 sessions across the week with 3 rest days. Avoid stacking "
        "unscheduled kettlebell swing sets or running all 4 days back-to-back to "
        "prevent upper-trap tension headaches and load spikes."
    ),
    "progression_plan": [
        {
            "weeks": [1, 2],
            "phase": "Baseline",
            "rule": "Own the movement patterns at target RPE. Keep 1–2 reps in reserve on Strength A.",
        },
        {
            "weeks": [3, 4],
            "phase": "Rep Progression",
            "rule": "Add +1 rep per set on Strength A and Strength B; add +2 rounds to Conditioning EMOM.",
        },
        {
            "weeks": [5, 6],
            "phase": "Density / Load",
            "rule": "Either step up kettlebell weight and reset to Week 1 reps, or add +1 set to Strength A & B.",
        },
        {
            "weeks": [7],
            "phase": "Peak",
            "rule": "Hit highest volume/intensity of the block while maintaining crisp hinge and lockout mechanics.",
        },
        {
            "weeks": [8],
            "phase": "Deload",
            "rule": "Drop 1 set from every exercise across all sessions; prioritize speed, control, and mobility.",
        },
    ],
    "exercises": [
        {
            "id": "kb_swings",
            "program_exercise_id": "kb_russian_swing",
            "name": "Russian Kettlebell Swing",
            "pattern": "hinge_swing",
            "unilateral": False,
            "reused_from_catalog": True,
            "cues": [
                "Hip hinge, not a squat—load the hamstrings on the backswing.",
                "Snap the hips explosively to drive the bell to chest height.",
            ],
        },
        {
            "id": "kb_american_swing",
            "program_exercise_id": "kb_american_swing",
            "name": "American Kettlebell Swing",
            "pattern": "hinge_swing",
            "unilateral": False,
            "reused_from_catalog": False,
            "cues": [
                "Pull in and punch overhead into a stacked straight-line lockout.",
                "Brace the core hard at the top; avoid hyperextending the lower back.",
            ],
        },
        {
            "id": "kb_spiral_clean_press",
            "program_exercise_id": "kb_spiral_clean_press",
            "name": "Spiral Clean and Press",
            "pattern": "rotational_clean_press",
            "unilateral": True,
            "reused_from_catalog": False,
            "cues": [
                "Start with the bell outside the foot; rotate across connecting pelvis and ribcage.",
                "Feel the lat and glute coil like a spring, then fire dynamically into an overhead press.",
            ],
        },
        {
            "id": "kb_hang_power_snatch",
            "program_exercise_id": "kb_hang_power_snatch",
            "name": "Hang Power Snatch",
            "pattern": "explosive_power",
            "unilateral": True,
            "reused_from_catalog": False,
            "cues": [
                "Drive power from the hips—pull and punch through into a clean overhead lockout.",
                "Resist lateral trunk shift under unilateral overhead load.",
            ],
        },
        {
            "id": "kb_bulgarian_split_squat",
            "program_exercise_id": "kb_bulgarian_split_squat",
            "name": "Bulgarian Split Squat (Kettlebell)",
            "pattern": "unilateral_squat",
            "unilateral": True,
            "reused_from_catalog": False,
            "cues": [
                "Rear foot elevated; hold bell in contralateral rack (for depth) or suitcase position.",
                "Control the eccentric and drive through the working glute; adjust stance depth as needed for knee comfort.",
            ],
        },
        {
            "id": "kb_cossack_squat",
            "program_exercise_id": "kb_cossack_squat",
            "name": "Cossack Squat (Kettlebell)",
            "pattern": "lateral_squat_mobility",
            "unilateral": True,
            "reused_from_catalog": False,
            "cues": [
                "Take a wide stance and hold the bell tight to the chest (or use bodyweight on mobility days).",
                "Sink as low as possible to one side while keeping the opposite foot flat on the floor.",
            ],
        },
        {
            "id": "deadbug_hold",
            "program_exercise_id": "bw_dead_bug",
            "name": "Dead Bug",
            "pattern": "core_stability",
            "unilateral": True,
            "reused_from_catalog": True,
            "cues": [
                "Press lower back firmly into the floor throughout.",
                "Extend opposite arm and leg slowly while exhaling.",
            ],
        },
        {
            "id": "bw_side_plank_rotation",
            "program_exercise_id": "bw_side_plank_rotation",
            "name": "Side Plank with Thoracic Rotation",
            "pattern": "core_rotation",
            "unilateral": True,
            "reused_from_catalog": False,
            "cues": [
                "Maintain stacked hips and shoulders; thread the top arm underneath and open smoothly.",
            ],
        },
        {
            "id": "mob_worlds_greatest_stretch",
            "program_exercise_id": "mob_worlds_greatest_stretch",
            "name": "World's Greatest Stretch",
            "pattern": "mobility",
            "unilateral": True,
            "reused_from_catalog": False,
            "cues": [
                "Deep lunge, drop inside elbow toward the instep, then rotate the chest open to the ceiling.",
            ],
        },
    ],
    "weekly_schedule": [
        {
            "day": "Monday",
            "session_id": "strength_a",
            "title": "Strength A (High Intensity)",
            "type": "strength",
            "target_rpe": 8.5,
            "notes": "Hardest session of the week. Work close to failure (1–2 RIR), never to form breakdown.",
            "blocks": [
                {
                    "exercise_id": "kb_spiral_clean_press",
                    "sets": 3,
                    "reps": 8,
                    "per_side": True,
                    "rest_sec": 90,
                    "tempo": "X-0-1-0",
                },
                {
                    "exercise_id": "kb_bulgarian_split_squat",
                    "sets": 3,
                    "reps": 8,
                    "per_side": True,
                    "rest_sec": 90,
                    "tempo": "3-1-1-0",
                },
                {
                    "exercise_id": "kb_hang_power_snatch",
                    "sets": 3,
                    "reps": 8,
                    "per_side": True,
                    "rest_sec": 90,
                    "tempo": "X-0-1-0",
                },
                {
                    "exercise_id": "kb_american_swing",
                    "sets": 3,
                    "reps": 12,
                    "per_side": False,
                    "rest_sec": 75,
                    "tempo": "X-0-1-0",
                },
            ],
        },
        {
            "day": "Tuesday",
            "session_id": "conditioning",
            "title": "Conditioning",
            "type": "conditioning",
            "target_rpe": 8.0,
            "notes": "Focused ballistic work and lateral movement. Keep reps crisp; stop a round if hinge mechanics degrade.",
            "blocks": [
                {
                    "exercise_id": "kb_swings",
                    "program_exercise_id": "kb_russian_swing",
                    "format": "EMOM",
                    "sets": 10,
                    "reps": 15,
                    "per_side": False,
                    "interval_sec": 60,
                    "notes": "150 total swings in 10 minutes",
                },
                {
                    "exercise_id": "kb_hang_power_snatch",
                    "sets": 4,
                    "reps": 6,
                    "per_side": True,
                    "rest_sec": 60,
                    "tempo": "X-0-1-0",
                },
                {
                    "exercise_id": "kb_cossack_squat",
                    "sets": 3,
                    "reps": 6,
                    "per_side": True,
                    "rest_sec": 60,
                    "tempo": "3-1-1-0",
                },
            ],
        },
        {
            "day": "Wednesday",
            "session_id": "rest_1",
            "title": "Rest Day",
            "type": "rest",
        },
        {
            "day": "Thursday",
            "session_id": "strength_b",
            "title": "Strength B (Volume-Matched, Lower Intensity)",
            "type": "strength",
            "target_rpe": 7.0,
            "notes": "Same bell weight and exact total volume as Strength A, achieved via fewer reps per set and +1 extra set.",
            "blocks": [
                {
                    "exercise_id": "kb_spiral_clean_press",
                    "sets": 4,
                    "reps": 6,
                    "per_side": True,
                    "rest_sec": 75,
                    "tempo": "X-0-1-0",
                },
                {
                    "exercise_id": "kb_bulgarian_split_squat",
                    "sets": 4,
                    "reps": 6,
                    "per_side": True,
                    "rest_sec": 75,
                    "tempo": "3-1-1-0",
                },
                {
                    "exercise_id": "kb_hang_power_snatch",
                    "sets": 4,
                    "reps": 6,
                    "per_side": True,
                    "rest_sec": 75,
                    "tempo": "X-0-1-0",
                },
                {
                    "exercise_id": "kb_american_swing",
                    "sets": 4,
                    "reps": 9,
                    "per_side": False,
                    "rest_sec": 60,
                    "tempo": "X-0-1-0",
                },
            ],
        },
        {
            "day": "Friday",
            "session_id": "rest_2",
            "title": "Rest Day",
            "type": "rest",
        },
        {
            "day": "Saturday",
            "session_id": "core_mobility",
            "title": "Core, Bodyweight & Mobility",
            "type": "mobility_core",
            "target_rpe": 6.5,
            "notes": "Durability and active recovery session. Use light load or bodyweight on Cossack squats.",
            "blocks": [
                {
                    "exercise_id": "kb_cossack_squat",
                    "sets": 3,
                    "reps": 8,
                    "per_side": True,
                    "rest_sec": 60,
                    "tempo": "3-2-1-0",
                    "load_override": "bodyweight_or_light",
                },
                {
                    "exercise_id": "deadbug_hold",
                    "program_exercise_id": "bw_dead_bug",
                    "format": "strength",
                    "sets": 3,
                    "reps": 10,
                    "per_side": True,
                    "rest_sec": 45,
                    "tempo": "3-1-3-0",
                },
                {
                    "exercise_id": "bw_side_plank_rotation",
                    "format": "strength",
                    "sets": 3,
                    "reps": 8,
                    "per_side": True,
                    "rest_sec": 45,
                    "tempo": "2-1-2-0",
                },
                {
                    "exercise_id": "mob_worlds_greatest_stretch",
                    "format": "strength",
                    "sets": 2,
                    "reps": 6,
                    "per_side": True,
                    "rest_sec": 30,
                    "tempo": "slow_controlled",
                },
            ],
        },
        {
            "day": "Sunday",
            "session_id": "rest_3",
            "title": "Rest Day",
            "type": "rest",
        },
    ],
}

DEFAULT_WORKOUT_PROGRAMS: Tuple[Dict[str, Any], ...] = (COMMANDO_4_MOVE_KB_PROGRAM,)


def _safe_json_loads(raw: Any, fallback: Any) -> Any:
    if isinstance(raw, (list, dict)):
        return copy.deepcopy(raw)
    if not raw or not isinstance(raw, str):
        return copy.deepcopy(fallback)
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, type(fallback)) else copy.deepcopy(fallback)
    except Exception:
        return copy.deepcopy(fallback)


def resolve_week_phase(program: Dict[str, Any], week: int) -> Dict[str, Any]:
    """Return the active phase & progression rule for week (1..duration_weeks)."""
    duration = int(program.get("duration_weeks") or 8)
    clamped = max(1, min(duration, int(week or 1)))
    plan = program.get("progression_plan") or []
    for item in plan:
        weeks = item.get("weeks") or []
        if clamped in weeks:
            return {
                "week": clamped,
                "phase": str(item.get("phase") or "Baseline"),
                "rule": str(item.get("rule") or ""),
                "weeks": [int(w) for w in weeks],
            }
    if plan:
        fallback = plan[0]
        return {
            "week": clamped,
            "phase": str(fallback.get("phase") or "Baseline"),
            "rule": str(fallback.get("rule") or ""),
            "weeks": [int(w) for w in (fallback.get("weeks") or [clamped])],
        }
    return {"week": clamped, "phase": "Baseline", "rule": "", "weeks": [clamped]}


def _effective_block_values(
    session_id: str,
    block_idx: int,
    block: Dict[str, Any],
    base_weight_kg: float,
    block_overrides: Dict[str, Any],
) -> Dict[str, Any]:
    key = f"{session_id}:{block_idx}"
    ov = block_overrides.get(key) if isinstance(block_overrides.get(key), dict) else {}
    sets = int(ov.get("sets") if ov.get("sets") is not None else block.get("sets", 0))
    reps = int(ov.get("reps") if ov.get("reps") is not None else block.get("reps", 0))
    rest_sec = int(
        ov.get("rest_sec")
        if ov.get("rest_sec") is not None
        else block.get("rest_sec", block.get("interval_sec", 60))
    )
    weight_kg = float(
        ov.get("weight_kg") if ov.get("weight_kg") is not None else base_weight_kg
    )
    return {
        "exercise_id": str(block.get("exercise_id") or ""),
        "sets": max(1, sets),
        "reps": max(1, reps),
        "rest_sec": max(0, rest_sec),
        "weight_kg": round(weight_kg, 2),
        "per_side": bool(block.get("per_side", False)),
    }


def compute_volume_parity(
    strength_a_blocks: List[Dict[str, Any]],
    strength_b_blocks: List[Dict[str, Any]],
    base_weight_kg: float = 20.0,
    block_overrides: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Compare Strength A vs Strength B total rep volume, set/rep structure, and weight parity."""
    ov = block_overrides if isinstance(block_overrides, dict) else {}
    a_by_ex: Dict[str, Dict[str, Any]] = {}
    b_by_ex: Dict[str, Dict[str, Any]] = {}
    for idx, blk in enumerate(strength_a_blocks or []):
        eff = _effective_block_values("strength_a", idx, blk, base_weight_kg, ov)
        a_by_ex[eff["exercise_id"]] = eff
    for idx, blk in enumerate(strength_b_blocks or []):
        eff = _effective_block_values("strength_b", idx, blk, base_weight_kg, ov)
        b_by_ex[eff["exercise_id"]] = eff

    rows: List[Dict[str, Any]] = []
    all_matched = True
    same_weight = True
    total_a = 0
    total_b = 0

    for ex_id, a_eff in a_by_ex.items():
        b_eff = b_by_ex.get(ex_id)
        if not b_eff:
            all_matched = False
            continue
        vol_a = a_eff["sets"] * a_eff["reps"]
        vol_b = b_eff["sets"] * b_eff["reps"]
        total_a += vol_a
        total_b += vol_b
        weight_match = abs(a_eff["weight_kg"] - b_eff["weight_kg"]) < 1e-6
        volume_match = vol_a == vol_b
        extra_set_ok = b_eff["sets"] == a_eff["sets"] + 1
        lower_reps_ok = b_eff["reps"] < a_eff["reps"]
        if not weight_match:
            same_weight = False
        if not (volume_match and extra_set_ok and lower_reps_ok and weight_match):
            all_matched = False
        rows.append(
            {
                "exercise_id": ex_id,
                "strength_a_sets": a_eff["sets"],
                "strength_a_reps": a_eff["reps"],
                "strength_a_volume": vol_a,
                "strength_a_weight_kg": a_eff["weight_kg"],
                "strength_b_sets": b_eff["sets"],
                "strength_b_reps": b_eff["reps"],
                "strength_b_volume": vol_b,
                "strength_b_weight_kg": b_eff["weight_kg"],
                "volume_matched": volume_match,
                "extra_set_matched": extra_set_ok,
                "lower_intensity_matched": lower_reps_ok,
                "weight_matched": weight_match,
            }
        )

    return {
        "all_matched": all_matched and len(rows) > 0,
        "same_weight": same_weight,
        "strength_a_total_reps": total_a,
        "strength_b_total_reps": total_b,
        "exercises": rows,
    }


def _finite_number(val: Any, field: str, lo: float, hi: float) -> float:
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        raise ValueError(f"{field} must be a number")
    num = float(val)
    if not math.isfinite(num) or num < lo or num > hi:
        raise ValueError(f"{field} must be between {lo} and {hi}")
    return num


def sanitize_program_config_update(
    payload: Any,
    duration_weeks: int = 8,
) -> Dict[str, Any]:
    """Validate and normalize PUT /api/programs/{program_id}/config payloads."""
    if not isinstance(payload, dict):
        raise ValueError("Request body must be a JSON object")

    updates: Dict[str, Any] = {}

    if "active_week" in payload and payload["active_week"] is not None:
        raw_w = payload["active_week"]
        if isinstance(raw_w, bool) or not isinstance(raw_w, (int, float)):
            raise ValueError("active_week must be an integer")
        w_num = float(raw_w)
        if not math.isfinite(w_num) or int(w_num) != w_num or not (1 <= int(w_num) <= duration_weeks):
            raise ValueError(f"active_week must be an integer in 1..{duration_weeks}")
        updates["active_week"] = int(w_num)

    if "user_weight_kg" in payload and payload["user_weight_kg"] is not None:
        w_kg = _finite_number(payload["user_weight_kg"], "user_weight_kg", 4.0, 60.0)
        updates["user_weight_kg"] = round(w_kg, 2)

    if "block_overrides" in payload and payload["block_overrides"] is not None:
        raw_ov = payload["block_overrides"]
        if not isinstance(raw_ov, dict) or len(raw_ov) > 64:
            raise ValueError("block_overrides must be an object with at most 64 entries")
        clean_ov: Dict[str, Dict[str, Any]] = {}
        allowed_override_keys = {
            "sets": (1, 30, True),
            "reps": (1, 100, True),
            "rest_sec": (0, 600, True),
            "interval_sec": (10, 600, True),
            "weight_kg": (0.0, 60.0, False),
        }
        for bkey, entry in raw_ov.items():
            if not isinstance(bkey, str) or ":" not in bkey or len(bkey) > 64:
                raise ValueError(f"Invalid block_overrides key: {bkey}")
            if not isinstance(entry, dict):
                raise ValueError(f"block_overrides[{bkey}] must be an object")
            clean_entry: Dict[str, Any] = {}
            for fk, fval in entry.items():
                if fk == "load_override":
                    if fval is not None and (not isinstance(fval, str) or len(fval) > 40):
                        raise ValueError(f"block_overrides[{bkey}].load_override must be a string <= 40 chars")
                    if fval is not None:
                        clean_entry[fk] = fval
                    continue
                if fk not in allowed_override_keys:
                    raise ValueError(f"Unsupported block override field: {fk}")
                if fval is None:
                    continue
                lo, hi, is_int = allowed_override_keys[fk]
                num = _finite_number(fval, f"block_overrides[{bkey}].{fk}", lo, hi)
                clean_entry[fk] = int(round(num)) if is_int else round(num, 2)
            if clean_entry:
                clean_ov[bkey] = clean_entry
        updates["block_overrides"] = clean_ov

    if "completed_sessions" in payload and payload["completed_sessions"] is not None:
        raw_comp = payload["completed_sessions"]
        if not isinstance(raw_comp, dict) or len(raw_comp) > 128:
            raise ValueError("completed_sessions must be an object with at most 128 entries")
        clean_comp: Dict[str, bool] = {}
        for ckey, cval in raw_comp.items():
            if not isinstance(ckey, str) or len(ckey) > 64 or not isinstance(cval, bool):
                raise ValueError(f"Invalid completed_sessions entry: {ckey}")
            clean_comp[ckey] = cval
        updates["completed_sessions"] = clean_comp

    if not updates:
        raise ValueError("At least one valid config field is required")
    return updates


def build_program_response(row: Dict[str, Any]) -> Dict[str, Any]:
    """Serialize a workout_programs SQLite row into the API response shape."""
    equipment = _safe_json_loads(row.get("equipment_json"), [])
    progression_plan = _safe_json_loads(row.get("progression_plan_json"), [])
    weekly_schedule = _safe_json_loads(row.get("weekly_schedule_json"), [])
    block_overrides = _safe_json_loads(row.get("block_overrides_json"), {})
    completed_sessions = _safe_json_loads(row.get("completed_sessions_json"), {})
    active_week = int(row.get("active_week") or 1)
    user_weight_kg = float(row.get("user_weight_kg") or row.get("default_weight_kg") or 20.0)
    duration_weeks = int(row.get("duration_weeks") or 8)

    sched_by_id = {s.get("session_id"): s for s in weekly_schedule if isinstance(s, dict)}
    sa_blocks = (sched_by_id.get("strength_a") or {}).get("blocks") or []
    sb_blocks = (sched_by_id.get("strength_b") or {}).get("blocks") or []

    payload = {
        "id": str(row.get("id") or ""),
        "name": str(row.get("name") or ""),
        "source_url": str(row.get("source_url") or ""),
        "equipment": equipment,
        "default_weight_kg": float(row.get("default_weight_kg") or 20.0),
        "recommended_weight_range_kg": [
            float(row.get("recommended_min_kg") or 16.0),
            float(row.get("recommended_max_kg") or 24.0),
        ],
        "duration_weeks": duration_weeks,
        "sessions_per_week": int(row.get("sessions_per_week") or 4),
        "rest_days_per_week": int(row.get("rest_days_per_week") or 3),
        "overuse_warning": str(row.get("overuse_warning") or ""),
        "progression_plan": progression_plan,
        "weekly_schedule": weekly_schedule,
        "active_week": active_week,
        "user_weight_kg": user_weight_kg,
        "block_overrides": block_overrides,
        "completed_sessions": completed_sessions,
        "created_at": str(row.get("created_at") or ""),
        "updated_at": str(row.get("updated_at") or ""),
    }
    payload["active_phase"] = resolve_week_phase(payload, active_week)
    if sa_blocks and sb_blocks:
        payload["volume_parity"] = compute_volume_parity(
            sa_blocks,
            sb_blocks,
            base_weight_kg=user_weight_kg,
            block_overrides=block_overrides,
        )
    return payload
