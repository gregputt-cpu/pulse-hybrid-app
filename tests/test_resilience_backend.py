import asyncio
import atexit
import csv
import io
import json
import os
import shutil
import sqlite3
import sys
import tempfile
from contextlib import closing
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

_TMP_OBJ = tempfile.TemporaryDirectory(prefix="pulse_resilience_be_")
TMP_DIR = _TMP_OBJ.name
os.makedirs(os.path.join(TMP_DIR, "garmin_tokens"), exist_ok=True)
os.environ["DATA_DIR"] = TMP_DIR
os.environ["LIVE_STATE_PATH"] = os.path.join(TMP_DIR, "pulse_live_state.json")
os.environ["GARMIN_TOKEN_DIR"] = os.path.join(TMP_DIR, "garmin_tokens")
os.environ["PULSE_API_SECRET"] = "test-secret-resilience"
os.environ.pop("RAILWAY_ENVIRONMENT", None)


def _cleanup() -> None:
    try:
        _TMP_OBJ.cleanup()
    except Exception:
        pass


atexit.register(_cleanup)

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

SEED_LIVE_STATE = os.path.join(BACKEND_DIR, "live_state.json")
if os.path.exists(SEED_LIVE_STATE):
    shutil.copy2(SEED_LIVE_STATE, os.environ["LIVE_STATE_PATH"])

import db
import main as pulse_main
import resilience_constants
import state_store
import time_utils

db.DATA_DIR = TMP_DIR
db.DB_PATH = os.path.join(TMP_DIR, "pulse.db")
db._INITIALIZED_DB_PATH = None
LIVE_STATE_PATH = os.environ["LIVE_STATE_PATH"]
pulse_main.LIVE_STATE_PATH = LIVE_STATE_PATH


async def _asgi_call_bytes(
    method: str,
    url_path: str,
    payload: Any = None,
    auth: bool = True,
    extra_headers: Optional[Dict[str, str]] = None,
) -> Tuple[int, Dict[str, str], bytes]:
    path, query_str = url_path.split("?", 1) if "?" in url_path else (url_path, "")
    body = json.dumps(payload).encode("utf-8") if payload is not None else b""
    req_headers: List[Tuple[bytes, bytes]] = []
    if auth and path.startswith("/api/"):
        req_headers.append((b"authorization", b"Bearer test-secret-resilience"))
    if extra_headers:
        for k, v in extra_headers.items():
            req_headers.append((k.lower().encode("latin-1"), str(v).encode("latin-1")))
    if body:
        req_headers.append((b"content-type", b"application/json"))
        req_headers.append((b"content-length", str(len(body)).encode("latin-1")))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("latin-1"),
        "query_string": query_str.encode("latin-1"),
        "root_path": "",
        "headers": req_headers,
        "client": ("127.0.0.1", 54321),
        "server": ("testserver", 80),
    }
    sent_body = False
    done = asyncio.Event()

    async def receive() -> Dict[str, Any]:
        nonlocal sent_body
        if not sent_body:
            sent_body = True
            return {"type": "http.request", "body": body, "more_body": False}
        await done.wait()
        return {"type": "http.disconnect"}

    status_code = 500
    resp_headers: Dict[str, str] = {}
    chunks: List[bytes] = []

    async def send(message: Dict[str, Any]) -> None:
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = int(message["status"])
            for k, v in message.get("headers") or []:
                resp_headers[k.decode("latin-1").lower()] = v.decode("latin-1")
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))
            if not message.get("more_body", False):
                done.set()

    await pulse_main.app(scope, receive, send)
    return status_code, resp_headers, b"".join(chunks)


def api_req(
    method: str,
    url_path: str,
    payload: Any = None,
    auth: bool = True,
    extra_headers: Optional[Dict[str, str]] = None,
) -> Tuple[int, Dict[str, str], bytes]:
    return asyncio.run(
        _asgi_call_bytes(method, url_path, payload=payload, auth=auth, extra_headers=extra_headers)
    )


def reset_env() -> None:
    if os.path.exists(db.DB_PATH):
        os.remove(db.DB_PATH)
    for ext in ("-wal", "-shm"):
        if os.path.exists(db.DB_PATH + ext):
            os.remove(db.DB_PATH + ext)
    db._INITIALIZED_DB_PATH = None
    db.init_db(force=True)
    if os.path.exists(LIVE_STATE_PATH):
        os.remove(LIVE_STATE_PATH)
    state_store.ensure_live_state_seeded(LIVE_STATE_PATH)


