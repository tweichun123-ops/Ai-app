"""Offline term recognition and opt-in, account-scoped spaced review."""
from datetime import date, timedelta
import re
import unicodedata

from lexicon import CHOICES, ENTRIES

INTERVALS = (1, 2, 4, 7, 14, 30)
CAPACITY = 500
PRIORITY = {"slang": 0, "rare": 0, "phrase": 1, "vocab": 2, "custom": 2}


def normalize(text):
    return " ".join(unicodedata.normalize("NFKC", text).casefold().split())


def build_index():
    forms = {}
    for (lang, kind), rows in ENTRIES.items():
        for term, meaning, *variants in rows:
            entry = dict(key=lang + ":" + normalize(term), term=term, meaning=meaning,
                         lang=lang, type=kind)
            for form in (term, *variants):
                forms[normalize(form)] = entry
    for lang, choices in CHOICES.items():
        for term, senses in choices.items():
            forms[term] = dict(key=lang + ":" + term, term=term, lang=lang,
                               type="vocab", meaning="；".join(senses))
    # Match the longest expression first and consume it only once. Latin
    # boundaries must work beside CJK characters as well as punctuation.
    latin, other = [], []
    for form in sorted(forms, key=len, reverse=True):
        (latin if form.isascii() else other).append(re.escape(form))
    pattern = (r"(?<![a-z0-9_])(?:" + "|".join(latin) + r")(?![a-z0-9_])|"
               + "|".join(other))
    return forms, re.compile(pattern)


FORMS, PATTERN = build_index()


# Use the nearest clause for ambiguous words, and keep the dictionary gloss
# when the evidence is weak. A literal sense need not be labelled as slang.
SENSES = {
    "en:lit": [
        (r"\b(candle[s]?|lamp[s]?|fire|match|lantern|light[s]?|torch|dimly|brightly)\b", "vocab", "点燃了；照亮了"),
        (r"\b(concert|party|show|gig|festival|crowd|dance floor)\b", "slang", "现场很嗨，气氛特别热烈"),
    ],
    "en:salty": [
        (r"\b(soup|chips|fries|food|sauce|ramen|noodles|taste[s]?|water|pretzel[s]?)\b", "vocab", "味道咸的"),
        (r"\b(about|lost|losing|game|defeat|beat|still salty)\b", "slang", "因不服气而闷闷不乐"),
    ],
    "en:bet": [
        (r"\b(i|i'll) bet\b", "phrase", "我敢说；我猜"),
        (r"\b(bet on|money|dollars|wager)\b", "vocab", "打赌；下注"),
        (r"^bet$", "slang", "行，没问题"),
    ],
    "en:order": [
        (r"\b(in order to|in order for)\b", "phrase", "用于表示目的，相当于“为了”"),
        (r"\b(food|coffee|drink|menu|latte|pizza|lunch|dinner)\b", "vocab", "点餐；点饮料"),
        (r"\b(tracking|delivery|shipped|parcel|cancel|package)\b", "vocab", "订单"),
    ],
    "ja:高い": [
        (r"値段|価格|高すぎて買え|時計|料金|家賃", "vocab", "价格高，贵"),
        (r"山|背が|空|ビル|建物", "vocab", "高度高"),
    ],
    "ja:辛い": [
        (r"料理|ラーメン|カレー|唐辛子", "vocab", "からい · 辣的"),
        (r"気持ち|別れ|寂しい", "vocab", "つらい · 难受的"),
    ],
    "ko:눈": [
        (r"내리|내려|쌓이|쌓여|하늘|폭설|겨울", "vocab", "雪"),
        (r"감아|뜨고|아파|안경", "vocab", "眼睛"),
    ],
    "ko:사과": [
        (r"먹|과일|달콤", "vocab", "苹果"),
        (r"미안|사과해|사과했|사과를 받", "vocab", "道歉"),
    ],
    "ja:やばい": [
        (r"遅刻|忘れ|間に合わ|寝坊|財布|終電", "slang", "糟了，情况不妙"),
        (r"おいし|美味し|最高|綺麗|きれい|かっこい|可愛|かわい", "slang", "太绝了，表示惊叹或夸赞"),
    ],
    "ja:休み": [
        (r"学校|会社|明日|週末|夏休み|冬休み", "vocab", "やすみ · 假期；休息日"),
        (r"少し|ちょっと|疲れ", "vocab", "やすみ · 暂停一下，歇一歇"),
    ],
    "ko:대박": [
        (r"터졌|터지|흥행|매출|사업", "vocab", "大获成功；大卖"),
        (r"멋|예쁘|최고|진짜|와 |맛있", "slang", "哇，太厉害了！"),
    ],
    "ko:보고 싶어": [
        (r"영화|드라마|공연|영상|전시", "phrase", "想看这部作品或演出"),
        (r"네가|너를|엄마|친구|너무 보고", "phrase", "想念；想见面"),
    ],
}


