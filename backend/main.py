import os
import re
import io
import csv
import copy
import math
import time
import json
import uuid
import hmac
import hashlib
import logging
import threading
from collections import defaultdict, deque
try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass
from contextlib import asynccontextmanager, closing
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, Union, List, Tuple

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, HTTPException, BackgroundTasks, Query, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from garminconnect import GarminConnectAuthenticationError
from pydantic import BaseModel, ConfigDict, field_validator

import analytics_service
import autonomic_service
import coach_chat
import coach_review
import diagnostics_ai
import exercise_biomechanics
from diagnostics_ai import SymptomInputModel
from diagnostics_safety import strip_markup
from benefits_engine import PhysiologicalBenefitsEngine
from garmin_sync_service import GarminSyncService
from mnd_sync_service import MyNetDiarySyncService
from renpho_sync_service import RenphoSyncService
import db
import push_service
import resilience_pdf
import resilience_service
import set_matcher
import state_store
import time_utils
import workout_programs
from time_utils import uk_now, uk_today_str

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("pulse-backend")

PULSE_API_SECRET = os.environ.get("PULSE_API_SECRET", "").strip()
PULSE_SESSION_COOKIE = "pulse_session"
_SESSION_TTL_SEC = 60 * 60 * 24 * 90
_PUBLIC_API_PATHS = {"/api/health", "/api/auth/status", "/api/auth/login", "/api/auth/logout"}
_LOGIN_FAIL_WINDOW_SEC = 300
_LOGIN_MAX_FAILS = 10
_LOGIN_FAILURES: Dict[str, deque] = defaultdict(deque)
_LOGIN_FAIL_LOCK = threading.Lock()
_DIAGNOSTICS_RATE_WINDOW_SEC = 600
_DIAGNOSTICS_RATE_MAX_REQS = 12
_DIAGNOSTICS_BUCKETS: Dict[str, deque] = defaultdict(deque)
_DIAGNOSTICS_RATE_LOCK = threading.Lock()

if not PULSE_API_SECRET:
    logger.warning("[SECURITY] PULSE_API_SECRET is not set. Configure PULSE_API_SECRET in Railway Variables to require authentication on /api/* endpoints.")


def _sign_session_token(secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), b"pulse-hybrid-session-v1", hashlib.sha256).hexdigest()


