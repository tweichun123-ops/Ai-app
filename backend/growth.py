"""Shared milestones, spaced English practice and branching dates. No learner text is retained."""
from datetime import date, timedelta

import album
import bond
import career
import hero
import journey
import life
from models import now_iso

# Days after first success, assuming on-time reviews.
INTERVALS = (1, 2, 4)
STAGES = ("初次同行", "渐渐熟悉", "默契旅伴", "心有灵犀", "分享秘密", "并肩看世界", "我们的地图")
DATE_DAYS = (1, 7, 21)
DATES = {
    "tokyo": {
        "name": "东京 · 樱花末班车",
        "intro": "电车驶过河面，桥上的灯笼一盏盏亮起来。他从口袋里翻出一张车票，背面画着一朵歪歪扭扭的樱花。",
        "invite": ["We have an hour before the last train. Where shall we go?", "离末班车还有一小时，我们去哪儿？"],
        "paths": [
            ("走上红桥", "他把票根折成小船，放在你的掌心。桥下的水面，刚好映出了两个人的影子。",
             "把票根夹进书里", "请他再画一朵花"),
            ("沿河追花瓣", "你们打赌谁能先接住一片花瓣。风一吹，他摊开空空的手，笑着认输。",
             "分他一片花瓣", "让他请一杯热茶"),
        ],
        "cards": [
            ("樱花书签", "Keep this page for our next spring.", "把这一页留给我们的下一个春天。"),
            ("并蒂小花", "This one is yours. I drew it from memory.", "这一朵给你。我凭记忆画下了它。"),
            ("半场花雨", "You shared your luck with me tonight.", "今晚，你把自己的好运分给了我。"),
            ("末班车的热茶", "The tea is warm. So are my hands now.", "茶是热的，我的手也暖起来了。"),
        ],
    },
    "paris": {
        "name": "巴黎 · 蓝调时刻",
        "intro": "河岸的小店快打烊了。他在餐巾纸上写下一个地址，又把笔递给你。今晚的路线，还差你画最后一笔。",
        "invite": ["Would you rather watch the lights or find some music?", "你想看灯光，还是去找一段音乐？"],
        "paths": [
            ("等铁塔亮灯", "你们跑到河边时，第一束灯光刚好落在水面。他拿起相机，又看了看你。",
             "一起拍张合照", "安静看一会儿"),
            ("跟着琴声走", "桥洞下有人拉小提琴。曲子快结束时，他轻轻问，要不要一起跳最后几个小节。",
             "牵手转个圈", "坐下听完这首曲子"),
        ],
        "cards": [
            ("微微失焦的合照", "The picture is blurry because we were laughing.", "照片有点糊，因为我们都在笑。"),
            ("安静的一分钟", "I liked the silence we shared by the river.", "我喜欢河边那一刻，我们一起安静着。"),
            ("桥下的半支舞", "We missed a step and made up our own dance.", "我们跳错了一步，索性编了自己的舞。"),
            ("河岸余音", "I can still hear the last note under the bridge.", "我还记得桥下最后一个音符。"),
        ],
    },
    "coast": {
        "name": "海边 · 日出的约定",
        "intro": "天刚亮，他带着一本空白旅行册来找你。前两页已经贴好了，第三页写着「由你来命名」。",
        "invite": ["Shall we climb the hill or stay by the water?", "要去爬山坡，还是留在水边？"],
        "paths": [
            ("登上灯塔山坡", "风把旅行册吹得哗哗响。远处的船离开港口，太阳正从海面一点点升起来。",
             "画下日出", "写给未来的自己"),
            ("去海边踩浪", "浪花把你们的脚印洗得干干净净。退潮后，一颗小小的白贝壳留在了原地。",
             "把贝壳画进旅行册", "在沙滩上写下心愿"),
        ],
        "cards": [
            ("第一缕金色", "You caught the sunrise on a single page.", "你把日出留在了一页纸上。"),
            ("给明年的信", "Let's open this letter a year from today.", "明年的今天，我们一起拆开这封信吧。"),
            ("白贝壳的轮廓", "We left the shell and brought the sea home.", "我们留下了贝壳，却把大海带回了家。"),
            ("潮水听见了", "The tide took our wish out to sea.", "潮水把我们的心愿带去了远方。"),
        ],
    },
}


