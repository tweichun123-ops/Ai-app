"""Growth telemetry, deterministic A/B experiment bucketing, and AARRR funnel dashboard."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
import re

from models import generate_id, now_iso
import storage

EXPERIMENTS = {
    "quick_onboarding": {"variants": ("control", "treatment"), "default_pct": 50},
    "contextual_push_nudge": {"variants": ("control", "treatment"), "default_pct": 50},
    "date_pacing_guard": {"variants": ("control", "treatment"), "default_pct": 0},
    "vip_value_anchor": {"variants": ("control", "treatment"), "default_pct": 50},
}

EXPERIMENT_CONVERSIONS = {
    "quick_onboarding": ("first_chat_message", "onboarding_quick_start", "daily_accompany_completed"),
    "contextual_push_nudge": ("push_opt_in", "push_prompt_shown"),
    "date_pacing_guard": ("date_completed", "daily_accompany_completed"),
    "vip_value_anchor": ("vip_trial_activated", "vip_subscribed", "vip_paywall_viewed"),
}

ENGAGEMENT_EVENTS = (
    "first_chat_message",
    "chat_message_sent",
    "voice_call_completed",
    "daily_accompany_completed",
    "journey_step_passed",
    "spaced_review_completed",
    "date_completed",
)

RETENTION_EVENTS = (
    "daily_accompany_completed",
    "journey_step_passed",
    "journey_completed",
    "spaced_review_completed",
    "date_completed",
)

BLOCKED_PROP_KEYS = {"text", "transcript", "message", "phone", "token", "code", "password", "secret"}
EVENT_NAME_RE = re.compile(r"^[a-z][a-z0-9_]{1,63}$")


def variant(user_id: str, exp_key: str) -> str:
    spec = EXPERIMENTS.get(exp_key)
    if not spec:
        return "control"
    env_key = "NEXIS_EXP_" + exp_key.upper()
    override = os.getenv(env_key, "").strip().lower()
    if override in spec["variants"]:
        return override
    raw_pct = os.getenv(env_key + "_PCT", "").strip()
    try:
        pct = int(raw_pct) if raw_pct != "" else spec["default_pct"]
    except ValueError:
        pct = spec["default_pct"]
    pct = max(0, min(100, pct))
    bucket = int(hashlib.sha256(f"{exp_key}:{user_id}".encode("utf-8")).hexdigest()[:8], 16) % 100
    return "treatment" if bucket < pct else "control"


def assignments(user_id: str) -> dict[str, str]:
    return {key: variant(user_id, key) for key in EXPERIMENTS}


def _sanitize_props(props: dict | None) -> str:
    if not props:
        return "{}"
    if not isinstance(props, dict):
        raise ValueError("事件属性必须是对象")
    cleaned: dict = {}
    for key, value in list(props.items())[:16]:
        if not isinstance(key, str):
            continue
        k = key.strip()
        if not k or len(k) > 40 or k.lower() in BLOCKED_PROP_KEYS:
            continue
        if value is None or isinstance(value, (bool, int, float)):
            cleaned[k] = value
        elif isinstance(value, str):
            cleaned[k] = value[:120]
    encoded = json.dumps(cleaned, ensure_ascii=False)
    if len(encoded.encode("utf-8")) > 2048:
        raise ValueError("事件属性过大")
    return encoded


def track(
    event_name: str,
    user_id: str | None = None,
    anonymous_id: str | None = None,
    props: dict | None = None,
) -> dict:
    if not isinstance(event_name, str) or not EVENT_NAME_RE.fullmatch(event_name):
        raise ValueError("事件名称格式无效")
    props_json = _sanitize_props(props)
    event_id = generate_id("evt")
    created_at = now_iso()
    anon = str(anonymous_id)[:64] if anonymous_id else None
    with storage.database() as db:
        db.execute(
            """INSERT INTO growth_events(event_id, user_id, anonymous_id, event_name, props, created_at)
               VALUES(?,?,?,?,?,?)""",
            (event_id, user_id, anon, event_name, props_json, created_at),
        )
    return {"eventId": event_id, "eventName": event_name, "createdAt": created_at}


def _iso_hours_ago(hours: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).replace(tzinfo=None, microsecond=0).isoformat() + "Z"


def dashboard(days: int = 14) -> dict:
    window_days = max(1, min(90, int(days)))
    now_str = now_iso()
    since_window = _iso_hours_ago(window_days * 24)
    since_24h = _iso_hours_ago(24)
    since_7d = _iso_hours_ago(7 * 24)

    with storage.database() as db:
        all_users = db.execute("SELECT user_id, phone FROM accounts").fetchall()
        accounts_count = len(all_users)
        guest_count = sum(1 for _, phone in all_users if phone.startswith("guest_"))
        registered_count = accounts_count - guest_count
        user_ids = [uid for uid, _ in all_users]

        vip_active = db.execute(
            "SELECT COUNT(*) FROM subscriptions WHERE status='active' AND (expires_at IS NULL OR expires_at>?)",
            (now_str,),
        ).fetchone()[0]

        total_events = db.execute(
            "SELECT COUNT(*) FROM growth_events WHERE created_at>=?",
            (since_window,),
        ).fetchone()[0]

        dau = db.execute(
            "SELECT COUNT(DISTINCT user_id) FROM growth_events WHERE user_id IS NOT NULL AND created_at>=?",
            (since_24h,),
        ).fetchone()[0]
        wau = db.execute(
            "SELECT COUNT(DISTINCT user_id) FROM growth_events WHERE user_id IS NOT NULL AND created_at>=?",
            (since_7d,),
        ).fetchone()[0]

        eng_placeholders = ",".join("?" for _ in ENGAGEMENT_EVENTS)
        waec = db.execute(
            f"""SELECT COUNT(*) FROM (
                    SELECT user_id FROM growth_events
                    WHERE user_id IS NOT NULL AND created_at>=? AND event_name IN ({eng_placeholders})
                    GROUP BY user_id HAVING COUNT(*) >= 3
                )""",
            (since_7d, *ENGAGEMENT_EVENTS),
        ).fetchone()[0]

        def distinct_users(event_names: tuple[str, ...]) -> int:
            placeholders = ",".join("?" for _ in event_names)
            return db.execute(
                f"""SELECT COUNT(DISTINCT user_id) FROM growth_events
                    WHERE user_id IS NOT NULL AND created_at>=? AND event_name IN ({placeholders})""",
                (since_window, *event_names),
            ).fetchone()[0]

        onboarded_users = distinct_users(("onboarding_completed", "onboarding_quick_start"))
        first_chat_users = distinct_users(("first_chat_message",))
        retention_users = distinct_users(RETENTION_EVENTS)
        push_users = distinct_users(("push_opt_in",))
        vip_users = distinct_users(("vip_trial_activated", "vip_subscribed"))

        share_cards = db.execute(
            "SELECT COUNT(*) FROM growth_events WHERE event_name='share_card_generated' AND created_at>=?",
            (since_window,),
        ).fetchone()[0]
        referrals_redeemed = db.execute(
            "SELECT COUNT(*) FROM referrals WHERE referred_by IS NOT NULL AND redeemed_at>=?",
            (since_window,),
        ).fetchone()[0]

        events_by_user: dict[str, set[str]] = {}
        rows = db.execute(
            """SELECT DISTINCT user_id, event_name FROM growth_events
               WHERE user_id IS NOT NULL AND created_at>=?""",
            (since_window,),
        ).fetchall()
        for uid, ev in rows:
            events_by_user.setdefault(uid, set()).add(ev)

    base = max(1, accounts_count)
    funnel_raw = [
        ("signup_or_guest", "注册/游客进入", accounts_count),
        ("onboarding_completed", "完成搭档定制/快启", onboarded_users),
        ("first_chat_message", "发出首条消息", first_chat_users),
        ("first_retention_action", "触发留存动作", retention_users),
        ("push_opt_in", "开启提醒推送", push_users),
        ("vip_converted", "试用/开通 VIP", vip_users),
    ]
    funnel = [
        {
            "stage": stage,
            "label": label,
            "users": count,
            "rateFromStart": round(count / base, 4) if accounts_count else 0.0,
        }
        for stage, label, count in funnel_raw
    ]

    experiments_report: dict[str, dict] = {}
    for exp_key, conv_events in EXPERIMENT_CONVERSIONS.items():
        buckets: dict[str, dict] = {
            "control": {"users": 0, "conversions": {ev: 0 for ev in conv_events}},
            "treatment": {"users": 0, "conversions": {ev: 0 for ev in conv_events}},
        }
        for uid in user_ids:
            bucket = variant(uid, exp_key)
            buckets[bucket]["users"] += 1
            seen = events_by_user.get(uid, set())
            for ev in conv_events:
                if ev in seen:
                    buckets[bucket]["conversions"][ev] += 1
        experiments_report[exp_key] = buckets

    return {
        "windowDays": window_days,
        "generatedAt": now_str,
        "totals": {
            "accounts": accounts_count,
            "guestAccounts": guest_count,
            "registeredAccounts": registered_count,
            "vipActive": vip_active,
            "totalEvents": total_events,
        },
        "active": {"dau": dau, "wau": wau, "waec": waec},
        "funnel": funnel,
        "viral": {
            "shareCardsGenerated": share_cards,
            "referralsRedeemed": referrals_redeemed,
            "estimatedKFactor": round(referrals_redeemed / base, 4) if accounts_count else 0.0,
        },
        "experiments": experiments_report,
    }