def _sign_session_token_v2(secret: str, exp_ts: Optional[int] = None) -> str:
    exp = int(exp_ts if exp_ts is not None else (time.time() + _SESSION_TTL_SEC))
    sig = hmac.new(
        secret.encode("utf-8"),
        f"pulse-hybrid-session-v2:{exp}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"v2.{exp}.{sig}"


def _verify_session_cookie(cookie_val: str, secret: str) -> tuple[bool, bool]:
    """Return (is_valid, needs_upgrade_from_v1)."""
    if not cookie_val or not secret:
        return False, False
    if cookie_val.startswith("v2."):
        parts = cookie_val.split(".")
        if len(parts) != 3:
            return False, False
        _, exp_s, sig = parts
        try:
            exp = int(exp_s)
        except ValueError:
            return False, False
        if exp <= int(time.time()):
            return False, False
        expected = hmac.new(
            secret.encode("utf-8"),
            f"pulse-hybrid-session-v2:{exp}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return (hmac.compare_digest(sig, expected), False)
    expected_v1 = _sign_session_token(secret)
    if hmac.compare_digest(cookie_val, expected_v1):
        return True, True
    return False, False


def _is_request_authenticated(request: Request) -> tuple[bool, bool]:
    """Return (is_authenticated, should_upgrade_cookie)."""
    if not PULSE_API_SECRET:
        return (not bool(os.environ.get("RAILWAY_ENVIRONMENT")), False)
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if hmac.compare_digest(token, PULSE_API_SECRET):
            return True, False
    api_key = request.headers.get("x-api-key", "").strip()
    if api_key and hmac.compare_digest(api_key, PULSE_API_SECRET):
        return True, False
    cookie_val = request.cookies.get(PULSE_SESSION_COOKIE, "")
    return _verify_session_cookie(cookie_val, PULSE_API_SECRET)


scheduler = BackgroundScheduler()

_WAKE_SYNC_MIN_INTERVAL_SEC = 300
_wake_sync_lock = threading.Lock()
_wake_sync_running = False
_last_wake_sync_ts = 0.0


def _is_sleep_friendly_mode() -> bool:
    """When enabled (default on Railway), disable the continuous 5m APScheduler loop
    so Railway App Sleeping can put the container to sleep after ~10m of idle time,
    and instead trigger debounced non-blocking syncs when the app wakes/opens."""
    raw = os.environ.get("PULSE_SLEEP_FRIENDLY", "").strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return True
    if raw in ("0", "false", "no", "off"):
        return False
    return bool(os.environ.get("RAILWAY_ENVIRONMENT"))


def _run_wake_sync_worker() -> None:
    global _wake_sync_running, _last_wake_sync_ts
    try:
        run_scheduled_sync()
    except Exception as exc:
        logger.warning(f"[WakeSync] Background wake sync error: {exc}")
    finally:
        with _wake_sync_lock:
            _last_wake_sync_ts = time.time()
            _wake_sync_running = False


def maybe_trigger_wake_sync(min_interval_sec: int = _WAKE_SYNC_MIN_INTERVAL_SEC, force: bool = False) -> str:
    """Trigger a non-blocking Garmin/MND/Renpho sync if stale and not already running.
    Returns 'triggered', 'running', or 'skipped'."""
    global _wake_sync_running, _last_wake_sync_ts
    now_ts = time.time()
    with _wake_sync_lock:
        if _wake_sync_running:
            return "running"
        if not force and _last_wake_sync_ts and (now_ts - _last_wake_sync_ts) < max(0, int(min_interval_sec)):
            return "skipped"
        _wake_sync_running = True
        _last_wake_sync_ts = now_ts
    t = threading.Thread(target=_run_wake_sync_worker, name="pulse-wake-sync", daemon=True)
    t.start()
    logger.info("[WakeSync] Triggered non-blocking upstream sync (Garmin, MyNetDiary, Renpho).")
    return "triggered"


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    try:
        with state_store.state_lock(LIVE_STATE_PATH):
            st = load_live_state(raise_on_corrupt=False)
            if isinstance(st, dict) and _normalize_custom_exercises_and_prescriptions(st):
                save_live_state(st)
                logger.info("[Startup] Repaired custom barbell/OHP exercises and prescriptions in live_state.")
    except Exception as exc:
        logger.warning(f"[Startup] Custom exercise normalization notice: {exc}")
    if _is_sleep_friendly_mode():
        logger.info(
            "[Scheduler] Sleep-friendly mode active (5m idle BackgroundScheduler disabled "
            "for Railway App Sleeping; on-demand wake sync enabled on /api/live_state)."
        )
    else:
        scheduler.add_job(
            run_scheduled_sync,
            "interval",
            minutes=5,
            id="pulse_periodic_sync",
            replace_existing=True,
            max_instances=1,
            coalesce=True,
            misfire_grace_time=120,
        )
        if not scheduler.running:
            scheduler.start()
            logger.info("[Scheduler] BackgroundScheduler started via FastAPI lifespan.")
    try:
        yield
    finally:
        if scheduler.running:
            scheduler.shutdown(wait=True)
            logger.info("[Scheduler] BackgroundScheduler stopped gracefully.")


app = FastAPI(
    title="PULSE • Hybrid Athlete Cloud Engine",
    description="24/7 Autoregulation, Telemetry Ingestion, and Caloric Runway Backend",
    version="1.0.0",
    lifespan=lifespan,
)

_raw_origins = os.environ.get("ALLOWED_ORIGINS", "").strip()
_allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip() and o.strip() != "*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=bool(_allowed_origins),
    allow_methods=["GET", "POST", "PUT", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-API-Key", "X-Timezone"],
    expose_headers=["X-Pulse-Wake-Sync", "X-Pulse-Sleep-Mode"],
)


@app.middleware("http")
async def api_auth_and_cache_middleware(request: Request, call_next):
    path = request.url.path
    needs_upgrade = False
    if path.startswith("/api/") and request.method != "OPTIONS" and path not in _PUBLIC_API_PATHS:
        if not PULSE_API_SECRET and os.environ.get("RAILWAY_ENVIRONMENT"):
            return JSONResponse(status_code=503, content={"detail": "Server authentication not configured"})
        authed, needs_upgrade = _is_request_authenticated(request)
        if not authed:
            return JSONResponse(status_code=401, content={"detail": "Authentication required"})
    response = await call_next(request)
    if needs_upgrade and PULSE_API_SECRET:
        is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto", "").lower() == "https"
        response.set_cookie(
            key=PULSE_SESSION_COOKIE,
            value=_sign_session_token_v2(PULSE_API_SECRET),
            httponly=True,
            samesite="lax",
            secure=is_https,
            max_age=_SESSION_TTL_SEC,
            path="/",
        )
    if response.status_code == 200 and path.startswith(("/css/", "/js/")) and "v" in request.query_params:
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.startswith("/api/v1/resilience/"):
        response.headers["Cache-Control"] = "no-store, private"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    elif path in ("/", "/clinical-summary") or path.endswith((".html", ".js", ".css", ".json")) or path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    if path in ("/", "/clinical-summary") or path.endswith(".html"):
        response.headers["Permissions-Policy"] = "microphone=(self)"
    return response


app.add_middleware(GZipMiddleware, minimum_size=500)

LIVE_STATE_PATH = state_store.get_live_state_path()
state_store.ensure_live_state_seeded(LIVE_STATE_PATH)

garmin_service = GarminSyncService()
mnd_service = MyNetDiarySyncService()
renpho_service = RenphoSyncService()
benefits_engine = PhysiologicalBenefitsEngine()


def load_live_state(raise_on_corrupt: bool = False) -> Dict[str, Any]:
    return state_store.load_live_state(LIVE_STATE_PATH, raise_on_corrupt=raise_on_corrupt)


def save_live_state(state: Dict[str, Any]):
    state_store.save_live_state(state, LIVE_STATE_PATH)


def _reject_non_finite_json(obj: Any, path: str = "payload") -> None:
    if isinstance(obj, float):
        if not math.isfinite(obj):
            raise HTTPException(status_code=422, detail=f"Non-finite numeric value at {path}")
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _reject_non_finite_json(v, f"{path}.{k}")
    elif isinstance(obj, (list, tuple)):
        for idx, item in enumerate(obj):
            _reject_non_finite_json(item, f"{path}[{idx}]")


def _validate_past_or_today_date(raw_date: Optional[Any], allow_none: bool = True) -> str:
    today_uk = uk_today_str()
    if raw_date is None or str(raw_date).strip() == "":
        if allow_none:
            return today_uk
        raise HTTPException(status_code=422, detail="Date is required; expected YYYY-MM-DD")
    date_slice = str(raw_date).strip()[:10]
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", date_slice):
        raise HTTPException(status_code=422, detail="Invalid date format; expected YYYY-MM-DD")
    try:
        datetime.strptime(date_slice, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid calendar date; expected YYYY-MM-DD")
    if date_slice > today_uk:
        raise HTTPException(status_code=422, detail="Date cannot be in the future")
    return date_slice


def _finite_pos_weight(state: Dict[str, Any]) -> Optional[float]:
    for raw_w in (
        (state.get("athlete") or {}).get("weight_kg"),
        (state.get("renpho") or {}).get("weight_kg"),
    ):
        if raw_w is None or isinstance(raw_w, bool):
            continue
        try:
            num = float(raw_w)
            if math.isfinite(num) and num > 0:
                return num
        except (TypeError, ValueError):
            continue
    return None


def _reject_bool_nonfinite(v: Any, field_name: str, nonneg: bool = False) -> Any:
    if v is None:
        return None
    if isinstance(v, bool):
        raise ValueError(f"{field_name} cannot be a boolean")
    if isinstance(v, (int, float)):
        num = float(v)
        if not math.isfinite(num):
            raise ValueError(f"{field_name} must be finite")
        if nonneg and num < 0:
            raise ValueError(f"{field_name} must be non-negative")
    return v


class SetLogPayload(BaseModel):
    exercise_id: str
    target_weight: Optional[Any] = None
    target_reps: Optional[Union[int, str]] = None
    logged_weight: Optional[Union[float, int, str]] = None
    logged_reps: Optional[Union[int, float, str]] = None
    is_warmup: Optional[bool] = None
    client_event_id: Optional[str] = None
    id: Optional[str] = None


class MndLoginPayload(BaseModel):
    login: Optional[str] = None
    username: Optional[str] = None
    email: Optional[str] = None
    password: str


class ActivitySyncPayload(BaseModel):
    name: str
    sub_title: Optional[str] = None
    duration_min: Optional[float] = 0.0
    calories: Optional[float] = 0.0
    avg_hr: Optional[float] = 0.0
    max_hr: Optional[float] = 0.0
    aerobic_te: Optional[float] = 0.0
    anaerobic_te: Optional[float] = 0.0
    steps: Optional[int] = None
    distance_miles: Optional[float] = None
    benefits: Optional[Any] = None
    date: Optional[str] = None
    client_date: Optional[str] = None
    client_event_id: Optional[str] = None
    id: Optional[str] = None

    @field_validator(
        "duration_min", "calories", "avg_hr", "max_hr",
        "aerobic_te", "anaerobic_te", "distance_miles", "steps",
        mode="before",
    )
    @classmethod
    def _validate_nonneg_num_before(cls, v: Any, info: Any) -> Any:
        return _reject_bool_nonfinite(v, info.field_name, nonneg=True)

    @field_validator(
        "duration_min", "calories", "avg_hr", "max_hr",
        "aerobic_te", "anaerobic_te", "distance_miles", "steps",
    )
    @classmethod
    def _validate_nonneg_num_after(cls, v: Any, info: Any) -> Any:
        if v is None:
            return None
        f = float(v)
        if not math.isfinite(f) or f < 0:
            raise ValueError(f"{info.field_name} must be finite and >= 0")
        return v


class DatePayload(BaseModel):
    date: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    garmin_tokens_json: Optional[str] = None


class MfaPayload(BaseModel):
    mfa_code: str


class HydrationPayload(BaseModel):
    amount_ml: int = 500
    date: Optional[str] = None
    client_date: Optional[str] = None
    client_event_id: Optional[str] = None
    id: Optional[str] = None

    @field_validator("amount_ml", mode="before")
    @classmethod
    def _validate_amount_ml_before(cls, v: Any) -> Any:
        return _reject_bool_nonfinite(v, "amount_ml")


class TelemetryOverridePayload(BaseModel):
    sleep_score: Optional[int] = None
    sleep_duration: Optional[str] = None
    body_battery: Optional[int] = None
    training_readiness: Optional[int] = None
    date: Optional[str] = None
    client_date: Optional[str] = None
    key: Optional[str] = None
    value: Optional[Union[int, float, str]] = None
    category: Optional[str] = None

    @field_validator("sleep_score", "body_battery", "training_readiness", "value", mode="before")
    @classmethod
    def _validate_metric_before(cls, v: Any, info: Any) -> Any:
        return _reject_bool_nonfinite(v, info.field_name)


class PrescriptionOverridePayload(BaseModel):
    exercise_id: str
    weight: Union[float, int, str]
    reps: Union[int, str]


class ExercisePreferencesPayload(BaseModel):
    custom_exercises: Optional[List[Any]] = None
    permanent_swaps: Optional[Dict[str, Any]] = None
    hidden_exercises: Optional[List[Any]] = None


class ManualScalePayload(BaseModel):
    weight_kg: float
    body_fat_pct: Optional[float] = None

    @field_validator("weight_kg", "body_fat_pct", mode="before")
    @classmethod
    def _validate_scale_before(cls, v: Any, info: Any) -> Any:
        return _reject_bool_nonfinite(v, info.field_name)


static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.isdir(os.path.join(static_dir, "css")):
    app.mount("/css", StaticFiles(directory=os.path.join(static_dir, "css")), name="css")
if os.path.isdir(os.path.join(static_dir, "js")):
    app.mount("/js", StaticFiles(directory=os.path.join(static_dir, "js")), name="js")


@app.get("/")
@app.get("/index.html")
@app.get("/clinical-summary")
def root():
    static_index = os.path.join(static_dir, "index.html")
    if os.path.exists(static_index):
        return FileResponse(static_index)
    return {
        "service": "PULSE • Hybrid Athlete OS Cloud Engine",
        "status": "online",
        "docs": "/docs",
        "version": "1.0.0"
    }


@app.get("/sw.js")
def get_sw():
    sw_file = os.path.join(static_dir, "sw.js")
    if os.path.exists(sw_file):
        return FileResponse(sw_file, media_type="application/javascript")
    raise HTTPException(status_code=404, detail="sw.js not found")


@app.get("/manifest.json")
def get_manifest():
    mf_file = os.path.join(static_dir, "manifest.json")
    if os.path.exists(mf_file):
        return FileResponse(mf_file, media_type="application/manifest+json")
    raise HTTPException(status_code=404, detail="manifest.json not found")


@app.get("/icon.svg")
def get_icon_svg():
    p = os.path.join(static_dir, "icon.svg")
    if os.path.exists(p):
        return FileResponse(p, media_type="image/svg+xml")
    raise HTTPException(status_code=404, detail="icon.svg not found")


@app.get("/icon-192.png")
def get_icon_192():
    p = os.path.join(static_dir, "icon-192.png")
    if os.path.exists(p):
        return FileResponse(p, media_type="image/png")
    raise HTTPException(status_code=404, detail="icon-192.png not found")


@app.get("/icon-512.png")
def get_icon_512():
    p = os.path.join(static_dir, "icon-512.png")
    if os.path.exists(p):
        return FileResponse(p, media_type="image/png")
    raise HTTPException(status_code=404, detail="icon-512.png not found")


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "timestamp": uk_now().isoformat(),
        "state_loaded": os.path.exists(LIVE_STATE_PATH),
        "sleep_friendly": _is_sleep_friendly_mode(),
    }


class AuthLoginPayload(BaseModel):
    secret: str


@app.get("/api/auth/status")
def auth_status(request: Request):
    authed, _ = _is_request_authenticated(request)
    return {
        "auth_required": bool(PULSE_API_SECRET),
        "authenticated": authed
    }


def _get_client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if fwd:
        return fwd
    return request.client.host if request.client else "unknown"


@app.post("/api/auth/login")
def auth_login(payload: AuthLoginPayload, request: Request, response: Response):
    if not PULSE_API_SECRET:
        if os.environ.get("RAILWAY_ENVIRONMENT"):
            raise HTTPException(status_code=503, detail="Server authentication not configured")
        return {"success": True, "auth_required": False}
    client_ip = _get_client_ip(request)
    now_ts = time.time()
    with _LOGIN_FAIL_LOCK:
        bucket = _LOGIN_FAILURES[client_ip]
        while bucket and (now_ts - bucket[0]) > _LOGIN_FAIL_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= _LOGIN_MAX_FAILS:
            raise HTTPException(status_code=429, detail="Too many failed login attempts. Try again in 5 minutes.")
    if not hmac.compare_digest(payload.secret.strip(), PULSE_API_SECRET):
        with _LOGIN_FAIL_LOCK:
            _LOGIN_FAILURES[client_ip].append(now_ts)
        raise HTTPException(status_code=401, detail="Invalid access key")
    with _LOGIN_FAIL_LOCK:
        _LOGIN_FAILURES.pop(client_ip, None)
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto", "").lower() == "https"
    response.set_cookie(
        key=PULSE_SESSION_COOKIE,
        value=_sign_session_token_v2(PULSE_API_SECRET),
        httponly=True,
        samesite="lax",
        secure=is_https,
        max_age=_SESSION_TTL_SEC,
        path="/",
    )
    return {"success": True, "authenticated": True}


@app.post("/api/auth/logout")
def auth_logout(response: Response):
    response.delete_cookie(key=PULSE_SESSION_COOKIE, path="/")
    return {"success": True, "authenticated": False}


@app.get("/api/live_state")
def get_live_state(response: Response):
    if _is_sleep_friendly_mode():
        response.headers["X-Pulse-Sleep-Mode"] = "1"
        wake_status = maybe_trigger_wake_sync()
        if wake_status == "triggered":
            response.headers["X-Pulse-Wake-Sync"] = "1"
        elif wake_status == "running":
            response.headers["X-Pulse-Wake-Sync"] = "running"
    return load_live_state()


@app.post("/api/garmin/sync")
def sync_garmin(payload: Optional[DatePayload] = None):
    target_date = payload.date if payload else None
    garmin_sync_error = None
    garmin_auth_req = False
    try:
        try:
            g_res = garmin_service.sync_today(target_date, force=True)
            if isinstance(g_res, dict) and g_res.get("success") is False:
                garmin_sync_error = str(g_res.get("error") or "Garmin sync failed")
                garmin_auth_req = bool(g_res.get("requires_auth"))
        except Exception as gex:
            gex_str = str(gex)
            is_auth_exc = isinstance(gex, GarminConnectAuthenticationError) or any(
                term in gex_str for term in ("401", "Unauthorized", "invalid_grant", "No valid Garmin token", "OAuth")
            )
            garmin_auth_req = is_auth_exc
            if is_auth_exc and payload and payload.email and payload.password:
                login_res = garmin_service.login_with_credentials(payload.email, payload.password)
                if login_res.get("needs_mfa"):
                    return login_res
                if not login_res.get("success"):
                    return JSONResponse(
                        status_code=502,
                        content={
                            "success": False,
                            "upstream_auth_required": True,
                            "error": login_res.get("error", "Authentication failed"),
                        },
                    )
                try:
                    g_res2 = garmin_service.sync_today(target_date, force=True)
                    if isinstance(g_res2, dict) and g_res2.get("success") is False:
                        garmin_sync_error = str(g_res2.get("error") or "Garmin sync failed")
                        garmin_auth_req = bool(g_res2.get("requires_auth"))
                    else:
                        garmin_auth_req = False
                except Exception as gex2:
                    garmin_sync_error = str(gex2)
                    logger.warning(f"Direct Garmin OAuth sync notice after login (falling back to MND Garmin bridge): {gex2}")
            else:
                garmin_sync_error = gex_str
                logger.warning(f"Direct Garmin OAuth sync notice (falling back to MND Garmin bridge): {gex}")

        if garmin_sync_error and garmin_auth_req and payload and payload.email and payload.password:
            login_res = garmin_service.login_with_credentials(payload.email, payload.password)
            if login_res.get("needs_mfa"):
                return login_res
            if not login_res.get("success"):
                return JSONResponse(
                    status_code=502,
                    content={
                        "success": False,
                        "upstream_auth_required": True,
                        "error": login_res.get("error", "Authentication failed"),
                    },
                )
            garmin_sync_error = None
            garmin_auth_req = False
            g_res2 = garmin_service.sync_today(target_date, force=True)
            if isinstance(g_res2, dict) and g_res2.get("success") is False:
                garmin_sync_error = str(g_res2.get("error") or "Garmin sync failed")
                garmin_auth_req = bool(g_res2.get("requires_auth"))

        mnd_ok = False
        mnd_auth_req = False
        mnd_err = None
        try:
            m_res = mnd_service.fetch_today_data(target_date)
            if isinstance(m_res, dict) and m_res.get("success"):
                mnd_ok = True
            else:
                mnd_err = (m_res.get("error") if isinstance(m_res, dict) else "MyNetDiary fallback failed")
                mnd_auth_req = bool(isinstance(m_res, dict) and m_res.get("requires_auth"))
        except Exception as ex:
            mnd_err = str(ex)
            logger.warning(f"MND sync during Garmin pull: {ex}")

        if garmin_sync_error is not None and not mnd_ok:
            return JSONResponse(
                status_code=502,
                content={
                    "success": False,
                    "upstream_auth_required": bool(garmin_auth_req or mnd_auth_req),
                    "error": f"Garmin OAuth and MND fallback failed ({garmin_sync_error}; {mnd_err})",
                },
            )

        try:
            renpho_service.sync_latest()
        except Exception as rex:
            logger.warning(f"Renpho sync during Garmin pull: {rex}")

        updated = load_live_state()
        return {
            "success": True,
            "state": updated,
            "live_state": updated,
            "has_fresh_token": garmin_sync_error is None,
            "garmin_error": garmin_sync_error,
            "upstream_auth_required": bool(garmin_sync_error is not None and garmin_auth_req),
        }
    except Exception as e:
        logger.error(f"Garmin sync error: {e}")
        return JSONResponse(
            status_code=502,
            content={"success": False, "upstream_auth_required": False, "error": str(e)},
        )


@app.post("/api/garmin/submit_mfa")
def submit_garmin_mfa(payload: MfaPayload):
    res = garmin_service.submit_mfa(payload.mfa_code)
    if not res.get("success"):
        return res
    try:
        garmin_service.sync_today(force=True)
    except Exception as e:
        logger.warning(f"Garmin sync after MFA warning: {e}")
    updated = load_live_state()
    return {
        "success": True,
        "state": updated,
        "live_state": updated,
        "has_fresh_token": True
    }


class RestoreGarminSessionPayload(BaseModel):
    garmin_state: Optional[Dict[str, Any]] = None
    date: Optional[str] = None


@app.post("/api/garmin/restore_session")
def restore_garmin_session(payload: RestoreGarminSessionPayload):
    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        if payload.garmin_state and isinstance(payload.garmin_state, dict):
            _reject_non_finite_json(payload.garmin_state, "garmin_state")
            garmin = state.setdefault("garmin", {})
            for k in ("body_battery", "training_readiness", "sleep_score", "sleep_duration", "resting_hr", "hrv_status", "hrv_weekly_avg", "oauth_date", "sleep_score_source", "body_battery_manual_date", "sleep_score_manual_date", "readiness_manual_date"):
                if payload.garmin_state.get(k) is not None and (garmin.get(k) is None or k.endswith("_manual_date")):
                    garmin[k] = payload.garmin_state[k]
            if payload.date:
                state["date"] = payload.date
            save_live_state(state)
    return {
        "success": True,
        "restored_token": False,
        "state": state
    }


@app.get("/api/mnd/status")
def mnd_status():
    return mnd_service.get_status()


@app.post("/api/mnd/login")
def mnd_login(payload: MndLoginPayload):
    username = (payload.login or payload.username or payload.email or "").strip()
    if not username or not payload.password:
        raise HTTPException(status_code=400, detail="Username/email and password are required")
    res = mnd_service.login(username, payload.password)
    if not res.get("success"):
        return {
            "success": False,
            "status": "error",
            "error": res.get("error", "Invalid username/email or password."),
        }
    sync_data = None
    try:
        sync_data = mnd_service.fetch_today_data(force=True)
    except Exception as e:
        logger.warning(f"Post-login MyNetDiary sync warning: {e}")
    return {
        "success": True,
        "status": "success",
        "username": username,
        "message": res.get("message", "Successfully authenticated with MyNetDiary"),
        "sync_data": sync_data,
    }


@app.post("/api/mnd/sync")
def sync_mnd(payload: Optional[DatePayload] = None):
    target_date = payload.date if payload else None
    try:
        res = mnd_service.fetch_today_data(target_date, force=True)
        if not isinstance(res, dict) or not res.get("success"):
            return JSONResponse(
                status_code=502,
                content={
                    "success": False,
                    "upstream_auth_required": bool(isinstance(res, dict) and res.get("requires_auth")),
                    "error": (res.get("error") if isinstance(res, dict) else "MyNetDiary sync failed"),
                },
            )
        try:
            renpho_service.sync_latest()
        except Exception as rex:
            logger.warning(f"Renpho sync during MND pull: {rex}")
        state = load_live_state()
        return {"success": True, "mnd": res, "state": state}
    except Exception as e:
        logger.error(f"MyNetDiary sync error: {e}")
        return JSONResponse(
            status_code=502,
            content={"success": False, "upstream_auth_required": False, "error": str(e)},
        )


class ManualMndPayload(BaseModel):
    totals: Optional[Dict[str, Any]] = None
    meals: Optional[Dict[str, Any]] = None
    date: Optional[str] = None
    client_date: Optional[str] = None
    logged_item: Optional[Dict[str, Any]] = None
    remove_item: Optional[Dict[str, Any]] = None
    meal_category: Optional[str] = None
    client_event_id: Optional[str] = None
    id: Optional[str] = None


def _safe_nonneg_float(val: Any, field_name: str) -> float:
    if val is None or val == "":
        return 0.0
    if isinstance(val, bool):
        raise HTTPException(status_code=422, detail=f"Invalid numeric value for {field_name}")
    try:
        num = float(val)
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail=f"Invalid numeric value for {field_name}")
    if not math.isfinite(num) or num < 0:
        raise HTTPException(status_code=422, detail=f"Invalid numeric value for {field_name}")
    return num


def _safe_nonneg_int(val: Any, field_name: str) -> int:
    return int(round(_safe_nonneg_float(val, field_name)))


def _parse_validated_totals(t: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "calories": _safe_nonneg_int(t.get("calories"), "calories"),
        "protein_g": _safe_nonneg_int(t.get("protein") if t.get("protein") is not None else t.get("protein_g"), "protein"),
        "carbs_g": _safe_nonneg_int(t.get("carbs") if t.get("carbs") is not None else t.get("carbs_g"), "carbs"),
        "fat_g": _safe_nonneg_int(t.get("fat") if t.get("fat") is not None else t.get("fat_g"), "fat"),
        "fiber_g": _safe_nonneg_int(t.get("fiber") if t.get("fiber") is not None else t.get("fiber_g"), "fiber"),
        "sodium_mg": _safe_nonneg_int(t.get("sodium") if t.get("sodium") is not None else t.get("sodium_mg"), "sodium"),
        "water_l": round(_safe_nonneg_float(t.get("water") if t.get("water") is not None else t.get("water_l"), "water"), 2),
        "sugar_g": round(_safe_nonneg_float(t.get("sugar_g"), "sugar_g"), 1),
        "sat_fat_g": round(_safe_nonneg_float(t.get("sat_fat_g"), "sat_fat_g"), 1),
    }


def _pop_matching_overlay(items_list: List[Dict[str, Any]], rm_id: str, rm_sig: Optional[tuple], rm_cat: str) -> Optional[Dict[str, Any]]:
    if rm_id:
        for i, ov in enumerate(items_list):
            if isinstance(ov, dict) and str(ov.get("id") or "") == rm_id:
                return items_list.pop(i)
    if rm_sig is not None:
        for pass_cat in ([rm_cat] if rm_cat else []) + [None]:
            for i, ov in enumerate(items_list):
                if not isinstance(ov, dict):
                    continue
                if pass_cat is not None and str(ov.get("category") or "snacks").lower() != pass_cat:
                    continue
                ov_sig = mnd_service._normalize_meal_sig(ov.get("name", ""), ov.get("cals", 0), ov.get("p", 0))
                if ov_sig == rm_sig:
                    return items_list.pop(i)
    return None


@app.post("/api/mnd/manual")
def manual_mnd_entry(payload: ManualMndPayload):
    _reject_non_finite_json(payload.totals, "totals")
    _reject_non_finite_json(payload.meals, "meals")
    _reject_non_finite_json(payload.logged_item, "logged_item")
    _reject_non_finite_json(payload.remove_item, "remove_item")

    now_uk = uk_now()
    today_uk = now_uk.date().isoformat()
    date_str = _validate_past_or_today_date(payload.date or payload.client_date)

    has_logged_item = isinstance(payload.logged_item, dict) and bool(str(payload.logged_item.get("name") or "").strip())
    has_remove_item = isinstance(payload.remove_item, dict)
    is_delta = has_logged_item or has_remove_item
    if not is_delta and payload.totals is None:
        raise HTTPException(status_code=422, detail="totals is required for manual nutrition snapshot")
    if payload.totals is not None and not isinstance(payload.totals, dict):
        raise HTTPException(status_code=422, detail="totals must be an object")

    parsed_totals = _parse_validated_totals(payload.totals) if isinstance(payload.totals, dict) else None

    validated_logged_item = None
    if has_logged_item:
        li = payload.logged_item
        cat = str(payload.meal_category or li.get("category") or "snacks").lower()
        if cat not in ("breakfast", "lunch", "dinner", "snacks"):
            cat = "snacks"
        validated_logged_item = {
            "id": str(li.get("id") or "").strip() or f"app_{uuid.uuid4().hex[:10]}",
            "category": cat,
            "name": str(li.get("name")).strip()[:200],
            "cals": _safe_nonneg_int(li.get("cals"), "logged_item.cals"),
            "p": _safe_nonneg_int(li.get("p"), "logged_item.p"),
            "c": _safe_nonneg_int(li.get("c"), "logged_item.c"),
            "f": _safe_nonneg_int(li.get("f"), "logged_item.f"),
            "added_at": now_uk.isoformat(),
        }

    validated_remove = None
    if has_remove_item:
        ri = payload.remove_item
        rm_id = str(ri.get("id") or "").strip()
        rm_name = str(ri.get("name") or "").strip()
        if not rm_id and not rm_name:
            raise HTTPException(status_code=422, detail="remove_item must specify id or name")
        rm_cat = str(ri.get("meal_category") or ri.get("category") or payload.meal_category or "").lower()
        if rm_cat not in ("breakfast", "lunch", "dinner", "snacks"):
            rm_cat = ""
        rm_cals = _safe_nonneg_int(ri.get("cals"), "remove_item.cals")
        rm_p = _safe_nonneg_int(ri.get("p"), "remove_item.p")
        rm_c = _safe_nonneg_int(ri.get("c"), "remove_item.c")
        rm_f = _safe_nonneg_int(ri.get("f"), "remove_item.f")
        validated_remove = {
            "id": rm_id,
            "name": rm_name,
            "category": rm_cat or "snacks",
            "cals": rm_cals,
            "p": rm_p,
            "c": rm_c,
            "f": rm_f,
            "sig": list(mnd_service._normalize_meal_sig(rm_name, rm_cals, rm_p)) if rm_name else None,
        }

    now_iso = now_uk.isoformat()
    yesterday_str = (now_uk.date() - timedelta(days=1)).isoformat()
    event_id = str(payload.client_event_id or payload.id or "").strip()

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        if event_id:
            if not db.claim_idempotency_key("mnd_manual", event_id):
                return {"success": True, "duplicate": True, "mnd_logged": state.get("mnd_logged"), "state": state}

        app_logged = state.setdefault("app_logged_meals", {})
        if not isinstance(app_logged, dict):
            app_logged = {}
            state["app_logged_meals"] = app_logged
        app_deleted = state.setdefault("app_deleted_meals", {})
        if not isinstance(app_deleted, dict):
            app_deleted = {}
            state["app_deleted_meals"] = app_deleted

        for d_key in list(app_logged.keys()):
            if str(d_key) < yesterday_str:
                app_logged.pop(d_key, None)
        for d_key in list(app_deleted.keys()):
            if str(d_key) < yesterday_str:
                app_deleted.pop(d_key, None)

        # Past-date write-through: write SQLite + mnd_history_cache without touching today's live_state
        if date_str < today_uk:
            cache = mnd_service._load_history_cache(include_live_state=False)
            existing_day = cache.get(date_str) if isinstance(cache.get(date_str), dict) else {}
            if is_delta:
                base_totals = parsed_totals if parsed_totals is not None else {
                    "calories": int(existing_day.get("calories") or 0),
                    "protein_g": int(existing_day.get("protein") or 0),
                    "carbs_g": int(existing_day.get("carbs") or 0),
                    "fat_g": int(round(float(existing_day.get("fat") or 0))),
                    "fiber_g": int(existing_day.get("fiber") or 0),
                    "sodium_mg": int(existing_day.get("sodium") or 0),
                    "sugar_g": float(existing_day.get("sugar_g") or 0.0),
                    "sat_fat_g": float(existing_day.get("sat_fat_g") or 0.0),
                }
                base_meals = copy.deepcopy(payload.meals) if isinstance(payload.meals, dict) else {}
                if validated_logged_item and parsed_totals is None:
                    base_totals, base_meals = mnd_service._compose_mnd_with_overlays(
                        base_totals, base_meals, [validated_logged_item], []
                    )
                elif validated_remove and parsed_totals is None:
                    base_totals["calories"] = max(0, base_totals["calories"] - validated_remove["cals"])
                    base_totals["protein_g"] = max(0, base_totals["protein_g"] - validated_remove["p"])
                    base_totals["carbs_g"] = max(0, base_totals["carbs_g"] - validated_remove["c"])
                    base_totals["fat_g"] = max(0, base_totals["fat_g"] - validated_remove["f"])
                past_logged = base_totals
                past_meals = base_meals
                db_source = "mnd_overlay"
            else:
                past_logged = parsed_totals
                past_meals = copy.deepcopy(payload.meals) if isinstance(payload.meals, dict) else {}
                db_source = "manual"

            db.upsert_daily_nutrition(
                date_str,
                int(past_logged.get("calories") or 0),
                int(past_logged.get("protein_g") or 0),
                int(past_logged.get("carbs_g") or 0),
                int(round(float(past_logged.get("fat_g") or 0))),
                source=db_source,
            )

            cache[date_str] = mnd_service._build_day_summary(date_str, past_logged, past_meals)
            mnd_service._save_history_cache(cache)

            end_dt = now_uk.date()
            win_dates = [(end_dt - timedelta(days=o)).isoformat() for o in range(13, -1, -1)]
            logged_days = [
                cache[d] for d in win_dates
                if isinstance(cache.get(d), dict) and (cache[d].get("calories") or 0) > 0
            ]
            state["mnd_history"] = {
                "window_days": len(logged_days),
                "start_date": logged_days[0]["date"] if logged_days else today_uk,
                "end_date": today_uk,
                "days": logged_days,
                "averages_10d": mnd_service._compute_history_averages(logged_days[-10:]),
                "averages_7d": mnd_service._compute_history_averages(logged_days[-7:]),
            }
            save_live_state(state)
            return {
                "success": True,
                "date": date_str,
                "past_date_only": True,
                "mnd_logged": state.get("mnd_logged"),
                "state": state,
            }

        # Today update: delta vs snapshot
        if is_delta:
            existing_cloud = state.get("mnd_cloud_logged")
            has_valid_cloud = isinstance(existing_cloud, dict) and existing_cloud.get("date") == date_str
            if has_valid_cloud:
                cloud_totals = copy.deepcopy(existing_cloud)
                cloud_meals = copy.deepcopy(state.get("mnd_cloud_meals") or {})
            else:
                if parsed_totals is not None:
                    base = copy.deepcopy(parsed_totals)
                    if validated_logged_item:
                        base["calories"] = max(0, base["calories"] - validated_logged_item["cals"])
                        base["protein_g"] = max(0, base["protein_g"] - validated_logged_item["p"])
                        base["carbs_g"] = max(0, base["carbs_g"] - validated_logged_item["c"])
                        base["fat_g"] = max(0, base["fat_g"] - validated_logged_item["f"])
                    elif validated_remove:
                        base["calories"] = base["calories"] + validated_remove["cals"]
                        base["protein_g"] = base["protein_g"] + validated_remove["p"]
                        base["carbs_g"] = base["carbs_g"] + validated_remove["c"]
                        base["fat_g"] = base["fat_g"] + validated_remove["f"]
                    base["date"] = date_str
                    base["source"] = "live_mynetdiary_cloud"
                    base["last_pulled"] = now_iso
                    cloud_totals = base
                else:
                    cloud_totals = {
                        "date": date_str, "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0,
                        "fiber_g": 0, "sodium_mg": 0, "water_l": 0.0, "sugar_g": 0.0, "sat_fat_g": 0.0,
                        "source": "live_mynetdiary_cloud", "last_pulled": now_iso,
                    }
                cloud_meals = copy.deepcopy(state.get("mnd_meals") or {})
                if validated_remove:
                    # Seed removed item once into cloud_meals if absent so tombstone subtracts cleanly
                    _, norm_cm = mnd_service._compose_mnd_with_overlays(cloud_totals, cloud_meals, [], [])
                    rm_cat = validated_remove["category"]
                    found_in_cm = any(
                        (validated_remove["id"] and str(it.get("id") or "") == validated_remove["id"])
                        or (
                            validated_remove["sig"]
                            and list(mnd_service._normalize_meal_sig(it.get("name", ""), it.get("cals", 0), it.get("p", 0))) == validated_remove["sig"]
                        )
                        for b in norm_cm.values()
                        if isinstance(b, dict)
                        for it in (b.get("items") or [])
                        if isinstance(it, dict)
                    )
                    if not found_in_cm:
                        norm_cm[rm_cat]["items"].append({
                            "id": validated_remove["id"] or "cloud_rm_0",
                            "name": validated_remove["name"],
                            "cals": validated_remove["cals"],
                            "p": validated_remove["p"],
                            "c": validated_remove["c"],
                            "f": validated_remove["f"],
                        })
                    cloud_meals = norm_cm
                state["mnd_cloud_logged"] = copy.deepcopy(cloud_totals)
                state["mnd_cloud_meals"] = copy.deepcopy(cloud_meals)

            day_app_logged = app_logged.setdefault(date_str, [])
            day_app_deleted = app_deleted.setdefault(date_str, [])

            if validated_logged_item:
                day_app_logged.append(validated_logged_item)

            if validated_remove:
                popped = _pop_matching_overlay(
                    day_app_logged,
                    validated_remove["id"],
                    tuple(validated_remove["sig"]) if validated_remove["sig"] else None,
                    validated_remove["category"],
                )
                if popped is None:
                    day_app_deleted.append({
                        "id": validated_remove["id"],
                        "sig": validated_remove["sig"],
                        "category": validated_remove["category"],
                        "name": validated_remove["name"],
                        "cals": validated_remove["cals"],
                        "p": validated_remove["p"],
                        "deleted_at": now_iso,
                    })

            composed_totals, composed_meals = mnd_service._compose_mnd_with_overlays(
                cloud_totals, cloud_meals, day_app_logged, day_app_deleted
            )
            db_water_l = 0.0
            try:
                db_water_l = round(db.get_hydration_total(date_str) / 1000.0, 2)
            except Exception:
                db_water_l = 0.0
            prev_water = float((state.get("mnd_logged") or {}).get("water_l") or 0.0)
            req_water = float(parsed_totals.get("water_l") or 0.0) if parsed_totals else 0.0
            final_water = round(max(float(composed_totals.get("water_l") or 0.0), db_water_l, prev_water, req_water), 2)

            mnd_logged = {
                "date": date_str,
                "calories": int(composed_totals.get("calories") or 0),
                "protein_g": int(composed_totals.get("protein_g") or 0),
                "carbs_g": int(composed_totals.get("carbs_g") or 0),
                "fat_g": int(composed_totals.get("fat_g") or 0),
                "fiber_g": int(composed_totals.get("fiber_g") or (parsed_totals["fiber_g"] if parsed_totals else 0)),
                "sodium_mg": int(composed_totals.get("sodium_mg") or (parsed_totals["sodium_mg"] if parsed_totals else 0)),
                "water_l": final_water,
                "sugar_g": float(composed_totals.get("sugar_g") if composed_totals.get("sugar_g") is not None else (parsed_totals["sugar_g"] if parsed_totals else 0.0)),
                "sat_fat_g": float(composed_totals.get("sat_fat_g") if composed_totals.get("sat_fat_g") is not None else (parsed_totals["sat_fat_g"] if parsed_totals else 0.0)),
                "source": "mnd_overlay" if (day_app_logged or day_app_deleted) else "live_mynetdiary_cloud",
                "last_pulled": now_iso,
            }
            state["mnd_last_synced"] = now_iso
            state["mnd_logged"] = dict(mnd_logged)
            state.setdefault("garmin", {})["mnd_logged"] = dict(mnd_logged)
            state["mnd_meals"] = composed_meals
            state["garmin"]["mnd_meals"] = composed_meals
            db_source = "mnd_overlay"
        else:
            # Snapshot override from Edit/Sync Totals modal
            db_water_l = 0.0
            try:
                db_water_l = round(db.get_hydration_total(date_str) / 1000.0, 2)
            except Exception:
                db_water_l = 0.0
            mnd_logged = {
                "date": date_str,
                "calories": parsed_totals["calories"],
                "protein_g": parsed_totals["protein_g"],
                "carbs_g": parsed_totals["carbs_g"],
                "fat_g": parsed_totals["fat_g"],
                "fiber_g": parsed_totals["fiber_g"],
                "sodium_mg": parsed_totals["sodium_mg"],
                "water_l": round(max(parsed_totals["water_l"], db_water_l), 2),
                "sugar_g": parsed_totals["sugar_g"],
                "sat_fat_g": parsed_totals["sat_fat_g"],
                "source": "manual_override",
                "last_pulled": now_iso,
            }
            state["mnd_last_synced"] = now_iso
            state["mnd_logged"] = dict(mnd_logged)
            state.setdefault("garmin", {})["mnd_logged"] = dict(mnd_logged)
            if isinstance(payload.meals, dict):
                state["mnd_meals"] = payload.meals
                state["garmin"]["mnd_meals"] = payload.meals
            db_source = "manual"

        analytics_service.recalculate_nutrition(state, date_str)
        save_live_state(state)

    try:
        db.upsert_daily_nutrition(
            date_str,
            mnd_logged["calories"],
            mnd_logged["protein_g"],
            mnd_logged["carbs_g"],
            mnd_logged["fat_g"],
            source=db_source,
        )
    except Exception as dbe:
        logger.warning(f"Failed persisting daily nutrition: {dbe}")

    return {"success": True, "mnd_logged": mnd_logged, "state": state}


@app.post("/api/renpho/sync")
def sync_renpho():
    try:
        res = renpho_service.sync_latest(force=True)
        if not isinstance(res, dict) or not res.get("success"):
            return JSONResponse(
                status_code=502,
                content={
                    "success": False,
                    "upstream_auth_required": bool(isinstance(res, dict) and res.get("requires_auth")),
                    "error": (res.get("error") if isinstance(res, dict) else "Renpho sync failed"),
                },
            )
        state = load_live_state()
        return {"success": True, "renpho": state.get("renpho", {}), "state": state}
    except Exception as e:
        logger.error(f"Renpho sync error: {e}")
        return JSONResponse(
            status_code=502,
            content={"success": False, "upstream_auth_required": False, "error": str(e)},
        )


@app.post("/api/renpho/manual")
def manual_renpho_entry(payload: ManualScalePayload):
    raw_w = float(payload.weight_kg)
    if not math.isfinite(raw_w) or raw_w <= 20.0 or raw_w >= 300.0:
        raise HTTPException(status_code=422, detail="weight_kg must be between 20 and 300 kg")
    weight_kg = round(raw_w, 2)
    if payload.body_fat_pct is not None:
        bf_check = float(payload.body_fat_pct)
        if not math.isfinite(bf_check) or bf_check < 3.0 or bf_check > 60.0:
            raise HTTPException(status_code=422, detail="body_fat_pct must be between 3 and 60")

    now_uk = uk_now()
    last_synced = now_uk.strftime('%Y-%m-%d %H:%M:%S')
    today_str = now_uk.date().isoformat()
    muscle_mass_kg = None
    water_pct = None

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        existing_renpho = state.get('renpho', {}) if isinstance(state.get('renpho'), dict) else {}
        existing_lbm = existing_renpho.get('lean_mass_kg')
        if existing_lbm is None:
            existing_lbm = (state.get('athlete') or {}).get('lean_mass_kg')

        comp = analytics_service.compute_composition_from_weight(
            weight_kg,
            existing_lbm=existing_lbm,
            body_fat_pct=payload.body_fat_pct,
        )
        body_fat_pct = comp["body_fat_pct"]
        lean_mass_kg = comp["lean_mass_kg"]
        target_weight_at_15pct = comp["target_weight_at_15pct"]
        fat_to_lose_kg = comp["fat_to_lose_kg"]

        renpho_state = state.setdefault("renpho", {})
        muscle_mass_kg = renpho_state.get("muscle_mass_kg") if lean_mass_kg is not None else None
        water_pct = renpho_state.get("water_pct") if lean_mass_kg is not None else None
        bio_synced_at = last_synced if payload.body_fat_pct is not None else (
            renpho_state.get("bio_synced_at") if lean_mass_kg is not None else None
        )
        renpho_state.update({
            "weight_kg": weight_kg,
            "body_fat_pct": body_fat_pct,
            "bf_estimated": bool(payload.body_fat_pct is None),
            "lean_mass_kg": lean_mass_kg,
            "muscle_mass_kg": muscle_mass_kg,
            "water_pct": water_pct,
            "target_weight_at_15pct": target_weight_at_15pct,
            "fat_to_lose_kg": fat_to_lose_kg,
            "source": "manual_scale_entry",
            "weight_source": "manual_scale_entry",
            "weight_synced_at": last_synced,
            "bio_synced_at": bio_synced_at,
            "last_synced": last_synced,
            "last_checked": now_uk.isoformat(),
        })

        athlete_state = state.setdefault("athlete", {})
        athlete_state.update({
            "weight_kg": weight_kg,
            "body_fat_pct": body_fat_pct,
            "bf_estimated": bool(payload.body_fat_pct is None),
            "lean_mass_kg": lean_mass_kg,
            "fat_to_lose_kg": fat_to_lose_kg,
            "target_weight_at_15pct": target_weight_at_15pct,
            "target_weight_kg": target_weight_at_15pct,
        })

        try:
            db.upsert_renpho_measurements([{
                "id": f"manual_{today_str}",
                "timeStamp": int(now_uk.timestamp()),
                "localCreatedAt": last_synced,
                "weight": weight_kg,
                "bodyfat": body_fat_pct,
                "fatFreeWeight": lean_mass_kg,
                "sinew": muscle_mass_kg,
                "water": water_pct,
            }])
        except Exception as dbe:
            logger.warning(f"Failed upserting manual Renpho entry to SQLite: {dbe}")

        save_live_state(state)

    return {"success": True, "renpho": state["renpho"], "state": state}


@app.get("/api/renpho/history")
def get_renpho_history(days: int = 90):
    try:
        data = renpho_service.get_history(days=days)
        return {"success": True, "days": days, "count": len(data), "history": data}
    except Exception as e:
        logger.error(f"Renpho history error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/strength/history")
def get_strength_history(days: int = 30):
    try:
        data = db.get_strength_history(days=days)
        return {"success": True, "days": days, "exercises": data}
    except Exception as e:
        logger.error(f"Strength history error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/hydration/add")
def add_hydration(payload: HydrationPayload):
    if payload.amount_ml <= 0 or payload.amount_ml > 5000:
        raise HTTPException(status_code=422, detail="amount_ml must be between 1 and 5000 ml")
    date_str = _validate_past_or_today_date(payload.date or payload.client_date)
    today_uk = uk_today_str()
    event_id = str(payload.client_event_id or payload.id or "").strip()

    try:
        with state_store.state_lock(LIVE_STATE_PATH):
            state = load_live_state(raise_on_corrupt=True)
            if event_id:
                if not db.claim_idempotency_key("hydration_add", event_id):
                    curr_ml = db.get_hydration_total(date_str)
                    return {
                        "success": True,
                        "duplicate": True,
                        "date": date_str,
                        "total_ml": curr_ml,
                        "water_l": round(curr_ml / 1000.0, 2),
                        "state": state,
                    }
            total_ml = db.add_hydration(date_str, payload.amount_ml)
            new_water_l = round(total_ml / 1000.0, 2)
            if date_str == today_uk:
                garmin_state = state.setdefault("garmin", {})
                mnd_logged = garmin_state.setdefault("mnd_logged", {})
                current_water_l = float(mnd_logged.get("water_l") or 0.0)
                new_water_l = round(max(current_water_l + (payload.amount_ml / 1000.0), total_ml / 1000.0), 2)
                mnd_logged["water_l"] = new_water_l
                if "mnd_logged" in state and isinstance(state["mnd_logged"], dict):
                    state["mnd_logged"]["water_l"] = new_water_l
                save_live_state(state)
        return {
            "success": True,
            "date": date_str,
            "amount_added_ml": payload.amount_ml,
            "total_ml": total_ml,
            "water_l": new_water_l,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Hydration add error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


def _coerce_weight_kg(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        f = float(val)
        return f if math.isfinite(f) else None
    s = str(val).strip()
    if not s:
        return None
    if s.lower() in ("body", "bw", "bodyweight", "body weight"):
        return 0.0
    s = re.sub(r"^2\s*[×x]\s*", "", s, flags=re.IGNORECASE).strip()
    s = re.sub(r"kg$", "", s, flags=re.IGNORECASE).strip()
    try:
        f = float(s)
        return f if math.isfinite(f) else None
    except ValueError:
        return None


def _coerce_int_reps(val: Any) -> Optional[int]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        return int(round(val)) if math.isfinite(val) else None
    s = str(val).strip()
    if not s:
        return None
    try:
        f = float(s)
        return int(round(f)) if math.isfinite(f) else None
    except ValueError:
        return None


@app.post("/api/sync_set")
def sync_set(payload: SetLogPayload):
    w = _coerce_weight_kg(payload.logged_weight)
    r = _coerce_int_reps(payload.logged_reps)
    if w is None or r is None or w < 0 or w > 500 or r < 0 or r > 200:
        raise HTTPException(
            status_code=422,
            detail="Invalid set metrics: logged_weight must be [0, 500] kg (or Bodyweight) and logged_reps [0, 200]",
        )
    target_w = _coerce_weight_kg(payload.target_weight)
    target_r = _coerce_int_reps(payload.target_reps)
    event_id = str(payload.client_event_id or payload.id or "").strip()

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        if event_id:
            if not db.claim_idempotency_key("sync_set", event_id):
                return {"success": True, "duplicate": True, "status": "success", "state": state}

        prescriptions = state.setdefault("strength_prescriptions", {})
        existing_sp = prescriptions.get(payload.exercise_id)
        if not isinstance(existing_sp, dict):
            existing_sp = {}
            prescriptions[payload.exercise_id] = existing_sp

        e1rm = round(w * (1.0 + r / 30.0), 1)
        prev_best = None
        if w > 0 and r > 0:
            db_best = db.get_exercise_best_e1rm(payload.exercise_id)
            priors = [
                float(v)
                for v in (db_best, existing_sp.get("e1rm"))
                if not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(float(v)) and float(v) > 0
            ]
            prev_best = round(max(priors), 1) if priors else None

        eff_target_w = target_w if (target_w is not None and target_w > 0) else _coerce_weight_kg(existing_sp.get("weight"))
        if payload.is_warmup is not None:
            is_warmup = bool(payload.is_warmup)
        else:
            is_warmup = bool(eff_target_w is not None and eff_target_w > 0 and w > 0 and w < 0.75 * eff_target_w)
        if is_warmup:
            db.log_strength_set(payload.exercise_id, w, r, e1rm, is_warmup=True)
            return {
                "success": True,
                "status": "success",
                "result": {
                    "status": "warmup",
                    "e1rm": e1rm,
                    "is_pr": False,
                    "prev_best_e1rm": prev_best,
                },
            }

        if payload.is_warmup is False and w > 0:
            db.promote_recent_warmup_sets(payload.exercise_id, w, within_minutes=45)

        sp = existing_sp
        if payload.logged_weight is not None:
            sp["last_logged_weight"] = payload.logged_weight
        if payload.logged_reps is not None:
            sp["last_logged_reps"] = payload.logged_reps

        is_pr = bool(w > 0 and r > 0 and (prev_best is None or e1rm > prev_best))
        sp["is_pr"] = is_pr
        sp["prev_best_e1rm"] = prev_best
        db.log_strength_set(payload.exercise_id, w, r, e1rm, is_warmup=False)
        sp["last_e1rm"] = e1rm
        sp["e1rm"] = round(max(e1rm, prev_best), 1) if (prev_best is not None and w > 0) else e1rm
        sp["last_updated"] = uk_now().isoformat()

        eff_target_r = target_r or r
        pct_diff = ((r - eff_target_r) / eff_target_r) if eff_target_r > 0 else 0.0
        is_severe_underperf = (
            (r == 0)
            or (eff_target_r - r >= 3)
            or (eff_target_r > 0 and r <= int(eff_target_r * 0.65))
            or (pct_diff <= -0.20)
        )
        if target_r and r >= target_r:
            sp["progression_ready"] = True
            sp["status"] = "progressed"
            sp["weight"] = round(w + (2.5 if w > 0 else 0.0), 1) if w > 0 else payload.logged_weight
            sp["reps"] = target_r if w > 0 else (r + 1)
        elif is_severe_underperf and w > 0:
            sp["progression_ready"] = False
            sp["status"] = "deloaded"
            deload_w = min(w, max(2.5, round((w * 0.85) / 2.5) * 2.5))
            sp["weight"] = deload_w
            sp["reps"] = eff_target_r
        else:
            sp["progression_ready"] = False
            sp["status"] = "holding"
            sp["weight"] = w if w > 0 else payload.logged_weight
            sp["reps"] = eff_target_r

        save_live_state(state)
    return {"success": True, "status": "success", "result": sp}


def _validate_payload_size(payload_obj: Any, max_bytes: int = 65536) -> None:
    try:
        encoded = json.dumps(payload_obj, allow_nan=False).encode("utf-8")
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Payload must be finite, JSON-serializable")
    if len(encoded) > max_bytes:
        raise HTTPException(status_code=422, detail=f"Payload exceeds maximum allowed size ({max_bytes} bytes)")


@app.post("/api/sync_session")
def sync_session(payload: Dict[str, Any]):
    _reject_non_finite_json(payload, "sync_session")
    _validate_payload_size(payload, 65536)

    now_iso = uk_now().isoformat()
    today_uk = uk_today_str()
    entry = dict(payload or {})
    raw_date = entry.get("date") or entry.get("client_date")
    if raw_date is not None and str(raw_date).strip() != "":
        date_str_day = _validate_past_or_today_date(raw_date, allow_none=False)
    else:
        date_str_day = today_uk
        entry["date"] = now_iso
    entry["synced_at"] = now_iso

    event_id = str(entry.get("client_event_id") or entry.get("id") or "").strip()

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        if event_id:
            if not db.claim_idempotency_key("sync_session", event_id):
                return {"success": True, "duplicate": True, "status": "success", "state": state}

        try:
            db.log_workout_session(entry)
        except Exception as e:
            logger.warning(f"Could not save workout session to db: {e}")

        if date_str_day == today_uk:
            history = state.setdefault("session_history", [])
            if not isinstance(history, list):
                history = []
                state["session_history"] = history
            history.insert(0, entry)
            state["session_history"] = history[:50]
            state["last_workout_session"] = entry
            garmin_state = state.get("garmin") or {}
            live_weight_kg = _finite_pos_weight(state)
            seen_act_objs = set()
            for act in list(garmin_state.get("today_activities") or []) + list((garmin_state.get("recent_activities") or [])[:10]):
                if not isinstance(act, dict) or id(act) in seen_act_objs:
                    continue
                seen_act_objs.add(id(act))
                if str(act.get("date") or "").startswith(date_str_day) and isinstance(act.get("exercise_sets"), list):
                    if set_matcher.enrich_garmin_activity_with_pulse_sets(
                        act,
                        [entry],
                        barbell_plate_only_offset_kg=set_matcher.get_garmin_barbell_offset_kg(db),
                        custom_exercise_names=set_matcher.extract_custom_exercise_names(state),
                    ) and "strength" in str(act.get("name") or "").lower():
                        bio_title = f"{act.get('sub_title') or ''} {act.get('matched_exercises_summary') or ''}".strip()
                        act["benefits"] = benefits_engine.generate_benefits(
                            act.get("name") or "Strength_training",
                            bio_title,
                            act.get("duration_min") or 0,
                            act.get("calories") or 0,
                            act.get("avg_hr") or 0,
                            act.get("max_hr") or 0,
                            act.get("aerobic_te") or 0.0,
                            act.get("anaerobic_te") or 0.0,
                            weight_kg=live_weight_kg,
                        )
            save_live_state(state)

    return {"success": True, "status": "success", "session": entry}


class EditSessionSetPayload(BaseModel):
    session_id: Optional[str] = None
    session_date: Optional[str] = None
    detail_key: str
    exercise_id: Optional[str] = None
    weight: Union[float, int, str]
    reps: Union[int, float, str]


def _recompute_strength_prescription(
    state: Dict[str, Any],
    exercise_id: str,
    new_weight: float,
    new_reps: int,
    target_reps: Optional[int],
) -> None:
    if not exercise_id:
        return
    prescriptions = state.setdefault("strength_prescriptions", {})
    sp = prescriptions.get(exercise_id)
    if not isinstance(sp, dict):
        sp = {}
        prescriptions[exercise_id] = sp

    db_best = db.get_exercise_best_e1rm(exercise_id)
    hist_rows = db.get_strength_history(days=365).get(exercise_id, [])
    latest_row = hist_rows[-1] if hist_rows else None

    if latest_row is not None:
        latest_w = float(latest_row.get("weight") or 0.0)
        latest_r = int(latest_row.get("reps") or 0)
        latest_e1rm = round(float(latest_row.get("e1rm") or 0.0), 1)
    else:
        latest_w = float(new_weight)
        latest_r = int(new_reps)
        latest_e1rm = round(latest_w * (1.0 + latest_r / 30.0), 1)

    raw_prev_best = sp.get("prev_best_e1rm")
    prev_best = (
        round(float(raw_prev_best), 1)
        if not isinstance(raw_prev_best, bool)
        and isinstance(raw_prev_best, (int, float))
        and math.isfinite(float(raw_prev_best))
        and float(raw_prev_best) > 0
        else None
    )
    e1rm_candidates = [
        float(v)
        for v in (db_best, prev_best, latest_e1rm)
        if v is not None and not isinstance(v, bool) and math.isfinite(float(v)) and float(v) > 0
    ]
    best_e1rm = round(max(e1rm_candidates), 1) if e1rm_candidates else latest_e1rm

    sp["last_logged_weight"] = latest_w
    sp["last_logged_reps"] = latest_r
    sp["last_e1rm"] = latest_e1rm
    sp["e1rm"] = best_e1rm
    sp["is_pr"] = bool(latest_w > 0 and latest_r > 0 and prev_best is not None and latest_e1rm > prev_best)
    sp["last_updated"] = uk_now().isoformat()

    eff_target_r = target_reps or _coerce_int_reps(sp.get("reps")) or latest_r
    pct_diff = ((latest_r - eff_target_r) / eff_target_r) if eff_target_r > 0 else 0.0
    is_severe_underperf = (
        (latest_r == 0)
        or (eff_target_r - latest_r >= 3)
        or (eff_target_r > 0 and latest_r <= int(eff_target_r * 0.65))
        or (pct_diff <= -0.20)
    )
    if eff_target_r and latest_r >= eff_target_r:
        sp["progression_ready"] = True
        sp["status"] = "progressed"
        if latest_w > 0:
            sp["weight"] = round(latest_w + 2.5, 1)
            sp["reps"] = eff_target_r
        else:
            sp["reps"] = latest_r + 1
    elif is_severe_underperf and latest_w > 0:
        sp["progression_ready"] = False
        sp["status"] = "deloaded"
        sp["weight"] = min(latest_w, max(2.5, round((latest_w * 0.85) / 2.5) * 2.5))
        sp["reps"] = eff_target_r
    else:
        sp["progression_ready"] = False
        sp["status"] = "holding"
        if latest_w > 0:
            sp["weight"] = latest_w
        sp["reps"] = eff_target_r


class BatchEditSetItem(BaseModel):
    detail_key: str
    exercise_id: Optional[str] = None
    weight: Union[float, int, str]
    reps: Union[int, float, str]


class BatchReconcileGarminPayload(BaseModel):
    session_id: Optional[str] = None
    session_date: Optional[str] = None
    updates: List[BatchEditSetItem]


def _find_target_session_for_set_edit(
    state: Dict[str, Any],
    req_sid: str,
    req_date: str,
    detail_key: str,
) -> Optional[Dict[str, Any]]:
    history = state.get("session_history") if isinstance(state.get("session_history"), list) else []
    last_sess = state.get("last_workout_session") if isinstance(state.get("last_workout_session"), dict) else None
    for s in history:
        if not isinstance(s, dict) or not isinstance(s.get("details"), dict):
            continue
        if detail_key not in s["details"]:
            continue
        s_id = str(s.get("id") or s.get("client_event_id") or "")
        s_date = str(s.get("date") or "")[:10]
        if req_sid and s_id == req_sid:
            return s
        if not req_sid and (not req_date or s_date == req_date):
            return s
    if req_sid and req_date:
        for s in history:
            if isinstance(s, dict) and isinstance(s.get("details"), dict) and detail_key in s["details"] and str(s.get("date") or "")[:10] == req_date:
                return s
    if last_sess and isinstance(last_sess.get("details"), dict) and detail_key in last_sess["details"]:
        return last_sess
    return None


def _apply_set_edit_inside_lock(
    state: Dict[str, Any],
    target_sess: Dict[str, Any],
    detail_key: str,
    exercise_id_opt: Optional[str],
    new_w: float,
    new_r: int,
    req_sid: str,
    req_date: str,
) -> Optional[Tuple[Dict[str, Any], str, str, bool]]:
    old_entry = target_sess["details"].get(detail_key)
    if not isinstance(old_entry, dict):
        return None
    old_w = _coerce_weight_kg(old_entry.get("weight"))
    old_r = _coerce_int_reps(old_entry.get("reps"))
    target_r = _coerce_int_reps(old_entry.get("target_r"))
    set_time = str(old_entry.get("time") or "")
    ex_id = str(exercise_id_opt or old_entry.get("exercise_id") or re.sub(r"_(?:wu)?\d+$", "", detail_key))
    sess_dt = time_utils.parse_uk_ts(target_sess.get("date"))
    sess_date_str = req_date or (sess_dt.date().isoformat() if sess_dt is not None else str(target_sess.get("date") or "")[:10])
    is_explicit_wu = bool(old_entry.get("explicit_warmup")) or bool(re.search(r"_wu\d+$", detail_key))

    new_e1rm = round(new_w * (1.0 + new_r / 30.0), 1)
    new_weight_val: Any = int(new_w) if float(new_w).is_integer() else round(new_w, 1)
    updated_fields: Dict[str, Any] = {
        "weight": new_weight_val,
        "reps": int(new_r),
        "e1rm": new_e1rm,
    }
    if not is_explicit_wu:
        updated_fields["is_warmup"] = False
        if target_r is not None and target_r > 0:
            updated_fields["status"] = "missed" if (new_r < target_r or new_r == 0) else "logged"
        else:
            updated_fields["status"] = "logged"

    old_entry.update(updated_fields)

    last_sess = state.get("last_workout_session") if isinstance(state.get("last_workout_session"), dict) else None
    if last_sess is not None and last_sess is not target_sess and isinstance(last_sess.get("details"), dict):
        ls_id = str(last_sess.get("id") or last_sess.get("client_event_id") or "")
        ts_id = str(target_sess.get("id") or target_sess.get("client_event_id") or "")
        if ((ts_id and ls_id == ts_id) or str(last_sess.get("date") or "")[:10] == sess_date_str) and isinstance(last_sess["details"].get(detail_key), dict):
            last_sess["details"][detail_key].update(updated_fields)

    try:
        db.update_workout_session_set(
            req_sid or str(target_sess.get("id") or target_sess.get("client_event_id") or ""),
            sess_date_str,
            detail_key,
            updated_fields,
        )
    except Exception as e:
        logger.warning(f"Could not update workout_sessions in db: {e}")

    try:
        db.update_strength_log_set(
            ex_id,
            sess_date_str,
            old_w,
            old_r,
            new_w,
            new_r,
            new_e1rm,
            set_time_hhmm=set_time,
            is_warmup=True if is_explicit_wu else False,
        )
    except Exception as e:
        logger.warning(f"Could not update strength_logs in db: {e}")

    if not is_explicit_wu:
        _recompute_strength_prescription(state, ex_id, new_w, new_r, target_r)

    return old_entry, ex_id, sess_date_str, is_explicit_wu


def _refresh_garmin_enriched_activities(
    state: Dict[str, Any],
    sess_date_strs: set,
    preloaded_db_sessions: List[Dict[str, Any]],
) -> None:
    candidate_sessions = set_matcher.collect_candidate_pulse_sessions(
        state,
        preloaded_db_sessions=preloaded_db_sessions,
    )
    garmin_state = state.get("garmin") or {}
    live_weight_kg = _finite_pos_weight(state)
    seen_act_objs = set()
    for act in list(garmin_state.get("today_activities") or []) + list((garmin_state.get("recent_activities") or [])[:10]):
        if not isinstance(act, dict) or id(act) in seen_act_objs:
            continue
        seen_act_objs.add(id(act))
        act_d = str(act.get("date") or "")
        if any(act_d.startswith(ds) for ds in sess_date_strs if ds) and isinstance(act.get("exercise_sets"), list):
            if set_matcher.enrich_garmin_activity_with_pulse_sets(
                act,
                candidate_sessions,
                barbell_plate_only_offset_kg=set_matcher.get_garmin_barbell_offset_kg(db),
                custom_exercise_names=set_matcher.extract_custom_exercise_names(state),
            ) and "strength" in str(act.get("name") or "").lower():
                bio_title = f"{act.get('sub_title') or ''} {act.get('matched_exercises_summary') or ''}".strip()
                act["benefits"] = benefits_engine.generate_benefits(
                    act.get("name") or "Strength_training",
                    bio_title,
                    act.get("duration_min") or 0,
                    act.get("calories") or 0,
                    act.get("avg_hr") or 0,
                    act.get("max_hr") or 0,
                    act.get("aerobic_te") or 0.0,
                    act.get("anaerobic_te") or 0.0,
                    weight_kg=live_weight_kg,
                )


@app.post("/api/session/edit_set")
def edit_session_set(payload: EditSessionSetPayload):
    new_w = _coerce_weight_kg(payload.weight)
    new_r = _coerce_int_reps(payload.reps)
    if new_w is None or new_r is None or new_w < 0 or new_w > 500 or new_r < 0 or new_r > 200:
        raise HTTPException(
            status_code=422,
            detail="Invalid set metrics: weight must be [0, 500] kg (or Bodyweight) and reps [0, 200]",
        )
    detail_key = str(payload.detail_key or "").strip()
    if not detail_key:
        raise HTTPException(status_code=422, detail="detail_key is required")

    preloaded_db_sessions = []
    try:
        preloaded_db_sessions = db.get_workout_sessions(days=14)
    except Exception:
        preloaded_db_sessions = []

    req_sid = str(payload.session_id or "").strip()
    req_date = str(payload.session_date or "").strip()[:10]

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        target_sess = _find_target_session_for_set_edit(state, req_sid, req_date, detail_key)
        if target_sess is None:
            raise HTTPException(status_code=404, detail=f"Session set '{detail_key}' not found")
        applied = _apply_set_edit_inside_lock(
            state, target_sess, detail_key, payload.exercise_id, new_w, new_r, req_sid, req_date
        )
        if applied is None:
            raise HTTPException(status_code=404, detail=f"Session set '{detail_key}' is invalid")
        old_entry, ex_id, sess_date_str, _ = applied
        _refresh_garmin_enriched_activities(state, {sess_date_str}, preloaded_db_sessions)
        save_live_state(state)

    return {
        "success": True,
        "status": "success",
        "session": target_sess,
        "updated_set": old_entry,
        "prescription": (state.get("strength_prescriptions") or {}).get(ex_id),
        "state": state,
    }


@app.post("/api/session/reconcile_garmin")
def reconcile_garmin_watch_sets(payload: BatchReconcileGarminPayload):
    if not payload.updates or len(payload.updates) > 30:
        raise HTTPException(status_code=422, detail="updates must contain 1 to 30 set entries")

    validated_updates: List[Tuple[str, Optional[str], float, int]] = []
    for item in payload.updates:
        dk = str(item.detail_key or "").strip()
        if not dk:
            raise HTTPException(status_code=422, detail="Each update requires detail_key")
        w = _coerce_weight_kg(item.weight)
        r = _coerce_int_reps(item.reps)
        if w is None or r is None or w < 0 or w > 500 or r < 0 or r > 200:
            raise HTTPException(status_code=422, detail=f"Invalid set metrics for '{dk}'")
        validated_updates.append((dk, item.exercise_id, float(w), int(r)))

    preloaded_db_sessions = []
    try:
        preloaded_db_sessions = db.get_workout_sessions(days=14)
    except Exception:
        preloaded_db_sessions = []

    req_sid = str(payload.session_id or "").strip()
    req_date = str(payload.session_date or "").strip()[:10]
    updated_count = 0
    touched_dates = set()

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        for dk, ex_opt, w, r in validated_updates:
            target_sess = _find_target_session_for_set_edit(state, req_sid, req_date, dk)
            if target_sess is None:
                continue
            applied = _apply_set_edit_inside_lock(state, target_sess, dk, ex_opt, w, r, req_sid, req_date)
            if applied is not None:
                updated_count += 1
                touched_dates.add(applied[2])
        if updated_count == 0:
            raise HTTPException(status_code=404, detail="No matching session sets found to reconcile")
        _refresh_garmin_enriched_activities(state, touched_dates, preloaded_db_sessions)
        save_live_state(state)

    return {
        "success": True,
        "updated_count": updated_count,
        "state": state,
    }


class DeleteSessionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    activity_id: Optional[str] = None
    session_id: Optional[str] = None
    session_date: Optional[str] = None
    prune_empty_ghosts: bool = False


def _is_empty_ghost_session(sess: Any) -> bool:
    if not isinstance(sess, dict):
        return False
    if isinstance(sess.get("conditioningDrill"), dict) and sess.get("conditioningDrill"):
        return False
    if int(sess.get("setsLogged") or 0) > 0:
        return False
    details = sess.get("details")
    if isinstance(details, dict) and details:
        for v in details.values():
            if isinstance(v, dict) and v.get("logged") is not False:
                return False
    return True


@app.post("/api/session/delete")
def delete_session_or_activity(payload: DeleteSessionPayload):
    act_id = str(payload.activity_id or "").strip() or None
    sess_id = str(payload.session_id or "").strip() or None
    sess_date = str(payload.session_date or "").strip() or None
    prune_ghosts = bool(payload.prune_empty_ghosts)

    if not act_id and not sess_id and not sess_date and not prune_ghosts:
        raise HTTPException(status_code=422, detail="Provide activity_id, session_id, session_date, or prune_empty_ghosts=true")

    removed_activities = 0
    removed_sessions = 0
    pruned_ghosts = 0

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        garmin = state.setdefault("garmin", {})
        today_uk = uk_today_str()
        affected_today_cals = 0

        if act_id:
            for lst_key in ("today_activities", "recent_activities"):
                orig_list = garmin.get(lst_key)
                if not isinstance(orig_list, list):
                    continue
                kept = []
                for a in orig_list:
                    if isinstance(a, dict) and str(a.get("id") or "").strip() == act_id:
                        if lst_key == "today_activities":
                            affected_today_cals += int(round(float(a.get("calories") or 0)))
                        if lst_key == "recent_activities":
                            removed_activities += 1
                        continue
                    kept.append(a)
                garmin[lst_key] = kept
            try:
                db.delete_manual_activity(act_id)
            except Exception as exc:
                logger.warning(f"Could not delete manual activity {act_id} from db: {exc}")
            if affected_today_cals > 0:
                garmin["active_calories"] = max(0, int(garmin.get("active_calories") or 0) - affected_today_cals)
                analytics_service.recalculate_nutrition(state, today_uk)

        history = state.get("session_history")
        if not isinstance(history, list):
            history = []

        if sess_id or sess_date:
            new_history = []
            for entry in history:
                if not isinstance(entry, dict):
                    continue
                e_id = str(entry.get("id") or "").strip()
                e_cid = str(entry.get("client_event_id") or "").strip()
                e_date = str(entry.get("date") or "").strip()
                matched = False
                if sess_id and (e_id == sess_id or e_cid == sess_id):
                    matched = True
                elif sess_date and not sess_id:
                    matched = e_date.startswith(sess_date) if len(sess_date) <= 10 else (e_date == sess_date)
                if matched:
                    removed_sessions += 1
                else:
                    new_history.append(entry)
            history = new_history
            try:
                db.delete_workout_session(session_id=sess_id, session_date=sess_date)
            except Exception as exc:
                logger.warning(f"Could not delete workout session from db: {exc}")

        if prune_ghosts:
            kept_history = []
            for entry in history:
                if _is_empty_ghost_session(entry):
                    pruned_ghosts += 1
                else:
                    kept_history.append(entry)
            history = kept_history
            try:
                db.prune_empty_workout_sessions()
            except Exception as exc:
                logger.warning(f"Could not prune empty workout sessions from db: {exc}")

        state["session_history"] = history
        last_ws = state.get("last_workout_session")
        if isinstance(last_ws, dict):
            last_id = str(last_ws.get("id") or "").strip()
            last_cid = str(last_ws.get("client_event_id") or "").strip()
            last_date = str(last_ws.get("date") or "").strip()
            last_removed = (
                (sess_id and (last_id == sess_id or last_cid == sess_id))
                or (sess_date and not sess_id and (last_date.startswith(sess_date) if len(sess_date) <= 10 else last_date == sess_date))
                or (prune_ghosts and _is_empty_ghost_session(last_ws))
            )
            if last_removed:
                state["last_workout_session"] = history[0] if history else None

        save_live_state(state)

    return {
        "success": True,
        "removed_sessions": removed_sessions,
        "removed_activities": removed_activities,
        "pruned_ghosts": pruned_ghosts,
        "state": state,
    }


@app.post("/api/sync_activity")
def sync_activity(payload: ActivitySyncPayload):
    _reject_non_finite_json(payload.benefits, "benefits")
    now_uk = uk_now()
    today_uk = now_uk.date().isoformat()
    raw_d = payload.date or payload.client_date
    date_str_day = _validate_past_or_today_date(raw_d)
    if raw_d and str(raw_d).strip():
        s_raw = str(raw_d).strip()
        date_str = s_raw if len(s_raw) > 10 else (now_uk.strftime("%Y-%m-%d %H:%M:%S") if date_str_day == today_uk else f"{date_str_day} 12:00:00")
    else:
        date_str = now_uk.strftime("%Y-%m-%d %H:%M:%S")

    dur = round(float(payload.duration_min or 0), 1)
    cals = int(round(float(payload.calories or 0)))
    avg_hr = int(round(float(payload.avg_hr or 0)))
    max_hr = int(round(float(payload.max_hr or 0)))
    aero_te = float(payload.aerobic_te or 0.0)
    anaero_te = float(payload.anaerobic_te or 0.0)
    sub_title = (payload.sub_title or payload.name).strip()
    event_id = str(payload.client_event_id or payload.id or "").strip()

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        if event_id:
            if not db.claim_idempotency_key("sync_activity", event_id):
                return {"success": True, "duplicate": True, "status": "success", "state": state}

        live_weight_kg = _finite_pos_weight(state)
        benefits = payload.benefits
        if not benefits:
            try:
                benefits = benefits_engine.generate_benefits(
                    payload.name,
                    sub_title,
                    dur,
                    cals,
                    avg_hr,
                    max_hr,
                    aero_te,
                    anaero_te,
                    weight_kg=live_weight_kg,
                )
            except Exception:
                benefits = []

        entry: Dict[str, Any] = {
            "id": event_id if event_id else int(now_uk.timestamp() * 1000),
            "name": payload.name,
            "sub_title": sub_title,
            "date": date_str,
            "duration_min": dur,
            "calories": cals,
            "avg_hr": avg_hr,
            "max_hr": max_hr,
            "aerobic_te": aero_te,
            "anaerobic_te": anaero_te,
            "steps": payload.steps,
            "distance_miles": payload.distance_miles,
            "benefits": benefits,
            "source": "manual_app_entry",
        }
        if event_id:
            entry["client_event_id"] = event_id

        try:
            db.log_manual_activity(entry)
        except Exception as e:
            logger.warning(f"Could not save manual activity to db: {e}")

        if date_str_day == today_uk:
            garmin = state.setdefault("garmin", {})
            today_list = garmin.setdefault("today_activities", [])
            recent_list = garmin.setdefault("recent_activities", [])
            today_list.insert(0, entry)
            garmin["active_calories"] = int(garmin.get("active_calories") or 0) + cals
            recent_list.insert(0, entry)
            garmin["recent_activities"] = recent_list[:100]
            analytics_service.recalculate_nutrition(state, date_str_day)
            save_live_state(state)

    return {"success": True, "status": "success", "activity": entry, "state": state}


_INJURY_JOINT_KEYS = ("lumbar", "shoulders", "knees", "elbows", "wrists", "ankles")
_INJURY_ALLOWED_KEYS = set(_INJURY_JOINT_KEYS) | {
    "notes",
    "assessment",
    "chronic_profile",
    "active_constraints",
    "last_diagnostic_summary",
    "joint_meta",
    "updated_at_ms",
}


def _sanitize_injuries_payload(payload: Any) -> Dict[str, Any]:
    if payload is not None and not isinstance(payload, dict):
        raise HTTPException(status_code=422, detail="Injuries payload must be a JSON object")
    _reject_non_finite_json(payload, "injuries")
    _validate_payload_size(payload, 65536)

    raw = payload or {}
    cleaned: Dict[str, Any] = {}
    for j in _INJURY_JOINT_KEYS:
        cleaned[j] = bool(raw.get(j, False))
    cleaned["notes"] = str(raw["notes"])[:2000] if raw.get("notes") is not None else ""

    raw_ts = raw.get("updated_at_ms")
    if isinstance(raw_ts, (int, float)) and not isinstance(raw_ts, bool) and math.isfinite(float(raw_ts)) and raw_ts >= 0:
        cleaned["updated_at_ms"] = int(raw_ts)
    else:
        cleaned["updated_at_ms"] = int(uk_now().timestamp() * 1000)

    if "assessment" in raw:
        ass = raw.get("assessment")
        if ass is not None and not isinstance(ass, dict):
            raise HTTPException(status_code=422, detail="assessment must be an object or null")
        cleaned["assessment"] = ass

    if isinstance(raw.get("chronic_profile"), dict):
        cp_clean: Dict[str, Dict[str, Any]] = {}
        for j, entry in raw["chronic_profile"].items():
            if j not in _INJURY_JOINT_KEYS or not isinstance(entry, dict):
                continue
            is_perm = bool(entry.get("permanent", True))
            cp_clean[j] = {
                "permanent": is_perm,
                "label": strip_markup(entry.get("label") or j.title())[:120],
                "laterality": str(entry.get("laterality") or "unspecified")[:20],
                "notes": strip_markup(entry.get("notes") or "")[:300],
            }
            # Invariant: permanent chronic profile entry always enforces top-level joint flag True
            if is_perm:
                cleaned[j] = True
        cleaned["chronic_profile"] = cp_clean

    if isinstance(raw.get("active_constraints"), dict):
        ac_clean: Dict[str, Dict[str, Any]] = {}
        valid_restr = set(exercise_biomechanics.MOVEMENT_RESTRICTIONS)
        valid_ex = set(exercise_biomechanics.EXERCISE_BIOMECHANICS) | set(exercise_biomechanics.LEGACY_EXERCISE_ALIASES)
        for j, entry in raw["active_constraints"].items():
            if j not in _INJURY_JOINT_KEYS or not isinstance(entry, dict) or not cleaned[j]:
                continue
            raw_r = entry.get("movement_restrictions") if isinstance(entry.get("movement_restrictions"), list) else []
            raw_e = entry.get("restricted_exercise_ids") if isinstance(entry.get("restricted_exercise_ids"), list) else []
            exp_h = entry.get("expires_hint_hours")
            ac_clean[j] = {
                "severity": str(entry.get("severity") or "moderate")[:20],
                "source": str(entry.get("source") or "manual")[:20],
                "laterality": str(entry.get("laterality") or "unspecified")[:20],
                "anatomical_region": str(entry.get("anatomical_region") or "other_unspecified")[:40],
                "movement_restrictions": [str(r) for r in raw_r if str(r) in valid_restr][:10],
                "restricted_exercise_ids": [str(e) for e in raw_e if str(e) in valid_ex][:25],
                "assessment_id": str(entry.get("assessment_id") or "")[:128] or None,
                "applied_at": str(entry.get("applied_at") or "")[:64],
                "expires_hint_hours": int(exp_h) if isinstance(exp_h, (int, float)) and not isinstance(exp_h, bool) and exp_h >= 0 else 72,
            }
        cleaned["active_constraints"] = ac_clean

    if isinstance(raw.get("joint_meta"), dict):
        jm_clean: Dict[str, Dict[str, Any]] = {}
        for j, entry in raw["joint_meta"].items():
            if j not in _INJURY_JOINT_KEYS or not isinstance(entry, dict) or not cleaned[j]:
                continue
            raw_since = entry.get("since_ms")
            since_ms = (
                int(raw_since)
                if isinstance(raw_since, (int, float)) and not isinstance(raw_since, bool) and math.isfinite(float(raw_since)) and raw_since >= 0
                else int(cleaned["updated_at_ms"])
            )
            raw_stage = str(entry.get("stage") or "restricted").strip().lower()
            stage = raw_stage if raw_stage in ("restricted", "light_retest") else "restricted"
            raw_snooze = entry.get("snoozed_until_ms")
            snoozed_until_ms = (
                int(raw_snooze)
                if isinstance(raw_snooze, (int, float)) and not isinstance(raw_snooze, bool) and math.isfinite(float(raw_snooze)) and raw_snooze >= 0
                else None
            )
            jm_item: Dict[str, Any] = {"since_ms": since_ms, "stage": stage}
            if snoozed_until_ms is not None:
                jm_item["snoozed_until_ms"] = snoozed_until_ms
            jm_clean[j] = jm_item
        cleaned["joint_meta"] = jm_clean

    if "last_diagnostic_summary" in raw:
        lds = raw.get("last_diagnostic_summary")
        if lds is None:
            cleaned["last_diagnostic_summary"] = None
        elif isinstance(lds, dict):
            aff = lds.get("affected_joints") if isinstance(lds.get("affected_joints"), list) else []
            lds_clean = {
                "assessment_id": str(lds.get("assessment_id") or "")[:128],
                "generated_at": str(lds.get("generated_at") or "")[:64],
                "summary_headline": strip_markup(lds.get("summary_headline") or "")[:300],
                "anatomical_region": str(lds.get("anatomical_region") or "other_unspecified")[:40],
                "severity": str(lds.get("severity") or "moderate")[:20],
                "triage_level": str(lds.get("triage_level") or "amber_deload")[:24],
                "affected_joints": [str(j) for j in aff if str(j) in _INJURY_JOINT_KEYS][:6],
            }
            if len(json.dumps(lds_clean, allow_nan=False).encode("utf-8")) > 4096:
                raise HTTPException(status_code=422, detail="last_diagnostic_summary exceeds 4096 bytes")
            cleaned["last_diagnostic_summary"] = lds_clean
        else:
            raise HTTPException(status_code=422, detail="last_diagnostic_summary must be an object or null")

    return cleaned


@app.post("/api/athlete/injuries")
def save_athlete_injuries(payload: Dict[str, Any]):
    cleaned = _sanitize_injuries_payload(payload)
    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        state["injuries"] = cleaned
        save_live_state(state)
    return {"success": True, "injuries": cleaned}


def _diagnostics_rate_key(request: Request) -> str:
    peer = request.client.host if request.client else "unknown"
    fwd = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    sess_cookie = request.cookies.get(PULSE_SESSION_COOKIE, "")
    sess_hash = hashlib.sha256(sess_cookie.encode("utf-8")).hexdigest()[:12] if sess_cookie else "anon"
    return f"{peer}|{fwd}|{sess_hash}"


@app.post("/api/diagnostics/analyze")
def analyze_diagnostics(payload: SymptomInputModel, request: Request):
    key = _diagnostics_rate_key(request)
    now_ts = time.time()
    with _DIAGNOSTICS_RATE_LOCK:
        bucket = _DIAGNOSTICS_BUCKETS[key]
        while bucket and (now_ts - bucket[0]) > _DIAGNOSTICS_RATE_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= _DIAGNOSTICS_RATE_MAX_REQS:
            retry_after = max(1, int(_DIAGNOSTICS_RATE_WINDOW_SEC - (now_ts - bucket[0])))
            return JSONResponse(
                status_code=429,
                content={"detail": "Diagnostics rate limit exceeded. Please wait before submitting another check."},
                headers={"Retry-After": str(retry_after)},
            )
        bucket.append(now_ts)

    live_state = load_live_state()
    report = diagnostics_ai.analyze_athlete_symptoms(payload, live_state)
    try:
        db.save_diagnostic_assessment({
            "id": report["assessment_id"],
            "created_at": report["generated_at"],
            "date_str": str(report["generated_at"])[:10],
            "input_mode": payload.input_mode,
            "raw_text": payload.raw_text,
            "report": report,
        })
    except Exception as exc:
        logger.warning(f"[Diagnostics] Failed saving assessment to SQLite: {exc}")
    return report


@app.get("/api/diagnostics/history")
def get_diagnostics_history(limit: int = 10):
    capped = max(1, min(25, int(limit or 10)))
    items = db.get_recent_diagnostic_assessments(limit=capped)
    return {"success": True, "count": len(items), "history": items}


@app.get("/api/coach/weekly-review")
def get_weekly_coach_review(window_days: int = 7):
    win = coach_review._normalize_window_days(window_days)
    cached = coach_review.get_cached_weekly_coach_review(db, window_days=win)
    if cached is not None:
        live_state = load_live_state()
        if coach_review.is_cached_review_stale_for_state(cached, live_state):
            cached = coach_review.generate_weekly_coach_review(live_state, db_module=db, window_days=win)
    return {
        "success": True,
        "window_days": win,
        "review": cached,
    }


@app.post("/api/coach/weekly-review")
async def create_weekly_coach_review(request: Request):
    key = _diagnostics_rate_key(request)
    now_ts = time.time()
    with _DIAGNOSTICS_RATE_LOCK:
        bucket = _DIAGNOSTICS_BUCKETS[key]
        while bucket and (now_ts - bucket[0]) > _DIAGNOSTICS_RATE_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= _DIAGNOSTICS_RATE_MAX_REQS:
            retry_after = max(1, int(_DIAGNOSTICS_RATE_WINDOW_SEC - (now_ts - bucket[0])))
            return JSONResponse(
                status_code=429,
                content={"detail": "Weekly review rate limit exceeded. Please wait before refreshing again."},
                headers={"Retry-After": str(retry_after)},
            )
        bucket.append(now_ts)

    win = 7
    try:
        raw_body = await request.body()
        if raw_body:
            parsed_body = json.loads(raw_body.decode("utf-8"))
            if isinstance(parsed_body, dict) and parsed_body.get("window_days") is not None:
                win = coach_review._normalize_window_days(parsed_body.get("window_days"))
    except Exception:
        win = 7

    live_state = load_live_state()
    review = coach_review.generate_weekly_coach_review(live_state, db_module=db, window_days=win)
    return {"success": True, "window_days": win, "review": review}


@app.post("/api/diagnostics/{assessment_id}/apply")
def mark_diagnostics_applied(assessment_id: str):
    cleaned_id = str(assessment_id or "").strip()
    if not cleaned_id:
        raise HTTPException(status_code=422, detail="assessment_id is required")
    updated = db.mark_diagnostic_applied(cleaned_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Diagnostic assessment not found")
    return {"success": True, "assessment_id": cleaned_id, "applied_to_adaptor": True}


def _parse_metric_0_100(val: Any, field_name: str) -> int:
    if isinstance(val, bool):
        raise HTTPException(status_code=422, detail=f"{field_name} must be an integer between 0 and 100")
    try:
        num = float(val)
    except (ValueError, TypeError):
        raise HTTPException(status_code=422, detail=f"{field_name} must be a number between 0 and 100")
    if not math.isfinite(num):
        raise HTTPException(status_code=422, detail=f"{field_name} must be a finite number between 0 and 100")
    score = int(round(num))
    if score < 0 or score > 100:
        raise HTTPException(status_code=422, detail=f"{field_name} must be between 0 and 100")
    return score


@app.post("/api/telemetry/override")
def override_telemetry(payload: TelemetryOverridePayload):
    if payload.key == "sleep_score" and payload.value is not None:
        payload.sleep_score = _parse_metric_0_100(payload.value, "sleep_score")
    elif payload.key == "body_battery" and payload.value is not None:
        payload.body_battery = _parse_metric_0_100(payload.value, "body_battery")
    elif payload.key == "training_readiness" and payload.value is not None:
        payload.training_readiness = _parse_metric_0_100(payload.value, "training_readiness")

    if payload.sleep_score is not None:
        payload.sleep_score = _parse_metric_0_100(payload.sleep_score, "sleep_score")
    if payload.body_battery is not None:
        payload.body_battery = _parse_metric_0_100(payload.body_battery, "body_battery")
    if payload.training_readiness is not None:
        payload.training_readiness = _parse_metric_0_100(payload.training_readiness, "training_readiness")

    today_uk = uk_today_str()
    raw_date = payload.date or payload.client_date
    target_date = _validate_past_or_today_date(raw_date) if raw_date else today_uk

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        if not raw_date and state.get("date"):
            state_d = str(state["date"])[:10]
            if state_d <= today_uk:
                target_date = state_d

        if target_date < today_uk:
            # Past-date telemetry override writes strictly to SQLite without touching today's live_state
            db_sleep = payload.sleep_score
            db_bb = payload.body_battery
            db_tr = payload.training_readiness
            if db_sleep is not None and db_bb is None:
                morning_bb = min(100, int(round(db_sleep * 1.05)))
                db_bb = max(25, min(100, morning_bb))
            if db_sleep is not None and db_tr is None:
                morning_bb = db_bb if db_bb is not None else min(100, int(round(db_sleep * 1.05)))
                db_tr = max(40, min(98, int(round(db_sleep * 0.65 + morning_bb * 0.38))))
            try:
                db.upsert_daily_biometrics(
                    target_date,
                    sleep_score=db_sleep,
                    body_battery=db_bb,
                    training_readiness=db_tr,
                    source="manual_override",
                )
            except Exception as dbe:
                logger.warning(f"Failed saving past-date telemetry override to daily_biometrics: {dbe}")
            return {"success": True, "date": target_date, "past_date_only": True}

        garmin = state.setdefault("garmin", {})
        if payload.sleep_score is not None:
            garmin["sleep_score"] = payload.sleep_score
            garmin["sleep_score_source"] = "manual_override"
            garmin["sleep_score_manual_date"] = target_date

        if payload.sleep_duration is not None:
            garmin["sleep_duration"] = payload.sleep_duration

        if payload.body_battery is not None:
            garmin["body_battery"] = payload.body_battery
            garmin["body_battery_manual_date"] = target_date
        elif payload.sleep_score is not None and garmin.get("body_battery") is None:
            active_cals_val = garmin.get("active_calories") or 0
            morning_bb = min(100, int(round(payload.sleep_score * 1.05)))
            burn_drain = int(round(active_cals_val / 45.0))
            garmin["body_battery"] = max(25, min(100, morning_bb - burn_drain))

        if payload.training_readiness is not None:
            garmin["training_readiness"] = payload.training_readiness
            garmin["readiness_manual_date"] = target_date
            tr_val = payload.training_readiness
            garmin["readiness_level"] = "OPTIMAL" if tr_val >= 85 else ("HIGH" if tr_val >= 75 else "MODERATE")
            garmin["readiness_feedback"] = "WELL_RECOVERED" if tr_val >= 75 else "MODERATE_LOAD"
        elif payload.sleep_score is not None and garmin.get("training_readiness") is None:
            active_cals_val = garmin.get("active_calories") or 0
            morning_bb = min(100, int(round(payload.sleep_score * 1.05)))
            calc_tr = int(round(payload.sleep_score * 0.65 + morning_bb * 0.38 - min(10, active_cals_val / 150.0)))
            calc_tr = max(40, min(98, calc_tr))
            garmin["training_readiness"] = calc_tr
            garmin["readiness_level"] = "OPTIMAL" if calc_tr >= 85 else ("HIGH" if calc_tr >= 75 else "MODERATE")
            garmin["readiness_feedback"] = "WELL_RECOVERED" if calc_tr >= 75 else "MODERATE_LOAD"

        save_live_state(state)

    try:
        db.upsert_daily_biometrics(
            target_date,
            sleep_score=garmin.get("sleep_score"),
            resting_hr=garmin.get("resting_hr"),
            body_battery=garmin.get("body_battery"),
            training_readiness=garmin.get("training_readiness"),
            source="manual_override",
        )
    except Exception as dbe:
        logger.warning(f"Failed saving telemetry override to daily_biometrics: {dbe}")

    return {"success": True, "garmin": garmin}


@app.post("/api/prescription/override")
def override_prescription(payload: PrescriptionOverridePayload):
    w_val = _coerce_weight_kg(payload.weight)
    if w_val is None or w_val < 0 or w_val > 500:
        raise HTTPException(status_code=422, detail="weight must be between 0 and 500 kg (or Bodyweight)")

    r_str = str(payload.reps).strip()
    r_val = _coerce_int_reps(payload.reps)
    is_valid_str_rep = bool(re.match(r"^(?:\d+s|Max|\d+-\d+)$", r_str))
    if r_val is not None:
        if r_val < 0 or r_val > 200:
            raise HTTPException(status_code=422, detail="reps must be between 0 and 200")
    elif not is_valid_str_rep:
        raise HTTPException(status_code=422, detail="reps must be 0-200, duration like '45s', 'Max', or a range like '8-12'")

    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        prescriptions = state.setdefault("strength_prescriptions", {})
        item = prescriptions.setdefault(payload.exercise_id, {})

        item["weight"] = payload.weight
        item["reps"] = payload.reps
        item["last_logged_weight"] = payload.weight
        item["last_logged_reps"] = payload.reps
        item["last_updated"] = uk_now().isoformat()

        if w_val > 0 and r_val is not None and r_val > 0:
            e1rm = round(w_val * (1.0 + r_val / 30.0), 1)
            item["e1rm"] = e1rm
            item["last_e1rm"] = e1rm

        save_live_state(state)
    return {"success": True, "exercise_id": payload.exercise_id, "prescription": item}


def _parse_weight_or_body_py(raw_val: Any) -> Any:
    if raw_val is None or isinstance(raw_val, bool):
        return "Body"
    if isinstance(raw_val, (int, float)):
        f = float(raw_val)
        if math.isfinite(f) and f > 0:
            return round(f, 1)
        return "Body"
    s = str(raw_val).strip()
    if not s or re.match(r"^(body(?:weight)?|bw)$", s, flags=re.IGNORECASE):
        return "Body"
    stripped = re.sub(r"\s*kg$", "", s, flags=re.IGNORECASE).strip()
    if re.match(r"^\d+(?:\.\d+)?$", stripped):
        f = float(stripped)
        if math.isfinite(f):
            return round(f, 1) if f > 0 else "Body"
    return s


def _normalize_custom_exercises_and_prescriptions(state: Dict[str, Any]) -> bool:
    """Repair corrupted barbell/overhead-press custom exercises and bodyweight-misclassified prescriptions."""
    if not isinstance(state, dict):
        return False
    changed = False
    rx_map = state.get("strength_prescriptions")
    if not isinstance(rx_map, dict):
        rx_map = {}

    # 1. Repair prescriptions misclassified as 'Body' when last_logged_weight > 0
    for ex_id, rx in list(rx_map.items()):
        if not isinstance(rx, dict):
            continue
        parsed_w = _parse_weight_or_body_py(rx.get("weight"))
        parsed_last_w = _parse_weight_or_body_py(rx.get("last_logged_weight"))
        is_bad_w = (parsed_w == "Body") or (isinstance(parsed_w, (int, float)) and parsed_w <= 0)
        if is_bad_w and isinstance(parsed_last_w, (int, float)) and parsed_last_w > 0:
            raw_last_r = _coerce_int_reps(rx.get("last_logged_reps"))
            last_r = raw_last_r if (raw_last_r is not None and raw_last_r > 0) else (_coerce_int_reps(rx.get("reps")) or 8)
            next_w = round(float(parsed_last_w) + 2.5, 1) if rx.get("status") == "progressed" else round(float(parsed_last_w), 1)
            calc_e1 = round(float(parsed_last_w) * (1.0 + last_r / 30.0), 1)
            prev_e1_raw = rx.get("e1rm")
            prev_e1 = float(prev_e1_raw) if isinstance(prev_e1_raw, (int, float)) and not isinstance(prev_e1_raw, bool) else 0.0
            rx["weight"] = next_w
            rx["reps"] = last_r
            rx["last_logged_weight"] = round(float(parsed_last_w), 1)
            rx["last_logged_reps"] = last_r
            rx["last_e1rm"] = calc_e1
            rx["e1rm"] = max(prev_e1, calc_e1)
            rx["last_updated"] = uk_now().isoformat()
            changed = True

    # 2. Repair custom barbell / overhead press exercises
    prefs = state.get("exercise_preferences")
    customs = prefs.get("custom_exercises") if isinstance(prefs, dict) else None
    if isinstance(customs, list):
        for ex in customs:
            if not isinstance(ex, dict):
                continue
            nm = str(ex.get("name") or "").strip()
            is_non_bb = bool(re.search(r"\b(dumbbell|db|kettlebell|kb|bodyweight|band)\b", nm, flags=re.IGNORECASE))
            is_bb = bool(re.search(r"\b(barbell|bb)\b", nm, flags=re.IGNORECASE)) and not is_non_bb
            is_vpush = bool(re.search(r"\b(overhead|ohp|military|shoulder\s*press|push\s*press|z-?press|arnold\s*press|strict\s*press)\b", nm, flags=re.IGNORECASE))
            is_heavy = bool(re.search(r"\b(press|squat|row|rdl|deadlift)\b", nm, flags=re.IGNORECASE))

            if is_vpush and str(ex.get("family") or "").strip() in ("", "horizontal_push", "functional"):
                ex["family"] = "vertical_push"
                changed = True

            gear = ex.get("requiredGear")
            if not isinstance(gear, list):
                gear = []
                ex["requiredGear"] = gear
            if is_bb and "barbell" not in gear:
                gear.append("barbell")
                changed = True

            if is_bb and is_heavy and str(ex.get("rest") or "60s").strip() == "60s":
                ex["rest"] = "90s"
                changed = True

            raw_tw = ex.get("targetWeight", "Body")
            parsed_tw = _parse_weight_or_body_py(raw_tw)
            if is_bb and (parsed_tw == "Body" or (isinstance(parsed_tw, (int, float)) and parsed_tw <= 0)):
                ex_id = ex.get("id")
                rx = rx_map.get(ex_id) if ex_id else None
                rx_w = _parse_weight_or_body_py(rx.get("weight")) if isinstance(rx, dict) else "Body"
                rx_last_w = _parse_weight_or_body_py(rx.get("last_logged_weight")) if isinstance(rx, dict) else "Body"
                if isinstance(rx_w, (int, float)) and rx_w > 0:
                    parsed_tw = rx_w
                elif isinstance(rx_last_w, (int, float)) and rx_last_w > 0:
                    parsed_tw = rx_last_w
                else:
                    parsed_tw = 40.0 if is_vpush else 20.0
            if parsed_tw != raw_tw:
                ex["targetWeight"] = int(parsed_tw) if isinstance(parsed_tw, float) and parsed_tw.is_integer() else parsed_tw
                changed = True

    return changed


@app.post("/api/preferences/exercises")
def update_exercise_preferences(payload: ExercisePreferencesPayload):
    _reject_non_finite_json(payload.custom_exercises, "custom_exercises")
    _reject_non_finite_json(payload.permanent_swaps, "permanent_swaps")
    _reject_non_finite_json(payload.hidden_exercises, "hidden_exercises")
    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        prefs = state.setdefault("exercise_preferences", {})
        if payload.custom_exercises is not None:
            prefs["custom_exercises"] = payload.custom_exercises
        if payload.permanent_swaps is not None:
            prefs["permanent_swaps"] = payload.permanent_swaps
        if payload.hidden_exercises is not None:
            prefs["hidden_exercises"] = payload.hidden_exercises
        _normalize_custom_exercises_and_prescriptions(state)
        save_live_state(state)
    return {"success": True, "exercise_preferences": state["exercise_preferences"]}


class AnnotateActivityPayload(BaseModel):
    activity_id: Union[str, int]
    user_text: str


@app.post("/api/annotate_activity")
def annotate_activity(payload: AnnotateActivityPayload):
    act_id_str = str(payload.activity_id)
    text = payload.user_text.strip()
    try:
        db.set_kv(f"activity_note_{act_id_str}", text)
    except Exception as e:
        logger.warning(f"Could not save activity note to db: {e}")
    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        garmin = state.setdefault("garmin", {})
        athlete = dict(state.get("athlete") or {})
        live_weight_kg = _finite_pos_weight(state)
        if live_weight_kg is not None and not athlete.get("weight_kg"):
            athlete["weight_kg"] = live_weight_kg
        updated_act = None
        for lst_key in ("today_activities", "recent_activities"):
            for a in garmin.get(lst_key, []):
                if str(a.get("id")) == act_id_str:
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
                    updated_act = a
        save_live_state(state)
    return {"success": True, "activity_id": act_id_str, "sub_title": text, "activity": updated_act, "state": state}


def run_scheduled_sync():
    logger.info("[Scheduler] Starting scheduled sync with Garmin, MyNetDiary, and Renpho...")
    try:
        g_res = garmin_service.sync_today()
        if isinstance(g_res, dict) and g_res.get("success") is False:
            logger.warning(f"[Scheduler] Garmin sync notice: {g_res.get('error')}")
    except Exception as gex:
        logger.warning(f"[Scheduler] Garmin sync notice: {gex}")
    try:
        m_res = mnd_service.fetch_today_data(force=False)
        if isinstance(m_res, dict) and m_res.get("success") is False:
            logger.warning(f"[Scheduler] MyNetDiary sync notice: {m_res.get('error')}")
    except Exception as mex:
        logger.warning(f"[Scheduler] MyNetDiary sync notice: {mex}")
    try:
        r_res = renpho_service.sync_latest()
        if isinstance(r_res, dict) and r_res.get("success") is False:
            logger.warning(f"[Scheduler] Renpho sync notice: {r_res.get('error')}")
    except Exception as rex:
        logger.warning(f"[Scheduler] Renpho sync notice: {rex}")
    logger.info("[Scheduler] Periodic sync cycle completed.")


class PreferenceFieldEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")
    value: Any
    updated_at_ms: Optional[int] = None

    @field_validator("updated_at_ms", mode="before")
    @classmethod
    def _validate_ts_before(cls, v: Any) -> Any:
        return _reject_bool_nonfinite(v, "updated_at_ms", nonneg=True)


def _check_finite_pref_value(obj: Any, path: str = "value") -> None:
    if isinstance(obj, float) and not math.isfinite(obj):
        raise ValueError(f"Non-finite number in {path}")
    if isinstance(obj, dict):
        for k, v in obj.items():
            _check_finite_pref_value(v, f"{path}.{k}")
    elif isinstance(obj, (list, tuple)):
        for i, item in enumerate(obj):
            _check_finite_pref_value(item, f"{path}[{i}]")


class ClientPreferencesPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    fields: Dict[str, PreferenceFieldEntry]

    @field_validator("fields")
    @classmethod
    def _validate_fields(cls, v: Dict[str, PreferenceFieldEntry]) -> Dict[str, PreferenceFieldEntry]:
        if len(v) > 16:
            raise ValueError("At most 16 preference fields allowed")
        for key, entry in v.items():
            if key not in analytics_service.ALLOWED_PREF_KEYS:
                raise ValueError(f"Unsupported preference key: {key}")
            _check_finite_pref_value(entry.value, key)
            if key in analytics_service.SCALAR_ENUM_PREF_KEYS:
                if not isinstance(entry.value, str) or len(entry.value) > 40:
                    raise ValueError(f"Preference field {key} must be a string <= 40 chars")
            if key in ("garmin_barbell_plate_only", "deload_week_active"):
                if not isinstance(entry.value, bool):
                    raise ValueError(f"{key} must be a boolean")
            if key == "saved_workout_templates":
                val = entry.value
                if not isinstance(val, list) or len(val) > 5:
                    raise ValueError("saved_workout_templates must be a list of at most 5 templates")
                for tmpl in val:
                    if not isinstance(tmpl, dict):
                        raise ValueError("Each template must be an object")
                    tname = tmpl.get("name")
                    ex_ids = tmpl.get("exercise_ids")
                    if not isinstance(tname, str) or not tname.strip() or len(tname) > 60:
                        raise ValueError("Template name must be a non-empty string <= 60 chars")
                    if not isinstance(ex_ids, list) or not (1 <= len(ex_ids) <= 8) or not all(isinstance(x, str) and len(x) <= 64 for x in ex_ids):
                        raise ValueError("Template exercise_ids must contain 1..8 valid IDs")
            if key == "daily_habits":
                val = entry.value
                if not isinstance(val, dict) or len(val) > 35:
                    raise ValueError("daily_habits must be an object with at most 35 date entries")
                for d_key, h_obj in val.items():
                    if not isinstance(d_key, str) or len(d_key) > 12 or not isinstance(h_obj, dict):
                        raise ValueError("Each daily_habits entry must map date string to habit booleans")
                    for hk, hv in h_obj.items():
                        if hk not in ("creatine", "electrolytes", "mobility") or not isinstance(hv, bool):
                            raise ValueError(f"Invalid daily_habits key/value: {hk}")
            if key == "pro_dial_macros":
                val = entry.value
                if not isinstance(val, dict):
                    raise ValueError("pro_dial_macros must be an object with protein and fat_pct")
                raw_p = val.get("protein")
                raw_fp = val.get("fat_pct")
                if (
                    isinstance(raw_p, bool) or not isinstance(raw_p, (int, float))
                    or not math.isfinite(float(raw_p)) or not (50 <= float(raw_p) <= 400)
                ):
                    raise ValueError("pro_dial_macros.protein must be in [50, 400]")
                if (
                    isinstance(raw_fp, bool) or not isinstance(raw_fp, (int, float))
                    or not math.isfinite(float(raw_fp)) or not (15 <= float(raw_fp) <= 65)
                ):
                    raise ValueError("pro_dial_macros.fat_pct must be in [15, 65]")
            if key == "plateau_kcal_trim":
                val = entry.value
                if not isinstance(val, dict):
                    raise ValueError("plateau_kcal_trim must be an object")
                if not isinstance(val.get("active"), bool):
                    raise ValueError("plateau_kcal_trim.active must be a boolean")
                raw_tk = val.get("trim_kcal", 0)
                if isinstance(raw_tk, bool) or not isinstance(raw_tk, (int, float)) or not math.isfinite(float(raw_tk)) or not (0 <= float(raw_tk) <= 500):
                    raise ValueError("plateau_kcal_trim.trim_kcal must be in [0, 500]")
                eff_from = val.get("effective_from", "")
                if eff_from is not None:
                    if not isinstance(eff_from, str) or len(eff_from) > 12:
                        raise ValueError("plateau_kcal_trim.effective_from must be a YYYY-MM-DD string")
                    if eff_from:
                        try:
                            datetime.strptime(eff_from, "%Y-%m-%d")
                        except ValueError:
                            raise ValueError("plateau_kcal_trim.effective_from must be a valid YYYY-MM-DD date")
                set_at = val.get("set_at", "")
                if set_at is not None and (not isinstance(set_at, str) or len(set_at) > 40):
                    raise ValueError("plateau_kcal_trim.set_at must be a string <= 40 chars")
                bw = val.get("baseline_weight_kg")
                if bw is not None and (isinstance(bw, bool) or not isinstance(bw, (int, float)) or not math.isfinite(float(bw)) or not (20 < float(bw) < 300)):
                    raise ValueError("plateau_kcal_trim.baseline_weight_kg must be in (20, 300)")
                bl = val.get("baseline_lean_kg")
                if bl is not None and (isinstance(bl, bool) or not isinstance(bl, (int, float)) or not math.isfinite(float(bl)) or not (20 < float(bl) < 200)):
                    raise ValueError("plateau_kcal_trim.baseline_lean_kg must be in (20, 200)")
            if key == "holiday_mode":
                val = entry.value
                if not isinstance(val, dict):
                    raise ValueError("holiday_mode must be an object")
                if not isinstance(val.get("active"), bool):
                    raise ValueError("holiday_mode.active must be a boolean")
                start_s = val.get("start_date", "")
                end_s = val.get("end_date", "")
                parsed_start = None
                parsed_end = None
                if start_s is not None and start_s != "":
                    if not isinstance(start_s, str) or len(start_s) > 12:
                        raise ValueError("holiday_mode.start_date must be a YYYY-MM-DD string")
                    try:
                        parsed_start = datetime.strptime(start_s, "%Y-%m-%d").date()
                    except ValueError:
                        raise ValueError("holiday_mode.start_date must be a valid YYYY-MM-DD date")
                if end_s is not None and end_s != "":
                    if not isinstance(end_s, str) or len(end_s) > 12:
                        raise ValueError("holiday_mode.end_date must be a YYYY-MM-DD string")
                    try:
                        parsed_end = datetime.strptime(end_s, "%Y-%m-%d").date()
                    except ValueError:
                        raise ValueError("holiday_mode.end_date must be a valid YYYY-MM-DD date")
                if parsed_start is not None and parsed_end is not None and parsed_end < parsed_start:
                    raise ValueError("holiday_mode.end_date must be on or after start_date")
                lbl = val.get("label", "")
                if lbl is not None and (not isinstance(lbl, str) or len(lbl) > 40):
                    raise ValueError("holiday_mode.label must be a string <= 40 chars")
        return v


@app.get("/api/analytics/summary")
def get_analytics_summary():
    try:
        state = load_live_state()
        return analytics_service.build_analytics_summary(state)
    except Exception as e:
        logger.error(f"Analytics summary error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/preferences/state")
def get_preferences_state():
    raw = db.get_kv("client_preferences_v1")
    parsed: Dict[str, Any] = {"fields": {}, "updated_at_ms": 0}
    if raw:
        try:
            obj = json.loads(raw)
            if isinstance(obj, dict) and isinstance(obj.get("fields"), dict):
                parsed = {
                    "fields": obj["fields"],
                    "updated_at_ms": int(obj.get("updated_at_ms") or 0),
                }
        except Exception:
            pass
    return {"preferences": parsed}


_NUTRITION_PREF_TRIGGERS = (
    "goal_key",
    "custom_goal_macros",
    "diet_strategy",
    "carb_cycle_level",
    "pro_dial_macros",
    "plateau_kcal_trim",
    "holiday_mode",
)


@app.post("/api/preferences/state")
def update_preferences_state(payload: ClientPreferencesPayload):
    dumped = payload.model_dump()
    _validate_payload_size(dumped, 65536)

    with state_store.state_lock(LIVE_STATE_PATH):
        raw_stored = db.get_kv("client_preferences_v1")
        stored_obj = None
        if raw_stored:
            try:
                parsed_stored = json.loads(raw_stored)
                if isinstance(parsed_stored, dict):
                    stored_obj = parsed_stored
            except Exception:
                stored_obj = None

        merged_result = analytics_service.merge_preferences_v1(stored_obj, dumped)
        merged_prefs = merged_result["preferences"]
        resolutions = merged_result["field_resolutions"]

        db.set_kv("client_preferences_v1", json.dumps(merged_prefs, allow_nan=False))

        if any(resolutions.get(k) == "accepted" for k in _NUTRITION_PREF_TRIGGERS):
            state = load_live_state(raise_on_corrupt=True)
            analytics_service.recalculate_nutrition(
                state,
                uk_today_str(),
                pref_fields=merged_prefs.get("fields", {}),
            )
            save_live_state(state)

        if resolutions.get("garmin_barbell_plate_only") == "accepted":
            state = load_live_state(raise_on_corrupt=True)
            plate_only = bool((merged_prefs.get("fields") or {}).get("garmin_barbell_plate_only", {}).get("value") is True)
            offset_kg = 20.0 if plate_only else 0.0
            candidate_sessions = set_matcher.collect_candidate_pulse_sessions(state, db_module=db)
            if candidate_sessions:
                garmin_state = state.get("garmin") or {}
                live_weight_kg = _finite_pos_weight(state)
                seen_act_objs = set()
                for act in list(garmin_state.get("today_activities") or []) + list((garmin_state.get("recent_activities") or [])[:15]):
                    if not isinstance(act, dict) or id(act) in seen_act_objs:
                        continue
                    seen_act_objs.add(id(act))
                    if not isinstance(act.get("exercise_sets"), list) or not act.get("exercise_sets"):
                        continue
                    if set_matcher.enrich_garmin_activity_with_pulse_sets(
                        act,
                        candidate_sessions,
                        barbell_plate_only_offset_kg=offset_kg,
                        custom_exercise_names=set_matcher.extract_custom_exercise_names(state),
                    ) and "strength" in str(act.get("name") or "").lower():
                        bio_title = f"{act.get('sub_title') or ''} {act.get('matched_exercises_summary') or ''}".strip()
                        act["benefits"] = benefits_engine.generate_benefits(
                            act.get("name") or "Strength_training",
                            bio_title,
                            act.get("duration_min") or 0,
                            act.get("calories") or 0,
                            act.get("avg_hr") or 0,
                            act.get("max_hr") or 0,
                            act.get("aerobic_te") or 0.0,
                            act.get("anaerobic_te") or 0.0,
                            weight_kg=live_weight_kg,
                        )
            save_live_state(state)

    return {
        "success": True,
        "preferences": merged_prefs,
        "field_resolutions": resolutions,
    }


class FlexClaimPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: str
    bonus_kcal: Optional[int] = None
    client_event_id: Optional[str] = None

    @field_validator("mode")
    @classmethod
    def _val_mode(cls, v: str) -> str:
        cleaned = str(v or "").strip()
        if cleaned not in analytics_service.FLEX_VALID_MODES:
            raise ValueError(f"mode must be one of {', '.join(analytics_service.FLEX_VALID_MODES)}")
        return cleaned

    @field_validator("bonus_kcal", mode="before")
    @classmethod
    def _val_bonus(cls, v: Any) -> Any:
        if v is None:
            return None
        _reject_bool_nonfinite(v, "bonus_kcal", nonneg=True)
        if isinstance(v, str):
            s = v.strip()
            if not s or not s.isdigit():
                raise ValueError("bonus_kcal must be an integer between 200 and 800")
            num = int(s)
        elif isinstance(v, (int, float)):
            if isinstance(v, float) and not v.is_integer():
                raise ValueError("bonus_kcal must be a whole integer")
            num = int(v)
        else:
            raise ValueError("bonus_kcal must be an integer between 200 and 800")
        if num < 200 or num > 800:
            raise ValueError("bonus_kcal must be between 200 and 800")
        return num

    @field_validator("client_event_id")
    @classmethod
    def _val_event_id(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = str(v).strip()
        if len(s) > 120:
            raise ValueError("client_event_id too long")
        return s or None


class FlexUndoPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    claim_id: Optional[str] = None

    @field_validator("claim_id")
    @classmethod
    def _val_cid(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = str(v).strip()
        if len(s) > 80:
            raise ValueError("claim_id too long")
        return s or None


class FlexPlanPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: str = "upsert"
    target_date: Optional[str] = None
    target_kcal: Optional[int] = None
    label: Optional[str] = ""

    @field_validator("action")
    @classmethod
    def _val_action(cls, v: str) -> str:
        act = str(v or "").strip().lower()
        if act not in ("upsert", "cancel"):
            raise ValueError("action must be 'upsert' or 'cancel'")
        return act

    @field_validator("target_date")
    @classmethod
    def _val_tdate(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = str(v).strip()
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", s):
            raise ValueError("target_date must use YYYY-MM-DD format")
        try:
            datetime.strptime(s, "%Y-%m-%d").date()
        except ValueError:
            raise ValueError("target_date is not a valid calendar date")
        return s

    @field_validator("target_kcal", mode="before")
    @classmethod
    def _val_tkcal(cls, v: Any) -> Any:
        if v is None:
            return None
        _reject_bool_nonfinite(v, "target_kcal", nonneg=True)
        if isinstance(v, str):
            s = v.strip()
            if not s or not s.isdigit():
                raise ValueError("target_kcal must be an integer between 200 and 800")
            num = int(s)
        elif isinstance(v, (int, float)):
            if isinstance(v, float) and not v.is_integer():
                raise ValueError("target_kcal must be a whole integer")
            num = int(v)
        else:
            raise ValueError("target_kcal must be an integer between 200 and 800")
        if num < 200 or num > 800:
            raise ValueError("target_kcal must be between 200 and 800")
        return num

    @field_validator("label")
    @classmethod
    def _val_label(cls, v: Optional[str]) -> str:
        cleaned = strip_markup(str(v or "")).strip()
        return cleaned[:40]


@app.post("/api/fuel/flex/claim")
def claim_fuel_flex(payload: FlexClaimPayload):
    event_id = str(payload.client_event_id or "").strip()
    try:
        with state_store.state_lock(LIVE_STATE_PATH):
            state = load_live_state(raise_on_corrupt=True)
            if event_id and db.get_kv(f"idem:fuel_flex_claim:{event_id}") == "1":
                fresh_status = analytics_service.compute_flex_refeed_status(state, today_str=uk_today_str())
                return {
                    "success": True,
                    "duplicate": True,
                    "claim": fresh_status["cooldown"].get("last_claim"),
                    "flex_refeed": fresh_status,
                    "state": state,
                }
            claim_rec, fresh_status = analytics_service.claim_flex_refeed(
                state,
                mode=payload.mode,
                bonus_kcal=payload.bonus_kcal,
            )
            if event_id:
                db.claim_idempotency_key("fuel_flex_claim", event_id)
            save_live_state(state)
        return {
            "success": True,
            "claim": claim_rec,
            "flex_refeed": fresh_status,
            "state": state,
        }
    except analytics_service.FlexRuleError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"[Flex] Claim error: {exc}")
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/fuel/flex/undo")
def undo_fuel_flex(payload: Optional[FlexUndoPayload] = None):
    claim_id = payload.claim_id if payload else None
    try:
        with state_store.state_lock(LIVE_STATE_PATH):
            state = load_live_state(raise_on_corrupt=True)
            removed_id, fresh_status = analytics_service.undo_flex_refeed(state, claim_id=claim_id)
            save_live_state(state)
        return {
            "success": True,
            "removed_claim_id": removed_id,
            "flex_refeed": fresh_status,
            "state": state,
        }
    except analytics_service.FlexRuleError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"[Flex] Undo error: {exc}")
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/fuel/flex/plan")
def update_fuel_flex_plan(payload: FlexPlanPayload):
    if payload.action == "upsert" and (not payload.target_date or payload.target_kcal is None):
        raise HTTPException(status_code=422, detail="target_date and target_kcal are required for upsert")
    try:
        with state_store.state_lock(LIVE_STATE_PATH):
            state = load_live_state(raise_on_corrupt=True)
            fresh_status = analytics_service.upsert_or_cancel_flex_bank_plan(
                state,
                action=payload.action,
                target_date=payload.target_date,
                target_kcal=payload.target_kcal,
                label=payload.label or "",
            )
            save_live_state(state)
        return {
            "success": True,
            "flex_refeed": fresh_status,
            "state": state,
        }
    except analytics_service.FlexRuleError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc))
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"[Flex] Plan error: {exc}")
        raise HTTPException(status_code=500, detail=str(exc))


# ==================== PAROXYSMAL EPISODE & ILLNESS RECOVERY TRACKER ====================

class EpisodeCreatePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: Optional[str] = None
    onset_time: Optional[str] = None
    acute_peak_end_time: Optional[str] = None
    full_recovery_time: Optional[str] = None
    user_recovered_at: Optional[str] = None
    severity: Optional[str] = "moderate"
    symptoms: Optional[List[str]] = None
    triggers: Optional[List[str]] = None
    illness_active: Optional[bool] = None
    notes: Optional[str] = ""
    spike_auto_detected: Optional[bool] = False
    client_event_id: Optional[str] = None

    @field_validator("notes", mode="before")
    @classmethod
    def _clean_notes(cls, v: Any) -> str:
        return strip_markup(str(v or ""))[:2000]


class EpisodeUpdatePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: Optional[str] = None
    client_event_id: Optional[str] = None
    action: Optional[str] = "edit_details"
    timestamp: Optional[str] = None
    onset_time: Optional[str] = None
    acute_peak_end_time: Optional[str] = None
    full_recovery_time: Optional[str] = None
    user_recovered_at: Optional[str] = None
    severity: Optional[str] = None
    symptoms: Optional[List[str]] = None
    triggers: Optional[List[str]] = None
    notes: Optional[str] = None

    @field_validator("notes", mode="before")
    @classmethod
    def _clean_notes(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        return strip_markup(str(v))[:2000]


class EpisodeDeletePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str


class SpikeDismissPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    spike_ts_ms: Optional[int] = None

    @field_validator("spike_ts_ms", mode="before")
    @classmethod
    def _check_spike_ts(cls, v: Any) -> Any:
        return _reject_bool_nonfinite(v, "spike_ts_ms", nonneg=True)


class IllnessLogPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    date_str: Optional[str] = None
    date: Optional[str] = None
    status: str = "active"
    severity: str = "moderate"
    symptoms: Optional[List[str]] = None
    notes: Optional[str] = ""

    @field_validator("notes", mode="before")
    @classmethod
    def _clean_notes(cls, v: Any) -> str:
        return strip_markup(str(v or ""))[:1000]


@app.get("/api/health/autonomic/status")
def get_autonomic_status():
    state = load_live_state()
    return autonomic_service.build_autonomic_summary(state)


@app.get("/api/health/episodes")
def list_paroxysmal_episodes(days: int = 365):
    bounded_days = max(1, min(730, int(days or 365)))
    state = load_live_state()
    summary = autonomic_service.build_autonomic_summary(state)
    episodes = db.get_paroxysmal_episodes(days=bounded_days)
    return {
        "episodes": episodes,
        "patterns": summary.get("patterns"),
        "autonomic": summary,
    }


@app.post("/api/health/episodes")
def create_paroxysmal_episode_endpoint(payload: EpisodeCreatePayload):
    state = load_live_state()
    req_data = payload.model_dump()
    if req_data.get("onset_time"):
        parsed = time_utils.parse_uk_ts(req_data["onset_time"])
        if parsed is None:
            raise HTTPException(status_code=422, detail="Invalid onset_time timestamp")
        if parsed.date().isoformat() > uk_today_str():
            raise HTTPException(status_code=422, detail="Episode onset_time cannot be in the future")
    episode = autonomic_service.create_episode(req_data, live_state=state)
    summary = autonomic_service.build_autonomic_summary(state)
    return {"success": True, "episode": episode, "autonomic": summary}


@app.post("/api/health/episodes/update")
def update_paroxysmal_episode_endpoint(payload: EpisodeUpdatePayload):
    if not payload.id and not payload.client_event_id:
        raise HTTPException(status_code=422, detail="Episode id or client_event_id is required")
    state = load_live_state()
    updated = autonomic_service.update_episode(payload.model_dump(exclude_none=True), live_state=state)
    if updated is None:
        raise HTTPException(status_code=404, detail="Paroxysmal episode not found")
    summary = autonomic_service.build_autonomic_summary(state)
    return {"success": True, "episode": updated, "autonomic": summary}


@app.post("/api/health/episodes/delete")
def delete_paroxysmal_episode_endpoint(payload: EpisodeDeletePayload):
    ep_id = str(payload.id or "").strip()
    if not ep_id:
        raise HTTPException(status_code=422, detail="Episode id is required")
    deleted = db.delete_paroxysmal_episode(ep_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Paroxysmal episode not found")
    state = load_live_state()
    summary = autonomic_service.build_autonomic_summary(state)
    return {"success": True, "deleted_id": ep_id, "autonomic": summary}


class CautionDismissPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    date_str: Optional[str] = None


@app.post("/api/health/autonomic/dismiss-spike")
def dismiss_autonomic_spike(payload: Optional[SpikeDismissPayload] = None):
    ts_ms = payload.spike_ts_ms if payload else None
    autonomic_service.dismiss_spike_until(ts_ms)
    state = load_live_state()
    summary = autonomic_service.build_autonomic_summary(state)
    return {"success": True, "autonomic": summary}


@app.post("/api/health/autonomic/dismiss-caution")
def dismiss_autonomic_caution(payload: Optional[CautionDismissPayload] = None):
    d_str = autonomic_service.dismiss_caution_today(payload.date_str if payload else None)
    state = load_live_state()
    summary = autonomic_service.build_autonomic_summary(state)
    return {"success": True, "dismissed_date": d_str, "autonomic": summary}


@app.get("/api/health/episodes/export")
def export_paroxysmal_episodes(format: str = "json", days: int = 365):
    bounded_days = max(1, min(730, int(days or 365)))
    fmt = str(format or "json").strip().lower()
    episodes = db.get_paroxysmal_episodes(days=bounded_days)
    illness_logs = db.get_illness_logs(days=min(bounded_days, 180))
    if fmt == "csv":
        csv_body = autonomic_service.serialize_episodes_csv(episodes, illness_logs)
        return Response(
            content=csv_body,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="pulse-clinical-episodes.csv"'},
        )
    state = load_live_state()
    summary = autonomic_service.build_autonomic_summary(state)
    return {
        "generated_at": uk_now().isoformat(),
        "clinical_disclaimer": autonomic_service.CLINICAL_DISCLAIMER,
        "differential_pathways": list(autonomic_service.DIFFERENTIAL_PATHWAYS.values()),
        "patterns": summary.get("patterns"),
        "illness": summary.get("illness"),
        "illness_logs": illness_logs,
        "episodes": episodes,
    }


@app.get("/api/health/illness")
def get_illness_status_endpoint():
    return autonomic_service.compute_illness_status()


@app.post("/api/health/illness")
def upsert_illness_log_endpoint(payload: IllnessLogPayload):
    target_date = _validate_past_or_today_date(payload.date_str or payload.date, allow_none=True)
    status = str(payload.status or "active").strip().lower()
    if status in ("clear", "cleared", "none", "resolved", "delete"):
        db.delete_illness_log(target_date)
    else:
        if status not in ("active", "recovering"):
            raise HTTPException(status_code=422, detail="status must be 'active', 'recovering', or 'clear'")
        sev = str(payload.severity or "moderate").strip().lower()
        if sev not in ("mild", "moderate", "severe"):
            raise HTTPException(status_code=422, detail="severity must be 'mild', 'moderate', or 'severe'")
        syms = [s for s in (payload.symptoms or []) if str(s).strip() in autonomic_service.VALID_ILLNESS_SYMPTOMS]
        db.upsert_illness_log(
            date_str=target_date,
            status=status,
            severity=sev,
            symptoms=syms,
            notes=payload.notes or "",
        )

    today_uk = uk_today_str()
    with state_store.state_lock(LIVE_STATE_PATH):
        state = load_live_state(raise_on_corrupt=True)
        analytics_service.recalculate_nutrition(state, today_uk)
        save_live_state(state)

    summary = autonomic_service.build_autonomic_summary(state, today_uk)
    flex_refeed = analytics_service.compute_flex_refeed_status(state, today_str=today_uk)
    return {
        "success": True,
        "date_str": target_date,
        "illness": summary.get("illness"),
        "autonomic": summary,
        "flex_refeed": flex_refeed,
        "state": state,
    }


def _csv_safe_cell(val: Any) -> str:
    s = "" if val is None else str(val)
    if s and s[0] in ("=", "+", "-", "@"):
        return "'" + s
    return s


@app.get("/api/backup/export")
def export_full_pulse_backup(format: str = "json", days: int = 365):
    bounded_days = max(1, min(1825, int(days or 365)))
    fmt = str(format or "json").strip().lower()
    db.init_db()
    state = load_live_state()

    with closing(db.get_connection()) as conn:
        renpho_rows = db.get_renpho_history(days=bounded_days, conn=conn)
        strength_hist = db.get_strength_history(days=bounded_days, conn=conn)
        strength_prs = db.get_strength_pr_map(conn=conn)
        workout_sessions = db.get_workout_sessions(days=bounded_days, conn=conn)
        manual_acts = db.get_manual_activities(days=bounded_days, conn=conn)
        nutrition_rows = db.get_daily_nutrition(days=bounded_days, conn=conn)
        biometrics_rows = db.get_daily_biometrics(days=bounded_days, conn=conn)
        illness_logs = db.get_illness_logs(days=bounded_days, conn=conn)
        episodes = db.get_paroxysmal_episodes(days=bounded_days, conn=conn)
        resilience_from = (uk_now().date() - timedelta(days=bounded_days)).isoformat()
        resilience_to = uk_now().date().isoformat()
        resilience_checkins = db.get_resilience_checkins_range(resilience_from, resilience_to, conn=conn)
        workout_deload_events = db.get_workout_deload_events_range(resilience_from, resilience_to, conn=conn)
        raw_prefs = db.get_kv("client_preferences_v1", conn=conn)
        raw_freq_foods = db.get_kv("mnd_frequent_foods_v1", conn=conn)
        raw_coach = db.get_kv("weekly_coach_review_v1", conn=conn)

    def _safe_json_load(raw_txt: Optional[str], fallback: Any) -> Any:
        if not raw_txt:
            return fallback
        try:
            return json.loads(raw_txt)
        except Exception:
            return fallback

    export_payload = {
        "exported_at": uk_now().isoformat(),
        "version": "6.18",
        "window_days": bounded_days,
        "athlete_profile": state.get("athlete_profile") or {},
        "athlete_injuries": state.get("athlete_injuries") or {},
        "strength_prescriptions": state.get("strength_prescriptions") or {},
        "strength_prs": strength_prs,
        "strength_history": strength_hist,
        "workout_sessions": workout_sessions,
        "session_history": state.get("session_history") or [],
        "manual_activities": manual_acts,
        "renpho_history": renpho_rows,
        "daily_nutrition": nutrition_rows,
        "daily_biometrics": biometrics_rows,
        "illness_logs": illness_logs,
        "paroxysmal_episodes": episodes,
        "resilience_checkins": resilience_checkins,
        "workout_deload_events": workout_deload_events,
        "preferences": _safe_json_load(raw_prefs, {}),
        "frequent_mnd_foods": _safe_json_load(raw_freq_foods, []),
        "weekly_coach_review": _safe_json_load(raw_coach, None),
    }

    if fmt == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["record_type", "date", "name_or_exercise", "metric_a", "metric_b", "metric_c", "notes"])
        for r in renpho_rows:
            writer.writerow([
                "renpho",
                _csv_safe_cell(r.get("date_str") or r.get("timestamp") or ""),
                "Weight & BF",
                _csv_safe_cell(r.get("weight_kg")),
                _csv_safe_cell(r.get("body_fat_pct")),
                _csv_safe_cell(r.get("lean_mass_kg")),
                "kg / %BF / LBM",
            ])
        for ex_id, sets in (strength_hist.items() if isinstance(strength_hist, dict) else []):
            for st in (sets or []):
                writer.writerow([
                    "strength_set",
                    _csv_safe_cell(st.get("date") or st.get("timestamp") or ""),
                    _csv_safe_cell(ex_id),
                    _csv_safe_cell(st.get("weight")),
                    _csv_safe_cell(st.get("reps")),
                    _csv_safe_cell(st.get("e1rm")),
                    _csv_safe_cell("warmup" if st.get("is_warmup") else "working"),
                ])
        for nr in nutrition_rows:
            writer.writerow([
                "nutrition",
                _csv_safe_cell(nr.get("date_str") or ""),
                "MND Daily Totals",
                _csv_safe_cell(nr.get("calories")),
                _csv_safe_cell(nr.get("protein")),
                _csv_safe_cell(nr.get("sugar")),
                "kcal / protein_g / sugar_g",
            ])
        for ws in workout_sessions:
            writer.writerow([
                "workout_session",
                _csv_safe_cell(ws.get("date") or ""),
                _csv_safe_cell(ws.get("title") or ws.get("preset") or ""),
                _csv_safe_cell(ws.get("setsLogged")),
                _csv_safe_cell(ws.get("exercisesCompleted")),
                _csv_safe_cell(ws.get("durationMin")),
                _csv_safe_cell(ws.get("preset") or ""),
            ])
        return Response(
            content=buf.getvalue(),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="pulse-full-backup.csv"'},
        )

    return Response(
        content=json.dumps(export_payload, allow_nan=False, indent=2),
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="pulse-full-backup.json"'},
    )


# ==================== DAILY RESILIENCE PRESSURE GAUGE & CLINICAL SUMMARY ====================

def _resilience_error_response(exc: Exception) -> JSONResponse:
    if isinstance(exc, resilience_service.ResilienceValidationError):
        return JSONResponse(
            status_code=422,
            content={"detail": exc.message, "errors": exc.errors},
            headers={"Cache-Control": "no-store, private"},
        )
    if isinstance(exc, resilience_service.ResilienceConflictError):
        return JSONResponse(
            status_code=409,
            content={"error": "stale_write", "server_record": exc.server_record},
            headers={"Cache-Control": "no-store, private"},
        )
    raise exc


@app.put("/api/v1/resilience/checkins/{checkin_date}")
def put_resilience_checkin(
    checkin_date: str,
    payload: Dict[str, Any],
    request: Request,
    tz: Optional[str] = Query(default=None),
):
    _reject_non_finite_json(payload, "resilience_checkin")
    try:
        _, tz_info = resilience_service.resolve_tz(tz, request.headers.get("x-timezone"))
        record, created = resilience_service.save_checkin(checkin_date, payload, tz_info=tz_info)
        return JSONResponse(
            status_code=201 if created else 200,
            content=record,
            headers={"Cache-Control": "no-store, private"},
        )
    except (resilience_service.ResilienceValidationError, resilience_service.ResilienceConflictError) as exc:
        return _resilience_error_response(exc)


@app.delete("/api/v1/resilience/checkins/{checkin_date}")
def delete_resilience_checkin(checkin_date: str):
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", str(checkin_date or "")):
        raise HTTPException(status_code=422, detail="Invalid checkin_date format (expected YYYY-MM-DD)")
    deleted = db.delete_resilience_checkin(checkin_date)
    return JSONResponse(
        status_code=200,
        content={"success": True, "deleted": deleted, "checkin_date": checkin_date},
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/v1/resilience/checkins/{checkin_date}/quick-log-episode")
def quick_log_resilience_episode(
    checkin_date: str,
    payload: Dict[str, Any],
    request: Request,
    tz: Optional[str] = Query(default=None),
):
    _reject_non_finite_json(payload, "quick_log_episode")
    try:
        _, tz_info = resilience_service.resolve_tz(tz, request.headers.get("x-timezone"))
        state = load_live_state()
        result = resilience_service.quick_log_episode_for_checkin(
            checkin_date,
            payload,
            tz_info=tz_info,
            live_state=state,
        )
        return JSONResponse(
            status_code=200,
            content=result,
            headers={"Cache-Control": "no-store, private"},
        )
    except (resilience_service.ResilienceValidationError, resilience_service.ResilienceConflictError) as exc:
        return _resilience_error_response(exc)


@app.get("/api/v1/resilience/checkins")
def get_resilience_checkins(
    request: Request,
    from_date: Optional[str] = Query(default=None, alias="from"),
    to_date: Optional[str] = Query(default=None, alias="to"),
    tz: Optional[str] = Query(default=None),
):
    try:
        tz_name, tz_info = resilience_service.resolve_tz(tz, request.headers.get("x-timezone"))
        records = resilience_service.list_checkins(from_date, to_date, tz_info=tz_info)
        return JSONResponse(
            status_code=200,
            content={"checkins": records, "count": len(records), "timezone": tz_name},
            headers={"Cache-Control": "no-store, private"},
        )
    except resilience_service.ResilienceValidationError as exc:
        return _resilience_error_response(exc)


@app.get("/api/v1/resilience/deload-status")
def get_resilience_deload_status(
    request: Request,
    date_param: Optional[str] = Query(default=None, alias="date"),
    tz: Optional[str] = Query(default=None),
):
    try:
        _, tz_info = resilience_service.resolve_tz(tz, request.headers.get("x-timezone"))
        status = resilience_service.get_deload_status(date_param, tz_info=tz_info)
        return JSONResponse(
            status_code=200,
            content=status,
            headers={"Cache-Control": "no-store, private"},
        )
    except resilience_service.ResilienceValidationError as exc:
        return _resilience_error_response(exc)


@app.post("/api/v1/resilience/deload-override")
def post_resilience_deload_override(payload: Dict[str, Any]):
    _reject_non_finite_json(payload, "deload_override")
    try:
        event = resilience_service.record_deload_override((payload or {}).get("workout_date"))
        return JSONResponse(
            status_code=200,
            content={"success": True, **event},
            headers={"Cache-Control": "no-store, private"},
        )
    except resilience_service.ResilienceValidationError as exc:
        return _resilience_error_response(exc)


@app.get("/api/v1/resilience/clinical-summary")
def get_resilience_clinical_summary(
    request: Request,
    days: int = Query(default=30),
    tz: Optional[str] = Query(default=None),
):
    try:
        tz_name, tz_info = resilience_service.resolve_tz(tz, request.headers.get("x-timezone"))
        summary = resilience_service.build_clinical_summary(days, tz_name=tz_name, tz_info=tz_info)
        return JSONResponse(
            status_code=200,
            content=summary,
            headers={"Cache-Control": "no-store, private"},
        )
    except resilience_service.ResilienceValidationError as exc:
        return _resilience_error_response(exc)


@app.get("/api/v1/resilience/clinical-summary/export")
def export_resilience_clinical_summary(
    request: Request,
    days: int = Query(default=30),
    format: str = Query(default="pdf"),
    tz: Optional[str] = Query(default=None),
):
    fmt = str(format or "pdf").strip().lower()
    if fmt not in ("pdf", "csv"):
        return JSONResponse(
            status_code=422,
            content={"detail": "Validation failed", "errors": {"format": "format must be 'pdf' or 'csv'"}},
            headers={"Cache-Control": "no-store, private"},
        )
    try:
        tz_name, tz_info = resilience_service.resolve_tz(tz, request.headers.get("x-timezone"))
        summary = resilience_service.build_clinical_summary(days, tz_name=tz_name, tz_info=tz_info)
        file_date = summary["to_date"]
        if fmt == "csv":
            csv_body = resilience_service.serialize_clinical_summary_csv(summary)
            return Response(
                content=csv_body,
                media_type="text/csv; charset=utf-8",
                headers={
                    "Content-Disposition": f'attachment; filename="pulse-clinical-summary-{file_date}.csv"',
                    "Cache-Control": "no-store, private",
                },
            )
        pdf_bytes = resilience_pdf.generate_clinical_summary_pdf(summary)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="pulse-clinical-summary-{file_date}.pdf"',
                "Cache-Control": "no-store, private",
            },
        )
    except resilience_service.ResilienceValidationError as exc:
        return _resilience_error_response(exc)


@app.get("/api/programs")
def list_programs_endpoint():
    programs = db.list_workout_programs()
    return JSONResponse(
        status_code=200,
        content={"programs": programs},
        headers={"Cache-Control": "no-store, private"},
    )


@app.get("/api/programs/{program_id}")
def get_program_endpoint(program_id: str):
    program = db.get_workout_program(program_id)
    if program is None:
        return JSONResponse(
            status_code=404,
            content={"detail": f"Program '{program_id}' not found"},
            headers={"Cache-Control": "no-store, private"},
        )
    return JSONResponse(
        status_code=200,
        content=program,
        headers={"Cache-Control": "no-store, private"},
    )


@app.put("/api/programs/{program_id}/config")
def update_program_config_endpoint(program_id: str, payload: Dict[str, Any]):
    _reject_non_finite_json(payload, "program_config")
    existing = db.get_workout_program(program_id)
    if existing is None:
        return JSONResponse(
            status_code=404,
            content={"detail": f"Program '{program_id}' not found"},
            headers={"Cache-Control": "no-store, private"},
        )
    try:
        updates = workout_programs.sanitize_program_config_update(
            payload,
            duration_weeks=int(existing.get("duration_weeks") or 8),
        )
    except ValueError as exc:
        return JSONResponse(
            status_code=422,
            content={"detail": str(exc)},
            headers={"Cache-Control": "no-store, private"},
        )
    updated = db.update_workout_program_config(program_id, updates)
    return JSONResponse(
        status_code=200,
        content=updated,
        headers={"Cache-Control": "no-store, private"},
    )


# ==================== IN-APP PERFORMANCE COACH CHAT (PHASE 1 + 2) ====================

_COACH_CHAT_RATE_LOCK = threading.Lock()
_COACH_CHAT_RATE_WINDOW_SEC = 900
_COACH_CHAT_RATE_MAX_REQS = 30
_COACH_CHAT_BUCKETS: Dict[str, deque] = defaultdict(deque)


@app.get("/api/coach/chat/history")
def get_coach_chat_history(limit: int = Query(default=40)):
    capped = max(1, min(200, int(limit or 40)))
    messages = db.get_coach_chat_messages(limit=capped)
    return JSONResponse(
        status_code=200,
        content={
            "success": True,
            "ai_configured": coach_chat.is_ai_configured(),
            "model_id": coach_chat.get_model_id() if coach_chat.is_ai_configured() else None,
            "messages": messages,
            "count": len(messages),
        },
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/coach/chat/send")
def send_coach_chat_message(payload: coach_chat.CoachChatSendPayload, request: Request):
    key = _diagnostics_rate_key(request)
    now_ts = time.time()
    with _COACH_CHAT_RATE_LOCK:
        bucket = _COACH_CHAT_BUCKETS[key]
        while bucket and (now_ts - bucket[0]) > _COACH_CHAT_RATE_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= _COACH_CHAT_RATE_MAX_REQS:
            retry_after = max(1, int(_COACH_CHAT_RATE_WINDOW_SEC - (now_ts - bucket[0])))
            return JSONResponse(
                status_code=429,
                content={"detail": "Coach chat rate limit exceeded. Please wait a bit before sending another message."},
                headers={"Retry-After": str(retry_after), "Cache-Control": "no-store, private"},
            )
        bucket.append(now_ts)

    try:
        norm_img_b64, norm_img_mime = coach_chat.validate_optional_image(
            payload.image_base64, payload.image_mime
        )
    except coach_chat.CoachChatError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message},
            headers={"Cache-Control": "no-store, private"},
        )

    history = db.get_coach_chat_messages(limit=12)
    now_uk = uk_now()
    user_msg = db.save_coach_chat_message({
        "id": f"cmsg_u_{uuid.uuid4().hex[:12]}",
        "created_at": now_uk.isoformat(),
        "date_str": now_uk.date().isoformat(),
        "role": "user",
        "content": payload.message,
        "has_image": bool(norm_img_b64),
        "image_mime": norm_img_mime,
        "engine": None,
        "model_id": None,
        "proposed_actions": [],
        "applied_actions": {},
    })

    state = load_live_state()
    gen = coach_chat.generate_coach_reply(
        user_message=payload.message,
        state=state,
        history_messages=history,
        image_base64=norm_img_b64,
        image_mime=norm_img_mime,
        db_module=db,
    )

    reply_now = uk_now()
    assistant_msg = db.save_coach_chat_message({
        "id": f"cmsg_a_{uuid.uuid4().hex[:12]}",
        "created_at": reply_now.isoformat(),
        "date_str": reply_now.date().isoformat(),
        "role": "assistant",
        "content": gen["reply"],
        "has_image": False,
        "image_mime": None,
        "engine": gen.get("engine"),
        "model_id": gen.get("model_id"),
        "proposed_actions": gen.get("proposed_actions") or [],
        "applied_actions": {},
    })

    return JSONResponse(
        status_code=200,
        content={
            "success": True,
            "ai_configured": coach_chat.is_ai_configured(),
            "model_id": gen.get("model_id"),
            "engine": gen.get("engine"),
            "fallback_reason": gen.get("fallback_reason"),
            "user_message": user_msg,
            "assistant_message": assistant_msg,
        },
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/coach/chat/apply-action")
def apply_coach_chat_action(payload: coach_chat.CoachChatApplyActionPayload):
    try:
        res = coach_chat.apply_coach_action(
            message_id=payload.message_id,
            action_id=payload.action_id,
            live_state_path=LIVE_STATE_PATH,
            mnd_service=mnd_service,
            benefits_engine=benefits_engine,
        )
        return JSONResponse(
            status_code=200,
            content=res,
            headers={"Cache-Control": "no-store, private"},
        )
    except coach_chat.CoachChatError as exc:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message},
            headers={"Cache-Control": "no-store, private"},
        )
    except Exception as exc:
        logger.error(f"[CoachChat] apply-action error: {exc}")
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/coach/chat/clear")
def clear_coach_chat():
    deleted = db.clear_coach_chat_messages()
    return JSONResponse(
        status_code=200,
        content={"success": True, "deleted": deleted},
        headers={"Cache-Control": "no-store, private"},
    )


