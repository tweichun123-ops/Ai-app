"""Offline term recognition and opt-in, account-scoped spaced review."""
from datetime import date, timedelta
import re
import unicodedata

from lexicon import ENTRIES

INTERVALS = (1, 2, 4, 7, 14, 30)
CAPACITY = 500
PRIORITY = {"slang": 0, "rare": 0, "phrase": 1, "vocab": 2}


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
    # Match the longest expression first and consume it only once. Latin
    # boundaries must work beside CJK characters as well as punctuation.
    latin, other = [], []
    for form in sorted(forms, key=len, reverse=True):
        (latin if form.isascii() else other).append(re.escape(form))
    pattern = (r"(?<![a-z0-9_])(?:" + "|".join(latin) + r")(?![a-z0-9_])|"
               + "|".join(other))
    return forms, re.compile(pattern)


FORMS, PATTERN = build_index()


def extract(text):
    found = {}
    for match in PATTERN.finditer(normalize(text)):
        entry = FORMS[match.group()]
        found[entry["key"]] = entry
    return sorted(found.values(), key=lambda item: PRIORITY[item["type"]])


def turn_words(*messages):
    found = {}
    for message in messages:
        for entry in message["words"]:
            found.setdefault(entry["key"], dict(entry, messageId=message["messageId"]))
    return sorted(found.values(), key=lambda item: PRIORITY[item["type"]])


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
            entry = source and next((w for w in extract(source["text"]) if w["key"] == key), None)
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
