"""Short topical follow-ups for offline practice. Never interpolate user notes."""
import re

from vocabulary import FORMS, extract, normalize

# If local dialogue echoes the user's sentence but the sense selector worked,
# continue the topic with a question instead of repeating the generic opener.
FOLLOWUPS = {
    ("bank", "河岸"): ("What could you see across the water?", "你往水对岸望去，能看到什么？"),
    ("bank", "银行"): ("How did it go? Was there a long wait?", "顺利吗？排队等了很久吗？"),
    ("date", "约会"): ("What part of it stood out to you?", "哪一刻让你印象最深？"),
    ("date", "日期"): ("Is there a particular day you have in mind?", "你心里有个特定的日子吗？"),
    ("light", "重量轻的"): ("Does that make it easier to carry?", "这样是不是更好带了？"),
    ("light", "光线"): ("What did the colors look like?", "当时是什么样的色彩？"),
    ("甘い", "味道甜的"): ("どんな味が好き？", "你喜欢什么样的味道？"),
    ("高い", "价格高，贵"): ("どのくらいなら、ちょうどいいと思う？", "你觉得多少钱比较合适？"),
    ("밤", "夜晚"): ("그 시간엔 보통 뭘 해?", "那个时间你一般做什么？"),
    ("밤", "栗子"): ("어떻게 먹는 게 제일 좋아?", "你最喜欢怎么吃？"),
}