# ==================== WEB PUSH & EVENING RESILIENCE REMINDER ====================


@app.get("/api/push/config")
def get_push_config():
    today_uk = uk_today_str()
    subs = db.list_push_subscriptions()
    return JSONResponse(
        status_code=200,
        content={
            "supported": True,
            "public_key": push_service.get_public_vapid_key(),
            "settings": push_service.get_reminder_settings(),
            "subscription_count": len(subs),
            "today_logged": db.get_resilience_checkin(today_uk) is not None,
            "today_uk": today_uk,
        },
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/push/subscribe")
def subscribe_push(payload: push_service.PushSubscribePayload):
    endpoint = str(payload.endpoint or "").strip()
    keys = payload.keys if isinstance(payload.keys, dict) else {}
    p256dh = str(keys.get("p256dh") or "").strip()
    auth = str(keys.get("auth") or "").strip()
    if not endpoint.startswith("https://") or not p256dh or not auth:
        return JSONResponse(
            status_code=422,
            content={"detail": "Valid https endpoint and keys (p256dh, auth) are required."},
            headers={"Cache-Control": "no-store, private"},
        )
    db.upsert_push_subscription(
        endpoint=endpoint,
        p256dh=p256dh,
        auth=auth,
        user_agent=str(payload.user_agent or ""),
    )
    return JSONResponse(
        status_code=200,
        content={
            "success": True,
            "subscription_count": len(db.list_push_subscriptions()),
        },
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/push/unsubscribe")
def unsubscribe_push(payload: push_service.PushUnsubscribePayload):
    db.delete_push_subscription(payload.endpoint)
    return JSONResponse(
        status_code=200,
        content={
            "success": True,
            "subscription_count": len(db.list_push_subscriptions()),
        },
        headers={"Cache-Control": "no-store, private"},
    )


@app.put("/api/reminders/resilience")
def update_resilience_reminder(payload: push_service.ResilienceReminderSettingsPayload):
    try:
        updated = push_service.update_reminder_settings(payload)
    except ValueError as exc:
        return JSONResponse(
            status_code=422,
            content={"detail": str(exc)},
            headers={"Cache-Control": "no-store, private"},
        )
    return JSONResponse(
        status_code=200,
        content={"success": True, "settings": updated},
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/reminders/resilience/test")
def test_resilience_reminder():
    result = push_service.dispatch_resilience_reminder(force=True, is_test=True)
    return JSONResponse(
        status_code=200,
        content=result,
        headers={"Cache-Control": "no-store, private"},
    )


@app.post("/api/reminders/resilience/dispatch")
def dispatch_resilience_reminder():
    result = push_service.dispatch_resilience_reminder(force=False, is_test=False)
    return JSONResponse(
        status_code=200,
        content=result,
        headers={"Cache-Control": "no-store, private"},
    )