def _sample_checkin(**overrides: Any) -> Dict[str, Any]:
    base: Dict[str, Any] = {
        "broken_sleep": 2,
        "deep_fatigue": 2,
        "push_through_urge": 1,
        "mask_withdrawal": 2,
        "brain_fog_edge": 2,
        "inner_critic": 1,
        "unlogged_episode_flag": False,
        "short_note": "Steady evening",
        "client_updated_at": "2026-12-15T21:00:00Z",
    }
    base.update(overrides)
    return base


def test_1_schema_constraints_and_triggers() -> None:
    reset_env()
    with closing(db.get_connection()) as conn:
        tables = {
            row["name"]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        assert "daily_resilience_checkins" in tables
        assert "workout_deload_events" in tables

        # CHECK constraint on metric values (1..5)
        try:
            conn.execute(
                """
                INSERT INTO daily_resilience_checkins (
                    id, user_id, checkin_date, broken_sleep, deep_fatigue, push_through_urge,
                    mask_withdrawal, brain_fog_edge, inner_critic, client_updated_at, created_at, updated_at
                ) VALUES ('id1', 'default', '2026-12-10', 6, 1, 1, 1, 1, 1, '2026-12-10T21:00:00Z', '2026-12-10T21:00:00Z', '2026-12-10T21:00:00Z')
                """
            )
            raise AssertionError("Expected CHECK constraint failure for broken_sleep=6")
        except sqlite3.IntegrityError:
            pass

        # Generated pressure_score + BEFORE/AFTER UPDATE trigger updating updated_at
        conn.execute(
            """
            INSERT INTO daily_resilience_checkins (
                id, user_id, checkin_date, broken_sleep, deep_fatigue, push_through_urge,
                mask_withdrawal, brain_fog_edge, inner_critic, client_updated_at, created_at, updated_at
            ) VALUES ('id2', 'default', '2026-12-10', 2, 3, 4, 2, 3, 1, '2026-12-10T21:00:00Z', '2026-12-10T21:00:00Z', '2026-12-10T21:00:00Z')
            """
        )
        row = conn.execute("SELECT pressure_score, updated_at FROM daily_resilience_checkins WHERE id = 'id2'").fetchone()
        assert row["pressure_score"] == 15
        conn.execute("UPDATE daily_resilience_checkins SET broken_sleep = 5 WHERE id = 'id2'")
        row_after = conn.execute("SELECT pressure_score, updated_at FROM daily_resilience_checkins WHERE id = 'id2'").fetchone()
        assert row_after["pressure_score"] == 18
        assert row_after["updated_at"] != "2026-12-10T21:00:00Z"
    print("PASS [1] SQLite Schema, Generated Pressure Score, CHECK Constraints & Update Triggers")


def test_2_checkin_put_validation_concurrency_and_quick_log() -> None:
    reset_env()
    # Auth required
    st_unauth, _, _ = api_req("GET", "/api/v1/resilience/checkins", auth=False)
    assert st_unauth == 401

    # Validation errors (422)
    st_422, hdrs_422, raw_422 = api_req(
        "PUT",
        "/api/v1/resilience/checkins/2026-12-15",
        _sample_checkin(broken_sleep=6, short_note="x" * 141),
    )
    assert st_422 == 422
    assert hdrs_422.get("cache-control") == "no-store, private"
    err_body = json.loads(raw_422.decode("utf-8"))
    assert "broken_sleep" in err_body["errors"]
    assert "short_note" in err_body["errors"]

    # Create (201) + whitespace short_note normalized to null
    st_201, hdrs_201, raw_201 = api_req(
        "PUT",
        "/api/v1/resilience/checkins/2026-12-15?tz=Europe/London",
        _sample_checkin(short_note="   ", client_updated_at="2026-12-15T21:00:00+00:00"),
    )
    assert st_201 == 201
    assert hdrs_201.get("cache-control") == "no-store, private"
    rec = json.loads(raw_201.decode("utf-8"))
    assert rec["pressure_score"] == 10
    assert rec["band"] == "steady"
    assert rec["band_label"] == "Steady"
    assert rec["short_note"] is None
    assert rec["episode_occurred"] is False

    # Stale write with earlier timestamp (even with different TZ offset) -> 409
    st_409, _, raw_409 = api_req(
        "PUT",
        "/api/v1/resilience/checkins/2026-12-15",
        _sample_checkin(broken_sleep=5, client_updated_at="2026-12-15T21:30:00+02:00"),  # 19:30Z < 21:00Z
    )
    assert st_409 == 409
    conflict_body = json.loads(raw_409.decode("utf-8"))
    assert conflict_body["error"] == "stale_write"
    assert conflict_body["server_record"]["broken_sleep"] == 2

    # Newer write -> 200 with unlogged_episode_flag=True
    st_200, _, raw_200 = api_req(
        "PUT",
        "/api/v1/resilience/checkins/2026-12-15",
        _sample_checkin(
            broken_sleep=4,
            deep_fatigue=4,
            unlogged_episode_flag=True,
            short_note="<b>Rough night</b>",
            client_updated_at="2026-12-15T22:00:00Z",
        ),
    )
    assert st_200 == 200
    updated = json.loads(raw_200.decode("utf-8"))
    assert updated["pressure_score"] == 14
    assert updated["band"] == "building"
    assert updated["short_note"] == "Rough night"
    assert updated["unlogged_episode_flag"] is True
    assert updated["episode_occurred"] is True

    # Quick-log episode clears unlogged_episode_flag atomically and creates paroxysmal_episodes row
    st_ql, _, raw_ql = api_req(
        "POST",
        "/api/v1/resilience/checkins/2026-12-15/quick-log-episode?tz=Europe/London",
        {"onset_time": "20:45", "duration_mins": 12, "notes": "Brief wave"},
    )
    assert st_ql == 200
    ql_body = json.loads(raw_ql.decode("utf-8"))
    assert ql_body["success"] is True
    assert ql_body["checkin"]["unlogged_episode_flag"] is False
    assert ql_body["checkin"]["linked_episode_count"] == 1
    assert ql_body["checkin"]["episode_occurred"] is True
    print("PASS [2] Check-In PUT Validation, 409 Stale Guard & Atomic Quick-Log Episode")


def test_3_checkins_join_tz_bucketing_and_deload_hook() -> None:
    reset_env()
    # Day 2026-12-14 check-in with high strain (pressure_score >= 20)
    st, _, _ = api_req(
        "PUT",
        "/api/v1/resilience/checkins/2026-12-14",
        _sample_checkin(
            broken_sleep=4,
            deep_fatigue=4,
            push_through_urge=4,
            mask_withdrawal=3,
            brain_fog_edge=3,
            inner_critic=3,
            client_updated_at="2026-12-14T22:00:00Z",
        ),
    )
    assert st == 201

    # Add Garmin biometrics for 2026-12-14
    db.upsert_daily_biometrics("2026-12-14", hrv_last_night=41.5, avg_stress=38.0)

    # Create episode at 2026-12-15T01:30:00Z -> Europe/London is 2026-12-15, America/New_York is 2026-12-14!
    db.create_paroxysmal_episode({
        "id": "ep_tz_test",
        "state": "RESOLVED",
        "onset_time": "2026-12-15T01:30:00+00:00",
        "date_str": "2026-12-15",
        "severity": "mild",
        "notes": "TZ boundary test",
    })

    # Deload status for 2026-12-15 -> triggered by 2026-12-14 high strain
    st_ds, hdrs_ds, raw_ds = api_req("GET", "/api/v1/resilience/deload-status?date=2026-12-15&tz=Europe/London")
    assert st_ds == 200
    assert hdrs_ds.get("cache-control") == "no-store, private"
    ds = json.loads(raw_ds.decode("utf-8"))
    assert ds["deload_suggested"] is True
    assert ds["deload_overridden"] is False
    assert ds["yesterday_pressure_score"] == 21
    assert len(ds["trigger_reasons"]) >= 3  # pressure>=20, push_through>=4, deep_fatigue>=4, episode

    # Override deload for 2026-12-15
    st_ov, _, raw_ov = api_req("POST", "/api/v1/resilience/deload-override", {"workout_date": "2026-12-15"})
    assert st_ov == 200
    assert json.loads(raw_ov.decode("utf-8"))["deload_overridden"] is True

    # Re-check deload status -> still overridden
    _, _, raw_ds2 = api_req("GET", "/api/v1/resilience/deload-status?date=2026-12-15")
    assert json.loads(raw_ds2.decode("utf-8"))["deload_overridden"] is True

    # Override works even on skipped check-in day (2026-12-17 has no 2026-12-16 check-in)
    st_skip_ds, _, raw_skip_ds = api_req("GET", "/api/v1/resilience/deload-status?date=2026-12-16")
    assert st_skip_ds == 200
    assert json.loads(raw_skip_ds.decode("utf-8"))["deload_suggested"] is True  # trailing 48h episode from Dec 15!
    st_skip_ov, _, _ = api_req("POST", "/api/v1/resilience/deload-override", {"workout_date": "2026-12-17"})
    assert st_skip_ov == 200

    # GET /checkins in Europe/London vs America/New_York
    _, _, raw_uk = api_req("GET", "/api/v1/resilience/checkins?from=2026-12-14&to=2026-12-15&tz=Europe/London")
    uk_rows = json.loads(raw_uk.decode("utf-8"))["checkins"]
    assert len(uk_rows) == 1
    assert uk_rows[0]["hrv_overnight"] == 41.5
    assert uk_rows[0]["avg_stress"] == 38.0
    assert uk_rows[0]["linked_episode_count"] == 0
    assert uk_rows[0]["deload_overridden"] is True  # Next-day 2026-12-15 was overridden

    _, _, raw_ny = api_req(
        "GET",
        "/api/v1/resilience/checkins?from=2026-12-14&to=2026-12-15",
        extra_headers={"X-Timezone": "America/New_York"},
    )
    ny_rows = json.loads(raw_ny.decode("utf-8"))["checkins"]
    assert ny_rows[0]["linked_episode_count"] == 1
    assert ny_rows[0]["episode_occurred"] is True
    print("PASS [3] Check-In Joins, Timezone Bucketing & Decoupled Workout Deload Hook")


def test_4_clinical_summary_72h_math_and_exports() -> None:
    reset_env()
    today = time_utils.uk_now().date()
    d = lambda offset: (today - timedelta(days=offset)).isoformat()

    # No episodes yet -> status = no_episodes
    st_ne, _, raw_ne = api_req("GET", "/api/v1/resilience/clinical-summary?days=14&tz=Europe/London")
    assert st_ne == 200
    assert json.loads(raw_ne.decode("utf-8"))["pre_episode_analysis"]["status"] == "no_episodes"

    # Log 1 episode at today-2 and 1 pre-episode check-in at today-3 (<2 pre-episode days) -> insufficient_data
    db.create_paroxysmal_episode({
        "id": "ep_sum_1",
        "state": "RESOLVED",
        "onset_time": f"{d(2)}T14:00:00+00:00",
        "date_str": d(2),
        "notes": "Episode one",
    })
    api_req(
        "PUT",
        f"/api/v1/resilience/checkins/{d(3)}",
        _sample_checkin(broken_sleep=4, deep_fatigue=4, push_through_urge=4, client_updated_at="2026-12-18T10:00:00Z"),
    )
    _, _, raw_ins = api_req("GET", "/api/v1/resilience/clinical-summary?days=14")
    assert json.loads(raw_ins.decode("utf-8"))["pre_episode_analysis"]["status"] == "insufficient_data"

    # Add overlapping second episode at d(4) + more check-ins so |P| >= 2 (deduplicated) and |B| >= 3
    # Pre-episode dates for E={d(2), d(4)}:
    #   d(3) is 1d before d(2) -> in P (only counted once even though also 1d after d(4))
    #   d(5) is 1d before d(4) and 3d before d(2) -> in P (counted ONCE, deduplicated!)
    #   d(6) is 2d before d(4) -> in P
    # Baseline dates: d(9), d(10), d(11) -> 3 baseline days
    # Skipped days: d(7), d(8) -> must appear in daily_series with pressure_score = None
    db.create_paroxysmal_episode({
        "id": "ep_sum_2",
        "state": "RESOLVED",
        "onset_time": f"{d(4)}T15:00:00+00:00",
        "date_str": d(4),
        "notes": "Episode two",
    })
    for p_off, note_txt in [(5, "Pre-ep high"), (6, "=FORMULA_INJECTION_TEST")]:
        api_req(
            "PUT",
            f"/api/v1/resilience/checkins/{d(p_off)}",
            _sample_checkin(
                broken_sleep=4,
                deep_fatigue=4,
                push_through_urge=4,
                mask_withdrawal=3,
                brain_fog_edge=3,
                inner_critic=3,
                short_note=note_txt,
                client_updated_at="2026-12-18T10:00:00Z",
            ),
        )
        db.upsert_daily_biometrics(d(p_off), hrv_last_night=36.0, avg_stress=44.0)

    for b_off in (9, 10, 11):
        api_req(
            "PUT",
            f"/api/v1/resilience/checkins/{d(b_off)}",
            _sample_checkin(
                broken_sleep=1,
                deep_fatigue=1,
                push_through_urge=1,
                mask_withdrawal=1,
                brain_fog_edge=1,
                inner_critic=1,
                short_note="Calm baseline",
                client_updated_at="2026-12-18T10:00:00Z",
            ),
        )
        db.upsert_daily_biometrics(d(b_off), hrv_last_night=54.0, avg_stress=22.0)

    # Invalid days param -> 422
    st_bad_days, _, _ = api_req("GET", "/api/v1/resilience/clinical-summary?days=7")
    assert st_bad_days == 422

    st_ok, _, raw_ok = api_req("GET", "/api/v1/resilience/clinical-summary?days=14&tz=Europe/London")
    assert st_ok == 200
    summary = json.loads(raw_ok.decode("utf-8"))
    pre = summary["pre_episode_analysis"]
    assert pre["status"] == "ok"
    assert pre["episode_days_count"] == 2
    assert pre["pre_episode_days_count"] == 3  # d(3), d(5), d(6) deduplicated
    assert pre["baseline_days_count"] == 3     # d(9), d(10), d(11)
    assert pre["baseline_avg"]["pressure_score"] == 6.0
    assert pre["pre_episode_avg"]["pressure_score"] > 15.0
    assert pre["pre_episode_avg"]["hrv_overnight"] == 36.0
    assert pre["baseline_avg"]["hrv_overnight"] == 54.0

    # Skipped day d(7) has pressure_score = None (clean break)
    d7_row = next(r for r in summary["daily_series"] if r["date"] == d(7))
    assert d7_row["pressure_score"] is None
    assert d7_row["has_checkin"] is False

    # CSV Export
    st_csv, hdrs_csv, raw_csv = api_req("GET", "/api/v1/resilience/clinical-summary/export?days=14&format=csv")
    assert st_csv == 200
    assert "text/csv" in hdrs_csv.get("content-type", "")
    assert "attachment; filename=\"pulse-clinical-summary-" in hdrs_csv.get("content-disposition", "")
    csv_text = raw_csv.decode("utf-8")
    rows = list(csv.reader(io.StringIO(csv_text)))
    expected_metric_labels = [m["label"] for m in resilience_constants.RESILIENCE_METRICS]
    for lbl in expected_metric_labels:
        assert lbl in rows[0]
    assert "Garmin Overnight HRV (ms)" in rows[0]
    assert "Deload Overridden" in rows[0]
    # Formula injection neutralized
    assert any("'=FORMULA_INJECTION_TEST" in cell for row in rows for cell in row)

    # PDF Export
    st_pdf, hdrs_pdf, raw_pdf = api_req("GET", "/api/v1/resilience/clinical-summary/export?days=14&format=pdf")
    assert st_pdf == 200
    assert hdrs_pdf.get("content-type") == "application/pdf"
    assert hdrs_pdf.get("cache-control") == "no-store, private"
    assert "attachment; filename=\"pulse-clinical-summary-" in hdrs_pdf.get("content-disposition", "")
    assert raw_pdf.startswith(b"%PDF-1.4")
    assert b"xref" in raw_pdf
    assert raw_pdf.rstrip().endswith(b"%%EOF")
    assert b"PULSE -- Clinical Resilience Summary" in raw_pdf
    print("PASS [4] Clinical Summary 72h Pre-Episode Math, Deduplication, CSV & Pure-Python PDF")


def test_5_checkin_delete_endpoint() -> None:
    reset_env()
    target_date = "2026-12-31"
    st_put, _, _ = api_req(
        "PUT",
        f"/api/v1/resilience/checkins/{target_date}",
        _sample_checkin(client_updated_at="2027-01-01T06:12:00Z"),
    )
    assert st_put == 201

    st_bad, _, _ = api_req("DELETE", "/api/v1/resilience/checkins/not-a-date")
    assert st_bad == 422

    st_del, _, raw_del = api_req("DELETE", f"/api/v1/resilience/checkins/{target_date}")
    assert st_del == 200
    assert json.loads(raw_del.decode("utf-8"))["deleted"] is True

    st_get, _, raw_get = api_req("GET", f"/api/v1/resilience/checkins?from={target_date}&to={target_date}")
    assert st_get == 200
    assert json.loads(raw_get.decode("utf-8"))["checkins"] == []

    st_del2, _, raw_del2 = api_req("DELETE", f"/api/v1/resilience/checkins/{target_date}")
    assert st_del2 == 200
    assert json.loads(raw_del2.decode("utf-8"))["deleted"] is False
    print("PASS [5] Resilience Check-In DELETE Endpoint & Validation")


if __name__ == "__main__":
    test_1_schema_constraints_and_triggers()
    test_2_checkin_put_validation_concurrency_and_quick_log()
    test_3_checkins_join_tz_bucketing_and_deload_hook()
    test_4_clinical_summary_72h_math_and_exports()
    test_5_checkin_delete_endpoint()
    print("ALL 5 RESILIENCE BACKEND SUITES PASSED")
