"""Optional Expo delivery for opted-in accounts. Local reminders don't use this service."""
from datetime import datetime, timedelta, timezone
from http.client import HTTPException
import json
import logging
import os
import re
from threading import Event, Thread
from urllib.request import HTTPRedirectHandler, Request, build_opener

import storage

INVITES = {
    8: ("早安，今天想做的第一件事是什么？", "早餐时间，来练一句点单英语吗？"),
    13: ("午休啦，想一起聊两分钟吗？", "换换心情，聊聊你想去的城市吧。"),
    20: ("今天过得怎么样？想听你讲一件小事。", "今晚一起把今天最开心的事说一遍吧。"),
}
ENDPOINT = "https://exp.host/--/api/v2/push/"


def enabled():
    return os.getenv("NEXIS_EXPO_PUSH") == "1"


def status(user_id):
    with storage.database() as db:
        row = db.execute("SELECT hour FROM deliveries WHERE user_id=?", (user_id,)).fetchone()
    return {"available": enabled(), "hour": row[0] if row else None}


def unsubscribe(user_id):
    with storage.database() as db:
        db.execute("DELETE FROM deliveries WHERE user_id=?", (user_id,))


def configure(user_id, body):
    if "hour" in body and body["hour"] is None:
        unsubscribe(user_id)
        return
    if not enabled():
        raise ValueError("服务端未启用远程推送")
    token, hour, offset = body.get("token"), body.get("hour"), body.get("offsetMinutes")
    if (type(hour) is not int or hour not in INVITES or type(offset) is not int or not -720 <= offset <= 840
            or not isinstance(token, str) or not re.fullmatch(r"Expo(?:nent)?PushToken\[[\w-]{8,180}\]", token)):
        raise ValueError("请检查设备令牌、提醒时间和时区")
    # One destination per account. A shared phone cannot keep receiving the previous account's invites.
    with storage.database() as db:
        db.execute("DELETE FROM deliveries WHERE token=? AND user_id<>?", (token, user_id))
        db.execute("""INSERT INTO deliveries(user_id,token,hour,offset) VALUES(?,?,?,?)
                      ON CONFLICT(user_id) DO UPDATE SET token=excluded.token,hour=excluded.hour,
                      offset=excluded.offset,ticket=NULL""", (user_id, token, hour, offset))


class DirectOnly(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def post(method, payload):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if key := os.getenv("EXPO_ACCESS_TOKEN"):
        headers["Authorization"] = "Bearer " + key
    req = Request(ENDPOINT + method, json.dumps(payload).encode(), headers)
    with build_opener(DirectOnly()).open(req, timeout=6) as response:
        return json.loads(response.read(65536))["data"]


def check_result(uid, token, result, now):
    with storage.database() as db:
        if result.get("details", {}).get("error") == "DeviceNotRegistered":
            db.execute("DELETE FROM deliveries WHERE user_id=? AND token=?", (uid, token))
        else:
            ticket = result.get("id") if result["status"] == "ok" else None
            db.execute("UPDATE deliveries SET ticket=?, sent_at=? WHERE user_id=? AND token=?",
                       (ticket, now.timestamp(), uid, token))
            if result["status"] != "ok":
                logging.warning("Expo rejected a notification")


def pick_message(uid, hour, local, state, persona=None):
    import growth
    import hero

    day = local.date().isoformat()
    best_at_risk = 0
    for record in state.get("heroes", {}).values():
        info = hero.streak_info(record, day)
        if info["current"] >= 2 and not info["doneToday"]:
            best_at_risk = max(best_at_risk, info["current"])
    if best_at_risk >= 2:
        return f"连续 {best_at_risk} 天的陪伴记录今晚就满格啦，我已经在老地方等你两分钟了哦。"
    due_reviews = sum(1 for r in growth.learning(state, day) if r["ready"] or r["retry"])
    if due_reviews > 0:
        return f"今天有 {due_reviews} 句外语复习到期啦，花一分钟跟我练完这句吧？"
    if (persona and state.get("prefs", {}).get("greetings", True)
            and state.get("greeted") != day):
        import life
        note = life.share(hero.current(state, persona), persona, day, hour)
        if note and note["number"]:
            # Only use the public story title. Never send a private choice or nickname.
            return f"《{note['title']}》有一封来信，想把今天的小事讲给你听。"
    earned = sum(1 for j in state.get("journeys", {}).values() if "at" in j)
    for record in state.get("heroes", {}).values():
        completed_dates = sum(1 for d in record.get("dates", {}).values() if "at" in d)
        if (record.get("days", 0) >= 1 or earned > completed_dates) and completed_dates < len(growth.DATES):
            return "收到一封新的专属约会邀请，今晚有空一起赴约吗？"
    return INVITES[hour][local.toordinal() % 2]


def dispatch(now=None):
    if not enabled():
        return
    import analytics

    now = now or datetime.now(timezone.utc)
    with storage.database() as db:
        rows = db.execute("SELECT user_id,token,hour,offset,day,ticket,sent_at FROM deliveries").fetchall()
    for uid, token, hour, offset, previous, ticket, sent in rows:
        local = now.astimezone(timezone(timedelta(minutes=offset)))
        day = local.date().isoformat()
        try:
            if ticket and now.timestamp() - sent >= 900:
                receipts = post("getReceipts", {"ids": [ticket]})
                if ticket in receipts:
                    check_result(uid, token, receipts[ticket], now)
                    continue
            if local.hour != hour or local.minute >= 15 or previous == day:
                continue
            # Claim before network I/O. Never duplicate a delivery on an ambiguous timeout.
            with storage.database() as db:
                claimed = db.execute("""UPDATE deliveries SET day=?,ticket=NULL WHERE user_id=? AND token=?
                                        AND hour=? AND offset=? AND day<>?""",
                                     (day, uid, token, hour, offset, day)).rowcount
            if not claimed:
                continue
            state = storage.load_chat(uid) or {}
            recent = next((m for m in reversed(state.get("messages", [])) if m["role"] == "user"), None)
            if recent and now - datetime.fromisoformat(recent["createdAt"].replace("Z", "+00:00")) < timedelta(minutes=30):
                continue
            user, _ = storage.restore_user_by_id(uid)
            message = pick_message(uid, hour, local, state, user.profile.ai_companion if user else None)
            result = post("send", [{"to": token, "title": "Nexis", "body": message, "ttl": 900,
                                    "channelId": "companion", "data": {"kind": "invitation"}}])[0]
            check_result(uid, token, result, now)
            if result.get("status") == "ok":
                analytics.track("push_sent", user_id=uid, props={"hour": hour})
        except (OSError, HTTPException, ValueError, IndexError, KeyError, TypeError, AttributeError):
            logging.warning("Unable to confirm Expo delivery")


def start_worker():
    stop = Event()

    def run():
        while not stop.is_set():
            try:
                dispatch()
            except Exception:
                logging.exception("Notification scheduler failed")
            stop.wait(60)

    if enabled():
        Thread(target=run, daemon=True, name="nexis-invites").start()
    return stop