# Each line contains its target expression and stays within one topic.
TOPICS = {
    "en:serendipity": (r"\b(by chance|accidentally|unexpected|coincidence|stumbled upon|by accident)\b|偶遇|意外发现",
                       "That sounds like serendipity. What surprised you most?", "真像是一次美好的偶遇。最让你惊喜的是什么？"),
    "en:petrichor": (r"\b(rain|rained|raining|rainy|shower ended)\b|下雨|雨后",
                     "I love the smell of petrichor. Can you smell it where you are?", "我喜欢雨后泥土的清香。你那边闻得到吗？"),
    "en:constellation": (r"\b(stars|stargazing|night sky)\b|星空|星星",
                         "Which constellation would you look for first?", "你想先找哪个星座？"),
    "en:cozy": (r"\b(bookstore|bookshop|café|cafe|reading nook)\b|书店|咖啡馆",
                "What makes a place feel cozy to you?", "什么样的地方会让你觉得舒适又惬意？"),
    "en:coffee": (r"\b(breakfast|morning|café|cafe|brunch)\b|早餐|早上|咖啡馆",
                  "Do you like coffee in the morning, or do you prefer something else?", "你早上爱喝咖啡，还是更喜欢别的饮料？"),
    "en:iced latte": (r"\b(cafe|café|coffee|drink|hot outside)\b|咖啡|饮料",
                      "An iced latte sounds good to me. What would you order?", "我想来一杯冰拿铁。你想点什么？"),
    "en:weekend": (r"\b(saturday|sunday|friday|days off)\b|周五|周六|周日",
                   "What would your perfect weekend look like?", "你理想中的周末是什么样的？"),
    "en:hang out": (r"\b(friends|weekend plans|free time)\b|朋友|周末安排",
                    "Where do you like to hang out with friends?", "你喜欢去哪儿和朋友一起玩？"),
    "en:break the ice": (r"\b(first date|new classmates|meet new people|first meeting)\b|初次见面|新同学",
                         "I like to break the ice with a small joke. What works for you?", "我喜欢开个小玩笑打破沉默。你有什么好办法？"),
    "en:vibe": (r"\b(concert|party|festival|café|cafe)\b|演唱会|聚会",
                "What was the vibe like there?", "那里的气氛怎么样？"),
    "en:lit": (r"\b(amazing|awesome|incredible|best)\b.{0,16}\b(party|concert|show)\b",
               "Sounds like it was lit! What was the highlight?", "听起来现场很燃！最精彩的是哪一刻？"),
    "en:no cap": (r"\b(favorite song|favourite song|playlist|music recommendation)\b|歌单",
                  "No cap, I could talk about music all day. What should I listen to first?", "说真的，音乐这个话题我能聊一天。你推荐我先听哪一首？"),
    "ja:木漏れ日": (r"公園|森の中|並木道|散歩|散步|树林",
                  "木漏れ日の中を一緒に歩きたいな。どんな道が好き？", "好想和你一起走在树影斑驳的小路上。你喜欢什么样的路？"),
    "ja:推し": (r"ライブ|アイドル|コンサート|演唱会|偶像",
               "今、推しはいる？どんなところが好き？", "你现在有特别支持的人吗？喜欢对方哪些地方？"),
    "ja:カフェ": (r"コーヒー|ラテ|ケーキ|咖啡|蛋糕",
                "お気に入りのカフェはある？", "你有特别喜欢的咖啡馆吗？"),
    "ja:週末": (r"土曜日|日曜日|休みの日|周六|周日",
               "週末はどんなふうに過ごしたい？", "周末想怎么过？"),
    "ja:エモい": (r"昔の写真|懐かしい曲|老照片|老歌",
                "そういうのって、なんだかエモいね。何を思い出した？", "那种感觉真让人感慨。你想起了什么？"),
    "ja:星屑": (r"夜空|星空|流れ星|流星",
               "星屑を眺めながら、どんな話をしようか？", "一起望着繁星时，我们聊点什么好呢？"),
    "ko:윤슬": (r"바다|강가|호수|海边|湖边|河边",
               "물 위에 반짝이는 윤슬을 같이 보고 싶어. 언제 가면 좋을까?", "好想和你一起看波光粼粼的水面。什么时候去好呢？"),
    "ko:노을": (r"저녁 하늘|해질녘|일몰|傍晚|日落",
               "노을이 지면 하늘이 무슨 색으로 변할까?", "晚霞映照时，天空会变成什么颜色呢？"),
    "ko:힐링": (r"산책|쉬는 날|휴식|散步|休息日",
               "나한텐 산책이 힐링이야. 너는 뭘 할 때 가장 편해?", "散步对我来说很治愈。你做什么时最放松？"),
    "ko:최애": (r"아이돌|드라마|콘서트|偶像|韩剧|演唱会",
               "요즘 네 최애는 누구야?", "你最近最喜欢谁？"),
    "ko:커피": (r"아침|카페|브런치|早餐|咖啡厅",
               "커피는 보통 어떻게 마셔?", "你平常喜欢怎么喝咖啡？"),
    "ko:주말": (r"토요일|일요일|휴일|周六|周日",
               "이번 주말에는 어디에 가고 싶어?", "这个周末你想去哪儿？"),
}


def choose(state, language, text, day, model):
    """Pick one due expression. Leave three intervening replies between nudges."""
    if not state["prefs"].get("reuseWords", True):
        return None
    recent = state["messages"][-6:]
    if any(m.get("practiceKey") for m in recent):
        return None
    seen = {word["key"] for word in extract(text)}
    seen.update(w["key"] for m in recent if m["role"] == "assistant" for w in extract(m["text"]))
    options = []
    for entry in state.get("wordbook", {}).values():
        key = entry["key"]
        if entry["next"] > day or key in seen or entry["lang"] != language[:2]:
            continue
        # The model can receive only a canonical term from the bundled dictionary.
        known = FORMS.get(normalize(entry["term"]))
        if entry["type"] == "custom" or not known or known["key"] != key:
            continue
        topic = TOPICS.get(key)
        line = topic[1:] if topic and re.search(topic[0], normalize(text)) else None
        if line or model:
            options.append((not line, entry.get("lastUsed", ""), entry["next"], key, known["term"], line))
    if options:
        _, _, _, key, term, line = min(options)
        return dict(key=key, term=term, line=line)
