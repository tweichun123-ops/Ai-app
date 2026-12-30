"""Heart Points ledger, outfit ownership, CNY VIP subscriptions, referrals, and privacy-safe share cards."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import os
import secrets
import sqlite3

import analytics
import growth
import hero
import journey
from models import generate_id, now_iso
import storage

WELCOME_HEARTS = 100
REWARD_ACCOMPANY = 20
REWARD_JOURNEY_STEP = 15
REWARD_REVIEW = 15
REWARD_DATE = 40
REWARD_REFERRAL = 150
REWARD_SHARE_DAILY = 10
REWARD_VIP_BONUS = 200

VIP_PLANS = [
    {
        "planCode": "first_heart",
        "name": "轻享月卡",
        "price": {"symbol": "¥", "value": "59", "period": "/月", "currency": "CNY"},
        "features": ["无限文字聊天", "每日15分钟通话"],
        "benefits": ["unlimited_text", "daily_call_15m"],
        "allClosetIncluded": False,
        "trialDays": 0,
    },
    {
        "planCode": "deep_guard",
        "name": "畅享会员",
        "badge": "推荐",
        "price": {"symbol": "¥", "value": "129", "period": "/月", "currency": "CNY"},
        "priceYearly": {"symbol": "¥", "value": "1499", "period": "/年", "currency": "CNY"},
        "features": ["无限次视频通话", "多语种自由切换", "每周5套新款穿搭", "超清画质与音质"],
        "benefits": ["unlimited_call", "all_languages", "all_closet", "hd_media"],
        "allClosetIncluded": True,
        "trialDays": 7,
    },
    {
        "planCode": "eternal_vow",
        "name": "终身会员",
        "price": {"symbol": "¥", "value": "2999", "period": "一次性永久买断", "currency": "CNY"},
        "features": ["终身解锁所有功能", "永久专属形象位"],
        "benefits": ["lifetime_all", "all_closet", "permanent_slot"],
        "allClosetIncluded": True,
        "trialDays": 0,
    },
]

PLAN_BY_CODE = {p["planCode"]: p for p in VIP_PLANS}


def _iso_after_days(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).replace(tzinfo=None, microsecond=0).isoformat() + "Z"


def ensure_wallet(user_id: str) -> int:
    with storage.database() as db:
        db.execute(
            "INSERT OR IGNORE INTO wallets(user_id, hearts, updated_at) VALUES(?,?,?)",
            (user_id, 0, now_iso()),
        )
    _, balance = award(user_id, WELCOME_HEARTS, "welcome", "welcome")
    return balance


def award(user_id: str, delta: int, reason: str, ref_id: str | None = None) -> tuple[bool, int]:
    if delta <= 0:
        raise ValueError("奖励数值必须大于 0")
    now_str = now_iso()
    created = False
    with storage.transaction() as db:
        db.execute(
            "INSERT OR IGNORE INTO wallets(user_id, hearts, updated_at) VALUES(?,?,?)",
            (user_id, 0, now_str),
        )
        cur = db.execute(
            """INSERT OR IGNORE INTO heart_ledger(entry_id, user_id, delta, reason, ref_id, created_at)
               VALUES(?,?,?,?,?,?)""",
            (generate_id("hlt"), user_id, delta, reason, ref_id, now_str),
        )
        created = cur.rowcount == 1
        if created:
            db.execute(
                "UPDATE wallets SET hearts=hearts+?, updated_at=? WHERE user_id=?",
                (delta, now_str, user_id),
            )
        balance = db.execute("SELECT hearts FROM wallets WHERE user_id=?", (user_id,)).fetchone()[0]
    if created:
        analytics.track("hearts_earned", user_id=user_id, props={"delta": delta, "reason": reason})
    return created, balance


def spend(user_id: str, cost: int, reason: str, ref_id: str | None = None) -> int:
    if cost < 0:
        raise ValueError("消耗数值无效")
    now_str = now_iso()
    with storage.transaction() as db:
        ensure_wallet(user_id)
        if cost > 0:
            cur = db.execute(
                "UPDATE wallets SET hearts=hearts-?, updated_at=? WHERE user_id=? AND hearts>=?",
                (cost, now_str, user_id, cost),
            )
            if cur.rowcount != 1:
                raise ValueError("心动值不足，可通过每日陪伴、外语练习或邀请好友获得")
            db.execute(
                """INSERT INTO heart_ledger(entry_id, user_id, delta, reason, ref_id, created_at)
                   VALUES(?,?,?,?,?,?)""",
                (generate_id("hlt"), user_id, -cost, reason, ref_id, now_str),
            )
        balance = db.execute("SELECT hearts FROM wallets WHERE user_id=?", (user_id,)).fetchone()[0]
    return balance


def wallet_summary(user_id: str) -> dict:
    balance = ensure_wallet(user_id)
    with storage.database() as db:
        rows = db.execute(
            """SELECT entry_id, delta, reason, ref_id, created_at
               FROM heart_ledger WHERE user_id=? ORDER BY created_at DESC, rowid DESC LIMIT 10""",
            (user_id,),
        ).fetchall()
    return {
        "hearts": balance,
        "ledger": [
            {"entryId": r[0], "delta": r[1], "reason": r[2], "refId": r[3], "createdAt": r[4]}
            for r in rows
        ],
    }


def subscription_status(user_id: str) -> dict:
    now_str = now_iso()
    with storage.database() as db:
        row = db.execute(
            """SELECT plan_code, status, billing_cycle, trial_used, started_at, expires_at
               FROM subscriptions WHERE user_id=?""",
            (user_id,),
        ).fetchone()
    if not row:
        return {
            "active": False,
            "planCode": None,
            "planName": None,
            "status": "none",
            "billingCycle": None,
            "startedAt": None,
            "expiresAt": None,
            "trialEligible": True,
            "allClosetIncluded": False,
        }
    plan_code, status, billing_cycle, trial_used, started_at, expires_at = row
    active = status == "active" and (expires_at is None or expires_at > now_str)
    plan = PLAN_BY_CODE.get(plan_code)
    return {
        "active": active,
        "planCode": plan_code if active else None,
        "planName": plan["name"] if (active and plan) else None,
        "status": "active" if active else "expired",
        "billingCycle": billing_cycle if active else None,
        "startedAt": started_at,
        "expiresAt": expires_at,
        "trialEligible": not bool(trial_used),
        "allClosetIncluded": bool(active and plan and plan["allClosetIncluded"]),
    }


def has_closet_vip(user_id: str) -> bool:
    return subscription_status(user_id)["allClosetIncluded"]


def subscribe(user_id: str, plan_code: str, billing_cycle: str) -> dict:
    if plan_code not in PLAN_BY_CODE:
        raise ValueError("不支持的会员方案")
    if billing_cycle not in {"trial", "monthly", "yearly", "lifetime"}:
        raise ValueError("不支持的计费周期")
    now_str = now_iso()
    with storage.transaction() as db:
        existing = db.execute(
            "SELECT trial_used FROM subscriptions WHERE user_id=?",
            (user_id,),
        ).fetchone()
        trial_used = int(existing[0]) if existing else 0
        if billing_cycle == "trial":
            if trial_used:
                raise ValueError("每个账号仅可免费试用一次")
            effective_plan = "deep_guard"
            expires_at = _iso_after_days(7)
            trial_used = 1
        else:
            effective_plan = plan_code
            if effective_plan == "eternal_vow" or billing_cycle == "lifetime":
                effective_plan = "eternal_vow"
                billing_cycle = "lifetime"
                expires_at = None
            elif billing_cycle == "yearly":
                expires_at = _iso_after_days(365)
            else:
                expires_at = _iso_after_days(30)
        db.execute(
            """INSERT INTO subscriptions(user_id, plan_code, status, billing_cycle, trial_used, started_at, expires_at, updated_at)
               VALUES(?,?,?,?,?,?,?,?)
               ON CONFLICT(user_id) DO UPDATE SET
                 plan_code=excluded.plan_code, status='active', billing_cycle=excluded.billing_cycle,
                 trial_used=excluded.trial_used, started_at=excluded.started_at,
                 expires_at=excluded.expires_at, updated_at=excluded.updated_at""",
            (user_id, effective_plan, "active", billing_cycle, trial_used, now_str, expires_at, now_str),
        )
        if billing_cycle == "trial":
            analytics.track("vip_trial_activated", user_id=user_id, props={"planCode": effective_plan})
        else:
            analytics.track(
                "vip_subscribed",
                user_id=user_id,
                props={"planCode": effective_plan, "billingCycle": billing_cycle},
            )
            award(user_id, REWARD_VIP_BONUS, "vip_bonus", f"{effective_plan}:{billing_cycle}")
    return {"subscription": subscription_status(user_id), "wallet": wallet_summary(user_id)}


def owned_codes(user_id: str, closet_items: list[dict]) -> set[str]:
    if has_closet_vip(user_id):
        return {item["itemCode"] for item in closet_items}
    owned = {item["itemCode"] for item in closet_items if item.get("isFree")}
    with storage.database() as db:
        rows = db.execute("SELECT item_code FROM owned_outfits WHERE user_id=?", (user_id,)).fetchall()
    owned.update(row[0] for row in rows)
    return owned


def unlock_outfit(user_id: str, item: dict) -> dict:
    item_code = item["itemCode"]
    with storage.transaction() as db:
        if item.get("isFree") or has_closet_vip(user_id):
            return {"itemCode": item_code, "alreadyOwned": True, "hearts": ensure_wallet(user_id)}
        existing = db.execute(
            "SELECT 1 FROM owned_outfits WHERE user_id=? AND item_code=?",
            (user_id, item_code),
        ).fetchone()
        if existing:
            return {"itemCode": item_code, "alreadyOwned": True, "hearts": ensure_wallet(user_id)}
        cost = int(item.get("heartCost", 0))
        balance = spend(user_id, cost, "outfit_unlock", item_code)
        db.execute(
            "INSERT OR IGNORE INTO owned_outfits(user_id, item_code, unlocked_at) VALUES(?,?,?)",
            (user_id, item_code, now_iso()),
        )
        analytics.track("outfit_unlocked", user_id=user_id, props={"itemCode": item_code, "heartCost": cost})
    return {"itemCode": item_code, "unlocked": True, "hearts": balance}


def ensure_referral(user_id: str) -> str:
    with storage.database() as db:
        row = db.execute("SELECT invite_code FROM referrals WHERE user_id=?", (user_id,)).fetchone()
        if row:
            return row[0]
        base_hex = hashlib.sha256(user_id.encode("utf-8")).hexdigest()[:6].upper()
        for attempt in range(5):
            candidate = "NX" + (base_hex if attempt == 0 else secrets.token_hex(3).upper())
            try:
                db.execute(
                    "INSERT INTO referrals(user_id, invite_code, created_at) VALUES(?,?,?)",
                    (user_id, candidate, now_iso()),
                )
                return candidate
            except sqlite3.IntegrityError:
                existing = db.execute("SELECT invite_code FROM referrals WHERE user_id=?", (user_id,)).fetchone()
                if existing:
                    return existing[0]
        raise RuntimeError("生成邀请码失败")


def invite_url(code: str) -> str:
    # The root entry also works on static hosts without an SPA rewrite rule.
    base = os.environ.get("NEXIS_WEB_URL", "https://nexis.app").rstrip("/")
    return f"{base}/?invite={code}"


def referral_summary(user_id: str) -> dict:
    code = ensure_referral(user_id)
    with storage.database() as db:
        row = db.execute("SELECT referred_by FROM referrals WHERE user_id=?", (user_id,)).fetchone()
        invited_count = db.execute(
            "SELECT COUNT(*) FROM referrals WHERE referred_by=?",
            (user_id,),
        ).fetchone()[0]
    return {
        "inviteCode": code,
        "invitedCount": invited_count,
        "totalHeartsEarned": invited_count * REWARD_REFERRAL,
        "referredBy": row[0] if row else None,
        "rewardPerInvite": REWARD_REFERRAL,
        "shareLink": invite_url(code) + "&utm_source=referral",
    }


def redeem_referral(user_id: str, code: str) -> dict:
    normalized = str(code or "").strip().upper()
    if not normalized:
        raise ValueError("请输入邀请码")
    with storage.transaction() as db:
        ensure_referral(user_id)
        inviter = db.execute("SELECT user_id FROM referrals WHERE invite_code=?", (normalized,)).fetchone()
        if not inviter:
            raise ValueError("邀请码不存在")
        inviter_id = inviter[0]
        if inviter_id == user_id:
            raise ValueError("不能使用自己的邀请码")
        cur = db.execute(
            "UPDATE referrals SET referred_by=?, redeemed_at=? WHERE user_id=? AND referred_by IS NULL",
            (inviter_id, now_iso(), user_id),
        )
        if cur.rowcount != 1:
            raise ValueError("你已经绑定过邀请码了")
        award(inviter_id, REWARD_REFERRAL, "referral_inviter", f"inviter:{user_id}")
        award(user_id, REWARD_REFERRAL, "referral_invitee", f"invitee:{inviter_id}")
        analytics.track("referral_code_applied", user_id=user_id, props={"inviteCode": normalized})
    return {"referral": referral_summary(user_id), "wallet": wallet_summary(user_id)}


def build_share_card(user_id: str, persona, chat_state: dict | None, kind: str, ref_id: str | None, day: str) -> dict:
    invite_code = ensure_referral(user_id)
    state = chat_state or {}
    companion_name = persona.avatar_name if persona else "Nexis 搭档"
    title = f"我和 {companion_name} 的第 1 段回忆"
    subtitle = "Nexis · AI 陪伴口语练习"
    quote_en = "Every small conversation brings us closer."
    quote_zh = "每一次小小对话，都让彼此更靠近。"

    rarity_label = "NEXIS 纪念卡"
    card_lang = getattr(persona, "language", "en-US") if persona else "en-US"

    if kind == "trip":
        trip_key = ref_id or next(iter(state.get("journeys", {})), "train")
        trip = journey.TRIPS.get(trip_key)
        saved = state.get("journeys", {}).get(trip_key, {})
        if trip:
            card_lang = trip["lang"]
        if trip and "ending" in saved:
            card = trip["endings"][saved["ending"]]
            title, quote_en, quote_zh = card[0], card[1], card[2]
            subtitle = f"双人旅程 · {trip['title']}"
            rarity_label = "旅程纪念卡"
        elif trip:
            title = trip["title"]
            subtitle = f"双人旅程 · {trip['skill']}"
            rarity_label = "旅程预告"
    elif kind == "date":
        record = hero.current(state, persona) if persona else {}
        scene_key = ref_id or next(iter(record.get("dates", {})), "tokyo")
        saved = record.get("dates", {}).get(scene_key, {})
        if scene_key in growth.DATES and "at" in saved:
            card = growth.ending(scene_key, saved)
            title, quote_en, quote_zh = card[0], card[1], card[2]
            subtitle = f"专属约会 · {growth.DATES[scene_key]['name']}"
            rarity_label = "约会纪念卡"
        elif scene_key in growth.DATES:
            title = growth.DATES[scene_key]["name"]
            subtitle = "专属约会纪念卡"
            rarity_label = "约会邀请"
    elif kind == "hero":
        arc_title, entries = hero.arc(persona)
        record = hero.current(state, persona)
        unlocked = [i for i, n in enumerate(hero.MILESTONES) if str(n) in record.get("chapters", {})]
        idx = unlocked[-1] if unlocked else 0
        if ref_id is not None and str(ref_id).isdigit():
            parsed = int(ref_id)
            if 0 <= parsed < len(entries):
                idx = parsed
        title = f"{arc_title} · {hero.CHAPTERS[idx]}"
        subtitle = f"{companion_name} 的私人手记"
        quote_en = (hero.line(record) or ("Stay a little longer with me.",))[0]
        quote_zh = entries[idx]
        rarity_label = "私人手记"
    elif kind == "weekly":
        record = hero.current(state, persona) if persona else {}
        streak = hero.streak_info(record, day)["current"]
        summary = growth.languages_summary(state, day)
        en_p = summary["en-US"]["practiced"]
        ja_p = summary["ja-JP"]["practiced"]
        ko_p = summary["ko-KR"]["practiced"]
        total_p = en_p + ja_p + ko_p
        title = "本周陪伴与外语战报"
        subtitle = f"和 {companion_name} · 连续陪伴 {streak} 天"
        quote_en = f"EN {en_p} · JA {ja_p} · KO {ko_p}  ({total_p} lines mastered)"
        quote_zh = f"已累计掌握 {total_p} 句三语口语表达，连胜 {streak} 天 · 保护卡 {get_streak_freezes(user_id)} 张。"
        rarity_label = "周度成长战报"
    elif kind == "profile":
        record = hero.current(state, persona) if persona else {}
        days = record.get("days", 0)
        title = f"我和 {companion_name}"
        subtitle = f"已陪伴 {days} 天 · 一起练口语"
        voice = hero.line(record)
        if voice:
            quote_en, quote_zh = voice[0], voice[1]
        rarity_label = "陪伴名片"
    else:
        raise ValueError("不支持的分享卡片类型")

    avatar_code = getattr(persona, "avatar_code", "kr_college") if persona else "kr_college"
    share_url = (
        invite_url(invite_code) + f"&lang={card_lang}&hero={avatar_code}&utm_source=share_card"
    )
    share_text = (
        f"「{title}」\n"
        f"{quote_en}\n"
        f"{quote_zh}\n"
        f"— 在 Nexis 和 {companion_name} 一起边聊边练口语\n"
        f"填写邀请码 {invite_code}，双方各得 {REWARD_REFERRAL} 心动值：{share_url}"
    )
    created, balance = award(user_id, REWARD_SHARE_DAILY, "daily_share", day)
    analytics.track("share_card_generated", user_id=user_id, props={"kind": kind, "bonusAwarded": created})
    return {
        "kind": kind,
        "lang": card_lang,
        "rarityLabel": rarity_label,
        "title": title,
        "subtitle": subtitle,
        "quoteEn": quote_en,
        "quoteZh": quote_zh,
        "companionName": companion_name,
        "inviteCode": invite_code,
        "shareText": share_text,
        "shareUrl": share_url,
        "bonusHearts": REWARD_SHARE_DAILY if created else 0,
        "hearts": balance,
    }


STREAK_FREEZE_COST = 80
DAILY_QUEST_CHEST_REWARD = 30
CHECKIN_REWARDS = (
    (1, "hearts", 30, "第 1 天 · +30"),
    (2, "hearts", 40, "第 2 天 · +40"),
    (3, "freeze", 1, "连胜保护卡 ×1"),
    (4, "hearts", 50, "第 4 天 · +50"),
    (5, "hearts", 60, "第 5 天 · +60"),
    (6, "hearts", 80, "第 6 天 · +80"),
    (7, "hearts", 150, "第 7 天 · +150"),
)


def get_streak_freezes(user_id: str) -> int:
    with storage.database() as db:
        row = db.execute("SELECT streak_freezes FROM inventory WHERE user_id=?", (user_id,)).fetchone()
    return int(row[0]) if row else 0


def add_streak_freeze(user_id: str, count: int = 1) -> int:
    now_str = now_iso()
    with storage.database() as db:
        db.execute(
            "INSERT OR IGNORE INTO inventory(user_id, streak_freezes, updated_at) VALUES(?,0,?)",
            (user_id, now_str),
        )
        db.execute(
            "UPDATE inventory SET streak_freezes=streak_freezes+?, updated_at=? WHERE user_id=?",
            (count, now_str, user_id),
        )
        row = db.execute("SELECT streak_freezes FROM inventory WHERE user_id=?", (user_id,)).fetchone()
    return int(row[0]) if row else count


def consume_streak_freeze(user_id: str) -> bool:
    now_str = now_iso()
    with storage.database() as db:
        updated = db.execute(
            """UPDATE inventory SET streak_freezes=streak_freezes-1, updated_at=?
               WHERE user_id=? AND streak_freezes>0""",
            (now_str, user_id),
        ).rowcount
    return bool(updated)


def buy_streak_freeze(user_id: str) -> dict:
    with storage.transaction():
        balance = spend(user_id, STREAK_FREEZE_COST, "buy_streak_freeze")
        total = add_streak_freeze(user_id, 1)
        analytics.track("streak_freeze_purchased", user_id=user_id, props={"cost": STREAK_FREEZE_COST, "total": total})
    return {"streakFreezes": total, "hearts": balance, "cost": STREAK_FREEZE_COST}


def checkin_status(user_id: str, day: str) -> dict:
    with storage.database() as db:
        rows = db.execute(
            "SELECT day, stamp_index FROM checkin_stamps WHERE user_id=? ORDER BY stamp_index ASC",
            (user_id,),
        ).fetchall()
    claimed_count = len(rows)
    claimed_today = any(r[0] == day for r in rows)
    rewards = [
        {"day": d, "kind": kind, "amount": amt, "label": label, "claimed": d <= claimed_count}
        for d, kind, amt, label in CHECKIN_REWARDS
    ]
    return {
        "claimedCount": claimed_count,
        "totalDays": len(CHECKIN_REWARDS),
        "claimedToday": claimed_today,
        "completed": claimed_count >= len(CHECKIN_REWARDS),
        "rewards": rewards,
        "streakFreezes": get_streak_freezes(user_id),
        "hearts": ensure_wallet(user_id),
    }


def claim_checkin(user_id: str, day: str) -> dict:
    with storage.transaction() as db:
        status = checkin_status(user_id, day)
        if status["claimedToday"]:
            raise ValueError("今天已经签到过啦")
        if status["completed"]:
            raise ValueError("七日签到已全部领完")
        stamp_index = status["claimedCount"] + 1
        _, kind, amount, label = CHECKIN_REWARDS[stamp_index - 1]
        try:
            db.execute(
                "INSERT INTO checkin_stamps(user_id, day, stamp_index, reward_desc, claimed_at) VALUES(?,?,?,?,?)",
                (user_id, day, stamp_index, label, now_iso()),
            )
        except sqlite3.IntegrityError:
            raise ValueError("今天已经签到过啦") from None
        if kind == "freeze":
            add_streak_freeze(user_id, amount)
        else:
            award(user_id, amount, "checkin_stamp", f"day:{stamp_index}")
        analytics.track("checkin_claimed", user_id=user_id, props={"day": stamp_index, "kind": kind})
        updated = checkin_status(user_id, day)
    return {**updated, "granted": {"day": stamp_index, "kind": kind, "amount": amount, "label": label}}


def daily_quests_status(user_id: str, state: dict | None, persona, day: str) -> dict:
    chat_state = state or {}
    rec = hero.current(chat_state, persona) if persona else {}
    accompany_done = rec.get("day") == day
    practice_done = any(item.get("last") == day for item in chat_state.get("practice", {}).values())
    chat_done = chat_state.get("day") == day and len(chat_state.get("seen", [])) >= 2
    quests = [
        {"key": "accompany", "title": "完成今日陪伴选择（+20 心动值）", "done": accompany_done},
        {"key": "practice", "title": "练习或复习 1 句外语表达（+15 心动值）", "done": practice_done},
        {"key": "chat", "title": "与搭档有效对话 2 轮", "done": chat_done},
    ]
    completed_count = sum(1 for q in quests if q["done"])
    with storage.database() as db:
        claimed = db.execute(
            "SELECT 1 FROM heart_ledger WHERE user_id=? AND reason='daily_quest_chest' AND ref_id=?",
            (user_id, day),
        ).fetchone() is not None
    return {
        "day": day,
        "quests": quests,
        "completedCount": completed_count,
        "totalCount": len(quests),
        "canClaimChest": completed_count == len(quests) and not claimed,
        "chestClaimed": claimed,
        "chestReward": DAILY_QUEST_CHEST_REWARD,
    }


def claim_daily_quest_chest(user_id: str, state: dict | None, persona, day: str) -> dict:
    status = daily_quests_status(user_id, state, persona, day)
    if status["chestClaimed"]:
        raise ValueError("今日完成奖励已领取")
    if not status["canClaimChest"]:
        raise ValueError("请先完成全部 3 个每日小目标")
    _, balance = award(user_id, DAILY_QUEST_CHEST_REWARD, "daily_quest_chest", day)
    analytics.track("daily_quest_chest_claimed", user_id=user_id, props={"reward": DAILY_QUEST_CHEST_REWARD})
    return {
        "quests": daily_quests_status(user_id, state, persona, day),
        "hearts": balance,
        "reward": DAILY_QUEST_CHEST_REWARD,
    }
