"""Account-scoped conversation, explicit long-term memories and daily progress."""
from datetime import datetime, timedelta, timezone
import hashlib
import os
import re
import threading

import activity
import album
import bond
import career
import coach
import companion
import growth
import hero
import life
import practice
import storage
import vocabulary
from models import generate_id, now_iso

STAGES = [(0, "初识"), (10, "熟悉"), (30, "默契"), (80, "知心"), (180, "挚友")]
LIMIT = 30
MAX_TURNS = 40
MAX_NOTES = 20
FOREIGN_SCRIPT_RE = re.compile(r"[A-Za-z]{2,}|[\u3040-\u30ff]{2,}|[\uac00-\ud7af]{2,}")


def today(offset_minutes=480):
    if type(offset_minutes) is not int or not -720 <= offset_minutes <= 840:
        offset_minutes = 480
    return datetime.now(timezone(timedelta(minutes=offset_minutes))).date().isoformat()


def progress(state, text=None):
    day = today(state.get("tzOffset", 480))
    if state.get("day") != day:
        state.update(day=day, earned=0, seen=[])
    gain = 0
    if text and state["earned"] < LIMIT:
        normalized = re.sub(r"[\W_]+", "", text.casefold())
        key = hashlib.sha256(normalized.encode()).hexdigest()
        if len(normalized) >= 2 and key not in state["seen"]:
            gain = min(2 + int(bool(FOREIGN_SCRIPT_RE.search(text))), LIMIT - state["earned"])
            state["seen"].append(key)
            state["earned"] += gain
            state["points"] += gain
    level = max(i for i, (start, _) in enumerate(STAGES) if start <= state["points"])
    start, label = STAGES[level]
    next_at, next_label = STAGES[level + 1] if level + 1 < len(STAGES) else (None, None)
    return dict(level=level + 1, label=label, points=state["points"], start=start,
                nextAt=next_at, nextLabel=next_label, earned=state["earned"], limit=LIMIT, gain=gain)


def greeting(persona):
    text, translation = {
        "en-US": ("How was your day? Tell me one little thing that made you smile.", "今天过得怎么样？说件让你笑出来的小事吧。"),
        "ko-KR": ("오늘 하루는 어땠어?", "今天过得怎么样？"),
        "ja-JP": ("今日はどんな一日だった？", "今天过得怎么样？"),
    }[persona.language]
    return dict(messageId=generate_id("msg"), role="assistant", text=text,
                translation=translation, createdAt=now_iso())


def start(state, persona):
    state.update(sessionId=generate_id("chat"), messages=[greeting(persona)], createdAt=now_iso(),
                 contextStart=1)


def update_memories(state, action, body):
    entries = state["memories"]
    note_id = body.get("memoryId")
    previous = next((m for m in entries if m["id"] == note_id), None)
    if note_id is not None and not previous:
        raise ValueError("这条记忆已不存在，请刷新")
    if action == "forget":
        if not previous:
            raise ValueError("请选择要删除的记忆")
        entries.remove(previous)
    else:
        text = coach.field(body, "text", 160)
        if any(m["text"].casefold() == text.casefold() and m != previous for m in entries):
            raise ValueError("已经记住这句话了")
        if previous:
            entries.remove(previous)
        if len(entries) >= MAX_NOTES:
            raise ValueError("记忆本已满，请先删除一条")
        entries.insert(0, {"id": note_id or generate_id("note"), "text": text, "savedAt": now_iso()})
    # Never reintroduce a removed or edited note through previous turns.
    state["contextStart"] = len(state["messages"])


def relevant_notes(entries, text):
    def tokens(s):
        return set(re.findall(r"[a-z]{3,}|[\u4e00-\u9fff]", s.lower())) - {"the", "you", "and", "what", "that"}
    words = tokens(text)
    ranked = sorted(entries, key=lambda m: len(tokens(m["text"]) & words), reverse=True)
    return [m["text"] for m in ranked[:5]]