def learning(state, day, language=None):
    """Older accounts retain their unlocked lines without invented practice history."""
    rows = []
    for key, trip in journey.TRIPS.items():
        if language and language != "all" and trip["lang"] != language:
            continue
        count = state.get("journeys", {}).get(key, {}).get("completed", 0)
        for step, prompt in enumerate(trip["lines"]):
            item = state.get("practice", {}).get(f"{key}-{step}", {})
            cleared = step < count
            reviews = item.get("reviews", 0)
            due = item.get("due")
            revisit = cleared and reviews < len(INTERVALS) and (not due or due <= day)
            rows.append(dict(trip=key, lang=trip["lang"], step=step, task=prompt["task"], passed=cleared,
                             reviews=reviews, due=due, ready=revisit, retry=item.get("retry", False),
                             last=item.get("last")))
    return rows


def languages_summary(state, day):
    summary = {}
    for lang in ("en-US", "ja-JP", "ko-KR"):
        lang_trips = [key for key, trip in journey.TRIPS.items() if trip["lang"] == lang]
        rows = learning(state, day, language=lang)
        summary[lang] = {
            "practiced": sum(1 for r in rows if r["passed"]),
            "total": len(rows),
            "due": sum(1 for r in rows if r["ready"] or r["retry"]),
            "completedTrips": sum(1 for key in lang_trips if "at" in state.get("journeys", {}).get(key, {})),
            "totalTrips": len(lang_trips),
        }
    return summary


def record_practice(state, body, result, day):
    """Called only after practice has validated the task and checked the answer."""
    ident = f"{body['trip']}-{body['step']}"
    items = state.setdefault("practice", {})
    item = items.setdefault(ident, {"reviews": 0})
    item["last"] = day
    item["retry"] = not result["matched"]
    if not result["matched"]:
        return
    if result["first"]:
        item["due"] = (date.fromisoformat(day) + timedelta(days=1)).isoformat()
    elif item["reviews"] < len(INTERVALS) and (item.get("due") or day) <= day:
        item["reviews"] += 1
        n = item["reviews"]
        item["due"] = (date.fromisoformat(day) + timedelta(days=INTERVALS[n])).isoformat() if n < len(INTERVALS) else None
        result["reviewed"] = True


def unlocked(record, earned, key, pacing_guard=False):
    index = list(DATES).index(key)
    saved = record.get("dates", {}).get(key, {})
    if saved.get("choices") or saved.get("at"):
        return True  # Never re-lock an existing story when an experiment changes.
    days_held = record.get("days", 0)
    if pacing_guard:
        min_days = (0, 3, 7)[index]
        access = days_held >= min_days and (earned > index or days_held >= DATE_DAYS[index])
    else:
        access = earned > index or days_held >= DATE_DAYS[index]
    previous = list(DATES)[index - 1]
    return access and (not index or "at" in record.get("dates", {}).get(previous, {}))


def choose(record, earned, body, pacing_guard=False):
    key = body.get("scene")
    if body.get("action") == "theme" and "scene" in body and key is None:
        record.pop("scene", None)
        return False
    if not isinstance(key, str) or key not in DATES or not unlocked(record, earned, key, pacing_guard=pacing_guard):
        raise ValueError("这个场景还没有解锁")
    if body["action"] == "theme":
        record["scene"] = key
        return False
    stage, option = body.get("stage"), body.get("option")
    if type(stage) is not int or type(option) is not int or option not in (0, 1) or stage not in (0, 1):
        raise ValueError("请选一个剧情分支")
    saved = record.setdefault("dates", {}).setdefault(key, {"choices": []})
    choices = saved["choices"]
    if stage == 1 and (not choices or type(body.get("path")) is not int or body["path"] != choices[0]):
        raise ValueError("请先确认约会路线")
    if stage < len(choices) and choices[stage] == option:
        return False
    if stage != len(choices):
        raise ValueError("故事已有新进展，请重新打开旅程")
    choices.append(option)
    if len(choices) == 2:
        saved["at"] = now_iso()
        hero.award(record, hero.DATE_TRAITS[key][choices[0]][option])
        return True
    return False


def ending(key, saved):
    path, choice = saved["choices"]
    return DATES[key]["cards"][path * 2 + choice]


def moments(state, persona):
    record = hero.current(state, persona)
    yield from bond.moments(record, persona)
    yield from life.moments(record, persona)
    yield from album.moments(record, persona)
    yield from hero.moments(record, persona)
    yield from journey.moments(state)
    for key, saved in record.get("dates", {}).items():
        if "at" in saved:
            title, _, note = ending(key, saved)
            yield dict(id=f"date-{persona.avatar_code}-{key}", at=saved["at"], kind="date",
                       text=DATES[key]["name"] + " · " + title + "\n" + note)


