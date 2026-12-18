"""Shared constants and pressure-score classification for resilience check-ins."""

from typing import Any, Dict, List, Tuple

RESILIENCE_METRICS: List[Dict[str, str]] = [
    {
        "key": "broken_sleep",
        "label": "Broken Sleep",
        "low_label": "Slept straight through",
        "high_label": "Woke & couldn't settle",
    },
    {
        "key": "deep_fatigue",
        "label": "Deep Fatigue",
        "low_label": "Normal, steady energy",
        "high_label": "Bone-tired / wiped out",
    },
    {
        "key": "push_through_urge",
        "label": "Push-Through Urge",
        "low_label": "Listened & eased off",
        "high_label": "Forced through pain",
    },
    {
        "key": "mask_withdrawal",
        "label": "Mask & Withdrawal",
        "low_label": "Fine around people",
        "high_label": "Heavy masking / done",
    },
    {
        "key": "brain_fog_edge",
        "label": "Brain Fog & Edge",
        "low_label": "Clear and steady",
        "high_label": "Foggy / jumpy / on edge",
    },
    {
        "key": "inner_critic",
        "label": "Inner Critic",
        "low_label": "Cut myself slack",
        "high_label": "Relentless / hated praise",
    },
]

RESILIENCE_METRIC_KEYS: List[str] = [m["key"] for m in RESILIENCE_METRICS]

RESILIENCE_METRIC_MAP: Dict[str, Dict[str, str]] = {
    m["key"]: m for m in RESILIENCE_METRICS
}

RESILIENCE_BANDS: Dict[str, Dict[str, Any]] = {
    "steady": {
        "key": "steady",
        "label": "Steady",
        "min": 6,
        "max": 12,
    },
    "building": {
        "key": "building",
        "label": "Building",
        "min": 13,
        "max": 19,
    },
    "high_strain": {
        "key": "high_strain",
        "label": "High Strain",
        "min": 20,
        "max": 30,
    },
}


def classify_pressure_score(score: int) -> Tuple[str, str]:
    """Classify a total resilience pressure score into (band_key, band_label)."""
    value = int(score)
    if value <= 12:
        return ("steady", "Steady")
    if value <= 19:
        return ("building", "Building")
    return ("high_strain", "High Strain")
