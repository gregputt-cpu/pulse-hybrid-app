"""Backend tests for structured workout programs (Commando 4-Move KB Protocol)."""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TMP_DIR = tempfile.mkdtemp(prefix="pulse_programs_be_")
os.environ["DATA_DIR"] = TMP_DIR
os.environ["PULSE_API_SECRET"] = "test-secret"

import db  # noqa: E402
import main  # noqa: E402
import workout_programs  # noqa: E402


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
    resp_headers: dict[str, str] = {}
    chunks: list[bytes] = []

    async def send(msg):
        nonlocal status_code
        if msg["type"] == "http.response.start":
            status_code = msg["status"]
            for hk, hv in msg.get("headers") or []:
                resp_headers[hk.decode("latin-1").lower()] = hv.decode("latin-1")
        elif msg["type"] == "http.response.body":
            chunks.append(msg.get("body") or b"")

    await main.app(scope, receive, send)
    text = b"".join(chunks).decode("utf-8")
    try:
        parsed = json.loads(text)
    except Exception:
        parsed = text
    return status_code, resp_headers, parsed


AUTH_HEADERS = {"X-API-Key": "test-secret"}


def run_tests() -> None:
    try:
        db.init_db()
        # Re-running init_db must stay idempotent
        db.init_db()

        # [1] GET /api/programs lists seeded Commando protocol
        status, headers, data = asyncio.run(_asgi_request("GET", "/api/programs", headers=AUTH_HEADERS))
        assert status == 200, f"GET /api/programs failed: {status} {data}"
        assert "no-store" in headers.get("cache-control", "")
        progs = data["programs"]
        assert len(progs) == 1
        commando = progs[0]
        assert commando["id"] == "commando-4-move-kb-protocol"
        assert commando["default_weight_kg"] == 20.0
        assert commando["recommended_weight_range_kg"] == [16.0, 24.0]
        assert commando["duration_weeks"] == 8
        assert commando["sessions_per_week"] == 4
        assert commando["rest_days_per_week"] == 3
        assert "Spread the 4 sessions across the week with 3 rest days." in commando["overuse_warning"]
        assert commando["active_phase"]["phase"] == "Baseline"
        assert commando["volume_parity"]["all_matched"] is True
        assert commando["volume_parity"]["strength_a_total_reps"] == 108
        assert commando["volume_parity"]["strength_b_total_reps"] == 108
        print("PASS [1] Auto-Seeded Commando 4-Move KB Protocol & Volume Parity")

        # [2] GET unknown program -> 404
        status_404, _, _ = asyncio.run(_asgi_request("GET", "/api/programs/nonexistent", headers=AUTH_HEADERS))
        assert status_404 == 404
        print("PASS [2] Unknown Program Returns 404")

        # [3] PUT config persists week, weight, overrides & completed sessions
        payload = {
            "active_week": 3,
            "user_weight_kg": 24,
            "block_overrides": {
                "strength_a:0": {"sets": 3, "reps": 12, "weight_kg": 16},
                "strength_b:0": {"sets": 4, "reps": 9, "weight_kg": 16},
            },
            "completed_sessions": {"w3:strength_a": True},
        }
        status_put, _, updated = asyncio.run(
            _asgi_request(
                "PUT",
                "/api/programs/commando-4-move-kb-protocol/config",
                body=payload,
                headers=AUTH_HEADERS,
            )
        )
        assert status_put == 200, f"PUT config failed: {status_put} {updated}"
        assert updated["active_week"] == 3
        assert updated["active_phase"]["phase"] == "Rep Progression"
        assert updated["user_weight_kg"] == 24.0
        assert updated["completed_sessions"]["w3:strength_a"] is True
        assert updated["volume_parity"]["all_matched"] is True

        # Re-read via GET and confirm persistence + idempotent re-seed does NOT overwrite user edits
        db.init_db()
        status_get, _, refetched = asyncio.run(
            _asgi_request("GET", "/api/programs/commando-4-move-kb-protocol", headers=AUTH_HEADERS)
        )
        assert status_get == 200
        assert refetched["active_week"] == 3
        assert refetched["user_weight_kg"] == 24.0
        assert refetched["block_overrides"]["strength_a:0"]["reps"] == 12
        print("PASS [3] PUT Config Persistence & Idempotent Re-Seed Safety")

        # [4] Validation rejects out-of-range week/weight with 422
        bad_week_status, _, _ = asyncio.run(
            _asgi_request(
                "PUT",
                "/api/programs/commando-4-move-kb-protocol/config",
                body={"active_week": 9},
                headers=AUTH_HEADERS,
            )
        )
        assert bad_week_status == 422
        bad_weight_status, _, _ = asyncio.run(
            _asgi_request(
                "PUT",
                "/api/programs/commando-4-move-kb-protocol/config",
                body={"user_weight_kg": 100},
                headers=AUTH_HEADERS,
            )
        )
        assert bad_weight_status == 422
        print("PASS [4] Invalid Config Updates Rejected With 422")

        # [5] Verify all 5 progression phases across Weeks 1..8
        phases = [workout_programs.resolve_week_phase(refetched, w)["phase"] for w in range(1, 9)]
        assert phases == [
            "Baseline",
            "Baseline",
            "Rep Progression",
            "Rep Progression",
            "Density / Load",
            "Density / Load",
            "Peak",
            "Deload",
        ], f"Unexpected phase sequence: {phases}"
        print("PASS [5] 8-Week Progression Phases Verified")
        print("ALL 5 PROGRAMS BACKEND SUITES PASSED")
    finally:
        shutil.rmtree(TMP_DIR, ignore_errors=True)


if __name__ == "__main__":
    run_tests()
