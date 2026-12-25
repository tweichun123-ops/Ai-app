"""Original career episodes. Each choice trains a different skill and records its own ending."""
import hero
from models import now_iso

GATES = (0, 3, 7, 14)
# Project, two skills, corresponding specializations, four dilemmas in narrative order.
# Each branch is (choice, result, English line).
ROUTES = {
    "gentle_researcher": ("天文台的第一束光", ("观测", "科普"), ("深空观测员", "天文讲师"), (
        ("屋顶试镜", "第一次开放观测夜只剩一小时准备。他摊开星图，问你从哪里开始。",
         ("陪他校准寻星镜", "他调了三次焦，把土星环最清晰的那一刻留给你。", "Look closely. Can you see the rings?"),
         ("帮他彩排开场白", "他收起满页公式，拿你的耳环比画起土星环。", "Imagine a ring around a tiny planet.")),
        ("云层之上", "云遮住了月亮，排队的人越来越多。",
         ("一起找云缝", "他记下流云的方向，赶在下一片云前拍到了月海。", "We caught the moon between the clouds."),
         ("给孩子们讲月相", "他借你的手电筒照一颗橘子，让大家轮流创造满月。", "Let's make a full moon together.")),
        ("不速之客", "长曝光照片里多出一道细线。他有了两个猜想。",
         ("对照卫星轨迹", "两张照片叠起来，线条严丝合缝。他在记录里写上你的名字。", "You helped me find the missing clue."),
         ("做成猜谜展板", "他把答案藏在翻页背面，第一个翻开的人是你。", "Can you guess what crossed the sky?")),
        ("星光首映", "天文台邀请他主持一整晚。你们商量最后一项活动。",
         ("一起拍摄星轨", "光点在底片上绕成同心圆，他悄悄把你们的剪影留在圆心下方。", "We stood still while the sky turned."),
         ("带大家辨认星座", "他第一次离开讲稿，抬头指向你最早认出的那颗星。", "That's the first star we found together.")),
    )),
    "artistic_musician": ("灯亮之前", ("作曲", "演奏"), ("独立作曲人", "现场钢琴家"), (
        ("空白谱页", "他接到小剧场的邀请，琴凳上放着两本谱子。",
         ("试写一段序曲", "他把你推门时风铃的节奏记在了第一行。", "That little sound gave me an idea."),
         ("陪他练习开场", "他闭眼弹到最后一个音，终于松开了紧绷的肩膀。", "I can play it without looking now.")),
        ("停电的午后", "排练厅忽然停电，电子琴也没了声音。",
         ("用铅笔敲出节拍", "他听着你敲桌面的拍子，补上了迟迟没写完的过门。", "Keep that beat for me."),
         ("去大厅借一架琴", "路人停下脚步，他索性把大厅当成彩排的舞台。", "We have an audience already.")),
        ("最后四小节", "乐队觉得尾声有点急，他回过头看你。",
         ("给乐手留段独奏", "他改了最后一页，终于听见每件乐器的呼吸。", "Every instrument gets a moment."),
         ("和鼓手重新合拍", "他跟着鼓槌的起落抬手，这一次全场同时安静。", "Let's finish on the same beat.")),
        ("返场灯光", "掌声还没停，舞台监督指了指手表，还有三分钟。",
         ("弹刚写完的小品", "他报出曲名《门口的风铃》，你听见了那个熟悉的开头。", "This piece began when you walked in."),
         ("邀请观众一起打拍", "数百双手接住他的节奏。他隔着灯光冲你眨了眨眼。", "Clap with me one last time.")),
    )),
    "sunny_athlete": ("城市接力计划", ("竞速", "带队"), ("接力主将", "跑团教练"), (
        ("清晨集合", "社区接力赛开放报名。他想带新成立的跑团试一试。",
         ("陪他测一次分段", "他对着秒表画出配速曲线，冲线后第一个找你对表。", "How fast was my last lap?"),
         ("一起认识新队友", "他记下每个人的名字，递给你一枚手写的队徽。", "There's a place for everyone here.")),
        ("交棒区", "第一次合练，接力棒滚到了你的脚边。",
         ("研究起跑时机", "他把起跑线往后挪了一步，终于流畅地接住了棒。", "One step made all the difference."),
         ("商量共同口令", "你们试出最响亮的两个字。连旁边的小朋友也一起喊了。", "Call my name when you're ready.")),
        ("绕道而行", "周末的训练场临时关闭，队员们在门外等他。",
         ("去河岸测新路线", "他在地图上标出了每段距离，还圈出一处看日落的弯道。", "I saved the best view for last."),
         ("组织双人练习", "他让队友两两配对，跑得最慢的新人也完成了全程。", "Let's cross the line together.")),
        ("最后一棒", "比赛那天，他举着两张号码布来问你的意见。",
         ("挑战个人纪录", "他在最后一段追上了自己的最好成绩，把号码布送给了你。", "I beat my own time today."),
         ("陪新人一起冲线", "他和新人并肩踏过终点，合照里所有人都举起了队旗。", "Look how far our team has come.")),
    )),
    "us_executive": ("旧街新生", ("策划", "协商"), ("城市策划人", "项目合伙人"), (
        ("空置的街角", "公司给了他一栋旧楼和一周时间。他想把这里改成社区书店。",
         ("一起画空间草图", "他在临街的一侧画上长窗，把最亮的位置留给读者。", "Let's put the reading room here."),
         ("先去拜访老街坊", "他听完三代人的故事，决定把原来的门牌留下。", "I want to hear their stories first.")),
        ("预算缺口", "翻修报价比预期高出一截，他把两份方案推向你。",
         ("盘点可用旧物", "旧木门变成长桌，省下的钱刚好够装一排阅读灯。", "We can give this wood a second life."),
         ("邀请附近店主共建", "隔壁咖啡师愿意出借桌椅，条件是每周办一次读书会。", "We found a partner next door.")),
        ("最后的提案", "董事会只给了十分钟，投影幕缓缓落下。",
         ("用模型展示动线", "他挪开模型的屋顶，大家终于看懂了那条穿堂小路。", "Follow the path through the building."),
         ("带上居民的来信", "他读到一封小学生的信，会议室安静了好一会儿。", "This letter changed the conversation.")),
        ("开门营业", "剪彩前，门外已经排起了队。他想好好记住这一天。",
         ("设计一份寻书地图", "他把第一张地图折好放进你手中，起点正是那扇长窗。", "Your map starts by the window."),
         ("请街坊来揭牌", "旧门牌又挂了起来。他把备用钥匙交给了社区代表。", "This place belongs to the neighborhood.")),
    )),
    "jp_senior": ("街角摄影展", ("光影", "叙事"), ("光影摄影师", "纪实摄影师"), (
        ("第一卷胶片", "画廊征集城市照片，他的相机里还剩最后一格。",
         ("等夕阳照亮楼梯", "光刚好落在第三级台阶，他按下快门，又记下了时间。", "The light was worth waiting for."),
         ("为花店主人拍照", "得到同意后，他拍下了店主把花递给客人的瞬间。", "May I take your portrait?")),
        ("雨天外拍", "镜头上都是雨点，原定的街景拍不成了。",
         ("找水洼里的倒影", "他蹲在伞下，把整条街装进一小片积水里。", "The whole street fits in a puddle."),
         ("记录等雨停的人", "他从背后拍下一排彩伞，你的伞在画面最右边。", "Everyone is waiting for the rain to stop.")),
        ("暗房来信", "两张底片在红灯下慢慢显影，他只能放大一张。",
         ("选明暗交错的窗户", "他调了几次曝光，玻璃上的云和室内的灯都清晰可见。", "Now you can see both sides of the glass."),
         ("选旧站台的送别", "他放大挥手的一角，发现车窗里也有一只挥动的手。", "Someone waved back from the train.")),
        ("开展前夜", "最后一面白墙还空着，你们并排站在展厅中央。",
         ("挂上同一条街的四季", "四幅照片连成一扇长窗，他把观展的第一分钟留给了你。", "Four seasons went by on this street."),
         ("贴出照片背后的故事", "他把采访整理成小卡，第一位参观者读完了每一张。", "Every picture has a voice.")),
    )),
    "kr_college": ("我们的第一部短片", ("镜头", "导演"), ("摄影指导", "青年导演"), (
        ("天台试拍", "电影社拿到了短片节报名表，距离日落还有十分钟。",
         ("试一个逆光镜头", "风吹起白色床单，他拍到了金色的边。", "The light is perfect right now."),
         ("陪演员走一遍戏", "他说不用背台词，第一次试拍就留下了最自然的笑声。", "Just tell me what you're thinking.")),
        ("临时换景", "原定的教室被占用了，大家抱着道具站在走廊。",
         ("借玻璃拍一个长镜头", "他沿着走廊缓慢后退，玻璃里映出整个剧组。", "Let's try it in one take."),
         ("改写成走廊偶遇", "他把台词改成擦肩而过的一声招呼，演员一下就懂了。", "What if they meet in the hallway?")),
        ("剪辑室的夜", "两段素材接不上，你们对着时间轴想了很久。",
         ("补拍时钟的特写", "秒针转过十二点，画面自然过渡到了第二天。", "We need a close-up of the clock."),
         ("请主角补一段旁白", "一句轻声的独白，把两个季节连到了一起。", "His voice ties the scenes together.")),
        ("片尾字幕", "短片入围了。最后一次修改，他给你留了一个决定。",
         ("用天台夜景收尾", "银幕上亮起万家灯火，他在黑暗里轻轻碰了碰你的手。", "This is where we started filming."),
         ("把幕后花絮剪进去", "观众笑到了最后一秒，灯亮时他向全体社员鞠了一躬。", "We made this film together.")),
    )),
}


