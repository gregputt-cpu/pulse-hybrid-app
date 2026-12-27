"""Backend tests for Holiday / Pause Tracking Mode (v6.45)."""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import sys
import tempfile
from datetime import timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TMP_DIR = tempfile.mkdtemp(prefix="pulse_holiday_be_")
os.environ["DATA_DIR"] = TMP_DIR
os.environ["PULSE_API_SECRET"] = "test-secret"

import analytics_service  # noqa: E402
import db  # noqa: E402
import main  # noqa: E402
from time_utils import uk_now  # noqa: E402


async def _asgi_request(method: str, path: str, body: dict | None = None, headers: dict | None = None):
    raw_body = json.dumps(body).encode("utf-8") if body is not None else b""
    req_headers = [(b"host", b"testserver")]
    for k, v in (headers or {}).items():
        req_headers.append((k.lower().encode("latin-1"), v.encode("latin-1")))
    if body is not None:
        req_headers.append((b"content-type", b"application/json"))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("latin-1"),
        "query_string": b"",
        "root_path": "",
        "headers": req_headers,
        "client": ("127.0.0.1", 54321),
        "server": ("testserver", 80),
    }

    sent = False

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": raw_body, "more_body": False}
        return {"type": "http.disconnect"}

    status_code = 500
    chunks: list[bytes] = []

    async def send(msg):
        nonlocal status_code
        if msg["type"] == "http.response.start":
            status_code = msg["status"]
        elif msg["type"] == "http.response.body":
            chunks.append(msg.get("body") or b"")

    await main.app(scope, receive, send)
    text = b"".join(chunks).decode("utf-8")
    try:
        return status_code, json.loads(text)
    except Exception:
        return status_code, text


AUTH_HEADERS = {"X-API-Key": "test-secret"}


