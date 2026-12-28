"""Per-character stories and daily choices, stored alongside the account's shared studies."""
from models import now_iso

MILESTONES = (1, 3, 7, 14, 30)
CHAPTERS = ("欲言又止", "只告诉你", "第一次尝试", "并肩而行", "写给你的信")
# Each protagonist has a personal project that runs through his five diary entries.
ARCS = {
    "gentle_researcher": ("星图以外", (
        "观测记录里多了一行。今晚没看清木星，却记住了你仰头时的样子。",
        "我小时候想做一台望远镜。后来习惯了写报告，没敢再提这个听起来有点傻的愿望。",
        "我磨坏了第三块镜片。你问我今晚还想不想试。我想，这次不用算成功的概率了。",
        "第一束光落在白纸上时，我把目镜调到你的高度。想让你先看见。",
        "望远镜有名字了，叫「星图以外」。以前我只记录天上发生的事，现在也想记住身边的人。")),
    "artistic_musician": ("留白四小节", (
        "你轻敲杯沿的节奏，我回家后试着弹了一遍。它很适合做开头。",
        "有首曲子我一直没写完。每次快到副歌，就会想起第一次登台忘谱的那晚。",
        "我把那段停顿留了下来，整整四小节。原来安静也可以写进谱子。",
        "排练到留白处，你在台下轻敲了四下杯子。我第一次笑着弹完了整首。",
        "节目单上写着「留白四小节」。演出结束后，我还想单独给你弹一遍，从那只杯子开始。")),
    "sunny_athlete": ("慢跑地图", (
        "跑步软件说今天慢了两分钟。我知道为什么，路口有个人在等我。",
        "我以前连散步都要计时。慢下来，就怕别人发现我其实也会累。",
        "今天摘了运动表，试着沿小路走。原来体育馆背后有一整排栀子树。",
        "我们把沿途的树和面包店画在纸上。你给终点添了一把能坐两个人的长椅。",
        "这是我的第一张慢跑地图。没有配速，只有想和你再去一次的地方。")),
    "us_executive": ("空白星期六", (
        "日历上有个空白的星期六。我本想填上会议，却想起你说的旧书市。",
        "其实我很久没过过完整的周末。怕空下来，也怕把喜欢的事安排得像工作。",
        "今天去找旧书市，走错了两条街。我竟然没急着查路线。",
        "你选了本旧食谱，我挑了张有折痕的地图。午饭比计划晚了很久，刚好赶上落日。",
        "下个星期六我又留白了。想听你到时候说，我们随便走走吧。")),
    "jp_senior": ("冲洗中的夏天", (
        "整理旧相机时，发现胶卷还剩五张。我想留一张，拍你说过的那条坡道。",
        "我总是站在镜头后面。毕业相册翻到最后，才发现自己没留下几张照片。",
        "我给相机装上了自拍线，试拍时太紧张，只拍到半边肩膀。",
        "坡道上风很大。快门响的时候你笑了，我忘了摆好表情。",
        "照片洗出来了，两个人都笑得有点傻。我把它贴在相册最后一页，也留了一张给你。")),
    "kr_college": ("天台放映社", (
        "社团教室里翻出一台旧放映机。听你说想在天台看电影，我突然想试着修好它。",
        "上次办活动只有三个人来。我嘴上说没关系，后来一直没敢发新的邀请。",
        "机器终于亮了，第一帧倒着投在墙上。我拍了张照，想先让你笑一下。",
        "我们把白床单夹在晾衣绳上。风一吹，整片夜空都在银幕上晃。",
        "天台的放映结束了。我收起最后两把椅子，发现自己已经在期待下一场。你来选片吧。")),
}
ALIASES = {"ivy_senior": "kr_college", "urban_elite": "us_executive", "british_gentleman": "jp_senior"}
TRAITS = ("体贴", "主动", "坦率")
# The first choice sets the situation. The second determines how he responds to it.
DATE_TRAITS = {"tokyo": ((0, 1), (0, 2)), "paris": ((1, 0), (1, 2)), "coast": ((1, 2), (0, 2))}
LINES = (
    ("Take your time. I want to hear the whole story.", "慢慢说，我想听你把故事讲完。", "这次我留了些空闲，想按你的步调走。"),
    ("I found a little place I'd love to show you.", "我发现了一个很想带你去的地方。", "这回路线我来挑，你只管带上好奇心。"),
    ("I practiced this twice. I still get nervous around you.", "我练了两遍，见到你还是会紧张。", "其实，我从昨天就开始期待见你了。"),
)
DAYS = (
    ("他把两张电影票推到你面前，又悄悄收回去一张。", (
        ("先问问我的时间吧", "他拿出日历，给你留了两个可以慢慢选的晚上。"),
        ("这次你来安排", "他立刻摊开手心，原来回家的车次也选好了。"),
        ("你刚才想说什么？", "他轻声说，买第二张票的时候，想的就是你。"))),
    ("雨越下越大，他撑着伞站在路口。", (
        ("和我慢慢走吧", "他把步子放慢，伞也往你这边移了移。"),
        ("带我找个地方躲雨", "他领你钻进一家旧书店，门口的风铃响了好久。"),
        ("说说你为什么喜欢雨天", "他说，伞下的距离刚刚好，连小声说话你也听得见。"))),
    ("他练习了很久的拿手菜，今天却有点咸。", (
        ("一起尝尝再调味", "他记下你喜欢的口味，给调料罐贴了张小纸条。"),
        ("交给你补救啦", "他把浓汤改成了烩饭，还认认真真起了菜名。"),
        ("紧张了也可以告诉我", "他笑了，说刚刚见你进门，竟忘了已经放过盐。"))),
    ("你们正要分别，车站广播说列车晚点了。", (
        ("陪我坐一会儿吧", "他把背包垫在冰凉的长椅上，听你讲起今天的事。"),
        ("多出来的时间交给你", "他带你去站台尽头，看整座城市的灯亮起来。"),
        ("舍不得说再见吗？", "他点点头，说这大概是他第一次庆幸列车晚点。"))),
    ("他挑了很久的明信片，背面还空着。", (
        ("画一件我喜欢的东西", "他画了一杯热饮，连杯口冒出的热气都细细描了出来。"),
        ("写一个下次的计划", "他写下周末的花市，还在角落画了碰头的路口。"),
        ("写下第一句心里话", "他说第一句早就想好了，只是现在才敢落笔。"))),
    ("散步时，他在一间亮着灯的花店前停住了。", (
        ("猜猜我喜欢哪一束", "他认真听完你的理由，把那朵花的名字念了一遍。"),
        ("你来挑一枝吧", "他选了一枝还没开的花，约你一起等它开。"),
        ("你会想收到花吗？", "他愣了一下，说自己其实一直想收到一束向日葵。"))),
    ("夜里，他发来一张模糊的月亮。", (
        ("今天我想听你讲故事", "他翻出一本旧书，小声读起你喜欢的那一页。"),
        ("明天一起去拍吧", "他查好月升时间，给你圈了两个视野最好的地方。"),
        ("怎么突然想起我了？", "他说看到月亮时，第一个念头就是想和你分享。"))),
    ("你们在公园偶遇一只躲在长椅下的小猫。", (
        ("先蹲下来等等它", "他安静地陪你蹲着，等小猫自己走出来蹭他的鞋。"),
        ("帮它找找主人吧", "他去问了管理员，回来告诉你小猫的名字叫芝麻。"),
        ("原来你也怕被挠呀", "他承认自己有点怕，却又很想被这团小毛球喜欢。"))),
    ("厨房里只剩最后一颗草莓。", (
        ("我们一人一半", "他切了两半，把更甜的尖尖轻轻推到你那边。"),
        ("用它做点什么？", "他把草莓捣碎，做了两杯浅粉色的气泡水。"),
        ("猜猜谁更想吃", "他举起手说是自己，然后笑着问能不能分你一口。"))),
    ("他在旧货市场发现一只停了的怀表。", (
        ("看看背面刻了什么", "他把小字念给你听，又陪你猜了半天它从前的故事。"),
        ("我们去找修表师傅", "他带你拐进窄巷，出来时掌心里响起了滴答声。"),
        ("你想停在哪一分钟？", "他看了看表，又看了看你，说就在这一分钟。"))),
    ("晴朗的午后，他提议互相画一张肖像。", (
        ("记得画上我的笑纹", "他认真添了两笔，说这才像你笑起来的样子。"),
        ("你先来示范一下", "他用左手飞快地画，先把你逗笑了。"),
        ("你觉得哪里最难画？", "他指着画上的眼睛，说一对视就忘了下笔。"))),
    ("收拾房间时，他翻出小时候写的愿望清单。", (
        ("挑一条念给我听吧", "他坐到你身边，念到养一只小狗时特意停了停。"),
        ("今天就实现一条吧", "他翻出一张纸，折了架能飞过整个客厅的飞机。"),
        ("现在最想加上什么？", "他在最后一行写下，想成为一个能把心意说出口的人。"))),
    ("游乐园快闭园了，你们还有一张双人票。", (
        ("选个我们都不怕的", "他看你望着旋转木马，挑了两匹并排的小白马。"),
        ("领我去你最喜欢的地方", "他直奔摩天轮，刚好赶上城市亮灯。"),
        ("你刚才是不是在逞强？", "他说过山车确实有些吓人，下来时腿都软了。"))),
    ("他试着用英文录一段晚安，却按了好几次删除。", (
        ("别急，我等你", "他放慢了语速，末尾还留了一声很轻的笑。"),
        ("来，给你三秒倒数", "倒数还没结束，他已经把第一条语音发了过来。"),
        ("最想说的是哪一句？", "他说，今天见到你，是他最喜欢的部分。"))),
    ("一阵风吹乱了桌上的拼图。", (
        ("慢慢来，我找边角", "他把你找出的碎片排好，留了最中间的一块给你。"),
        ("这次换你来指挥", "他用杯垫分出三个区域，很快拼出了一片星空。"),
        ("拼错了会着急吗？", "他说会，不过两个人一起推倒重来，好像也挺有趣。"))),
    ("街角面包店飘来刚出炉的香气。", (
        ("想想我们上次爱吃的", "他想起你说过喜欢脆边，挑了烤得最金黄的一只。"),
        ("今天换个新口味", "他选了柠檬和迷迭香，出门就掰了一块给你。"),
        ("小时候最馋什么？", "他说是最便宜的奶油卷，小时候总舍不得一口吃完。"))),
    ("你们走进一间能把信寄往未来的小店。", (
        ("留一句给辛苦的自己", "他认真写下，记得吃饭，累了也可以停下来。"),
        ("你来决定寄出的日子", "他选了下一次春分，说那天白昼和黑夜一样长。"),
        ("未来的你会想知道什么？", "他在纸上写，后来我有没有学会更勇敢地喜欢一个人。"))),
    ("他新学了一种打围巾的方法。", (
        ("别系太紧哦", "他特意留出两指宽的空隙，又问你冷不冷。"),
        ("来试试你的手艺", "他绕了两圈，最后打出一个像兔耳朵的结。"),
        ("偷偷练了多久？", "他笑着承认，昨晚抱枕已经替你试过七次。"))),
    ("桌上放着两杯看起来一模一样的咖啡。", (
        ("还记得我的那杯吗？", "他把杯套转过来，你那杯画着一颗小星星。"),
        ("来玩一次盲猜", "他自告奋勇当裁判，还给获胜者准备了一块饼干。"),
        ("其实你不喜欢苦的吧", "他终于点头，把藏在手心的两包糖都倒了进去。"))),
    ("他在唱片店找到了一张没有封面的旧唱片。", (
        ("一人戴一边耳机吧", "他先调低音量，等你点头才按下播放键。"),
        ("给它设计一张封面", "他借来彩笔，在纸袋上画了两只挨在一起的耳机。"),
        ("它让你想起了谁？", "他说想起小时候，妈妈常在做饭时哼这样的曲调。"))),
    ("散场后，你们错过了直达的公交车。", (
        ("找个暖和的地方等", "他替你挡住风，把热饮捧到你手里。"),
        ("我们换条路线吧", "他找到一班绕过河岸的车，带你坐到视野最好的后排。"),
        ("你是不是也有点累？", "他说今天确实走了好多路，想借你的肩膀靠一会儿。"))),
    ("他收到一份意外的表扬，打字又删掉。", (
        ("想庆祝一下吗？", "他问你愿不愿一起吃块小蛋糕，口味由你来挑。"),
        ("下次想挑战什么？", "他打开备忘录，给一个搁置很久的计划填上了日期。"),
        ("开心就大声说出来吧", "他终于发来一长串感叹号，说这句话憋了一下午。"))),
    ("你们在江边发现一只断了线的风筝。", (
        ("先看看能不能还回去", "他沿着草地走了一圈，找到一位正踮脚张望的小朋友。"),
        ("一起把它修好吧", "他找来棉线和胶带，让那条小鱼重新飞上了天。"),
        ("小时候也追过风筝吗？", "他说有一次追得太远，最后是爸爸背他回的家。"))),
    ("他突然问，你心里的家是什么颜色。", (
        ("先听听我的答案", "他把你说的颜色存进手机，取名叫回家。"),
        ("找一盏那样的灯吧", "他领你逛了半条街，终于找到一盏暖橘色的小夜灯。"),
        ("那你的答案呢？", "他说是厨房灯亮着的时候，从窗外看见的那种黄。"))),
    ("你们一起做的陶杯出窑了，杯沿有一点歪。", (
        ("摸摸看握着舒服吗", "他把杯子转了半圈，发现凹陷正好能放下拇指。"),
        ("给它起个名字吧", "他给杯底画了个小月亮，郑重宣布它叫半满。"),
        ("你有一点失望吗？", "他说原本想做到完美，现在却觉得这只最容易认出来。"))),
    ("他正在练习把一个漫长的故事讲短。", (
        ("慢慢讲，我有时间", "他先问你想从哪段听起，才翻开写得密密的本子。"),
        ("用三个词试试看", "他抬起三根手指，说，相遇、绕路、同行。"),
        ("哪句话最难删？", "他说是开头那句，谢谢你愿意停下来听。"))),
    ("今天的日落只剩下最后一小截。", (
        ("找个安静的角落看吧", "他陪你坐在台阶上，等最后一点橙色淡下去。"),
        ("赶得上前面那座桥吗？", "他向你伸出手，带你赶上桥面最后一束光。"),
        ("没拍到会觉得遗憾吗？", "他说有一点，但总算能腾出眼睛好好看一回。"))),
    ("他在车票收纳盒里给你留了一个空格。", (
        ("一起整理之前的票吧", "他按日期摊开票根，等你讲完每一段回忆再收好。"),
        ("下一张票去哪儿？", "他拿出早就折好的一张地图，指向一个湖边小镇。"),
        ("为什么要留着这个空格？", "他说，给未来留点位置，会觉得明天值得期待。"))),
    ("桌上的小盆栽冒出了第一片新叶。", (
        ("今天让它晒一会儿太阳", "他把花盆挪到窗边，又用窗纱挡住刺眼的午后阳光。"),
        ("做一张生长记录卡吧", "他画下叶子的轮廓，给下一片叶子留了空位。"),
        ("你每天都在看它吗？", "他拿出手机，里面有好多张几乎一模一样的照片。"))),
    ("他递来一本写满小事的手账，最后一页还空着。", (
        ("一起挑一件最想记住的事", "他翻到开头，轻轻圈出了那两张电影票。"),
        ("一起定个新的小目标", "他另起一页，写下下次要一起看一场日出。"),
        ("说说这段时间的变化吧", "他认真想了一会儿，说自己终于不再总把第二张票藏起来。"))),
)


