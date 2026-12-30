"""Long-term bidirectional nurturing, infinite co-created ritual cycles, and anonymous resonance square."""
from __future__ import annotations

from datetime import datetime, timezone
import re

import analytics
import hero
from models import generate_id, now_iso
import storage

TARGET_PER_CYCLE = 3
REWARD_MUTUAL_CHECKIN = 15
REWARD_MUTUAL_CYCLE = 25

RITUALS = (
    {
        "key": "lang_spark",
        "title": "三语微光约定",
        "subtitle": "每次写一句目标语或生活小句，彼此接住这份表达",
        "prompt": "写下今天想说的一句外语或感受…",
        "tag": "微光练习",
    },
    {
        "key": "slow_life",
        "title": "日常小事交换",
        "subtitle": "记下一件微小的生活瞬间，换回他的专属回声",
        "prompt": "今天哪件小事让你停下来多看了一眼？",
        "tag": "日常交换",
    },
    {
        "key": "growth_sprint",
        "title": "并肩小目标",
        "subtitle": "定下一个当下想推进的小事，每 3 次打卡共庆一轮",
        "prompt": "今天往这个小目标推进了一小步吗？",
        "tag": "并肩目标",
    },
)
RITUAL_MAP = {item["key"]: item for item in RITUALS}

SEED_ECHOES = (
    (
        "echo_seed_1",
        "en-US",
        "kr_college",
        "微光练习",
        "I ordered an iced oat latte without hesitating today — small win after work.",
        14,
        "2026-12-27T09:10:00Z",
    ),
    (
        "echo_seed_2",
        "ja-JP",
        "jp_senior",
        "日常交换",
        "帰り道の金木犀の香りで、ようやく秋の終わりを実感した。",
        19,
        "2026-12-27T11:30:00Z",
    ),
    (
        "echo_seed_3",
        "ko-KR",
        "artistic_musician",
        "并肩目标",
        "오늘 10분만이라도 한국어로 일기 한 줄 쓰기 성공했어요.",
        11,
        "2026-12-28T07:45:00Z",
    ),
    (
        "echo_seed_4",
        "en-US",
        "us_executive",
        "并肩目标",
        "Kept my phone off for 40 minutes after dinner and actually read two chapters.",
        22,
        "2026-12-28T13:20:00Z",
    ),
    (
        "echo_seed_5",
        "ja-JP",
        "gentle_researcher",
        "微光练习",
        "「お疲れさま」を声に出して言ってみたら、肩が少し軽くなった。",
        16,
        "2026-12-29T02:15:00Z",
    ),
    (
        "echo_seed_6",
        "ko-KR",
        "sunny_athlete",
        "日常交换",
        "비 온 뒤 한강 공기가 맑아서, 다음 주말엔 천천히 걸어보려 해요.",
        9,
        "2026-12-29T05:05:00Z",
    ),
)

_ECHO_LINES = {
    "en-US": {
        "lang_spark": "Every sentence you share teaches me your rhythm.",
        "slow_life": "Thank you for saving this quiet moment for us.",
        "growth_sprint": "One honest step is already real momentum.",
    },
    "ja-JP": {
        "lang_spark": "言葉にしてくれてありがとう。ちゃんと受け取ったよ。",
        "slow_life": "そんな小さな気づきを共有できるのが嬉しいな。",
        "growth_sprint": "焦らなくて大丈夫。今日の一歩、ちゃんと見てるよ。",
    },
    "ko-KR": {
        "lang_spark": "너의 문장 하나하나가 나한테도 오래 남아.",
        "slow_life": "이런 사소한 순간을 같이 나눌 수 있어서 좋아.",
        "growth_sprint": "오늘 한 걸음 내디딘 것만으로도 충분히 멋져.",
    },
}

_LANG_NAMES = {"en-US": "英语", "ja-JP": "日语", "ko-KR": "韩语"}
_DIGIT_SCRUB_RE = re.compile(r"\d{7,}")


def _season_label(day: str) -> str:
    try:
        dt = datetime.fromisoformat(day)
        quarter = (dt.month - 1) // 3 + 1
        return f"{dt.year} · S{quarter}"
    except ValueError:
        return "2026 · S4"


