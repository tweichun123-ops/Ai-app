"""Character-specific relationship milestones and a collection derived from saved story choices."""
import career
import hero
from models import now_iso

# Minimum shared points, stage, keepsake, line, translation.
PHASES = (
    (0, "初识", "", "Where would you like to begin?", "初次见面，我们从哪里开始？"),
    (1, "熟悉", "第二张椅子", "I saved you a seat by the window.", "我在窗边给你留了个位置。"),
    (4, "暧昧", "绕远的路", "I took the long way so we could talk a little longer.", "我故意绕了远路，想和你多说一会儿话。"),
    (9, "心动", "未寄出的信", "When something good happens, I think of you first.", "每次遇上好事，第一个想告诉的人是你。"),
    (16, "恋爱", "从今天起", "Can I hold your hand on the way home?", "回家的路上，我可以牵你的手吗？"),
    (30, "相伴", "日历上的我们", "I love our ordinary days just as much.", "我也很喜欢我们那些平平常常的日子。"),
)
LOVE = 4


def relationship(record):
    points = career.points(record) + len(record.get("career", []))
    eligible = max(i for i, p in enumerate(PHASES) if p[0] <= points)
    pending = eligible >= LOVE and not record.get("accepted")
    index = LOVE - 1 if pending else eligible
    stage = PHASES[index]
    return dict(points=points, stage=stage[1], index=index, pending=pending, line=stage[3], translation=stage[4],
                steps=[dict(need=p[0], name=p[1]) for p in PHASES])


def accept(record):
    if record.get("accepted"):
        return
    if not relationship(record)["pending"]:
        raise ValueError("还未收到这封告白信")
    record["accepted"] = now_iso()


def cards(record, persona, dates):
    """No duplicated collection state. Old diary and date saves appear immediately."""
    result = []
    stars = record.get("stars", [])

    def add(key, kind, title, requirement, text=None, english=None, scene=None, at=None):
        item = dict(id=key, kind=kind, title=title, requirement=requirement, unlocked=bool(text), starred=key in stars)
        if text:
            item.update(text=text, english=english, scene=scene, at=at)
        result.append(item)

    project, skills, _, episodes = career.route(persona)
    work = record.get("career", [])
    for i, (title, prompt, *choices) in enumerate(episodes):
        key = f"career-{i}"
        need = f"完成「{project}」第 {i+1} 章"
        if i >= len(work):
            add(key, "职业", title, need)
            continue
        step = work[i]
        choice, ending, line = choices[step["option"]]
        story = f"{prompt}\n\n你选择了「{choice}」 · {skills[step['option']]} +1\n{ending}"
        add(key, "职业", title, need, story, line, at=step["at"])

    phase = relationship(record)
    for i, (need, name, title, line, text) in enumerate(PHASES[1:], 1):
        add(f"love-{i}", "关系", title, "关系达到「" + name + "」", text if i <= phase["index"] else None,
            line, at=record.get("accepted") if i == LOVE else None)

    _, diary = hero.arc(persona)
    for i, threshold in enumerate(hero.MILESTONES):
        at = record.get("chapters", {}).get(str(threshold))
        add(f"diary-{threshold}", "手记", hero.CHAPTERS[i], f"成长达到 {threshold} 点", diary[i] if at else None, at=at)

    for date in dates:
        key = date["key"]
        title, line, text = date.get("card", (date["name"], None, None))
        add("date-" + key, "约会", title, "完成「" + date["name"] + "」", text, line, key,
            record.get("dates", {}).get(key, {}).get("at"))
    return result


def favorite(record, body, collection):
    key, enabled = body.get("card"), body.get("enabled")
    if type(enabled) is not bool or not any(c["id"] == key and c["unlocked"] for c in collection):
        raise ValueError("只能收藏已解锁的剧情卡")
    stars = record.setdefault("stars", [])
    if enabled and key not in stars:
        stars.append(key)
    elif not enabled and key in stars:
        stars.remove(key)


def moments(record, persona):
    project, _, _, episodes = career.route(persona)
    for i, step in enumerate(record.get("career", [])):
        title, _, *branches = episodes[i]
        yield dict(id=f"career-{persona.avatar_code}-{i}", at=step["at"], kind="career",
                   text=f"{persona.avatar_name} · {project} · {title}\n" + branches[step["option"]][1])
    if record.get("accepted"):
        yield dict(id=f"love-{persona.avatar_code}", at=record["accepted"], kind="relationship",
                   text=f"你接受了{persona.avatar_name}的告白。\n" + PHASES[LOVE][4])
