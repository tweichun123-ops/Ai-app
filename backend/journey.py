"""Multilingual interactive outings (EN/JA/KO). Persist progress and first ending, never learner audio or text."""
import re

import coach
from models import now_iso


def line(question, task, sample, tip, pattern):
    return dict(question=question, task=task, sample=sample, tip=tip, pattern=pattern)


TRIPS = {
    "train": {
        "lang": "en-US",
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
        "lang": "en-US",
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
        "lang": "en-US",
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
    "ja_station": {
        "lang": "ja-JP",
        "title": "镰仓电车与海风", "skill": "买票、问站台、约去江之岛或看夕阳",
        "scenes": ["镰仓站台吹来咸咸的海风。他站在闸机口等你，手里攥着两张旧相机胶卷。",
                   "换乘牌有些复杂，他笑着把问路的任务交给你，自己在一旁替你撑好包。",
                   "江之电缓缓滑出隧道，大片波光粼粼的海面映在车窗上。"],
        "lines": [
            line("もうすぐ電車が来るよ。切符を買ってくれる？", "用日语礼貌地买两张票。",
                 "切符を二枚お願いします。", "「切符を二枚お願いします」(kippu o nimai onegaishimasu) 或「二枚ください」。支持假名、汉字或罗马音。",
                 r"(?:切符|きっぷ|kippu|チケット).*(?:二枚|2枚|にまい|nimai|ふたつ|futatsu)|(?:二枚|2枚|にまい|nimai).*(?:ください|お願い|おねがい|kudasai|onegaishimasu)"),
            line("ホームはどっちだろう？駅員さんに聞いてみようか。", "问去镰仓的站台在哪里。",
                 "鎌倉行きのホームはどこですか？", "用「〜はどこですか」(wa doko desu ka) 询问地点，站台是ホーム (hoomu)。",
                 r"(?:ホーム|ほーむ|hoomu|home|乗り場|のりば|鎌倉|かまくら|kamakura).*(?:どこ|doko|何番|なんばん|nanban)"),
            line("着いたよ！最初は江ノ島に行く？それとも海辺で夕日を見る？", "邀请他去江之岛或看夕阳。",
                 "海辺で夕日を見ましょう。", "用「〜ましょう」(mashou) 或「〜に行こう」(ni ikou) 发出邀请，目的地可选江ノ島(enoshima)或夕日(yuuhi)/海(umi)。",
                 r"(?:江ノ島|えのしま|enoshima|夕日|ゆうひ|yuuhi|海辺|うみべ|海|うみ|umi).*(?:行こう|いこう|行きましょう|いきましょう|ikimashou|ikou|見よう|みよう|見ましょう|みましょう|mimashou|miyou)"),
        ],
        "branch": ("江ノ島", "えのしま", "enoshima"),
        "endings": [
            ("湘南的金色夕阳", "海風が冷たくなったら、また一緒に来ようね。", "海风变凉的时候，我们再一起来吧。"),
            ("江之岛的猫与阶梯", "階段の途中で君が振り向いた瞬間、シャッターを押し忘れた。", "台阶半路你回头的那一瞬间，我忘了按快门。"),
        ],
    },
    "ja_cafe": {
        "lang": "ja-JP",
        "title": "京都抹茶茶屋", "skill": "点单、选甜度/冷热、表达心情与散步",
        "scenes": ["木格子门后飘出淡淡茶香。他替你拉开暖帘，菜单就在桌上。",
                   "店员端来冰水和温热的手巾，轻声询问你要冰的还是热的。",
                   "抹茶的回甘还停在舌尖，窗外的枫叶轻轻晃动着。"],
        "lines": [
            line("いらっしゃいませ。ご注文はお決まりですか？", "用日语点一杯抹茶或拿铁。",
                 "抹茶ラテを一つください。", "饮品 + を一つください (o hitotsu kudasai) 或 お願いします (onegaishimasu)。",
                 r"(?:抹茶|まっちゃ|matcha|ラテ|らて|latte|コーヒー|こーひー|coffee|お茶|おちゃ|ocha).*(?:ください|お願い|おねがい|kudasai|onegaishimasu)"),
            line("アイスとホット、どちらにしますか？甘さは控えめにしますか？", "告诉店员要冰的或少糖。",
                 "アイスで甘さ控えめお願いします。", "冰的是アイス(aisu)，热的是ホット(hotto)，少糖是甘さ控えめ(amasa hikaeme)。",
                 r"(?:アイス|あいす|aisu|ホット|ほっと|hotto|冷たい|つめたい|暖かい|あたたかい|甘さ|あまさ|控えめ|ひかえめ|hikaeme|砂糖なし|さとうなし|less)"),
            line("すごく美味しかったね。もう少しゆっくりする？それとも散歩する？", "表达想再坐一会儿或一起去散步。",
                 "もう少しゆっくりしたいです。", "想做某事用「〜たいです」(tai desu)，散步是散歩(sanpo)，再坐会儿是ゆっくり(yukkuri)。",
                 r"(?:ゆっくり|yukkuri|いよう|いたい|散歩|さんぽ|sanpo|歩きたい|あるきたい|arukitai|行きたい|いきたい|ikitai)"),
        ],
        "branch": ("散歩", "さんぽ", "sanpo", "歩", "ある", "aruk"),
        "endings": [
            ("茶屋的午后光线", "湯気の向こうで笑う君を見て、時間が止まればいいと思った。", "隔着茶雾看你笑起来，真希望时间停在这一刻。"),
            ("鸭川沿岸慢步", "少し遠回りして帰ろう。まだ話し足りないから。", "稍微绕点远路回去吧，我还没和你聊够。"),
        ],
    },
    "ja_hanabi": {
        "lang": "ja-JP",
        "title": "夏日祭的烟花", "skill": "聊昨天、表达开心、约下次再见",
        "scenes": ["灯笼顺着石阶铺到河边，他递给你一杯冒着白气的苹果糖。",
                   "远处第一声闷响划破夜空，金色火花刚好落在他的眉梢。",
                   "人群渐渐散去，他把最后一张烟花兑换券塞进你的手心。"],
        "lines": [
            line("昨日は何をして過ごしたの？", "用日语过去式说一件昨天做的事。",
                 "昨日は映画を見ました。", "动词过去礼貌体用「〜ました」(mashita)，例如見ました(看了)、行きました(去了)、食べました(吃了)。",
                 r"(?:ました|mashita|行った|いった|見た|みた|食べた|たべた|読んだ|よんだ|買った|かった|勉強した|べんきょうした)"),
            line("花火、すごく綺麗だったね。今どんな気持ち？", "用日语表达开心或很棒的心情。",
                 "すごく嬉しいです。", "开心可以说嬉しい(ureshii)、楽しい(tanoshii)、最高(saikou)、幸せ(shiawase)。",
                 r"(?:嬉しい|うれしい|ureshii|楽しい|たのしい|tanoshii|最高|さいこう|saikou|幸せ|しあわせ|shiawase|きれい|綺麗|kirei)"),
            line("また会える？明日か週末、どっちがいい？", "约他明天或周末再见面。",
                 "また週末に会いましょう。", "明天是明日(ashita)，周末是週末(shuumatsu)，再见面是会いましょう(aimashou)或会おう(aou)。",
                 r"(?:明日|あした|ashita|週末|しゅうまつ|shuumatsu).*(?:会いましょう|あいましょ|会おう|あおう|会いたい|あいたい|aimashou|aou|aitai)|(?:また|mata).*(?:明日|あした|ashita|週末|しゅうまつ|shuumatsu)"),
        ],
        "branch": ("明日", "あした", "ashita"),
        "endings": [
            ("周末的约定风铃", "次の週末も、同じ浴衣の色を覚えているよ。", "下个周末，我也依然记得今天这抹夏夜色彩。"),
            ("明晚的星光回信", "明日も声を聞かせて。今日の続きを話そう。", "明天也让我听听你的声音吧，我们接着聊今天未说完的话。"),
        ],
    },
    "ko_cafe": {
        "lang": "ko-KR",
        "title": "弘大转角咖啡馆", "skill": "点单、调冰/糖、选靠窗或露台",
        "scenes": ["弘大小巷的爵士乐轻轻流淌出来，他推开玻璃门，把点单权交给你。",
                   "吧台后的店员微笑着记下你的偏好，他则回头替你占好阳光的位置。",
                   "两杯咖啡同时冒着细密泡沫，他指了指靠窗的沙发和外面的小露台。"],
        "lines": [
            line("어서 오세요! 어떤 음료로 주문하시겠어요?", "用韩语点一杯冰美式或拿铁。",
                 "아이스 아메리카노 한 잔 주세요.", "饮品 + 한 잔 주세요 (han jan juseyo)，支持韩文或罗马音，如 아메리카노/라떼/커피。",
                 r"(?:아메리카노|americano|라떼|latte|커피|coffee|차|tea|말차|matcha).*(?:주세요|juseyo|부탁|할게요|halgeyo)"),
            line("얼음이나 당도는 어떻게 해드릴까요?", "告诉店员少冰或少糖/不加糖。",
                 "덜 달게 해주세요.", "少糖是 덜 달게 (deol dalge)，无糖是 시럽 빼주세요 (sireop ppaejuseyo)，少冰是 얼음 적게 (eoreum jeokge)。",
                 r"(?:덜 달게|deol dalge|시럽|sireop|설탕|seoltang|얼음|eoreum|적게|jeokge|빼주세요|ppaejuseyo|없이|eopsi|less|no sugar)"),
            line("창가 자리랑 테라스 중에 어디에 앉을까?", "说出想坐靠窗还是露台。",
                 "창가 자리에 앉고 싶어요.", "靠窗是 창가(changga)，露台是 테라스(teraseu)，想坐用 앉고 싶어요(ango sipeoyo) 或 앉을래요。",
                 r"(?:창가|changga|테라스|teraseu|terrace).*(?:앉|an|좋|joh|갈래|galla|싶|sip|할래|halla)"),
        ],
        "branch": ("테라스", "teraseu", "terrace"),
        "endings": [
            ("靠窗的拿铁拉花", "창문 너머 햇살보다 네 웃는 얼굴이 더 반짝였어.", "比起窗外的阳光，你笑起来的样子更耀眼。"),
            ("露台的微风小憩", "테라스 바람이 딱 좋았어. 다음엔 여기서 같이 공부하자.", "露台的风刚刚好，下次我们在这里一起学习吧。"),
        ],
    },
    "ko_hanriver": {
        "lang": "ko-KR",
        "title": "汉江晚风与拉面", "skill": "买餐、赞美味道、约散步或骑车",
        "scenes": ["便利店门口飘着热腾腾的泡面香，他递来两个纸碗和一双筷子。",
                   "草坪上铺好野餐垫，江风吹过水面，第一口热汤刚刚好。",
                   "远处的汉江大桥亮起暖黄灯光，他指了指旁边的双人单车租借处。"],
        "lines": [
            line("한강 라면 두 개 살까? 네가 주문해 볼래?", "用韩语要两份拉面或紫菜包饭。",
                 "라면 두 개 주세요.", "数量“两个”是 두 개 (du gae)，加上 주세요 (juseyo) 礼貌请求。",
                 r"(?:라면|ramyeon|ramen|김밥|gimbap|치킨|chicken).*(?:두 개|두개|2개|du gae|dugae|하나|hana).*(?:주세요|juseyo)|(?:두 개|두개|du gae).*(?:주세요|juseyo)"),
            line("한 입 먹어봐! 맛 어때?", "用韩语夸奖真好吃。",
                 "정말 맛있어요!", "好吃是 맛있어요 (masisseoyo) 或 진짜 맛있어 (jinjja masisseo)。",
                 r"(?:맛있|masiss|masit|최고|choego|좋아|joha)"),
            line("다 먹었다! 이제 산책할까, 자전거 탈까?", "邀请他一起散步或骑自行车。",
                 "같이 산책해요.", "一起是 같이 (gachi)，散步是 산책 (sanchaek)，骑车是 자전거 타요 (jajeongeo tayo)。",
                 r"(?:산책|sanchaek|걷|geot|자전거|jajeongeo|bike).*(?:해요|haeyo|할까|halkka|하자|haja|타요|tayo|탈까|talkka|타자|taja|가요|gayo|싶어요|sipeoyo)|(?:같이|gachi).*(?:산책|sanchaek|자전거|jajeongeo)"),
        ],
        "branch": ("자전거", "jajeongeo", "bike"),
        "endings": [
            ("汉江大桥的倒影", "강바람 맞으며 나란히 걸은 밤, 오래 기억할게.", "吹着江风并肩散步的夜晚，我会记很久。"),
            ("双人单车的晚风", "페달 밟을 때마다 네가 웃어서 나도 계속 웃었어.", "每次踩下踏板你都在笑，害我也一直跟着笑。"),
        ],
    },
    "ko_cinema": {
        "lang": "ko-KR",
        "title": "深夜场电影散场", "skill": "过去式聊昨天、表达心动/开心、约明天或周末再见",
        "scenes": ["片尾字幕缓缓升起，影院里只剩下轻柔的吉他声和你们两杯温热的茶。",
                   "走出大门时夜风凉爽，他顺手把自己的围巾搭在你肩上。",
                   "街角公交站灯牌亮着，他拿出日历，轻轻问下次想什么时候见面。"],
        "lines": [
            line("어제는 뭐 했어? 하나만 들려줘.", "用韩语过去式说一件昨天做的事。",
                 "어제 영화를 봤어요.", "韩语过去式结尾常见 았어요/었어요/했어요 (asseoyo/eosseoyo/haesseoyo)。",
                 r"(?:았어요|었어요|했어요|봤어요|갔어요|먹었어요|읽었어요|만났어요|공부했어요|asseoyo|eosseoyo|haesseoyo|bwasseoyo|gasseoyo)"),
            line("영화 엔딩 진짜 좋았지? 지금 기분 어때?", "用韩语说说现在很开心或心动。",
                 "기분이 정말 좋아요.", "心情好可以说 기분이 좋아요 (gibuni johayo)、행복해요 (haengbokhaeyo)、설레요 (seolleyo)。",
                 r"(?:기분.*좋|행복|설레|신나|즐거|좋아요|gibun.*joh|haengbok|seolle|johayo|happy)"),
            line("우리 언제 또 볼까? 내일이나 주말 어때?", "约他明天或周末再见。",
                 "주말에 또 만나요.", "明天是 내일 (naeil)，周末是 주말 (jumal)，再见面是 만나요 (mannayo) / 만나자 (mannaja)。",
                 r"(?:내일|naeil|주말|jumal).*(?:만나|manna|봐요|bwayo|보자|boja|볼까|bolkka)|(?:또|tto).*(?:내일|naeil|주말|jumal)"),
        ],
        "branch": ("내일", "naeil", "tomorrow"),
        "endings": [
            ("周末的二刷约定", "주말에 팝콘은 내가 살게. 같은 자리에서 또 만나자.", "周末爆米花我来买，我们在老位置再见吧。"),
            ("明晚的专属彩蛋", "내일도 보고 싶어서 벌써 시간이 안 가네.", "因为明天还想见你，时间突然过得好慢。"),
        ],
    },
}


def moments(state):
    for key, record in state.get("journeys", {}).items():
        if key in TRIPS and "at" in record:
            title, _, story = TRIPS[key]["endings"][record["ending"]]
            yield dict(id="trip-" + key, kind="trip", at=record["at"], text=title + " · " + story)


def catalog(state, language=None):
    for key, trip in TRIPS.items():
        if language and language != "all" and trip["lang"] != language:
            continue
        progress = state.get("journeys", {}).get(key, {})
        lines = [{k: v for k, v in item.items() if k != "pattern"} for item in trip["lines"]]
        card = trip["endings"][progress["ending"]] if "ending" in progress else None
        yield dict(key=key, lang=trip["lang"], title=trip["title"], skill=trip["skill"], scenes=trip["scenes"],
                   lines=lines, completed=progress.get("completed", 0), card=card)


def practice(state, body):
    if "trip" not in body:
        return {}
    key = body["trip"]
    index = body.get("step")
    if not isinstance(key, str) or key not in TRIPS or type(index) is not int:
        raise ValueError("请选择有效的旅程和练习")
    trip = TRIPS[key]
    lang = trip["lang"]
    saved = state.setdefault("journeys", {}).setdefault(key, {"completed": 0})
    if not 0 <= index < len(trip["lines"]) or index > saved["completed"]:
        raise ValueError("请按顺序完成练习")
    text = coach.field(body, "text", 240)
    prompt = trip["lines"][index]
    fix = coach.correction_for_lang(text, lang)
    if lang == "en-US":
        normalized = " ".join(re.findall("[a-z0-9]+", text.casefold()))
        matched = not fix and bool(re.search(r"\b(?:" + prompt["pattern"] + r")\b", normalized))
    else:
        normalized = re.sub(r"[\s,.;:!?。、！？，；：「」『』（）()~～'\"’“”]+", " ", text.casefold()).strip()
        matched = not fix and bool(re.search(prompt["pattern"], normalized, re.I))
    if not matched:
        return {"matched": False, "fix": fix}
    # A retry or a review of an earlier line never advances another step.
    first = saved["completed"] == index
    if first:
        saved["completed"] += 1
        if saved["completed"] == len(trip["lines"]):
            if isinstance(trip["branch"], tuple):
                branch = int(any(tok.casefold() in normalized for tok in trip["branch"]))
            else:
                branch = int(trip["branch"] in normalized.split())
            saved.update(ending=branch, at=now_iso())
    return {"matched": True, "first": first}
