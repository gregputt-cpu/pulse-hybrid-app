"""Backend tests for v6.50 Evening Resilience Web Push Reminders & VAPID service."""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import sys
import tempfile
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from py_vapid import Vapid
from pywebpush import WebPushException

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TMP_DIR = tempfile.mkdtemp(prefix="pulse_push_be_")
os.environ["DATA_DIR"] = TMP_DIR
os.environ["PULSE_API_SECRET"] = "test-push-secret"
os.environ.pop("VAPID_PUBLIC_KEY", None)
os.environ.pop("VAPID_PRIVATE_KEY", None)

import db  # noqa: E402
import main  # noqa: E402
import push_service  # noqa: E402

AUTH_HEADERS = {"X-API-Key": "test-push-secret"}
UK_TZ = ZoneInfo("Europe/London")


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


def run_tests() -> None:
    try:
        db.init_db()

        # [1] VAPID key generation, persistence, valid PEM parsing, no private key leak
        keys1 = push_service.get_or_create_vapid_keys()
        keys2 = push_service.get_or_create_vapid_keys()
        assert keys1["public_key"] == keys2["public_key"], "VAPID keys must persist across reads"
        assert len(keys1["public_key"]) == 87, f"Expected 87-char uncompressed P-256 public key, got {len(keys1['public_key'])}"
        vapid_obj = Vapid.from_pem(keys1["private_key_pem"].encode("utf-8"))
        assert vapid_obj is not None

        status, cfg = asyncio.run(_asgi_request("GET", "/api/push/config", headers=AUTH_HEADERS))
        assert status == 200, f"Expected 200, got {status}: {cfg}"
        assert cfg["supported"] is True
        assert cfg["public_key"] == keys1["public_key"]
        assert "private_key" not in json.dumps(cfg).lower()
        assert "BEGIN " not in json.dumps(cfg)
        assert cfg["settings"]["enabled"] is True
        assert cfg["settings"]["time_uk"] == "20:30"
        assert cfg["settings"]["skip_if_logged"] is True
        print("PASS [1] VAPID key generation, persistence & no private key leakage")

        # [2] Subscribe validation, upsert, unsubscribe
        status, bad = asyncio.run(_asgi_request("POST", "/api/push/subscribe", {"endpoint": "http://insecure", "keys": {"p256dh": "a", "auth": "b"}}, AUTH_HEADERS))
        assert status == 422, f"Expected 422 for non-https endpoint, got {status}: {bad}"

        ep1 = "https://fcm.googleapis.com/fcm/send/device-one"
        ep2 = "https://fcm.googleapis.com/fcm/send/device-two"
        status, s1 = asyncio.run(_asgi_request("POST", "/api/push/subscribe", {"endpoint": ep1, "keys": {"p256dh": "pk1", "auth": "au1"}, "user_agent": "Android Chrome"}, AUTH_HEADERS))
        assert status == 200 and s1["subscription_count"] == 1
        # Upsert updates keys without duplicating
        status, s1b = asyncio.run(_asgi_request("POST", "/api/push/subscribe", {"endpoint": ep1, "keys": {"p256dh": "pk1b", "auth": "au1b"}, "user_agent": "Android Chrome 2"}, AUTH_HEADERS))
        assert status == 200 and s1b["subscription_count"] == 1
        subs = db.list_push_subscriptions()
        assert subs[0]["p256dh"] == "pk1b" and subs[0]["auth"] == "au1b"

        status, s2 = asyncio.run(_asgi_request("POST", "/api/push/subscribe", {"endpoint": ep2, "keys": {"p256dh": "pk2", "auth": "au2"}}, AUTH_HEADERS))
        assert status == 200 and s2["subscription_count"] == 2

        status, un = asyncio.run(_asgi_request("POST", "/api/push/unsubscribe", {"endpoint": ep2}, AUTH_HEADERS))
        assert status == 200 and un["subscription_count"] == 1
        print("PASS [2] Subscribe validation, upsert & unsubscribe")

        # [3] Settings validation & update
        status, bad_t = asyncio.run(_asgi_request("PUT", "/api/reminders/resilience", {"time_uk": "25:99"}, AUTH_HEADERS))
        assert status == 422, f"Expected 422 for invalid time_uk, got {status}: {bad_t}"
        status, dis = asyncio.run(_asgi_request("PUT", "/api/reminders/resilience", {"enabled": False}, AUTH_HEADERS))
        assert status == 200 and dis["settings"]["enabled"] is False
        res_dis = push_service.dispatch_resilience_reminder(now_uk=datetime(2027, 1, 1, 20, 30, tzinfo=UK_TZ))
        assert res_dis["dispatched"] is False and res_dis["reason"] == "disabled"
        status, en = asyncio.run(_asgi_request("PUT", "/api/reminders/resilience", {"enabled": True, "time_uk": "20:30", "skip_if_logged": True}, AUTH_HEADERS))
        assert status == 200 and en["settings"]["enabled"] is True
        print("PASS [3] Reminder settings validation & disabled gate")

        # [4] Smart dispatch gates: before 20:30, GMT 20:30 send, duplicate prevention, BST 20:30, already logged
        sent_calls = []

        def fake_webpush(**kwargs):
            sent_calls.append(kwargs)
            assert isinstance(kwargs["vapid_private_key"], Vapid), "Must pass Vapid object, not raw PEM string"
            return SimpleNamespace(status_code=201)

        early = push_service.dispatch_resilience_reminder(now_uk=datetime(2027, 1, 1, 19, 59, tzinfo=UK_TZ), webpush_fn=fake_webpush)
        assert early["dispatched"] is False and early["reason"] == "before_scheduled_time"
        assert len(sent_calls) == 0

        gmt_send = push_service.dispatch_resilience_reminder(now_uk=datetime(2027, 1, 1, 20, 30, tzinfo=UK_TZ), webpush_fn=fake_webpush)
        assert gmt_send["dispatched"] is True and gmt_send["sent"] == 1
        assert len(sent_calls) == 1
        payload_sent = json.loads(sent_calls[0]["data"])
        assert payload_sent["url"] == "/?tab=today&view=action&open=resilience"

        dup = push_service.dispatch_resilience_reminder(now_uk=datetime(2027, 1, 1, 20, 45, tzinfo=UK_TZ), webpush_fn=fake_webpush)
        assert dup["dispatched"] is False and dup["reason"] == "already_sent_today"
        assert len(sent_calls) == 1

        # Test push bypasses gates & does not overwrite last_sent_date
        test_res = push_service.dispatch_resilience_reminder(force=True, is_test=True, now_uk=datetime(2027, 1, 1, 9, 0, tzinfo=UK_TZ), webpush_fn=fake_webpush)
        assert test_res["dispatched"] is True and test_res["sent"] == 1
        assert json.loads(sent_calls[-1]["data"])["tag"] == "pulse-resilience-test"
        assert push_service.get_reminder_settings()["last_sent_date"] == "2027-01-01"

        # Log today (2027-07-15 BST) and verify skip_if_logged suppresses push
        db.upsert_resilience_checkin(
            checkin_date="2027-07-15",
            metrics={
                "broken_sleep": 2,
                "deep_fatigue": 2,
                "push_through_urge": 2,
                "mask_withdrawal": 1,
                "brain_fog_edge": 1,
                "inner_critic": 2,
            },
            unlogged_episode_flag=False,
            short_note="Logged before evening",
            client_updated_at="2027-07-15T18:00:00Z",
        )
        skipped = push_service.dispatch_resilience_reminder(now_uk=datetime(2027, 7, 15, 20, 30, tzinfo=UK_TZ), webpush_fn=fake_webpush)
        assert skipped["dispatched"] is False and skipped["reason"] == "already_logged_today"

        # Next day BST 20:30 unlogged sends cleanly
        bst_send = push_service.dispatch_resilience_reminder(now_uk=datetime(2027, 7, 16, 20, 30, tzinfo=UK_TZ), webpush_fn=fake_webpush)
        assert bst_send["dispatched"] is True and bst_send["sent"] == 1
        print("PASS [4] Smart dispatch gates (early, GMT, duplicate, test bypass, logged skip, BST)")

        # [5] 410 Gone auto-prunes stale subscription
        def gone_webpush(**kwargs):
            raise WebPushException("Subscription expired", response=SimpleNamespace(status_code=410))

        pruned_res = push_service.send_web_push_to_all("T", "B", "/?tab=today", "tag", webpush_fn=gone_webpush)
        assert pruned_res["pruned"] == 1 and pruned_res["sent"] == 0
        assert len(db.list_push_subscriptions()) == 0
        print("PASS [5] HTTP 410 Gone auto-prunes stale subscription")
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)


if __name__ == "__main__":
    run_tests()
