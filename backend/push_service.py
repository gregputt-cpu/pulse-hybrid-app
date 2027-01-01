import base64
import json
import logging
import os
import re
from datetime import datetime
from typing import Any, Callable, Dict, Optional

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from pydantic import BaseModel, ConfigDict
from py_vapid import Vapid
from pywebpush import WebPushException, webpush

import db
from time_utils import uk_now

logger = logging.getLogger("pulse-push")

VAPID_KV_KEY = "vapid_keys_v1"
REMINDER_SETTINGS_KV_KEY = "resilience_reminder_settings_v1"
DEFAULT_REMINDER_TIME_UK = "20:30"
DEFAULT_VAPID_SUBJECT = "mailto:pulse@hybrid-athlete.local"
_TIME_HHMM_RE = re.compile(r"^(?:[01]\d|2[0-3]):[0-5]\d$")


class PushSubscribePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    endpoint: str
    keys: Dict[str, str]
    user_agent: Optional[str] = ""


class PushUnsubscribePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    endpoint: str


class ResilienceReminderSettingsPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")
    enabled: Optional[bool] = None
    time_uk: Optional[str] = None
    skip_if_logged: Optional[bool] = None


def _default_reminder_settings() -> Dict[str, Any]:
    return {
        "enabled": True,
        "time_uk": DEFAULT_REMINDER_TIME_UK,
        "skip_if_logged": True,
        "last_sent_date": None,
        "last_sent_at": None,
        "last_status": None,
    }


def _generate_vapid_keypair() -> Dict[str, str]:
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_bytes = private_key.public_key().public_bytes(
        serialization.Encoding.X962,
        serialization.PublicFormat.UncompressedPoint,
    )
    public_key_b64 = base64.urlsafe_b64encode(public_bytes).rstrip(b"=").decode("ascii")
    private_key_pem = private_key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("utf-8")
    return {
        "public_key": public_key_b64,
        "private_key_pem": private_key_pem,
        "subject": os.environ.get("VAPID_SUBJECT", "").strip() or DEFAULT_VAPID_SUBJECT,
    }


def _load_vapid_object(private_key_value: str) -> Vapid:
    raw = str(private_key_value or "").strip()
    if "BEGIN " in raw:
        return Vapid.from_pem(raw.encode("utf-8"))
    return Vapid.from_string(raw)


def get_or_create_vapid_keys(db_module: Any = db) -> Dict[str, str]:
    env_pub = os.environ.get("VAPID_PUBLIC_KEY", "").strip()
    env_priv = os.environ.get("VAPID_PRIVATE_KEY", "").strip()
    env_sub = os.environ.get("VAPID_SUBJECT", "").strip() or DEFAULT_VAPID_SUBJECT
    if env_pub and env_priv:
        return {
            "public_key": env_pub,
            "private_key_pem": env_priv,
            "subject": env_sub,
        }

    raw_kv = db_module.get_kv(VAPID_KV_KEY)
    if raw_kv:
        try:
            parsed = json.loads(raw_kv)
            if (
                isinstance(parsed, dict)
                and str(parsed.get("public_key") or "").strip()
                and str(parsed.get("private_key_pem") or "").strip()
            ):
                return {
                    "public_key": str(parsed["public_key"]).strip(),
                    "private_key_pem": str(parsed["private_key_pem"]),
                    "subject": str(parsed.get("subject") or env_sub).strip() or DEFAULT_VAPID_SUBJECT,
                }
        except Exception as exc:
            logger.warning(f"[Push] Failed to parse stored VAPID keys, regenerating: {exc}")

    keys = _generate_vapid_keypair()
    db_module.set_kv(VAPID_KV_KEY, json.dumps(keys))
    return keys


def get_public_vapid_key(db_module: Any = db) -> str:
    return get_or_create_vapid_keys(db_module=db_module)["public_key"]


def get_reminder_settings(db_module: Any = db) -> Dict[str, Any]:
    settings = _default_reminder_settings()
    raw_kv = db_module.get_kv(REMINDER_SETTINGS_KV_KEY)
    if raw_kv:
        try:
            parsed = json.loads(raw_kv)
            if isinstance(parsed, dict):
                if isinstance(parsed.get("enabled"), bool):
                    settings["enabled"] = parsed["enabled"]
                if isinstance(parsed.get("time_uk"), str) and _TIME_HHMM_RE.match(parsed["time_uk"].strip()):
                    settings["time_uk"] = parsed["time_uk"].strip()
                if isinstance(parsed.get("skip_if_logged"), bool):
                    settings["skip_if_logged"] = parsed["skip_if_logged"]
                if parsed.get("last_sent_date"):
                    settings["last_sent_date"] = str(parsed["last_sent_date"])[:10]
                if parsed.get("last_sent_at"):
                    settings["last_sent_at"] = str(parsed["last_sent_at"])
                if parsed.get("last_status"):
                    settings["last_status"] = str(parsed["last_status"])[:60]
        except Exception as exc:
            logger.warning(f"[Push] Failed to parse reminder settings, using defaults: {exc}")
    return settings


