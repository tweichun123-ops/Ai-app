"""Growth telemetry, deterministic A/B experiment bucketing, and AARRR funnel dashboard."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
import re
import threading
import time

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
    "mutual_ritual_completed",
)

RETENTION_EVENTS = (
    "daily_accompany_completed",
    "journey_step_passed",
    "journey_completed",
    "spaced_review_completed",
    "date_completed",
    "mutual_ritual_completed",
)

PUBLIC_PRELOGIN_EVENTS = frozenset({
    "landing_viewed",
    "voice_teaser_played",
    "hero_preview_selected",
    "language_preview_selected",
    "invite_link_landed",
})
ANONYMOUS_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")
CHANNEL_RE = re.compile(r"^[a-z0-9_-]{1,32}$")
PUBLIC_EVENT_RATE_LIMIT = 60
_RATE_LOCK = threading.Lock()
_PUBLIC_RATE_BUCKETS: dict[str, list[float]] = {}

BLOCKED_PROP_KEYS = {"text", "transcript", "message", "phone", "token", "code", "password", "secret"}
EVENT_NAME_RE = re.compile(r"^[a-z][a-z0-9_]{1,63}$")


class RateLimitError(ValueError):
    """Raised when a public pre-login anonymous client exceeds its rate limit."""


def reset_public_rate_limits() -> None:
    with _RATE_LOCK:
        _PUBLIC_RATE_BUCKETS.clear()


def normalize_anonymous_id(raw: object) -> str | None:
    if not isinstance(raw, str):
        return None
    val = raw.strip()
    return val if ANONYMOUS_ID_RE.fullmatch(val) else None


def normalize_channel(raw: object, has_invite: bool = False) -> str:
    if isinstance(raw, str):
        val = raw.strip().lower()
        if CHANNEL_RE.fullmatch(val):
            return val
    return "referral" if has_invite else "direct"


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


def track_public_batch(anonymous_id, events):
    anon = normalize_anonymous_id(anonymous_id)
    if not anon:
        raise ValueError("anonymousId 格式无效")
    rows = []
    for item in events:
        name = item.get("name") if isinstance(item, dict) else None
        if not isinstance(name, str) or name not in PUBLIC_PRELOGIN_EVENTS:
            raise ValueError("不支持的登录前事件")
        rows.append((generate_id("evt"), anon, name, _sanitize_props(item.get("props")), now_iso()))
    with _RATE_LOCK:
        now_mono = time.monotonic()
        cutoff = now_mono - 60.0
        if len(_PUBLIC_RATE_BUCKETS) > 4096:
            for k, times in list(_PUBLIC_RATE_BUCKETS.items()):
                if not times or times[-1] <= cutoff:
                    del _PUBLIC_RATE_BUCKETS[k]
        bucket = [t for t in _PUBLIC_RATE_BUCKETS.get(anon, []) if t > cutoff]
        if len(bucket) + len(rows) > PUBLIC_EVENT_RATE_LIMIT:
            raise RateLimitError("上报过于频繁，请稍后再试")
        with storage.transaction() as db:
            # One pre-login visit ends at authentication. Discard any delayed
            # packets instead of letting the next login claim them.
            if db.execute("SELECT 1 FROM attribution_links WHERE anonymous_id=?", (anon,)).fetchone():
                return 0
            db.executemany("""INSERT INTO growth_events(event_id,anonymous_id,event_name,props,created_at)
                              VALUES(?,?,?,?,?)""", rows)
        _PUBLIC_RATE_BUCKETS[anon] = bucket + [now_mono] * len(rows)
    return len(rows)


def link_anonymous_events(anonymous_id: str | None, user_id: str) -> bool:
    anon = normalize_anonymous_id(anonymous_id)
    if not anon:
        return False
    with storage.transaction() as db:
        owner = db.execute("SELECT user_id FROM attribution_links WHERE anonymous_id=?", (anon,)).fetchone()
        if owner:
            return owner[0] == user_id
        # Honor pre-migration ownership. Never reassign a visit on a shared device.
        previous = db.execute("""SELECT user_id FROM growth_events WHERE anonymous_id=?
                                 AND user_id IS NOT NULL ORDER BY rowid LIMIT 1""", (anon,)).fetchone()
        db.execute("INSERT INTO attribution_links VALUES (?,?)", (anon, previous[0] if previous else user_id))
        if previous:
            return previous[0] == user_id
        db.execute("UPDATE growth_events SET user_id=? WHERE anonymous_id=? AND user_id IS NULL", (user_id, anon))
        return True


def _iso_hours_ago(hours: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).replace(tzinfo=None, microsecond=0).isoformat() + "Z"


def dashboard(days: int = 14) -> dict:
    window_days = max(1, min(90, int(days)))
    now_str = now_iso()
    since_window = _iso_hours_ago(window_days * 24)
    since_24h = _iso_hours_ago(24)
    since_7d = _iso_hours_ago(7 * 24)

    with storage.database() as db:
        all_users = db.execute("SELECT user_id, phone, persona FROM accounts").fetchall()
        accounts_count = len(all_users)
        guest_count = sum(1 for _, phone, _ in all_users if phone.startswith("guest_"))
        registered_count = accounts_count - guest_count
        user_ids = [uid for uid, _, _ in all_users]

        multilingual = {
            lang: {"accounts": 0, "practices": 0, "completions": 0, "reviews": 0, "teasers": 0}
            for lang in ("en-US", "ja-JP", "ko-KR")
        }
        for _, _, persona_raw in all_users:
            if not persona_raw:
                continue
            try:
                persona = json.loads(persona_raw)
                lang = persona.get("language")
                if lang in multilingual:
                    multilingual[lang]["accounts"] += 1
            except (ValueError, TypeError, AttributeError):
                continue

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

        event_rows = db.execute(
            """SELECT user_id, anonymous_id, event_name, props FROM growth_events
               WHERE created_at>=? ORDER BY rowid""",
            (since_window,),
        ).fetchall()

    events_by_user: dict[str, set[str]] = {}
    landing_anons: set[str] = set()
    attributed_anons: set[str] = set()
    first_source: dict[str, str] = {}
    acquired_users: set[str] = set()
    voice_teasers_played = 0
    checkins_claimed = 0
    checkin_users: set[str] = set()
    quest_chests_claimed = 0
    streak_freezes_purchased = 0
    posters_downloaded = 0
    channel_stats: dict[str, dict[str, int]] = {}
    hero_stats: dict[str, dict[str, int]] = {}

    for uid, anon, ev, props_raw in event_rows:
        if uid is not None:
            events_by_user.setdefault(uid, set()).add(ev)
        try:
            props = json.loads(props_raw) if props_raw else {}
            if not isinstance(props, dict):
                props = {}
        except (ValueError, TypeError):
            props = {}

        lang = props.get("lang") or props.get("language")
        if lang in multilingual:
            if ev == "journey_step_passed":
                multilingual[lang]["practices"] += 1
            elif ev == "journey_completed":
                multilingual[lang]["completions"] += 1
            elif ev == "spaced_review_completed":
                multilingual[lang]["reviews"] += 1
            elif ev == "voice_teaser_played":
                multilingual[lang]["teasers"] += 1

        if ev == "landing_viewed" and anon and anon not in first_source:
            ch = normalize_channel(props.get("channel"))
            first_source[anon] = ch
            landing_anons.add(anon)
            channel_stats.setdefault(ch, {"landings": 0, "signups": 0})["landings"] += 1
        is_signup = ev == "auth_guest_start" or (ev == "auth_login_success" and props.get("isNewUser") is True)
        if is_signup and uid and uid not in acquired_users and anon in first_source and anon not in attributed_anons:
            attributed_anons.add(anon)
            acquired_users.add(uid)
            channel_stats[first_source[anon]]["signups"] += 1

        if ev == "voice_teaser_played":
            voice_teasers_played += 1
        elif ev == "checkin_claimed":
            checkins_claimed += 1
            if uid is not None:
                checkin_users.add(uid)
        elif ev == "daily_quest_chest_claimed":
            quest_chests_claimed += 1
        elif ev == "streak_freeze_purchased":
            streak_freezes_purchased += 1
        elif ev == "share_poster_downloaded":
            posters_downloaded += 1

        if ev in ("hero_preview_selected", "voice_teaser_played"):
            avatar = props.get("template") or props.get("avatarCode")
            if isinstance(avatar, str) and avatar.strip():
                key = avatar.strip()
                st = hero_stats.setdefault(key, {"previews": 0, "teasers": 0, "signups": 0})
                if ev == "hero_preview_selected":
                    st["previews"] += 1
                else:
                    st["teasers"] += 1
        elif ev in ("auth_guest_start", "onboarding_completed"):
            avatar = props.get("avatarCode") or props.get("template")
            if isinstance(avatar, str) and avatar.strip():
                key = avatar.strip()
                hero_stats.setdefault(key, {"previews": 0, "teasers": 0, "signups": 0})["signups"] += 1

    landing_visitors = len(landing_anons)
    signed_up_anon = len(landing_anons & attributed_anons)
    channels = [
        {
            "channel": ch,
            "landings": st["landings"],
            "signups": st["signups"],
            "conversionRate": round(st["signups"] / st["landings"], 4) if st["landings"] > 0 else 0.0,
        }
        for ch, st in channel_stats.items()
    ]
    channels.sort(key=lambda item: (-item["signups"], -item["landings"], item["channel"]))
    channels = channels[:8]

    hero_popularity = [
        {"avatarCode": avatar_code, **st}
        for avatar_code, st in hero_stats.items()
    ]
    hero_popularity.sort(key=lambda item: (-item["signups"], -item["teasers"], -item["previews"], item["avatarCode"]))
    hero_popularity = hero_popularity[:6]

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
        "multilingual": multilingual,
        "otomeLoops": {
            "landingVisitors": landing_visitors,
            "voiceTeasersPlayed": voice_teasers_played,
            "checkinsClaimed": checkins_claimed,
            "checkinUsers": len(checkin_users),
            "questChestsClaimed": quest_chests_claimed,
            "streakFreezesPurchased": streak_freezes_purchased,
            "postersDownloaded": posters_downloaded,
            "landingToSignupRate": round(signed_up_anon / landing_visitors, 4) if landing_visitors > 0 else 0.0,
        },
        "channels": channels,
        "heroPopularity": hero_popularity,
    }