def ensure_seeds(db) -> None:
    db.executemany(
        """INSERT OR IGNORE INTO community_echoes
           (echo_id, user_id, lang, hero_code, tag, text, resonates, created_at)
           VALUES(?,NULL,?,?,?,?,?,?)""",
        SEED_ECHOES,
    )


def _mutual_record(record: dict) -> dict:
    raw = record.get("mutual")
    if isinstance(raw, dict):
        return raw
    return {}


def _ensure_mutual(record: dict) -> dict:
    mutual = record.setdefault("mutual", {})
    mutual.setdefault("key", "lang_spark")
    mutual.setdefault("focus", "")
    mutual.setdefault("cycle", 1)
    mutual.setdefault("progress", 0)
    mutual.setdefault("totalCheckins", 0)
    mutual.setdefault("completedCycles", 0)
    mutual.setdefault("entries", [])
    return mutual


def user_growth(state: dict, persona, user_id: str | None) -> dict:
    record = hero.current(state, persona) if persona else {}
    mutual = _mutual_record(record)
    passed_lines = sum(item.get("completed", 0) for item in state.get("journeys", {}).values())
    reviews = sum(item.get("reviews", 0) for item in state.get("practice", {}).values())
    chat_points = int(state.get("points", 0))
    expression = passed_lines * 3 + reviews * 4 + (chat_points // 2)

    hero_days = int(record.get("days", 0))
    mutual_checkins = int(mutual.get("totalCheckins", 0))
    completed_cycles = int(mutual.get("completedCycles", 0))
    consistency = hero_days * 2 + mutual_checkins * 3 + completed_cycles * 5

    memories = len(state.get("memories", []))
    pins = len(state.get("pins", []))
    dates_done = sum(1 for d in record.get("dates", {}).values() if isinstance(d, dict) and "at" in d)
    resonances_given = 0
    if user_id:
        with storage.database() as db:
            row = db.execute("SELECT COUNT(*) FROM echo_resonances WHERE user_id=?", (user_id,)).fetchone()
            resonances_given = int(row[0]) if row else 0
    resonance = memories * 2 + pins * 2 + dates_done * 5 + resonances_given * 3
    return {
        "expression": expression,
        "consistency": consistency,
        "resonance": resonance,
        "resonancesGiven": resonances_given,
    }


def companion_shift(state: dict, persona, u_growth: dict) -> dict:
    record = hero.current(state, persona) if persona else {}
    mutual = _mutual_record(record)
    completed_cycles = int(mutual.get("completedCycles", 0))
    cycle = max(1, int(mutual.get("cycle", 1)))
    exp = u_growth["expression"]
    con = u_growth["consistency"]
    res = u_growth["resonance"]

    if exp + con + res == 0:
        climate = "松弛同频"
    elif res >= exp and res >= con and res >= 6:
        climate = "默契共振"
    elif exp >= con and exp >= res:
        climate = "并肩推进"
    elif con > exp and con >= res:
        climate = "温柔倾听"
    else:
        climate = "松弛同频"

    lang_name = _LANG_NAMES.get(getattr(persona, "language", "en-US"), "英语")
    focus = (mutual.get("focus") or "").strip()
    total_checkins = int(mutual.get("totalCheckins", 0))
    if focus:
        mirror = f"这轮约定「{focus}」我已经记在心上，我们按你的步调慢慢往前。"
    elif total_checkins >= 3:
        mirror = f"我们已完成 {total_checkins} 次双向回声、第 {cycle} 轮约定；你的{lang_name}节奏越来越稳。"
    elif exp >= 6:
        mirror = f"最近你在{lang_name}表达上很主动，我也想把对话节奏调得更有回应感。"
    elif res >= 4:
        mirror = "你留下的记忆与共鸣我都读到了，接下来我会优先记得你关心的细节。"
    else:
        mirror = f"不急着赶进度，从一句{lang_name}或一件日常小事开始，我会一直同步回应你。"

    return {
        "climate": climate,
        "cycle": cycle,
        "completedCycles": completed_cycles,
        "mirrorNote": mirror,
    }


def context_hint(state: dict, persona) -> str:
    record = hero.current(state, persona) if persona else {}
    mutual = _mutual_record(record)
    if not mutual:
        return ""
    ritual = RITUAL_MAP.get(mutual.get("key", "lang_spark"), RITUALS[0])
    cycle = int(mutual.get("cycle", 1))
    focus = (mutual.get("focus") or "").strip()
    shift = companion_shift(state, persona, user_growth(state, persona, None))
    part = f" · 双向气候 {shift['climate']} · 当前约定「{ritual['title']}」第 {cycle} 轮"
    if focus:
        part += f"（专注：{focus}）"
    return part


def view(user_id: str | None, state: dict, persona, day: str) -> dict:
    record = hero.current(state, persona) if persona else {}
    mutual = _mutual_record(record)
    key = mutual.get("key") if mutual.get("key") in RITUAL_MAP else "lang_spark"
    ritual = RITUAL_MAP[key]
    u_growth = user_growth(state, persona, user_id)
    shift = companion_shift(state, persona, u_growth)
    last_day = mutual.get("lastDay")
    entries = mutual.get("entries") or []
    last_echo = entries[0] if entries else None
    return {
        "season": _season_label(day),
        "userGrowth": {
            "expression": u_growth["expression"],
            "consistency": u_growth["consistency"],
            "resonance": u_growth["resonance"],
        },
        "companionShift": shift,
        "activeRitual": {
            "key": ritual["key"],
            "title": ritual["title"],
            "subtitle": ritual["subtitle"],
            "prompt": ritual["prompt"],
            "focus": mutual.get("focus", ""),
            "cycle": max(1, int(mutual.get("cycle", 1))),
            "progress": int(mutual.get("progress", 0)),
            "target": TARGET_PER_CYCLE,
            "doneToday": last_day == day,
            "lastEcho": last_echo,
        },
        "catalog": [dict(item) for item in RITUALS],
        "totalCheckins": int(mutual.get("totalCheckins", 0)),
        "completedCycles": int(mutual.get("completedCycles", 0)),
        "resonancesGiven": u_growth["resonancesGiven"],
    }


def pledge(state: dict, persona, body: dict, day: str) -> None:
    key = str(body.get("ritualKey", "")).strip()
    if key not in RITUAL_MAP:
        raise ValueError("请选择有效的共同约定")
    raw_focus = body.get("focus", "")
    focus = str(raw_focus).strip()[:40] if raw_focus is not None else ""
    record = hero.profile(state, persona)
    mutual = _ensure_mutual(record)
    mutual["key"] = key
    mutual["focus"] = focus
    mutual["updatedDay"] = day


def checkin(user_id: str | None, state: dict, persona, body: dict, day: str) -> dict:
    if body.get("day") and body.get("day") != day:
        raise ValueError("日期已更新，请重新打开双向养成")
    note = str(body.get("note", "")).strip()
    if not (2 <= len(note) <= 120):
        raise ValueError("请写下 2 至 120 字的今日记录")
    share_to_square = body.get("shareToSquare") is True
    record = hero.profile(state, persona)
    mutual = _ensure_mutual(record)
    entries = mutual.setdefault("entries", [])
    if mutual.get("lastDay") == day:
        if entries and entries[0].get("note") == note:
            return entries[0]
        raise ValueError("今天的双向约定已完成，明天再继续吧")

    key = mutual.get("key") if mutual.get("key") in RITUAL_MAP else "lang_spark"
    ritual = RITUAL_MAP[key]
    lang = persona.language if persona.language in _ECHO_LINES else "en-US"
    cycle = max(1, int(mutual.get("cycle", 1)))
    progress = int(mutual.get("progress", 0)) + 1
    rolled_over = progress >= TARGET_PER_CYCLE

    echo_line = _ECHO_LINES[lang][key]
    if rolled_over:
        echo_text = f"这一轮「{ritual['title']}」达成第 {cycle} 轮！你留下的每一步我都记好了，下一轮继续并肩吧。"
        mutual["progress"] = 0
        mutual["cycle"] = cycle + 1
        mutual["completedCycles"] = int(mutual.get("completedCycles", 0)) + 1
    else:
        left = TARGET_PER_CYCLE - progress
        echo_text = f"收到你的记录。第 {cycle} 轮「{ritual['title']}」再走 {left} 次，就能一起解锁下一轮纪念。"
        mutual["progress"] = progress

    mutual["lastDay"] = day
    mutual["totalCheckins"] = int(mutual.get("totalCheckins", 0)) + 1
    now_str = now_iso()
    entry = {
        "id": generate_id("mut"),
        "day": day,
        "at": now_str,
        "ritualKey": key,
        "ritualTitle": ritual["title"],
        "cycle": cycle,
        "rolledOver": rolled_over,
        "note": note,
        "echoText": echo_text,
        "echoLine": echo_line,
        "lang": lang,
        "shared": share_to_square,
    }
    entries.insert(0, entry)
    del entries[40:]

    if user_id:
        import economy

        economy.award(user_id, REWARD_MUTUAL_CHECKIN, "mutual_checkin", f"{persona.avatar_code}:{day}")
        if rolled_over:
            economy.award(user_id, REWARD_MUTUAL_CYCLE, "mutual_cycle", f"{persona.avatar_code}:{key}:{cycle}")
        analytics.track(
            "mutual_ritual_completed",
            user_id=user_id,
            props={"ritualKey": key, "cycle": cycle, "rolledOver": rolled_over, "lang": lang},
        )
        if share_to_square:
            safe_text = _DIGIT_SCRUB_RE.sub("***", note)
            echo_id = generate_id("echo")
            with storage.database() as db:
                ensure_seeds(db)
                db.execute(
                    """INSERT INTO community_echoes
                       (echo_id, user_id, lang, hero_code, tag, text, resonates, created_at)
                       VALUES(?,?,?,?,?,?,0,?)""",
                    (echo_id, user_id, lang, persona.avatar_code, ritual["tag"], safe_text, now_str),
                )
            analytics.track(
                "community_echo_posted",
                user_id=user_id,
                props={"lang": lang, "tag": ritual["tag"]},
            )
    return entry


def list_echoes(user_id: str, lang: str | None = None, limit: int = 12) -> list[dict]:
    safe_limit = max(1, min(30, int(limit)))
    with storage.database() as db:
        ensure_seeds(db)
        if lang in ("en-US", "ja-JP", "ko-KR"):
            rows = db.execute(
                """SELECT echo_id, user_id, lang, hero_code, tag, text, resonates, created_at
                   FROM community_echoes WHERE lang=? ORDER BY created_at DESC, rowid DESC LIMIT ?""",
                (lang, safe_limit),
            ).fetchall()
        else:
            rows = db.execute(
                """SELECT echo_id, user_id, lang, hero_code, tag, text, resonates, created_at
                   FROM community_echoes ORDER BY created_at DESC, rowid DESC LIMIT ?""",
                (safe_limit,),
            ).fetchall()
        resonated = {
            r[0]
            for r in db.execute(
                "SELECT echo_id FROM echo_resonances WHERE user_id=?",
                (user_id,),
            ).fetchall()
        }
    return [
        {
            "echoId": r[0],
            "lang": r[2],
            "heroCode": r[3],
            "tag": r[4],
            "text": r[5],
            "resonates": int(r[6]),
            "resonatedByMe": r[0] in resonated,
            "createdAt": r[7],
            "isMine": r[1] == user_id,
        }
        for r in rows
    ]


def resonate_echo(user_id: str, echo_id: str) -> dict:
    eid = str(echo_id or "").strip()
    if not eid:
        raise ValueError("缺少微光编号")
    with storage.transaction() as db:
        ensure_seeds(db)
        exists = db.execute(
            "SELECT resonates FROM community_echoes WHERE echo_id=?",
            (eid,),
        ).fetchone()
        if not exists:
            raise ValueError("这条微光已不存在")
        cur = db.execute(
            "INSERT OR IGNORE INTO echo_resonances(echo_id, user_id, created_at) VALUES(?,?,?)",
            (eid, user_id, now_iso()),
        )
        added = cur.rowcount == 1
        if added:
            db.execute(
                "UPDATE community_echoes SET resonates=resonates+1 WHERE echo_id=?",
                (eid,),
            )
            analytics.track("community_echo_resonated", user_id=user_id, props={"echoId": eid})
        updated = db.execute(
            "SELECT resonates FROM community_echoes WHERE echo_id=?",
            (eid,),
        ).fetchone()
    return {"echoId": eid, "resonates": int(updated[0]), "resonatedByMe": True, "added": added}


def moments(record: dict, persona):
    mutual = _mutual_record(record)
    for item in mutual.get("entries", [])[:12]:
        yield dict(
            id=item["id"],
            at=item["at"],
            kind="mutual",
            text=f"第 {item['cycle']} 轮 · {item['ritualTitle']}\n{item['note']}\n—— {item['echoText']}",
        )
