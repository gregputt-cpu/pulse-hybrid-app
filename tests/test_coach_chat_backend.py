"""Backend tests for In-App PULSE Performance Coach Chat (Phase 1 + Phase 2 Action Cards)."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path
from unittest.mock import MagicMock, patch

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TMP_DIR = tempfile.mkdtemp(prefix="pulse_coach_chat_be_")
os.environ["DATA_DIR"] = TMP_DIR
os.environ["PULSE_API_SECRET"] = "test-secret"
os.environ.pop("GEMINI_API_KEY", None)

import coach_chat  # noqa: E402
import db  # noqa: E402
import main  # noqa: E402
import state_store  # noqa: E402
from time_utils import uk_today_str  # noqa: E402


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
        today_iso = uk_today_str()

        # Seed realistic live state
        seeded = main.load_live_state()
        seeded["date"] = today_iso
        seeded["garmin"]["sleep_score"] = 81
        seeded["garmin"]["sleep_duration"] = "8h 30m"
        seeded["garmin"]["body_battery"] = 76
        seeded["garmin"]["training_readiness"] = 55
        seeded["garmin"]["resting_hr"] = 49
        seeded["garmin"]["hrv_last_night"] = 47
        seeded["garmin"]["hrv_status"] = "BALANCED"
        seeded["garmin"]["today_activities"] = [
            {
                "id": 25562912884,
                "name": "Hiit",
                "sub_title": "Cardio",
                "date": f"{today_iso} 06:41:27",
                "duration_min": 17.6,
                "calories": 247,
                "avg_hr": 137,
                "max_hr": 171,
                "aerobic_te": 2.5,
                "anaerobic_te": 2.1,
                "hr_samples": [100 + i for i in range(60)],
                "hr_zones": {"z1": 345, "z2": 169, "z3": 195, "z4": 167, "z5": 31},
            }
        ]
        seeded["mnd_logged"] = {
            "date": today_iso,
            "calories": 568,
            "protein_g": 0,
            "carbs_g": 0,
            "fat_g": 30,
            "fiber_g": 0,
            "sodium_mg": 992,
            "water_l": 0.0,
            "sugar_g": 0.0,
            "sat_fat_g": 7.2,
            "source": "live_mynetdiary_cloud",
        }
        seeded["mnd_meals"]["lunch"] = {
            "name": "Lunch",
            "time": "13:00",
            "calories": 568,
            "protein": 0,
            "carbs": 0,
            "fat": 30,
            "items": [
                {"id": "bad_mack_1", "name": "Skinless & Boneless Mackerel Fillets in Brine", "cals": 568, "p": 0, "c": 0, "f": 30}
            ],
        }
        seeded["strength_prescriptions"]["custom_1797834143116"] = {
            "weight": 22.5,
            "reps": 8,
            "e1rm": 50.7,
            "last_logged_weight": 20,
            "last_logged_reps": 8,
            "status": "progressed",
        }
        main.save_live_state(seeded)

        # [1] Context builder compact & downsampled hr_trace
        ctx = coach_chat.build_coach_context(seeded, db_module=db)
        ctx_json = json.dumps(ctx, allow_nan=False)
        assert len(ctx_json) < 30000, f"Context JSON unexpectedly huge: {len(ctx_json)}"
        assert len(ctx["workouts_recent"]["garmin_activities"][0]["hr_trace"]) == 20
        assert ctx["vitals_today"]["sleep_score"] == 81
        assert len(ctx["resilience"]["missing_dates_last_7d"]) == 7
        print("PASS [1] build_coach_context() Snapshot & HR Trace Downsampling")

        # [2] Fallback reply when GEMINI_API_KEY is unset
        st_fb, fb = asyncio.run(
            _asgi_request("POST", "/api/coach/chat/send", body={"message": "How am I looking today?"}, headers=AUTH_HEADERS)
        )
        assert st_fb == 200, f"Expected 200, got {st_fb} {fb}"
        assert fb["engine"] == "deterministic_fallback"
        assert fb["fallback_reason"] == "api_key_not_configured"
        assert fb["ai_configured"] is False
        assert "GEMINI_API_KEY" in fb["assistant_message"]["content"]
        assert "81" in fb["assistant_message"]["content"]
        print("PASS [2] Deterministic Fallback Without GEMINI_API_KEY")

        # [3] Mocked Gemini multimodal send + action validation & invalid action filtering
        tiny_png = base64.b64encode(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR").decode("ascii")
        mock_gemini_payload = {
            "reply": "Great session! I proposed all 7 updates below — tap Apply on any card you want.",
            "proposed_actions": [
                {
                    "action_type": "set_injuries",
                    "title": "Enable Elbows Guardrail",
                    "summary": "Turns on elbows guardrail.",
                    "payload_json": json.dumps({"elbows": True, "notes": "Right elbow tender"}),
                },
                {
                    "action_type": "set_diet_strategy",
                    "title": "Switch to Balanced",
                    "summary": "Sets diet strategy to balanced.",
                    "payload_json": json.dumps({"diet_strategy": "balanced"}),
                },
                {
                    "action_type": "set_holiday_mode",
                    "title": "Extend Holiday Mode",
                    "summary": "Pauses food logs through today.",
                    "payload_json": json.dumps({"active": True, "start_date": "2026-12-24", "end_date": today_iso, "label": "Holiday Break"}),
                },
                {
                    "action_type": "log_resilience_checkin",
                    "title": "Log Today's Resilience",
                    "summary": "Logs score 10 (Steady).",
                    "payload_json": json.dumps({
                        "checkin_date": today_iso,
                        "broken_sleep": 2, "deep_fatigue": 2, "push_through_urge": 1,
                        "mask_withdrawal": 2, "brain_fog_edge": 1, "inner_critic": 2,
                        "short_note": "Feeling solid", "unlogged_episode_flag": False,
                    }),
                },
                {
                    "action_type": "evil_drop_db",
                    "title": "Should Be Dropped",
                    "summary": "Not allowed",
                    "payload_json": "{}",
                },
            ],
        }
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "candidates": [{"content": {"parts": [{"text": json.dumps(mock_gemini_payload)}]}}]
        }

        with patch.dict(os.environ, {"GEMINI_API_KEY": "fake-key-for-test", "GEMINI_COACH_MODEL": "gemini-3.8-flash"}), \
             patch("coach_chat.requests.post", return_value=mock_resp) as mock_post:
            st_ai, ai = asyncio.run(
                _asgi_request(
                    "POST",
                    "/api/coach/chat/send",
                    body={
                        "message": "Analyze my photo and protect my elbow",
                        "image_base64": tiny_png,
                        "image_mime": "image/png",
                    },
                    headers=AUTH_HEADERS,
                )
            )
            assert st_ai == 200, f"Expected 200, got {st_ai} {ai}"
            assert ai["engine"] == "ai"
            assert ai["model_id"] == "gemini-3.8-flash"
            # Verify multimodal inline_data was forwarded to Gemini
            sent_body = mock_post.call_args.kwargs["json"]
            user_parts = sent_body["contents"][-1]["parts"]
            assert any("inline_data" in p and p["inline_data"]["mime_type"] == "image/png" for p in user_parts)

        a_msg = ai["assistant_message"]
        assert len(a_msg["proposed_actions"]) == 4, f"Expected 4 valid actions (invalid dropped), got {a_msg['proposed_actions']}"

        # Apply first 4 actions + test double-apply idempotency
        for act in a_msg["proposed_actions"]:
            ap_st, ap = asyncio.run(
                _asgi_request(
                    "POST",
                    "/api/coach/chat/apply-action",
                    body={"message_id": a_msg["id"], "action_id": act["id"]},
                    headers=AUTH_HEADERS,
                )
            )
            assert ap_st == 200 and ap["success"] is True and ap["already_applied"] is False, ap

        # Re-apply first action -> already_applied True
        first_act = a_msg["proposed_actions"][0]
        dup_st, dup = asyncio.run(
            _asgi_request(
                "POST",
                "/api/coach/chat/apply-action",
                body={"message_id": a_msg["id"], "action_id": first_act["id"]},
                headers=AUTH_HEADERS,
            )
        )
        assert dup_st == 200 and dup["already_applied"] is True
        print("PASS [3] Mocked Gemini Multimodal + 4 Actions Applied & Idempotent Guard")

        # Test remaining 3 actions (annotate_activity, replace_mnd_item, override_prescription)
        extra_msg = db.save_coach_chat_message({
            "id": "cmsg_a_extra",
            "role": "assistant",
            "content": "Here are 3 more fixes.",
            "engine": "ai",
            "proposed_actions": [
                {
                    "id": "act_ann",
                    "action_type": "annotate_activity",
                    "title": "Annotate HIIT",
                    "summary": "Updates HIIT note.",
                    "payload": {"activity_id": "25562912884", "user_text": "2H Out & About 24kg (no curls/tri ext)"},
                },
                {
                    "id": "act_mnd",
                    "action_type": "replace_mnd_item",
                    "title": "Fix Mackerel Macros",
                    "summary": "Replaces 0g-protein entry.",
                    "payload": {
                        "date": today_iso,
                        "meal_category": "lunch",
                        "remove_item": {"id": "bad_mack_1", "name": "Skinless & Boneless Mackerel Fillets in Brine", "cals": 568, "p": 0, "c": 0, "f": 30},
                        "logged_item": {"name": "Morrisons Mackerel (4 cans)", "cals": 564, "p": 73, "c": 1, "f": 30},
                    },
                },
                {
                    "id": "act_rx",
                    "action_type": "override_prescription",
                    "title": "Reset OHP Target",
                    "summary": "Resets Seated Barbell OHP to 40kg x 8.",
                    "payload": {"exercise_id": "custom_1797834143116", "weight": 40.0, "reps": 8},
                },
            ],
            "applied_actions": {},
        })
        for aid in ("act_ann", "act_mnd", "act_rx"):
            ap_st, ap = asyncio.run(
                _asgi_request(
                    "POST",
                    "/api/coach/chat/apply-action",
                    body={"message_id": extra_msg["id"], "action_id": aid},
                    headers=AUTH_HEADERS,
                )
            )
            assert ap_st == 200 and ap["success"] is True, f"Action {aid} failed: {ap_st} {ap}"

        # Verify all 7 mutations persisted cleanly
        final_state = main.load_live_state()
        assert final_state["injuries"]["elbows"] is True
        assert final_state["nutrition"]["holiday_mode"]["active_today"] is True
        assert final_state["garmin"]["today_activities"][0]["sub_title"] == "2H Out & About 24kg (no curls/tri ext)"
        assert final_state["mnd_logged"]["calories"] == 564
        assert final_state["mnd_logged"]["protein_g"] == 73
        rx_ohp = final_state["strength_prescriptions"]["custom_1797834143116"]
        assert rx_ohp["weight"] == 40 and rx_ohp["reps"] == 8 and rx_ohp["e1rm"] == 50.7, f"PR e1RM must be preserved: {rx_ohp}"
        saved_res = db.get_coach_chat_messages(limit=20)
        assert len(saved_res) >= 3
        print("PASS [4] Remaining 3 Actions (annotate, replace_mnd_item, override_prescription w/ PR preserved)")

        # [5] Clear history
        clr_st, clr = asyncio.run(_asgi_request("POST", "/api/coach/chat/clear", headers=AUTH_HEADERS))
        assert clr_st == 200 and clr["deleted"] >= 3
        hist_st, hist = asyncio.run(_asgi_request("GET", "/api/coach/chat/history", headers=AUTH_HEADERS))
        assert hist_st == 200 and hist["count"] == 0
        print("PASS [5] History Retrieval & Clear")

        # [6] Automatic model failover on 503 & ReadTimeout + LOW thinkingConfig
        import requests as _requests
        fail_503 = MagicMock()
        fail_503.status_code = 503
        ok_failover = MagicMock()
        ok_failover.status_code = 200
        ok_failover.json.return_value = {
            "candidates": [{"content": {"parts": [{"text": json.dumps({"reply": "Recovered via failover.", "proposed_actions": []})}]}}]
        }
        with patch.dict(os.environ, {"GEMINI_API_KEY": "fake-key-for-test"}, clear=False):
            os.environ.pop("GEMINI_COACH_MODEL", None)
            os.environ.pop("GEMINI_COACH_FALLBACK_MODELS", None)
            expected_chain = coach_chat.get_model_chain()
            assert len(expected_chain) >= 3, f"Expected >=3 models in chain, got {expected_chain}"
            with patch(
                "coach_chat.requests.post",
                side_effect=[fail_503, _requests.exceptions.ReadTimeout("timed out"), ok_failover],
            ) as mock_fo:
                st_fo, fo = asyncio.run(
                    _asgi_request("POST", "/api/coach/chat/send", body={"message": "Check failover"}, headers=AUTH_HEADERS)
                )
                assert st_fo == 200, f"Expected 200, got {st_fo} {fo}"
                assert fo["engine"] == "ai", f"Expected AI engine after failover, got {fo}"
                assert fo["model_id"] == expected_chain[2], f"Expected 3rd model {expected_chain[2]}, got {fo['model_id']}"
                assert mock_fo.call_count == 3, f"Expected 3 attempts, got {mock_fo.call_count}"
                sent_gcfg = mock_fo.call_args_list[0].kwargs["json"]["generationConfig"]
                assert sent_gcfg.get("thinkingConfig", {}).get("thinkingLevel") == "LOW", f"Expected LOW thinkingLevel, got {sent_gcfg}"
        print("PASS [6] Automatic Model Failover on 503 / ReadTimeout & LOW thinkingConfig")
        print("ALL 6 COACH CHAT BACKEND SUITES PASSED")
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)


if __name__ == "__main__":
    run_tests()
