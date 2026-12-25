"""Three optional English outings. Persist progress and the first ending, never the learner's audio or text."""
import re

import coach
from models import now_iso


def line(question, task, sample, tip, pattern):
    return dict(question=question, task=task, sample=sample, tip=tip, pattern=pattern)


TRIPS = {
    "train": {
        "title": "去海边的慢车", "skill": "买票、选座、发出邀请",
        "scenes": ["他在车站等你，手里拿着两张空白明信片。今天去哪儿，由你决定。",
                   "拿到车票，他接过你的背包，腾出一只手帮你扶着车门。",
                   "车窗外的大海忽然亮了起来。他把一张空白明信片递给你，等你选第一站。"],
        "lines": [
            line("The train leaves in ten minutes. Can you get our tickets?", "向售票员要两张票。",
                 "Could I have two tickets, please?", "可以用 Could I have… 礼貌提出请求。两张票记得用复数 tickets。",
                 r"(?:two|2) (?:adult |train |return |one way |round trip )?tickets"),
            line("There are two seats left. Where would you like to sit?", "说说想靠窗还是靠过道。",
                 "I'd like a window seat.", "靠窗用 window seat，靠过道用 aisle seat。也可以说 by the window。",
                 r"(?:window|aisle) seats?|(?:by|near|at|on) (?:the )?(?:window|aisle)"),
            line("We're almost there. What shall we do first?", "邀请他去海边散步或去灯塔。",
                 "Let's walk along the beach.", "用 Let's 加动词原形，目的地可以说 beach 或 lighthouse。",
                 r"(?:let s|lets|shall we|can we|could we|how about|would you like to|we could|why don t we) .*(?:beach|lighthouse)"),
        ],
        "branch": "lighthouse",
        "endings": [
            ("潮汐邮戳", "I wrote the date in the sand. You took a picture just before the wave came in.", "我把日期写在沙滩上。浪打过来之前，你刚好拍下了那一刻。"),
            ("灯塔来信", "We counted the steps all the way up. When you smiled at the top, I lost count.", "我们一路数着台阶。可到了塔顶，看到你迎风笑起来，我就数乱了。"),
        ],
    },
    "cafe": {
        "title": "雨天的靠窗座", "skill": "点单、调整口味、表达偏好",
        "scenes": ["刚走到街角就下起了雨。他替你推开咖啡馆的门，你负责点单。",
                   "他挑了张靠窗的小桌。柜台前，店员指了指装糖浆的玻璃瓶。",
                   "雨停了。他把伞靠在椅背上，问你想再坐一会儿，还是趁天亮去散步。"],
        "lines": [
            line("What can I get you?", "用英语点一杯咖啡或茶。",
                 "I'd like an iced latte, please.", "试试 I'd like 或 Can I get，后面接 latte、coffee、tea 等饮品。",
                 r"(?:i d like|id like|i would like|can i (?:get|have)|could i (?:get|have)|i ll have|may i have) .*(?:latte|coffee|tea|americano|espresso|cappuccino|mocha)"),
            line("How sweet would you like it?", "想少糖或无糖，告诉店员。",
                 "Less sugar, please.", "少糖是 less sugar，无糖也可以说 no sugar 或 without sugar。",
                 r"(?:less|no|without|half|a little|low|reduced|without any) sugar|sugar free|unsweetened|less sweet"),
            line("The rain has stopped. Shall we stay or go for a walk?", "说出你的选择，留下或一起去散步。",
                 "I'd rather stay a little longer.", "用 I'd rather 加动词原形表达偏好，试试 stay 或 walk。",
                 r"(?:i d rather|id rather|i would rather|let s|lets|i want to|i d like to|we could|i prefer to) (?:stay|walk|go for a walk|take a walk)"),
        ],
        "branch": "walk",
        "endings": [
            ("窗上的小画", "You drew a little sun on the window. I added a pair of sunglasses.", "你在起雾的玻璃上画了一颗小太阳，我给它添了一副墨镜。"),
            ("雨后散步", "We took the long way home so we could keep talking.", "我们绕远路回家，只为了多聊一会儿。"),
        ],
    },
    "stars": {
        "title": "屋顶看星星", "skill": "回顾经历、分享感受、约下次见面",
        "scenes": ["灯光一盏盏亮起来。你们把手机放到一边，聊起昨天和明天。",
                   "他把热茶往你这边推了推，安静地等你讲完。",
                   "楼下的店铺快打烊了。他收起毯子，指了指你们一起找到的那颗星。"],
        "lines": [
            line("Tell me one thing you did yesterday.", "用过去式说一件昨天做的事。",
                 "I went to the park yesterday.", "可以从 I went、I saw 或 I had 开始，补充具体内容。",
                 r"i (?:went|saw|had|ate|made|read|watched|visited|played|took|bought|met|walked|finished|cooked|wrote) [a-z]+"),
            line("How did that make you feel?", "用 I felt 描述当时的心情。",
                 "I felt really happy.", "felt 是 feel 的过去式，后面可以接 happy、calm、tired 等感受。",
                 r"i felt (?:(?:really|so|very|quite|a little|pretty) )?(?:happy|calm|tired|sad|angry|great|good|relaxed|proud|excited|nervous|lonely|peaceful|grateful|better|anxious|safe|free|alive|lucky|amazing)"),
            line("When can we do this again?", "约他明天或周末再见。",
                 "Let's meet again this weekend.", "用 Let's meet 或 Can we meet，再加 tomorrow 或 this weekend。",
                 r"(?:let s|lets|can we|could we|shall we|we can|we could|i d love to) (?:meet|do this|see each other|come back|go out) .*(?:tomorrow|weekend)"),
        ],
        "branch": "tomorrow",
        "endings": [
            ("周末的约定", "I saved two seats for Saturday. Same sky, same spot.", "周六的两个位置，我替我们留好了。还是这片星空，还是这个地方。"),
            ("明晚见", "Tomorrow, bring a wish. I'll bring the blanket.", "明晚，记得带一个愿望来。我负责带毯子。"),
        ],
    },
}