def overview(state, persona, day, pacing_guard=False, language=None, user_id=None):
    supported_langs = ("en-US", "ja-JP", "ko-KR")
    active_lang = language if language in supported_langs else (persona.language if persona.language in supported_langs else "en-US")
    rows = learning(state, day, language=active_lang)
    cards = sorted(journey.moments(state), key=lambda m: m["at"])
    earned = len(cards)
    record = hero.current(state, persona)
    dates = record.get("dates", {})
    visited = sum("at" in saved for saved in dates.values())
    nickname = (persona.preferences or {}).get("nickname") or "旅伴"
    min_days_map = (0, 3, 7)
    scenes = []
    for i, (key, story) in enumerate(DATES.items()):
        saved = dates.get(key, {})
        choices = saved.get("choices", [])
        if pacing_guard and i > 0:
            requirement = f"完成{['东京', '巴黎'][i-1]}约会且陪伴满 {min_days_map[i]} 天，并累计 {i + 1} 段旅程或陪伴 {DATE_DAYS[i]} 天"
        else:
            requirement = (f"完成{['东京', '巴黎'][i-1]}约会后，" if i else "") + f"累计 {i + 1} 段旅程或陪伴 {DATE_DAYS[i]} 天"
        entry = dict(key=key, name=story["name"], unlocked=unlocked(record, earned, key, pacing_guard=pacing_guard),
                     choices=choices, requirement=requirement)
        if entry["unlocked"]:
            if i:
                previous = list(DATES)[i-1]
                memory = ending(previous, dates[previous])[0]
            else:
                memory = cards[0]["text"].split(" · ")[0] if cards else hero.arc(persona)[0]
            trait = saved.get("trait", hero.dominant(record))
            line = hero.LINES[trait][2] if trait is not None else "这次，换我来安排。"
            memory = saved.get("memory", memory)
            entry.update(intro=story["intro"], invite=story["invite"], paths=story["paths"],
                         letter=f"{nickname}，还记得「{memory}」吗？{line}")
            if len(choices) == 2:
                entry["card"] = ending(key, saved)
                entry["trait"] = hero.TRAITS[hero.DATE_TRAITS[key][choices[0]][choices[1]]]
        scenes.append(entry)
    level = min(len(STAGES) - 1, max(min(earned, len(DATE_DAYS)), sum(record.get("days", 0) >= threshold for threshold in DATE_DAYS)) + visited)
    next_scene = next((s for s in scenes if "card" not in s), None)
    goal = "三场约会已收藏，随时可以回来重温。"
    if next_scene:
        if next_scene["unlocked"]:
            goal = "赴约 · " + next_scene["name"]
        else:
            index = scenes.index(next_scene)
            need_trips = max(0, index + 1 - earned)
            need_days = max(0, DATE_DAYS[index] - record.get("days", 0))
            if pacing_guard and record.get("days", 0) < min_days_map[index]:
                goal = f"陪伴满 {min_days_map[index]} 天后可赴约" + next_scene["name"].split(" · ")[0]
            else:
                goal = f"再完成 {need_trips} 段旅程或陪伴 {need_days} 天，解锁" + next_scene["name"].split(" · ")[0]
    return dict(stage=STAGES[level], goal=goal, finished=earned, visited=visited, dates=scenes,
                day=day, rows=rows, hero=hero.view(record, persona, day), scene=record.get("scene"),
                life=life.view(record, persona, day),
                career=career.view(record, persona), relationship=album.relationship(record),
                cards=album.cards(record, persona, scenes),
                mutual=bond.view(user_id, state, persona, day),
                reviewCount=len(INTERVALS), language=active_lang,
                languagesSummary=languages_summary(state, day))


def retention_nudge(state, persona, day, pacing_guard=False):
    rows = learning(state, day)
    due_reviews = sum(1 for r in rows if r["ready"] or r["retry"])
    cards = list(journey.moments(state))
    earned = len(cards)
    record = hero.current(state, persona)
    dates = record.get("dates", {})
    unfinished = next(
        (key for key in DATES if unlocked(record, earned, key, pacing_guard=pacing_guard) and "at" not in dates.get(key, {})),
        None,
    )
    accompany_done = record.get("day") == day
    points = sum(record.get("scores", []))
    next_threshold = next((n for n in hero.MILESTONES if n > points), None)
    should_prompt = bool(earned >= 1 or record.get("days", 0) >= 1 or unfinished)
    return {
        "dueReviews": due_reviews,
        "unlockedUnfinishedDate": unfinished,
        "accompanyDoneToday": accompany_done,
        "pointsToNextChapter": (next_threshold - points) if next_threshold is not None else 0,
        "shouldPromptPush": should_prompt,
    }


