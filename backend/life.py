"""Calendar-driven workdays and a separate, resumable 30-letter story per companion."""
from datetime import date, timedelta

import career
import hero
from letters import AFTER_WORK, STORIES
from models import now_iso

# Weekday rotation, two specialization tasks, candid notes, three secrets and two endings.
ROUTINES = {
    "gentle_researcher": (
        ("整理星表", "核对观测日志", "检修赤道仪", "给学生答疑", "比对光谱", "天文馆值班", "去山顶散步"),
        ("给长曝光照片除噪", "准备星座小课堂"),
        ("刚在穹顶下泡了咖啡，泡沫像一团小星云。", "午饭的橘子又被我拿来演示月食了。", "今天的云薄得像描图纸，没忍住拍了一张。", "圆顶慢慢打开的时候，连风都变凉了。"),
        ("红光下的签名｜他翻开值班簿。你的名字旁边有一枚小小的土星印章，他说这是共同观测员的标记。",
         "外星来信｜你读完最后一句，他才把耳机递来。里面是他用三种语言录了又删的晚安。",
         "双人星座｜他把你们第一次赴约走过的路连成星座，最后一颗落在两个人停下来的地方。"),
        ("两把折叠椅｜下一次观测夜，穹顶下并排放着两把椅子。他把热茶放在中间，陪你安静地等星星变亮。",
         "星图的下一页｜你们把半张曲线印在星图背后，留出新的空白。这次换你来挑下一片天空。")),
    "artistic_musician": (
        ("练习指法", "整理录音", "乐队合排", "校对节目单", "舞台走位", "小剧场演出", "逛旧唱片店"),
        ("在琴房写新段落", "在台上排练独奏"),
        ("早班车的报站声，今天听起来竟然很轻快。", "午休时琴凳被一只猫占领了。", "排练室窗外的雨声正好落在空拍上。", "关灯前，舞台上只剩一小圈金色的光。"),
        ("琴盖上的纸星｜每次排练结束，他都会折一颗星。第一颗里面写着你那天给他的建议。",
         "另一种晚安｜他把你们练习过的语言标在节目单背后，说想亲自给每一排观众道晚安。",
         "两张存根｜上次约会的票根被他做成了书签，刚好停在一页写着「慢一点」的谱子上。"),
        ("窗边的双耳机｜没有观众的下午，他把左耳机交给你。听到最后一段时，你们同时笑了。",
         "巡回收音计划｜他把录音机装进背包。下一站的声音，由你们一起去找。")),
    "sunny_athlete": (
        ("河岸慢跑", "核心训练", "测接力分段", "陪新人热身", "整理队服", "跑团合练", "骑车去早市"),
        ("做短距离加速训练", "给队友设计训练路线"),
        ("跑完第一圈，面包店刚开门。今天赢在赶上了第一炉。", "队友拿我的水壶当接力棒，差点洒了我一身。", "跑道边那棵树，今天又往里多遮了一小块太阳。", "收队后绕到河边，路灯一盏接一盏亮给我看。"),
        ("特别号码布｜他从包底拿出一张没有编号的号码布。上面绣的是「一起出发」。",
         "赛前暗号｜他把第一句外语加油练到一口气能说完，正式上场前却只对你说了一遍。",
         "绕远的一公里｜他偷偷改了训练路线，绕去你们第一次约会时说过想再走一次的地方。"),
        ("并肩走完｜下一圈你们没有起跑。光是边走边聊天，就走到了夕阳落下。",
         "下一张地图｜他递给你一支橘色笔。这一次，轮到你在地图上画第一只乌龟。")),
    "us_executive": (
        ("街区巡访", "审阅预算", "跟设计师碰面", "拜访老店主", "复盘项目", "参加社区市集", "在书店选书"),
        ("推演空间布局", "和街坊商量共建方案"),
        ("今天绕开了写字楼的电梯，楼梯间的窗外开满了花。", "开会提前结束，终于吃上了街角那碗热面。", "把会议挪到了树下。今天的记录纸上有一片叶子。", "最后一封邮件发完了，终于可以慢慢走回家。"),
        ("计划外的空白｜他给你看排得密密的日历，周五傍晚有一格特意留白，写着「等她选」。",
         "双语书签｜他请你当第一位校对，翻到书签背面，发现他把自己的紧张也翻译了进去。",
         "小小的提案｜那次约会的餐巾纸被他夹进文件夹，背面是一张两个人的周末计划。"),
        ("窗边交班｜你们在窗边各读一本书。久违地，他把手机留在了抽屉里。",
         "另一盏灯｜他把另一张街区地图铺开。你圈出的地方，成了下一间小屋的候选地址。")),
    "jp_senior": (
        ("清洁镜头", "走访老街", "在暗房冲印", "和策展人选片", "整理底片", "街头采风", "坐慢车看海"),
        ("试拍逆光人像", "采访照片里的街坊"),
        ("窗帘缝里漏进来一条细细的光，刚好照在快门上。", "午餐店的玻璃映出两条街，我点完单才发现。", "刚洗出来的照片还在滴水，颜色比想象中暖。", "路灯亮了，今天最后一格胶片想先留着。"),
        ("第零张底片｜他把试机时那张失焦的照片留了下来。画面模糊，镜头里却有你举起的手。",
         "手写字幕｜他给一张无声街景配了两行外语字幕，读完才发现是写给你的邀请。",
         "玻璃倒影｜约会那天的照片放大后，橱窗里有个举着相机却一直在看你的人。"),
        ("同框｜快门响的时候谁也没看镜头。你们看着对方笑的那张，被他放在了第一页。",
         "空白相册｜他递给你一卷新胶片。下一次远行，你拍去程，他拍归途。")),
    "kr_college": (
        ("上电影史课", "电影社开会", "去操场取景", "在机房剪片", "排练映后交流", "参加校园放映", "淘二手影碟"),
        ("架机位试光", "给演员讲戏"),
        ("早课差点迟到，但在转角遇到了一场很好看的落叶。", "食堂阿姨今天多给了一颗蛋，我怀疑她认出了摄像机。", "剪辑室只剩我和一台很努力散热的电脑。", "教学楼熄灯了，操场还有人在练舞。"),
        ("花絮里的你｜他把一段场外笑声从废片里剪了出来。原来你也是这部电影的演员。",
         "片尾字幕｜他邀请你一起校对外语字幕。特别鸣谢那一栏，他只写了你一个人。",
         "隐藏彩蛋｜约会归途拍的十秒夜景出现在片尾。画面里，两道影子悄悄靠在了一起。"),
        ("七排的约定｜放映结束后你们坐到最后，聊起那些没拍进电影的平常日子。",
         "第二部开机｜你接过场记板，在场次那一栏写下了「下一场夏天，第一镜」。")),
}