def resolve(entry, text, position):
    rules = SENSES.get(entry["key"])
    if rules:
        clause = re.split(r"[.!?。！？;\n]", text[:position])[-1] + re.split(r"[.!?。！？;\n]", text[position:])[0]
        for pattern, kind, meaning in rules:
            if re.search(pattern, clause.strip()):
                return dict(entry, type=kind, meaning=meaning, origin="context")
    return entry


def checked_glosses(raw, text, lang):
    """Accept only short, literal spans in the message the model annotated."""
    if not isinstance(raw, list):
        return []
    result = {}
    source = normalize(text)
    scripts = {"en": r"[a-z]{2}", "ja": r"[ぁ-ヿ一-鿿]", "ko": r"[가-힣]"}
    for item in raw[:6]:
        if not isinstance(item, dict):
            continue
        term, meaning = item.get("term"), item.get("meaning")
        if not (isinstance(term, str) and isinstance(meaning, str)
                and 1 <= len(term.strip()) <= 48 and 1 <= len(meaning.strip()) <= 80
                and re.fullmatch(r"[\w ’'ー-]+", term.strip()) and re.search(r"[一-鿿]", meaning)
                and not re.search(r"[\x00-\x1f<>]|https?://", meaning)):
            continue
        form = normalize(term)
        if not re.search(scripts[lang], form):
            continue
        if lang == "en" and not re.fullmatch(r"[a-z ’'-]+", form):
            continue
        if form == source.strip(".!?。！？ ") and (" " in form or len(form) > 16):
            continue
        if not contains(source, form):
            continue
        known = FORMS.get(form)
        if known and known["lang"] != lang:
            continue
        word = known or dict(key=lang + ":" + form, term=term.strip(), lang=lang,
                             type="phrase" if " " in form else "vocab")
        result[word["key"]] = dict(word, meaning=meaning.strip(), origin="ai")
        if len(result) == 2:
            break
    return list(result.values())


def contains(text, form):
    if form not in text:
        return False
    if re.search("[a-z]", form):
        return bool(re.search(r"(?<![a-z0-9_])" + re.escape(form) + r"(?![a-z0-9_])", text))
    return True


def annotate(message, book, today):
    """Merge per-message senses with this account's own saved vocabulary."""
    text = normalize(message["text"])
    words = {entry["key"]: entry for entry in extract(text)}
    for gloss in message.get("glosses", []):
        previous = words.get(gloss["key"], {})
        if previous.get("origin") != "context":
            words[gloss["key"]] = gloss
    for key, row in book.items():
        if key not in words and (row["type"] == "custom" or row.get("origin") == "ai"):
            if contains(text, key.split(":", 1)[1]):
                # Never expose an old example, or pass a previous AI gloss off
                # as a freshly inferred sense.
                words[key] = {k: row[k] for k in ("term", "meaning", "key", "lang", "type")}
                words[key]["origin"] = "book"
    for key in words.keys() & book.keys():
        words[key] = dict(words[key], due=book[key]["next"] <= today)

    def rank(word):
        if word["key"] == message.get("practiceKey"):
            return -1
        if word.get("due"):
            return 0
        if word["key"] in book:
            return 6
        if word.get("origin") in ("context", "ai"):
            return 1
        return 2 + PRIORITY[word["type"]]
    return sorted(words.values(), key=rank)