def send(state, persona, body, user_id=None):
    import analytics

    text = coach.field(body, "text", 1000)
    turn_id = body.get("clientId", generate_id("turn"))
    if not isinstance(turn_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", turn_id):
        raise ValueError("消息编号无效")
    messages = state["messages"]
    for i, m in enumerate(messages):
        if m.get("clientId") == turn_id:
            if m["text"] != text:
                raise ValueError("不能重复使用同一消息编号")
            return m, messages[i+1], 0
    stage = progress(state)["label"]
    record = hero.current(state, persona)
    voice = hero.line(record)
    tone = stage
    if record:
        phase = album.relationship(record)
        tone = "与当前搭档的关系 " + phase["stage"]
        if phase["index"] < album.LOVE:
            tone += "，尚未确认恋爱关系"
        if record.get("career"):
            work = career.view(record, persona)
            tone += " · 职业项目 " + work["project"] + " · " + (work["role"] or work["steps"][work["completed"]-1]["title"])
    if voice:
        tone += " · 搭档语气参考 " + voice[1]
    local = datetime.now(timezone(timedelta(minutes=state.get("tzOffset", 480))))
    status = life.activity(record, persona, local.date().isoformat(), local.hour)
    tone += " · 当前日程 " + status
    if record.get("letters"):
        last = record["letters"][-1]
        index = len(record["letters"]) - 1
        tone += " · 最近一封信 " + life.STORIES[life.route(persona)][1][index]
        tone += " · 对方选择的回信 " + life.DIALOGUE[index][2 * last["option"]]
    tone += bond.context_hint(state, persona)
    recent = messages[state["contextStart"]:][-8:]
    notes = relevant_notes(state["memories"], text)
    mood = companion.detect(text) if state["prefs"]["mood"] else None
    activity_reply = activity.answer(text, status, persona.language)
    use_model = body.get("useModel") is True
    suggestion = None
    if activity_reply:
        reply, translation, fix, engine = activity_reply
        glosses = {}
    else:
        if not mood and not coach.asks_about_memory(text):
            suggestion = practice.choose(state, persona.language, text, today(state.get("tzOffset", 480)),
                                         use_model and coach.provider() is not None)
        reply, translation, fix, engine, glosses = coach.respond(
            persona, text, notes, recent, tone, len(messages) // 2, use_model, mood, suggestion)
    user = dict(messageId=generate_id("msg"), role="user", text=text, clientId=turn_id,
                createdAt=now_iso(), correction=fix, mood=mood)
    assistant = dict(messageId=generate_id("msg"), role="assistant", text=reply, translation=translation,
                     createdAt=now_iso(), engine=engine)
    for source, message in (("user", user), ("reply", assistant)):
        checked = vocabulary.checked_glosses(glosses.get(source), message["text"], persona.language[:2])
        if checked:
            message["glosses"] = checked
    if suggestion and any(w["key"] == suggestion["key"] for w in vocabulary.extract(reply)):
        assistant["practiceKey"] = suggestion["key"]
        state["wordbook"][suggestion["key"]]["lastUsed"] = assistant["createdAt"]
    messages.extend([user, assistant])
    if len(messages) > MAX_TURNS * 2 + 1:
        del messages[1:3]
        state["contextStart"] = max(1, state["contextStart"] - 2)
    state.pop("welcome", None)
    bond_info = progress(state, text)
    if bond_info["label"] != stage:
        companion.add_event(state, dict(id=f"level-{bond_info['level']}", at=now_iso(), kind="level",
                                        level=bond_info["level"], text=bond_info["label"]))
    if user_id:
        if not state.get("firstMessageTracked"):
            state["firstMessageTracked"] = True
            analytics.track("first_chat_message", user_id=user_id, props={"lang": persona.language, "engine": engine})
        analytics.track("chat_message_sent", user_id=user_id, props={"lang": persona.language, "engine": engine})
    return user, assistant, bond_info["gain"]


# Serialize read/modify/write operations on a user's chat without holding
# a database write lock while waiting for a model reply.
_user_locks = [threading.RLock() for _ in range(128)]


def user_lock(user_id):
    return _user_locks[hash(user_id) % len(_user_locks)]


def handle(user, persona, worn, action, body):
    with user_lock(user.user_id):
        if action != "journey":
            return _handle(user, persona, worn, action, body)
        with storage.transaction() as db:
            status, response = _handle(user, persona, worn, action, body)
            if status >= 400:
                db.rollback()
            return status, response


def _handle(user, persona, worn, action, body):
    import analytics
    import economy

    state = storage.load_chat(user.user_id)
    if state is None:
        if action != "start":
            return 404, {"message": "请先开始聊天"}
        state = dict(memories=[], points=0)
        start(state, persona)
    if body.get("sessionId", state["sessionId"]) != state["sessionId"]:
        return 409, {"message": "会话已更新，请重新打开聊天"}
    if action in ("start", "journey"):
        offset = body.get("offsetMinutes")
        if type(offset) is int and -720 <= offset <= 840:
            state["tzOffset"] = offset
    current_day = today(state.get("tzOffset", 480))
    if action == "vocabulary":
        if body.get("sessionId") != state["sessionId"]:
            return 409, {"message": "请先打开当前聊天"}
        try:
            result = vocabulary.change(state, body, current_day)
        except ValueError as error:
            return 400, {"message": str(error)}
        if body.get("op") != "list":
            storage.save_chat(user.user_id, state)
            if body.get("op") != "save":
                result["hints"] = {m["messageId"]: vocabulary.annotate(m, state["wordbook"], current_day)
                                   for m in state["messages"]}
        return 200, {"data": result}
    companion.initialize(state)
    record = hero.current(state, persona)
    phase = album.relationship(record)
    extra = {}
    gain = 0
    try:
        if action == "start":
            personal = hero.line(record)
            if phase["index"] >= 2:
                personal = (phase["line"], phase["translation"])
            companion.welcome(state, persona, state.get("tzOffset"), personal=personal)
        elif action in ("preferences", "mood", "pin", "unpin", "dismiss"):
            companion.change(state, action, body)
        elif action == "journey":
            extra = growth.handle(state, persona, body, current_day, user_id=user.user_id)
        elif action == "send":
            u, a, gain = send(state, persona, body, user_id=user.user_id)
            extra = dict(userMessage=u, assistantMessage=a)
        elif action in ("remember", "forget"):
            update_memories(state, action, body)
        elif action == "clear":
            state.pop("welcome", None)
            start(state, persona)
    except ValueError as error:
        return 400, {"message": "请输入有效内容并检查长度" if str(error) == "text" else str(error)}
    bond = progress(state)
    if action != "session":
        storage.save_chat(user.user_id, state)
    messages = []
    for m in state["messages"]:
        item = dict(m, words=vocabulary.annotate(m, state.get("wordbook", {}), current_day))
        item.pop("glosses", None)
        messages.append(item)
    if action == "send":
        by_id = {m["messageId"]: m for m in messages}
        extra = {name: by_id[m["messageId"]] for name, m in extra.items()}
    config = coach.provider()
    pacing_guard = analytics.variant(user.user_id, "date_pacing_guard") == "treatment"
    return 200, {"data": {
        **extra, "userId": user.user_id, "sessionId": state["sessionId"], "createdAt": state["createdAt"],
        "companion": {"name": persona.avatar_name, "language": persona.language,
                      "personaId": persona.persona_id, "accent": persona.accent, "worn": worn},
        "messages": messages, "memories": state["memories"],
        "vocabulary": vocabulary.summary(state, current_day), "bond": {**bond, "gain": gain},
        "practiced": sum(item["completed"] for item in state.get("journeys", {}).values()),
        "scene": hero.current(state, persona).get("scene"),
        "relationship": extra.get("growth", {}).get("relationship", phase),
        "timeline": companion.timeline(state, growth.moments(state, persona)),
        "prefs": state["prefs"], "welcome": state.get("welcome"),
        "modelHost": config[2] if config else None,
        "localModel": bool(config and config[2] == "127.0.0.1" and os.getenv("NEXIS_LOCAL_AI") == "1"),
        "hearts": economy.wallet_summary(user.user_id)["hearts"],
        "isVip": economy.subscription_status(user.user_id)["active"],
        "streak": hero.streak_info(hero.current(state, persona), current_day),
        "nudge": growth.retention_nudge(state, persona, current_day, pacing_guard=pacing_guard),
    }}