def route(persona):
    code = persona.avatar_code
    return ROUTES[hero.ALIASES.get(code, code)]


def points(record):
    return sum(record.get("scores", []))


def play(record, body):
    stage, option = body.get("stage"), body.get("option")
    steps = record.setdefault("career", [])
    if type(stage) is not int or stage not in range(len(GATES)) or type(option) is not int or option not in (0, 1):
        raise ValueError("请选择有效的职业事件")
    if stage < len(steps) and steps[stage]["option"] == option:
        return
    if stage != len(steps) or points(record) < GATES[stage]:
        raise ValueError("请先满足成长条件并按顺序完成职业事件")
    steps.append(dict(option=option, at=now_iso()))


def view(record, persona):
    project, skills, roles, episodes = route(persona)
    steps = record.get("career", [])
    n = len(steps)
    counts = [sum(s["option"] == i for s in steps) for i in range(2)]
    lead = counts.index(max(counts)) if counts[0] != counts[1] else (steps[-1]["option"] if n else 0)
    current = None
    if n < len(episodes) and points(record) >= GATES[n]:
        _, prompt, *choices = episodes[n]
        current = dict(prompt=prompt, options=[c[0] for c in choices])
    return dict(project=project, completed=n, role=roles[lead] if n == len(episodes) else None,
                skills=[dict(name=skill, score=counts[i], target=roles[i]) for i, skill in enumerate(skills)],
                steps=[dict(title=e[0], need=GATES[i]) for i, e in enumerate(episodes)], current=current)