# Each row pairs two distinct responses with follow-ups, plus an optional English listening line.
DIALOGUE = (
    ("慢慢讲，我在听", "那我从最初那一分钟讲起。这件事，我第一个想告诉你。", "带我一起去吧", "好。下次出门前，我会多准备一份东西给你。", "I wanted you to know first."),
    ("把这个细节收起来", "我给它单独留了一页，连今天的天气也记下来了。", "再靠近一点看看", "听你的。我凑近时，还发现了之前错过的小细节。", "Let's take a closer look."),
    ("我会一直听你讲", "原来把想法说给一个人听，就没那么怕了。", "先试一次再说", "已经把第一步写下来了。轮到我兑现啦。", "Let's give it a try."),
    ("想听听从前的事", "我打算把这段往事问清楚，回来讲给你。", "顺着线索找下去", "这就去打听，等我带新消息回来。", "I wonder what happened here."),
    ("紧张的话，深呼吸", "刚试了一次。你不在旁边也能带着我数拍子。", "先来一次小彩排", "试过一次，手就不那么僵了。", "Take a deep breath."),
    ("今天也辛苦了", "我把东西收好了。今晚早点睡，明天再想办法。", "明天换个方法试试", "我已经想到一个办法了，睡醒就去试。", "Tomorrow is another day."),
    ("替你开心", "读到你这四个字，今天才真的有了实感。", "快把这一刻记下来", "我给今天画了一颗很大的星。", "We made some progress."),
    ("说说你看到的变化", "以前只顾着往前走，跟你说时才看清那些不同。", "换个角度再看一次", "这回我站得远了一点，整个画面都变了。", "Things look different now."),
    ("替我留一份吧", "那一份早就留好了，只等你来。", "下次我们一起看", "我在日历上画了一个圈，等你来填日期。", "I saved this for you."),
    ("我也常常想起你", "这句我看了三遍。刚才差点坐过站。", "下回就大方告诉他们", "那我先跟你练一遍，免得到时又脸红。", "I was thinking of you."),
    ("先别急着给自己打分", "我把最坏的猜想划掉了，心里松了一点。", "把难题拆小一点", "纸上只剩今天能做的第一件事。", "One step at a time."),
    ("我陪你等结果", "等的时候，一起聊聊别的也好。", "再做一次对照", "多试一遍我就放心了，你比我还细心。", "Let's check it again."),
    ("值得好好庆祝", "那就去买两杯热饮。你的那杯按你喜欢的来。", "现在就把发现写下来", "我写下了时间，还在旁边加了你的名字。", "This calls for a celebration."),
    ("听听对方的故事吧", "我把问题收起来，先安静地听了好久。", "问问还有什么线索", "这回我带上了笔记本，一句也不想漏掉。", "I'd love to hear your story."),
    ("这一刻别急着过去", "好，我们在故事中间多坐一会儿。", "把故事接着写下去", "我翻开了下一页，第一行留给你。", "There's more to the story."),
    ("好好收着这份心意", "我找了一个不容易弄丢的地方，紧挨着你的信。", "让它派上新用场", "原来旧东西也能成为下一步的起点。", "This means a lot to me."),
    ("我想看看你现在的表情", "大概是嘴角怎么都压不下去的样子。", "把今天留给未来的自己", "我给以后的自己写了一张便签，提醒他别忘了今天。", "I wish you could see this."),
    ("沮丧也没关系", "谢谢你没急着让我振作。我想先把这口气叹完。", "找个人搭把手吧", "我刚发出一条求助消息。原来开口也没那么难。", "It's okay to ask for help."),
    ("记得好好道谢", "我想亲手写张小卡片，字丑也没关系吧。", "我们也一起帮忙", "我列了两件小事，你先挑喜欢的那件。", "How can we help?"),
    ("想听你多说几句", "我本来只想写一句，结果不小心写满了一页。", "下次换我讲给你听", "好，那下一封信我留一半空白给你。", "Now it's your turn."),
    ("今天换我为你鼓掌", "隔着屏幕好像都听见了，我郑重鞠个躬。", "把成果留作纪念", "已经收好了，等我们一起把这段日子翻出来看。", "I'm proud of you."),
    ("回头看看走了多远", "从第一封看到这里，原来我们已经走了这么久。", "猜猜下一步是什么", "我有个小计划，暂时先卖个关子。", "Look how far we've come."),
    ("你可以先想一晚", "嗯，我想带着自己的答案去见他们。", "勇敢答应吧", "那我这就回消息，手还在抖，心里倒是很稳。", "I'll think it over."),
    ("允许自己出点小错", "那我把今天的小失误也留下，说不定以后会笑。", "我们再试一版", "第二版已经有点像我心里想的样子了。", "Let's try one more time."),
    ("我喜欢现在这样", "听你这么说，我终于舍得停笔了。", "准备好给大家看了吗", "再检查最后一次。这回我想站到前面去。", "I like it this way."),
    ("我会在你身边", "到时候人再多，我也会先找你。", "把最想说的说出来", "那我就不绕弯子了。我很高兴你在。", "I'm glad you're here."),
    ("听见了吗，有人在回应你", "嗯，原来认真做的小事，真的有人放在心上。", "去和他们打个招呼", "我先开了口，接下来的话就自然多了。", "Someone noticed."),
    ("这一刻属于你", "如果可以，我想把这一刻分一半给你。", "来张合照吧", "倒数三秒，我一定不眨眼。", "Let's remember this moment."),
    ("慢慢说再见吧", "我最后又回头看了一眼。舍不得也说明真的喜欢过。", "给下一次留个记号", "我画了两道小小的线，只有我们知道意思。", "Until next time."),
    ("再陪我坐一会儿", "信写到这里，先不落款。我们还有一整个傍晚。", "一起去下一站吧", "我把最后一页翻过去，背面刚好是一张新的地图。", "What shall we do next?"),
)