def update_reminder_settings(
    payload: ResilienceReminderSettingsPayload,
    db_module: Any = db,
) -> Dict[str, Any]:
    settings = get_reminder_settings(db_module=db_module)
    if payload.enabled is not None:
        settings["enabled"] = bool(payload.enabled)
    if payload.time_uk is not None:
        t = str(payload.time_uk).strip()
        if not _TIME_HHMM_RE.match(t):
            raise ValueError("time_uk must be in HH:MM 24-hour format (e.g. 20:30)")
        settings["time_uk"] = t
    if payload.skip_if_logged is not None:
        settings["skip_if_logged"] = bool(payload.skip_if_logged)
    db_module.set_kv(REMINDER_SETTINGS_KV_KEY, json.dumps(settings))
    return settings


def _save_reminder_settings(settings: Dict[str, Any], db_module: Any = db) -> None:
    db_module.set_kv(REMINDER_SETTINGS_KV_KEY, json.dumps(settings))


def send_web_push_to_all(
    title: str,
    body: str,
    url: str,
    tag: str,
    db_module: Any = db,
    webpush_fn: Optional[Callable[..., Any]] = None,
) -> Dict[str, int]:
    keys = get_or_create_vapid_keys(db_module=db_module)
    vapid_obj = _load_vapid_object(keys["private_key_pem"])
    sender = webpush_fn if webpush_fn is not None else webpush
    subs = db_module.list_push_subscriptions()

    data_json = json.dumps(
        {
            "title": title,
            "body": body,
            "url": url,
            "tag": tag,
        }
    )

    sent = 0
    pruned = 0
    failed = 0
    for sub in subs:
        ep = sub["endpoint"]
        try:
            sender(
                subscription_info={
                    "endpoint": ep,
                    "keys": {
                        "p256dh": sub["p256dh"],
                        "auth": sub["auth"],
                    },
                },
                data=data_json,
                vapid_private_key=vapid_obj,
                vapid_claims={"sub": keys["subject"]},
                ttl=3600,
                timeout=15,
            )
            db_module.mark_push_subscription_result(ep, True)
            sent += 1
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                db_module.delete_push_subscription(ep)
                pruned += 1
                logger.info(f"[Push] Pruned expired subscription (HTTP {status_code}).")
            else:
                db_module.mark_push_subscription_result(ep, False, str(exc)[:200])
                failed += 1
                logger.warning(f"[Push] WebPushException (HTTP {status_code}): {exc}")
        except Exception as exc:
            db_module.mark_push_subscription_result(ep, False, str(exc)[:200])
            failed += 1
            logger.warning(f"[Push] Delivery error: {type(exc).__name__}: {exc}")

    return {
        "attempted": len(subs),
        "sent": sent,
        "pruned": pruned,
        "failed": failed,
    }


def dispatch_resilience_reminder(
    force: bool = False,
    is_test: bool = False,
    now_uk: Optional[datetime] = None,
    db_module: Any = db,
    webpush_fn: Optional[Callable[..., Any]] = None,
) -> Dict[str, Any]:
    now = now_uk if now_uk is not None else uk_now()
    today_uk = now.date().isoformat()
    now_hhmm = now.strftime("%H:%M")
    settings = get_reminder_settings(db_module=db_module)

    if not force:
        if not settings["enabled"]:
            return {"dispatched": False, "reason": "disabled", "date": today_uk}
        if now_hhmm < settings["time_uk"]:
            return {
                "dispatched": False,
                "reason": "before_scheduled_time",
                "now_uk": now_hhmm,
                "scheduled_uk": settings["time_uk"],
                "date": today_uk,
            }
        if settings.get("last_sent_date") == today_uk:
            return {"dispatched": False, "reason": "already_sent_today", "date": today_uk}
        if settings.get("skip_if_logged", True) and db_module.get_resilience_checkin(today_uk) is not None:
            return {"dispatched": False, "reason": "already_logged_today", "date": today_uk}

    if len(db_module.list_push_subscriptions()) == 0:
        return {"dispatched": False, "reason": "no_subscriptions", "date": today_uk}

    title = "PULSE • Test Reminder" if is_test else "PULSE • Evening Resilience Check-In"
    body = (
        "Push alerts are live! Tap to open your Daily Resilience Gauge."
        if is_test
        else "Take 20 seconds to log today's 6 resilience metrics before bed."
    )
    url = "/?tab=today&view=action&open=resilience"
    tag = "pulse-resilience-test" if is_test else "pulse-resilience-daily"

    result = send_web_push_to_all(
        title=title,
        body=body,
        url=url,
        tag=tag,
        db_module=db_module,
        webpush_fn=webpush_fn,
    )

    if result["sent"] > 0 and not is_test and not force:
        settings["last_sent_date"] = today_uk
        settings["last_sent_at"] = now.isoformat()
        settings["last_status"] = "sent"
        _save_reminder_settings(settings, db_module=db_module)

    return {
        "dispatched": result["sent"] > 0,
        "reason": "sent" if result["sent"] > 0 else "delivery_failed",
        "date": today_uk,
        **result,
    }
