"""Short, offline answers for the schedule in text and voice conversations."""
import re

QUESTION = re.compile(
    r"(?:你?(?:现在|今天)?(?:在|正|正在)?(?:忙什么|干嘛|做什么|干什么|忙啥)(?:呢|呀|啊)?"
    r"|what (?:are you doing|are you up to)(?: (?:right )?now)?|what['’]s up"
    r"|今?何(?:を)?して(?:るの?|いますか|んの)|(?:지금\s*)?뭐\s*해(?:요)?)\s*[?？!！。]*", re.I)

# Natural first-person lines, indexed by the exact schedule task.
ACTIVITIES = {
    "休息中": ("I'm winding down", "ひと休みしてるよ", "쉬고 있어"),
    "去常去的小店吃午饭": ("I'm having lunch at my usual spot", "いつもの店でお昼を食べてるよ", "단골집에서 점심 먹고 있어"),
    "在河边散步": ("I'm walking along the river", "川沿いを歩いてるよ", "강가를 걷고 있어"),
    "和朋友喝咖啡": ("I'm having coffee with a friend", "友達とコーヒーを飲んでるよ", "친구랑 커피 마시고 있어"),
    "去街角买热饮": ("I'm picking up a hot drink around the corner", "角の店で温かい飲み物を買ってるよ", "모퉁이 가게에서 따뜻한 음료를 사고 있어"),
    "收拾工作台": ("I'm tidying up my desk", "作業台を片付けてるよ", "작업대를 정리하고 있어"),
    "整理今天的见闻": ("I'm writing about my day", "今日の出来事を書いてるよ", "오늘 있었던 일을 적고 있어"),
    "去夜市吃面": ("I'm having noodles at the night market", "夜市で麺を食べてるよ", "야시장에서 국수 먹고 있어"),
    "整理星表": ("I'm organizing the star catalog", "星表を整理してるよ", "별 목록을 정리하고 있어"),
    "核对观测日志": ("I'm checking the observation log", "観測日誌を確認してるよ", "관측 일지를 확인하고 있어"),
    "检修赤道仪": ("I'm checking the telescope mount", "赤道儀を点検してるよ", "적도의를 점검하고 있어"),
    "给学生答疑": ("I'm answering students' questions", "学生の質問に答えてるよ", "학생들 질문에 답하고 있어"),
    "比对光谱": ("I'm comparing spectra", "スペクトルを見比べてるよ", "스펙트럼을 비교하고 있어"),
    "天文馆值班": ("I'm on duty at the planetarium", "プラネタリウムの当番だよ", "천문관에서 당직 중이야"),
    "去山顶散步": ("I'm taking a walk up the hill", "山頂まで散歩してるよ", "정상까지 산책하고 있어"),
    "给长曝光照片除噪": ("I'm cleaning up a long-exposure photo", "長時間露光の写真のノイズを取ってるよ", "장노출 사진의 노이즈를 줄이고 있어"),
    "准备星座小课堂": ("I'm preparing a lesson on constellations", "星座の授業を準備してるよ", "별자리 수업을 준비하고 있어"),
    "练习指法": ("I'm practicing my fingering", "指使いを練習してるよ", "운지법을 연습하고 있어"),
    "整理录音": ("I'm sorting through recordings", "録音を整理してるよ", "녹음 파일을 정리하고 있어"),
    "乐队合排": ("I'm rehearsing with the band", "バンドで音合わせしてるよ", "밴드 합주 중이야"),
    "校对节目单": ("I'm proofreading the program", "プログラムを校正してるよ", "공연 순서표를 검토하고 있어"),
    "舞台走位": ("I'm practicing my stage movements", "舞台の立ち位置を確認してるよ", "무대 동선을 맞추고 있어"),
    "小剧场演出": ("I'm playing at a small theater", "小劇場で演奏してるよ", "소극장에서 공연 중이야"),
    "逛旧唱片店": ("I'm browsing a used record store", "中古レコード店を見てるよ", "중고 음반 가게를 구경하고 있어"),
    "在琴房写新段落": ("I'm writing a new passage in the practice room", "練習室で曲の続きを書いてるよ", "연습실에서 새 악절을 쓰고 있어"),
    "在台上排练独奏": ("I'm rehearsing my solo on stage", "舞台でソロの練習をしてるよ", "무대에서 독주를 연습하고 있어"),
    "河岸慢跑": ("I'm jogging by the river", "川沿いを走ってるよ", "강변에서 조깅하고 있어"),
    "核心训练": ("I'm working on my core", "体幹を鍛えてるよ", "코어 운동 중이야"),
    "测接力分段": ("I'm timing our relay splits", "リレーの区間タイムを計ってるよ", "계주 구간 기록을 재고 있어"),
    "陪新人热身": ("I'm warming up with the new runners", "新人と準備運動してるよ", "신입들과 몸을 풀고 있어"),
    "整理队服": ("I'm sorting the team uniforms", "ユニフォームを整理してるよ", "팀 유니폼을 정리하고 있어"),
    "跑团合练": ("I'm training with the running club", "クラブのみんなと走ってるよ", "러닝 크루랑 훈련 중이야"),
    "骑车去早市": ("I'm cycling to the morning market", "朝市まで自転車で向かってるよ", "자전거로 아침 시장에 가고 있어"),
    "做短距离加速训练": ("I'm doing short sprints", "短距離ダッシュの練習中だよ", "단거리 가속 훈련 중이야"),
    "给队友设计训练路线": ("I'm mapping out our training route", "練習コースを考えてるよ", "팀 훈련 코스를 짜고 있어"),
    "街区巡访": ("I'm walking around the neighborhood", "街を見て回ってるよ", "동네를 둘러보고 있어"),
    "审阅预算": ("I'm reviewing the budget", "予算を確認してるよ", "예산을 검토하고 있어"),
    "跟设计师碰面": ("I'm meeting with the designer", "デザイナーと打ち合わせ中だよ", "디자이너와 회의 중이야"),
    "拜访老店主": ("I'm visiting longtime shop owners", "老舗の店主を訪ねてるよ", "오래된 가게 사장님들을 만나고 있어"),
    "复盘项目": ("I'm reviewing the project", "プロジェクトを振り返ってるよ", "프로젝트를 돌아보고 있어"),
    "参加社区市集": ("I'm at the neighborhood market", "地元の市に参加してるよ", "동네 장터에 나와 있어"),
    "在书店选书": ("I'm picking out books at a bookstore", "本屋で本を選んでるよ", "서점에서 책을 고르고 있어"),
    "推演空间布局": ("I'm trying out different floor plans", "間取りを検討してるよ", "공간 배치를 구상하고 있어"),
    "和街坊商量共建方案": ("I'm discussing plans with the neighbors", "近所の人と計画を相談してるよ", "이웃들과 계획을 의논하고 있어"),
    "清洁镜头": ("I'm cleaning my lens", "レンズを掃除してるよ", "렌즈를 닦고 있어"),
    "走访老街": ("I'm exploring the old neighborhood", "古い街並みを歩いてるよ", "옛 거리를 걷고 있어"),
    "在暗房冲印": ("I'm making prints in the darkroom", "暗室で写真を焼いてるよ", "암실에서 사진을 인화하고 있어"),
    "和策展人选片": ("I'm picking photos with the curator", "学芸員と写真を選んでるよ", "큐레이터와 사진을 고르고 있어"),
    "整理底片": ("I'm sorting my negatives", "ネガを整理してるよ", "필름을 정리하고 있어"),
    "街头采风": ("I'm out looking for street shots", "街角で被写体を探してるよ", "거리에서 촬영 소재를 찾고 있어"),
    "坐慢车看海": ("I'm taking the local train to the coast", "各駅停車で海を見に行くところだよ", "완행열차를 타고 바다 보러 가고 있어"),
    "试拍逆光人像": ("I'm trying some backlit portraits", "逆光でポートレートを撮ってるよ", "역광 인물 사진을 찍고 있어"),
    "采访照片里的街坊": ("I'm interviewing the neighbors in my photos", "写真に写った街の人に話を聞いてるよ", "사진 속 이웃들을 인터뷰하고 있어"),
    "上电影史课": ("I'm in film history class", "映画史の授業中だよ", "영화사 수업 중이야"),
    "电影社开会": ("I'm at a film club meeting", "映画部の打ち合わせ中だよ", "영화 동아리 회의 중이야"),
    "去操场取景": ("I'm scouting the sports field for a shoot", "校庭でロケハンしてるよ", "운동장에서 촬영 장소를 찾고 있어"),
    "在机房剪片": ("I'm editing in the computer lab", "パソコン室で編集してるよ", "컴퓨터실에서 영상을 편집하고 있어"),
    "排练映后交流": ("I'm practicing for the post-screening talk", "上映後のトークの練習中だよ", "상영 후 대화를 연습하고 있어"),
    "参加校园放映": ("I'm at a campus screening", "学内の上映会に来てるよ", "교내 상영회에 와 있어"),
    "淘二手影碟": ("I'm hunting for used DVDs", "中古のDVDを探してるよ", "중고 DVD를 찾고 있어"),
    "架机位试光": ("I'm setting up the camera and testing the light", "カメラを据えて光を確認してるよ", "카메라를 설치하고 빛을 확인하고 있어"),
    "给演员讲戏": ("I'm talking the actors through a scene", "役者にシーンの説明をしてるよ", "배우들에게 장면을 설명하고 있어"),
}


def answer(text, status, language):
    if not QUESTION.fullmatch(text.strip()) or status not in ACTIVITIES:
        return None
    en, ja, ko = ACTIVITIES[status]
    line = {"en-US": en + ". How about you?", "ja-JP": ja + "。そっちは？", "ko-KR": ko + ". 너는?"}
    return line[language], f"我现在的安排是「{status}」。你呢？", None, "offline"