HINTS = ("回信满 3 天，完成一章事业", "回信满 7 天，完成任意一段外语旅程", "回信满 14 天，和他完成一次约会")
TOTAL = len(DIALOGUE)


def route(persona):
    return hero.ALIASES.get(persona.avatar_code, persona.avatar_code)


def schedule(record, persona, day):
    tasks, special, *_ = ROUTINES[route(persona)]
    d = date.fromisoformat(day)
    work = record.get("career", [])
    focus = special[work[-1]["option"]] if work else tasks[(d.weekday() + 2) % 7]
    if len(work) == len(career.GATES):
        role = career.view(record, persona)["role"]
        focus = special[career.route(persona)[2].index(role)]
    lunch = ("去常去的小店吃午饭", "在河边散步", "和朋友喝咖啡")[d.toordinal() % 3]
    evening = ("去街角买热饮", "收拾工作台", "整理今天的见闻", "去夜市吃面")[d.toordinal() % 4]
    return [dict(hour=h, task=t) for h, t in (
        (7, tasks[d.weekday()]), (12, lunch), (14, focus), (18, evening))]


def activity(record, persona, day, hour):
    if not 7 <= hour < 22:
        return "休息中"
    return next(s["task"] for s in reversed(schedule(record, persona, day)) if hour >= s["hour"])