def handle(state, persona, body, day, user_id=None):
    import analytics
    import economy

    supported_langs = ("en-US", "ja-JP", "ko-KR")
    req_lang = body.get("language")
    trip_arg = body.get("trip")
    if req_lang in supported_langs:
        active_lang = req_lang
    elif isinstance(trip_arg, str) and trip_arg in journey.TRIPS:
        active_lang = journey.TRIPS[trip_arg]["lang"]
    else:
        active_lang = persona.language if persona.language in supported_langs else "en-US"

    pacing_guard = bool(user_id and analytics.variant(user_id, "date_pacing_guard") == "treatment")
    result = {}
    action = body.get("action", "practice")
    if action in ("choose", "theme", "accompany", "career", "accept", "favorite", "letter", "mutual_pledge", "mutual_checkin"):
        if body.get("hero") != persona.avatar_code:
            raise ValueError("搭档已变更，请重新打开旅程")
        record = hero.profile(state, persona)
        if action == "letter":
            if body.get("sessionId") != state["sessionId"]:
                raise ValueError("请重新打开旅程")
            life.reply(record, body, day)
            state.pop("welcome", None)
        elif action == "mutual_pledge":
            bond.pledge(state, persona, body, day)
        elif action == "mutual_checkin":
            result = {"mutualEntry": bond.checkin(user_id, state, persona, body, day)}
        elif action == "career":
            previous = len(record.get("career", []))
            career.play(record, body)
            if len(record["career"]) > previous:
                record["careerDay"] = day
        elif action == "accept":
            album.accept(record)
        elif action == "favorite":
            album.favorite(record, body, overview(state, persona, day, pacing_guard=pacing_guard, language=active_lang, user_id=user_id)["cards"])
        elif action == "accompany":
            was_done = record.get("day") == day
            hero.validate_accompaniment(body, day)
            if user_id and not was_done:
                hero.apply_streak_freeze_if_needed(record, day, lambda: economy.consume_streak_freeze(user_id))
            hero.accompany(record, body, day)
            if user_id and not was_done and record.get("day") == day:
                economy.award(user_id, economy.REWARD_ACCOMPANY, "accompany", f"{persona.avatar_code}:{day}")
                analytics.track(
                    "daily_accompany_completed",
                    user_id=user_id,
                    props={"hero": persona.avatar_code, "days": record.get("days", 0)},
                )
        else:
            cards = sorted(journey.moments(state), key=lambda m: m["at"])
            completed_date = choose(record, len(cards), body, pacing_guard=pacing_guard)
            if action == "choose" and body["stage"] == 0:
                saved = record["dates"][body["scene"]]
                saved.setdefault("trait", hero.dominant(record))
                if body["scene"] == "tokyo":
                    saved.setdefault("memory", cards[0]["text"].split(" · ")[0] if cards else hero.arc(persona)[0])
            if user_id and completed_date:
                scene_key = body["scene"]
                economy.award(user_id, economy.REWARD_DATE, "date_complete", f"{persona.avatar_code}:{scene_key}")
                analytics.track("date_completed", user_id=user_id, props={"hero": persona.avatar_code, "scene": scene_key})
        hero.unlock(record)
    elif action == "practice":
        result = journey.practice(state, body)
        if result:
            record_practice(state, body, result, day)
            if user_id and result.get("matched"):
                trip_key = body["trip"]
                step = body["step"]
                if result.get("first"):
                    economy.award(user_id, economy.REWARD_JOURNEY_STEP, "journey_step", f"{trip_key}:{step}")
                    analytics.track("journey_step_passed", user_id=user_id, props={"trip": trip_key, "step": step, "lang": journey.TRIPS[trip_key]["lang"]})
                    progress = state.get("journeys", {}).get(trip_key, {})
                    if progress.get("completed") == len(journey.TRIPS[trip_key]["lines"]):
                        analytics.track("journey_completed", user_id=user_id, props={"trip": trip_key, "lang": journey.TRIPS[trip_key]["lang"]})
                elif result.get("reviewed"):
                    rev_n = state.get("practice", {}).get(f"{trip_key}-{step}", {}).get("reviews", 0)
                    economy.award(user_id, economy.REWARD_REVIEW, "spaced_review", f"{trip_key}:{step}:{day}:{rev_n}")
                    analytics.track("spaced_review_completed", user_id=user_id, props={"trip": trip_key, "step": step, "review": rev_n, "lang": journey.TRIPS[trip_key]["lang"]})
    else:
        raise ValueError("未知的旅程操作")
    life.unlock(state, hero.current(state, persona))
    return dict(
        exercise=result,
        trips=list(journey.catalog(state, language=active_lang)),
        growth=overview(state, persona, day, pacing_guard=pacing_guard, language=active_lang, user_id=user_id),
    )
