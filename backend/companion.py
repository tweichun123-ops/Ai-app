"""User-controlled tone hints, in-app greetings and shared moments."""
from datetime import datetime, timedelta, timezone
import re

import hero
import life
from models import now_iso

MOODS = {
    "sad": ("低落", r"\b(?:sad|lonely|upset|heartbroken|disappointed|down today)\b|难过|伤心|失落|孤单|低落|想哭|悲しい|슬퍼|😢|😭",
            "That sounds hard. Would you like me to listen for a bit?", "听起来不太好受。想让我先听你说一会儿吗？"),
    "anxious": ("紧张", r"\b(?:nervous|anxious|worried|stressed|overwhelmed)\b|焦虑|压力很大|紧张|担心|不安|걱정|😰",
                "What's on your mind? We can take it one step at a time.", "在担心什么呢？我们可以一步一步来。"),
    "angry": ("生气", r"\b(?:angry|furious|annoyed|frustrated)\b|生气|气死|恼火|愤怒|腹が立|화가 나|😠",
              "That sounds frustrating. What happened?", "听起来有点窝火。发生什么了？"),
    "tired": ("疲惫", r"\b(?:tired|exhausted|sleepy|worn out|burned out|long day)\b|好累|很累|累了|疲惫|疲れ|피곤|😴",
              "Long day? We could keep it easy and just chat for a minute.", "忙了一天吗？我们可以轻松聊一小会儿。"),
    "happy": ("开心", r"\b(?:happy|excited|delighted|thrilled|proud|great news)\b|开心|高兴|太棒|好耶|好消息|嬉しい|기뻐|😊|🎉",
              "I love hearing that! What was the best part?", "听到这个真好！最开心的是哪一刻？"),
}


def detect(text):
    # These are tentative language cues, never a diagnosis or a voiceprint.
    segments = re.split(r"[.!?。！？,，;；]|\bbut\b|但是|不过", text.casefold())
    for segment in reversed(segments):
        if re.search(r"\b(?:not|never|isn't|aren't|wasn't|don't|is he|are you|she|they|he)\b|不太|不再|不是|没有|并不|别担心|不开心|不累|不紧张|你|他|她", segment):
            continue
        for key, (_, pattern, _, _) in MOODS.items():
            if re.search(pattern, segment):
                return key
    return None


def initialize(state):
    state.setdefault("prefs", {"mood": True, "greetings": True})
    state.setdefault("metAt", state["createdAt"])
    state.setdefault("events", [])
    state.setdefault("pins", [])


def add_event(state, event):
    if not any(item["id"] == event["id"] for item in state["events"]):
        state["events"] = [event, *state["events"]][:80]


def timeline(state, milestones=()):
    events = [{"id": "first", "kind": "first", "at": state["metAt"]}]
    events += state["events"] + state["pins"] + list(milestones)
    events += [dict(id=m["id"], at=m["savedAt"], kind="note", text=m["text"]) for m in state["memories"]]
    return sorted(events, key=lambda e: e["at"], reverse=True)


def change(state, action, body):
    if action == "preferences":
        for key in ("mood", "greetings", "autoWords", "reuseWords"):
            if key in body:
                if type(body[key]) is not bool:
                    raise ValueError("偏好需要开关值")
                state["prefs"][key] = body[key]
        if not state["prefs"]["mood"]:
            for m in state["messages"]:
                m.pop("mood", None)
        if not state["prefs"]["greetings"]:
            state.pop("welcome", None)
    elif action == "dismiss":
        state.pop("welcome", None)
    elif action == "unpin":
        state["pins"] = [p for p in state["pins"] if p["id"] != body.get("messageId")]
    else:
        messages = state["messages"]
        idx = next((i for i, m in enumerate(messages)
                    if m["role"] == "user" and m["messageId"] == body.get("messageId")), None)
        if idx is None:
            raise ValueError("找不到这条消息")
        item = messages[idx]
        if action == "mood":
            key = body.get("mood")
            if not state["prefs"]["mood"] or (key is not None and (not isinstance(key, str) or key not in MOODS)):
                raise ValueError("请检查心情设置")
            item["mood"] = key
        elif action == "pin":
            if any(p["id"] == item["messageId"] for p in state["pins"]):
                return
            if len(state["pins"]) >= 60:
                raise ValueError("已收藏 60 段，请先移除旧的收藏")
            state["pins"].insert(0, dict(id=item["messageId"], at=item["createdAt"], kind="pin",
                                         text=item["text"], reply=messages[idx + 1]["text"]))


def welcome(state, persona, offset, now=None, personal=None):
    if type(offset) is not int or not -720 <= offset <= 840:
        offset = 480
    local = (now or datetime.now(timezone.utc)).astimezone(timezone(timedelta(minutes=offset)))
    day = local.date().isoformat()
    last = state.get("welcome", {})
    if last.get("day") != day or last.get("hero") != persona.avatar_code or not 7 <= local.hour < 22:
        state.pop("welcome", None)
    if not state["prefs"]["greetings"] or state.get("greeted") == day or not 7 <= local.hour < 22:
        return
    slot = 0 if local.hour < 12 else 1 if local.hour < 18 else 2
    prefix = ["早上好", "下午好", "晚上好"][slot]
    name = (persona.preferences or {}).get("nickname") or "朋友"
    recent = next((m.get("mood") for m in reversed(state["messages"]) if m["role"] == "user"), None)
    if recent in ("tired", "anxious", "sad", "angry"):
        line = "今天想轻松聊聊，还是练一句短短的问候？"
    elif recent == "happy":
        line = "上次聊到一件开心的事，今天还有好消息吗？"
    elif personal:
        line = personal[1]
    elif state["memories"]:
        line = "想从记忆本里挑一件事，接着聊聊吗？"
    else:
        line = ["新的一天，想先聊聊早餐吗？", "忙到现在，有哪一刻让你笑了吗？", "今天有什么小事，值得我们一起记下来？"][slot]
    share = life.share(hero.current(state, persona), persona, day, local.hour)
    state.update(greeted=day, welcome=dict(day=day, hero=persona.avatar_code, share=share,
                                           text=f"{prefix}，{name}。{line}"))