def share(record, persona, day, hour):
    """A private in-app note. No chat transcript or free text enters a push notification."""
    if not 7 <= hour < 22:
        return None
    history = record.get("letters", [])
    if history and history[-1]["day"] >= day:
        return None
    key = route(persona)
    title, lines = STORIES[key]
    i = len(history)
    note = ROUTINES[key][2][sum(hour >= h for h in (12, 14, 18))]
    work = record.get("career", [])
    yesterday = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
    if work and record.get("careerDay") == yesterday:
        note = AFTER_WORK[key][len(work)-1][work[-1]["option"]]
    elif history and history[-1]["day"] == yesterday:
        choice = DIALOGUE[i-1][2 * history[-1]["option"]]
        note = f"你昨天写的「{choice}」，我记住了。" + (lines[i] if i < TOTAL else note)
    elif date.fromisoformat(day).toordinal() % 2:
        note = f"今天的安排里有一项是「{activity(record, persona, day, hour)}」。" + note
    return dict(title=title, text=note, number=i+1 if i < TOTAL else None)


def reply(record, body, day):
    index, option = body.get("index"), body.get("option")
    if (body.get("day") != day or type(index) is not int or not 0 <= index < TOTAL or
            type(option) is not int or option not in (0, 1)):
        raise ValueError("信件已更新，请重新打开今天的来信")
    history = record.setdefault("letters", [])
    if history and history[-1]["day"] == day and index == len(history)-1 and history[-1]["option"] == option:
        return
    if index != len(history) or (history and history[-1]["day"] >= day):
        raise ValueError("每天只能按顺序回一封信，已保存的回信不能改写")
    history.append(dict(day=day, option=option, at=now_iso()))


def unlock(state, record):
    n = len(record.get("letters", []))
    if n < 3:
        return
    conditions = (bool(record.get("career")),
                  n >= 7 and any(v.get("at") for v in state.get("journeys", {}).values()),
                  n >= 14 and any(v.get("at") for v in record.get("dates", {}).values()))
    for i, met in enumerate(conditions):
        if met and str(i) not in record.get("secrets", {}):
            record.setdefault("secrets", {})[str(i)] = now_iso()


def ending(history, key):
    if len(history) < TOTAL:
        return None
    votes = sum(h["option"] for h in history)
    choice = history[-1]["option"] if votes * 2 == TOTAL else int(votes * 2 > TOTAL)
    return ROUTINES[key][4][choice]


def view(record, persona, day):
    key = route(persona)
    title, lines = STORIES[key]
    history = record.get("letters", [])
    n = len(history)
    available = n < TOTAL and (not history or history[-1]["day"] < day)
    # Keep future content off the wire. Past decisions are immutable and can be replayed.
    pages = []
    for i in range(n + int(available)):
        a, ar, b, br, english = DIALOGUE[i]
        page = dict(number=i+1, text=lines[i], english=english)
        if i < n:
            step = history[i]
            page.update(day=step["day"], choice=(a, b)[step["option"]], answer=(ar, br)[step["option"]])
        else:
            page.update(options=[a, b])
        pages.append(page)
    secrets = []
    for i, hint in enumerate(HINTS):
        at = record.get("secrets", {}).get(str(i))
        secrets.append(dict(hint=hint, event=ROUTINES[key][3][i] if at else None, at=at))
    return dict(title=title, completed=n, total=TOTAL, pages=pages, schedule=schedule(record, persona, day),
                secrets=secrets, ending=ending(history, key))


def moments(record, persona):
    key = route(persona)
    for index, at in record.get("secrets", {}).items():
        yield dict(id=f"secret-{persona.avatar_code}-{index}", kind="secret", at=at,
                   text=persona.avatar_name + " · " + ROUTINES[key][3][int(index)])
    history = record.get("letters", [])
    final = ending(history, key)
    if final:
        yield dict(id="letters-" + persona.avatar_code, kind="serial", at=history[-1]["at"],
                   text=STORIES[key][0] + " · " + final)