def run_tests() -> None:
    try:
        db.init_db()
        today_d = uk_now().date()
        today_iso = today_d.isoformat()
        yest_iso = (today_d - timedelta(days=1)).isoformat()
        two_days_ago_iso = (today_d - timedelta(days=2)).isoformat()
        end_iso = (today_d + timedelta(days=2)).isoformat()

        # [1] POST /api/preferences/state validates & saves holiday_mode
        ok_status, ok_data = asyncio.run(
            _asgi_request(
                "POST",
                "/api/preferences/state",
                body={
                    "fields": {
                        "holiday_mode": {
                            "value": {
                                "active": True,
                                "start_date": two_days_ago_iso,
                                "end_date": end_iso,
                                "label": "Christmas Break",
                            },
                            "updated_at_ms": int(uk_now().timestamp() * 1000),
                        }
                    }
                },
                headers=AUTH_HEADERS,
            )
        )
        assert ok_status == 200, f"Expected 200, got {ok_status} {ok_data}"

        bad_range, _ = asyncio.run(
            _asgi_request(
                "POST",
                "/api/preferences/state",
                body={
                    "fields": {
                        "holiday_mode": {
                            "value": {
                                "active": True,
                                "start_date": end_iso,
                                "end_date": two_days_ago_iso,
                                "label": "Bad",
                            },
                            "updated_at_ms": int(uk_now().timestamp() * 1000),
                        }
                    }
                },
                headers=AUTH_HEADERS,
            )
        )
        assert bad_range == 422, f"Expected 422 for end_date < start_date, got {bad_range}"

        bad_bool, _ = asyncio.run(
            _asgi_request(
                "POST",
                "/api/preferences/state",
                body={
                    "fields": {
                        "holiday_mode": {
                            "value": {"active": "yes"},
                            "updated_at_ms": int(uk_now().timestamp() * 1000),
                        }
                    }
                },
                headers=AUTH_HEADERS,
            )
        )
        assert bad_bool == 422, f"Expected 422 for non-bool active, got {bad_bool}"
        print("PASS [1] holiday_mode Preference Validation & Cloud Sync")

        # [2] compute_holiday_mode_status handles active, 48h post-holiday shield, and expired
        st_active = analytics_service.compute_holiday_mode_status(None, today_iso)
        assert st_active["active_today"] is True
        assert st_active["scale_shield_active"] is True
        assert two_days_ago_iso in st_active["excluded_food_dates"]
        assert yest_iso in st_active["excluded_tdee_dates"]

        st_post = analytics_service.compute_holiday_mode_status(
            {"active": True, "start_date": two_days_ago_iso, "end_date": yest_iso, "label": "Xmas"},
            today_iso,
        )
        assert st_post["active_today"] is False
        assert st_post["post_holiday_shield"] is True
        assert st_post["scale_shield_active"] is True
        assert st_post["shield_hours_remaining"] == 48

        st_after = analytics_service.compute_holiday_mode_status(
            {"active": True, "start_date": (today_d - timedelta(days=5)).isoformat(), "end_date": (today_d - timedelta(days=3)).isoformat()},
            today_iso,
        )
        assert st_after["active_today"] is False
        assert st_after["post_holiday_shield"] is False
        assert st_after["scale_shield_active"] is False
        print("PASS [2] Holiday Mode Active, 48h Post-Holiday Shield & Expiry Windows")

        # [3] Adaptive TDEE excludes holiday weigh-ins & food rows
        renpho_rows = [
            {"date_str": (today_d - timedelta(days=i)).isoformat(), "timestamp": (today_d - timedelta(days=i)).isoformat() + "T08:00:00", "weight_kg": 97.0 if i > 2 else 102.0}
            for i in range(10, -1, -1)
        ]
        nut_rows = [
            {"date_str": (today_d - timedelta(days=i)).isoformat(), "calories": 2100 if i > 2 else 4500}
            for i in range(10, 0, -1)
        ]
        tdee = analytics_service.compute_adaptive_tdee({}, renpho_rows, nut_rows, today_iso)
        assert tdee["status"] == "ready" or tdee["weigh_ins_count"] == 8, f"Holiday weigh-ins must be excluded from TDEE: {tdee}"
        assert tdee["weigh_ins_count"] == 8, f"Expected 8 non-holiday weigh-ins, got {tdee['weigh_ins_count']}"
        print("PASS [3] Adaptive TDEE Excludes Holiday Weigh-Ins & Intake")

        # [4] recalculate_nutrition pauses plateau_kcal_trim during Holiday Mode
        state = {"nutrition": {"base_calorie_target": 2092, "base_protein_target_g": 200}, "garmin": {"active_calories": 0}}
        prefs = {
            "plateau_kcal_trim": {"value": {"active": True, "trim_kcal": 250, "effective_from": ""}},
            "holiday_mode": {"value": {"active": True, "start_date": two_days_ago_iso, "end_date": end_iso, "label": "Christmas Break"}},
        }
        analytics_service.recalculate_nutrition(state, date_str=today_iso, pref_fields=prefs)
        assert state["nutrition"]["plateau_trim"]["applied_today"] is False
        assert state["nutrition"]["calorie_target"] == 2092
        assert state["nutrition"]["holiday_mode"]["active_today"] is True
        print("PASS [4] recalculate_nutrition Pauses Plateau Cut During Holiday Mode")

        # [5] Flex Refeed tags holiday days 'holiday' & enables holiday_mode Scale Shield
        flex = analytics_service.compute_flex_refeed_status(state, renpho_rows, nut_rows, [], today_str=today_iso)
        assert flex["scale_shield"]["active"] is True
        assert flex["scale_shield"]["claim_mode"] == "holiday_mode"
        holiday_chips = [c for c in flex["streak"]["day_chips"] if c["date"] in (two_days_ago_iso, yest_iso)]
        assert len(holiday_chips) == 2 and all(c["state"] == "holiday" for c in holiday_chips), f"Expected holiday chips, got {holiday_chips}"
        print("PASS [5] Flex Refeed Tags Holiday Days & Activates Holiday Scale Shield")

        # [6] compute_mesocycle_status & GET /api/analytics/summary handle list fatigued_markers (no 500)
        meso = analytics_service.compute_mesocycle_status(
            state,
            [],
            [],
            {"status": "caution", "fatigued_markers": ["Sleep 53 (<68)"]},
            today_iso,
        )
        assert meso["fatigued_markers"] == 1, f"Expected fatigued_markers count 1, got {meso}"
        saved_state = main.load_live_state()
        saved_state.setdefault("garmin", {})["sleep_score"] = 53
        saved_state["garmin"]["recent_activities"] = [
            {
                "name": "Strength_training",
                "date": (today_d - timedelta(days=15)).isoformat() + " 08:00:00",
                "duration_min": 40,
                "calories": 320,
            }
        ]
        main.save_live_state(saved_state)
        sum_status, sum_data = asyncio.run(
            _asgi_request("GET", "/api/analytics/summary", headers=AUTH_HEADERS)
        )
        assert sum_status == 200, f"Expected 200 from /api/analytics/summary, got {sum_status} {sum_data}"
        assert sum_data["mesocycle"]["fatigued_markers"] >= 1, f"Expected >=1 fatigued_markers, got {sum_data.get('mesocycle')}"
        print("PASS [6] Mesocycle & /api/analytics/summary Handle List fatigued_markers")

        # [7] POST /api/preferences/state with holiday_mode immediately updates live_state.nutrition.holiday_mode
        hm_post_status, hm_post_data = asyncio.run(
            _asgi_request(
                "POST",
                "/api/preferences/state",
                body={
                    "fields": {
                        "holiday_mode": {
                            "value": {
                                "active": True,
                                "start_date": two_days_ago_iso,
                                "end_date": yest_iso,
                                "label": "Christmas Break",
                            },
                            "updated_at_ms": int(uk_now().timestamp() * 1000) + 1000,
                        }
                    }
                },
                headers=AUTH_HEADERS,
            )
        )
        assert hm_post_status == 200, f"Expected 200, got {hm_post_status} {hm_post_data}"
        ls_after = main.load_live_state()
        hm_live = (ls_after.get("nutrition") or {}).get("holiday_mode") or {}
        assert hm_live.get("active") is True and hm_live.get("label") == "Christmas Break", hm_live
        assert hm_live.get("post_holiday_shield") is True and hm_live.get("scale_shield_active") is True, hm_live
        print("PASS [7] POST /api/preferences/state Immediately Syncs live_state.nutrition.holiday_mode")
        print("ALL 7 HOLIDAY MODE BACKEND SUITES PASSED")
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)


if __name__ == "__main__":
    run_tests()