def extract(text):
    found = {}
    text = normalize(text)
    for match in PATTERN.finditer(text):
        # Short Korean nouns often attach to particles, not arbitrary syllables.
        if match.group() in CHOICES["ko"]:
            if match.start() and "가" <= text[match.start() - 1] <= "힣":
                continue
            suffix = text[match.end():]
            if suffix and "가" <= suffix[0] <= "힣" and not re.match(
                    r"(?:은|는|이|가|을|를|에|에서|와|도|만|로|으로|의|부터|처럼|야|해|했|하|할|한|다)(?![가-힣])", suffix):
                continue
        entry = resolve(FORMS[match.group()], text, match.start())
        found.setdefault(entry["key"], entry)
    return sorted(found.values(), key=lambda item: PRIORITY[item["type"]])


def turn_words(*messages):
    found = {}
    for message in messages:
        for entry in message["words"]:
            found.setdefault(entry["key"], dict(entry, messageId=message["messageId"]))
    return sorted(found.values(), key=lambda item: (not item.get("due"), PRIORITY[item["type"]]))


def summary(state, today):
    book = state.get("wordbook", {})
    return dict(saved=list(book), due=sum(row["next"] <= today for row in book.values()))


def custom(body):
    lang = body.get("lang")
    if lang not in ("en", "ja", "ko"):
        raise ValueError("请选择词条语言")
    term, meaning = body.get("term"), body.get("meaning")
    if not isinstance(term, str) or not 1 <= len(term.strip()) <= 60 or not normalize(term):
        raise ValueError("请填写 1 到 60 个字符的词语")
    if not isinstance(meaning, str) or not 1 <= len(meaning.strip()) <= 120:
        raise ValueError("请填写 1 到 120 个字符的释义")
    known = FORMS.get(normalize(term))
    key = known["key"] if known and known["lang"] == lang else lang + ":" + normalize(term)
    return dict(key=key, lang=lang, type="custom", term=term.strip(), meaning=meaning.strip())


def change(state, body, today):
    book = state.setdefault("wordbook", {})
    op, key = body.get("op"), body.get("key")
    if op in ("save", "custom"):
        if op == "custom":
            entry, example = custom(body), ""
            key = entry["key"]
            if key in book:
                raise ValueError("生词本中已有这个词")
        else:
            source = next((m for m in state["messages"] if m["messageId"] == body.get("messageId")), None)
            entry = source and next((w for w in annotate(source, {}, today) if w["key"] == key), None)
            if not entry:
                raise ValueError("找不到原句中的词，请刷新聊天")
            example = source["text"]
        if key not in book:
            if len(book) >= CAPACITY:
                raise ValueError("生词本已满 500 条，请先移除部分词条")
            book[key] = dict(entry, example=example, stage=0, next=today)
    elif op in ("remove", "review"):
        if not isinstance(key, str) or key not in book:
            raise ValueError("未找到这条生词")
        row = book[key]
        if op == "remove":
            del book[key]
        elif type(body.get("known")) is not bool:
            raise ValueError("请选择复习结果")
        elif row["next"] <= today:
            if body["known"]:
                interval = INTERVALS[min(row["stage"], len(INTERVALS) - 1)]
                row.update(stage=min(row["stage"] + 1, len(INTERVALS)),
                           next=(date.fromisoformat(today) + timedelta(days=interval)).isoformat())
            else:
                # Retry after the remaining cards, keeping the item due today.
                row.update(stage=0, next=today)
                book[key] = book.pop(key)
    elif op != "list":
        raise ValueError("未知的生词本操作")
    result = summary(state, today)
    if op != "save":
        result.update(items=list(book.values()), today=today)
    return result