def moments(state):
    for key, record in state.get("journeys", {}).items():
        if key in TRIPS and "at" in record:
            title, _, story = TRIPS[key]["endings"][record["ending"]]
            yield dict(id="trip-" + key, kind="trip", at=record["at"], text=title + " · " + story)


def catalog(state):
    for key, trip in TRIPS.items():
        progress = state.get("journeys", {}).get(key, {})
        lines = [{k: v for k, v in item.items() if k != "pattern"} for item in trip["lines"]]
        card = trip["endings"][progress["ending"]] if "ending" in progress else None
        yield dict(key=key, title=trip["title"], skill=trip["skill"], scenes=trip["scenes"],
                   lines=lines, completed=progress.get("completed", 0), card=card)


def practice(state, body):
    if "trip" not in body:
        return {}
    key = body["trip"]
    index = body.get("step")
    if not isinstance(key, str) or key not in TRIPS or type(index) is not int:
        raise ValueError("请选择有效的旅程和练习")
    trip = TRIPS[key]
    saved = state.setdefault("journeys", {}).setdefault(key, {"completed": 0})
    if not 0 <= index < len(trip["lines"]) or index > saved["completed"]:
        raise ValueError("请按顺序完成练习")
    text = coach.field(body, "text", 240)
    normalized = " ".join(re.findall("[a-z0-9]+", text.casefold()))
    prompt = trip["lines"][index]
    fix = coach.correction(text)
    if fix or not re.search(r"\b(?:" + prompt["pattern"] + r")\b", normalized):
        return {"matched": False, "fix": fix}
    # A retry or a review of an earlier line never advances another step.
    first = saved["completed"] == index
    if first:
        saved["completed"] += 1
        if saved["completed"] == len(trip["lines"]):
            branch = int(trip["branch"] in normalized.split())
            saved.update(ending=branch, at=now_iso())
    return {"matched": True, "first": first}