def current(state, persona):
    return state.get("heroes", {}).get(persona.avatar_code, {})


def profile(state, persona):
    return state.setdefault("heroes", {}).setdefault(persona.avatar_code, {})


def dominant(record):
    scores = record.get("scores", [0, 0, 0])
    if not sum(scores):
        return None
    last = record["latest"]
    return last if scores[last] == max(scores) else scores.index(max(scores))


def line(record):
    trait = dominant(record)
    return LINES[trait] if trait is not None else None


def award(record, trait):
    record.setdefault("scores", [0, 0, 0])[trait] += 1
    record["latest"] = trait


def validate_accompaniment(body, day):
    choice = body.get("option")
    if body.get("day") != day or type(choice) is not int or choice not in range(3):
        raise ValueError("请重新打开今天的故事")
    return choice


def accompany(record, body, day):
    choice = validate_accompaniment(body, day)
    if record.get("day") == day:
        if record["option"] == choice:
            return
        raise ValueError("今天的选择已保存，请重新打开旅程")
    record.update(day=day, option=choice, days=record.get("days", 0) + 1)
    history = record.setdefault("history", [])
    if day not in history:
        history.append(day)
        history.sort()
        if len(history) > 60:
            del history[:-60]
    award(record, choice)


def streak_info(record, day):
    from datetime import date, timedelta

    done_today = record.get("day") == day
    history = sorted({d for d in record.get("history", []) if isinstance(d, str)})
    if not history and record.get("day"):
        history = [record["day"]]
    frozen = sorted({d for d in record.get("frozenDays", []) if isinstance(d, str)})
    active_days = sorted(set(history) | set(frozen))
    active_set = set(active_days)
    try:
        anchor = date.fromisoformat(day)
    except ValueError:
        return {"current": 0, "best": 0, "doneToday": done_today, "frozenDaysCount": len(frozen)}

    current_streak = 0
    cursor = anchor if anchor.isoformat() in active_set else anchor - timedelta(days=1)
    while cursor.isoformat() in active_set:
        current_streak += 1
        cursor -= timedelta(days=1)

    best = 0
    run = 0
    prev = None
    for item in active_days:
        try:
            parsed = date.fromisoformat(item)
        except ValueError:
            continue
        if prev is not None and (parsed - prev).days == 1:
            run += 1
        else:
            run = 1
        prev = parsed
        if run > best:
            best = run
    if not best and record.get("days", 0) > 0:
        best = max(current_streak, 1)
    return {
        "current": current_streak,
        "best": best,
        "doneToday": done_today,
        "frozenDaysCount": len(frozen),
    }


def apply_streak_freeze_if_needed(record, day, consume_fn):
    from datetime import date, timedelta

    if record.get("day") == day:
        return False
    history = {d for d in record.get("history", []) if isinstance(d, str)}
    if not history and record.get("day"):
        history.add(record["day"])
    frozen = {d for d in record.get("frozenDays", []) if isinstance(d, str)}
    active = history | frozen
    try:
        anchor = date.fromisoformat(day)
    except ValueError:
        return False
    yesterday = (anchor - timedelta(days=1)).isoformat()
    two_days_ago = (anchor - timedelta(days=2)).isoformat()
    if yesterday not in active and two_days_ago in active and consume_fn():
        updated = sorted(frozen | {yesterday})[-30:]
        record["frozenDays"] = updated
        return True
    return False


def unlock(record):
    points = sum(record.get("scores", []))
    chapters = record.setdefault("chapters", {})
    for threshold in MILESTONES:
        if points >= threshold and str(threshold) not in chapters:
            chapters[str(threshold)] = now_iso()


def arc(persona):
    key = persona.avatar_code
    return ARCS.get(ALIASES.get(key, key), ARCS["jp_senior"])


def moments(record, persona):
    name, diary = arc(persona)
    for i, threshold in enumerate(MILESTONES):
        at = record.get("chapters", {}).get(str(threshold))
        if at:
            yield dict(id=f"hero-{persona.avatar_code}-{threshold}", at=at, kind="hero",
                       text=f"{persona.avatar_name} · {name} · {CHAPTERS[i]}\n{diary[i]}")


def view(record, persona, day):
    title, story = arc(persona)
    days = record.get("days", 0)
    done = record.get("day") == day
    situation, options = DAYS[(days - int(done)) % len(DAYS)]
    scores = record.get("scores", [0, 0, 0])
    voice = line(record)
    chapters = [dict(name=CHAPTERS[i], need=n, text=story[i] if str(n) in record.get("chapters", {}) else None)
                for i, n in enumerate(MILESTONES)]
    return dict(code=persona.avatar_code, name=persona.avatar_name, title=title, days=days,
                traits=[dict(name=t, score=scores[i]) for i, t in enumerate(TRAITS)],
                tendency=TRAITS[dominant(record)] if voice else None, voice=voice[:2] if voice else None,
                situation=situation, options=[o[0] for o in options], chapters=chapters,
                reply=options[record["option"]][1] if done else None,
                streak=streak_info(record, day))
