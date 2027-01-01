"""Exercise the real HTTP handler against a disposable local server."""
from contextlib import redirect_stdout
from datetime import datetime, timezone
from http.client import HTTPConnection
from http.server import HTTPServer
import io
import json
import os
import re
import threading
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import demo_server as app


class DemoTest(unittest.TestCase):
    def setUp(self):
        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.CODES_BY_PHONE,
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER, app.CALL_SESSIONS_BY_USER,
                      app.USER_TRYON_PREVIEW_BY_USER, app.AI_CUSTOMIZE_RECORDS_BY_USER):
            store.clear()
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, NEXIS_DEMO_OTP="1", NEXIS_CHAT_URL="",
                                     NEXIS_DB=os.path.join(directory, "demo.sqlite3"),
                                     NEXIS_WEB_ORIGINS="http://localhost:8081"))
        self.server = HTTPServer(("127.0.0.1", 0), app.JsonHandler)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.01,), daemon=True)
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.token = ""
        self.phone = "10000000001"

    def request(self, path, data=None, status=200):
        conn = HTTPConnection(*self.server.server_address, timeout=3)
        headers = {"Authorization": "Bearer " + self.token} if self.token else {}
        try:
            conn.request("GET" if data is None else "POST", "/api/" + path,
                         None if data is None else json.dumps(data), headers)
            response = conn.getresponse()
            body = json.loads(response.read())
            self.assertEqual(response.status, status, body)
            return body.get("data", {})
        finally:
            conn.close()

    def code(self):
        log = io.StringIO()
        with redirect_stdout(log):
            data = self.request("auth/send-code", {"phone": self.phone})
        self.assertEqual(data["delivery"], "demo_console")
        self.assertNotIn("code", data)
        return re.search(r"code=(\d{6})", log.getvalue())[1]

    def login(self):
        data = self.request("auth/login", {"phone": self.phone, "code": self.code(),
                                          "agreeTerms": True, "agreePrivacy": True})
        self.token = data["session"]["access_token"]
        self.user = "users/" + data["user"]["user_id"]
        return data

    def customize(self, nickname, status=200):
        return self.request(self.user + "/companion-customization", {
            "language": "ko-KR", "avatarCode": "gentle_researcher",
            "personalityTags": ["gentle_kind"],
            "preferences": dict(hairColor="brown", bodyType="fit", warmth=60,
                                initiative=60, humor=55, possessiveness=45,
                                voice="kr_soft", nickname=nickname),
        }, status)

    def test_no_implicit_otp(self):
        os.environ.pop("NEXIS_DEMO_OTP")
        self.request("auth/send-code", {"phone": self.phone}, 503)
        self.assertFalse(app.CODES_BY_PHONE)

    def test_code_cooldown_consent_reuse_and_expiry(self):
        code = self.code()
        self.request("auth/send-code", {"phone": self.phone}, 429)
        data = dict(phone=self.phone, code=code, agreePrivacy=True, agreeTerms="false")
        self.request("auth/login", data, 400)
        data["agreeTerms"] = True
        self.request("auth/login", data)
        self.request("auth/login", data, 401)
        self.phone = "10000000002"
        data.update(phone=self.phone, code=self.code())
        app.CODES_BY_PHONE[self.phone].expires_at = app.iso_after(-1)
        self.request("auth/login", data, 401)

    def test_routes_session_and_scope(self):
        self.login()
        self.request(self.user + "/call/sesion", status=404)
        self.request(self.user + "/x/closet/items", status=404)
        self.request(self.user + "/x/closet/wear", {}, 404)
        self.request("users/other/closet/items", status=403)
        self.request(self.user + "/logout", {})
        self.request(self.user, status=401)
        self.token = ""
        self.request(self.user + "/closet/items", status=401)

    def test_history_and_validation(self):
        self.assertTrue(self.login()["needCompanionCustomization"])
        self.customize("桃")
        self.customize("   ", 400)
        self.customize("新称呼")
        records = self.request(self.user + "/customization-records")
        self.assertEqual([r["persona"]["preferences"]["nickname"] for r in records], ["桃", "新称呼"])

    def test_try_on_is_separate_from_wear_and_relogin(self):
        self.login()
        self.customize("桃")
        closet = self.user + "/closet/"
        items = self.request(closet + "items")["items"]
        first, second = [dict(itemCode=x["itemCode"]) for x in items[:2]]
        self.request(closet + "wear", first)
        self.request(closet + "try-on", second)
        self.assertEqual(self.request(closet + "preview")["itemCode"], second["itemCode"])
        self.request(closet + "wear", dict(itemCode="unknown"), 404)
        self.request(self.user + "/logout", {})
        app.CODES_BY_PHONE[self.phone].sent_at = app.iso_after(-2)
        data = self.login()
        self.assertFalse(data["needCompanionCustomization"])
        self.assertEqual(data["user"]["profile"]["ai_companion"]["preferences"]["nickname"], "桃")
        self.assertEqual([i["isWearing"] for i in self.request(closet + "items")["items"]], [True, False, False, False])
        self.phone = "10000000002"
        self.login()
        self.assertFalse(any(i["isWearing"] for i in self.request(self.user + "/closet/items")["items"]))

    def test_browser_origin(self):
        for origin in ["http://localhost:8081", "https://other.invalid"]:
            conn = HTTPConnection(*self.server.server_address, timeout=3)
            conn.request("OPTIONS", "/api/auth/login", headers={"Origin": origin})
            response = conn.getresponse()
            self.assertEqual(response.status, 204)
            self.assertEqual(response.getheader("Access-Control-Allow-Origin"),
                             origin if origin.startswith("http://localhost") else None)
            conn.close()

    def chat(self, action, data=None, status=200):
        return self.request(self.user + "/chat/" + action, data, status)

    def test_chat_scope_and_idempotence(self):
        self.login()
        self.chat("session", status=404)
        session = self.chat("start", {})
        self.assertEqual(session["sessionId"], self.chat("start", {})["sessionId"])
        self.assertEqual(len(session["messages"]), 1)
        for invalid in (" ", 42, None, "a" * 1001):
            self.chat("messages", {"text": invalid}, 400)
        msg = {"text": "I go to school yesterday.", "clientId": "retry"}
        first = self.chat("messages", msg)
        self.assertEqual(first["userMessage"]["correction"]["corrected"], "I went to school yesterday.")
        second = self.chat("messages", msg)
        self.assertEqual(first["messages"], second["messages"])
        self.assertEqual(second["bond"]["gain"], 0)
        self.assertEqual(second["bond"]["points"], 3)
        self.chat("messages", {**msg, "text": "changed"}, 400)
        first_path = self.user
        self.phone = "10000000002"
        self.login()
        for action in ("messages", "remember", "forget", "clear", "vocabulary"):
            self.request(first_path + "/chat/" + action, {}, 403)
        self.request(first_path + "/chat/session", status=403)
        self.assertEqual(self.chat("start", {})["bond"]["points"], 0)

    def test_restart_reload_profile_and_memories(self):
        self.login()
        self.customize("小桃")
        self.request(self.user + "/closet/wear", {"itemCode": "suit_midnight_date"})
        self.chat("start", {})
        self.chat("remember", {"text": "I like iced coffee."})
        original = self.chat("messages", {"text": "How are you?"})
        user = self.user
        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.CODES_BY_PHONE,
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER):
            store.clear()
        self.assertEqual(self.chat("session")["companion"]["worn"], "suit_midnight_date")
        self.request(self.user + "/logout", {})
        self.chat("session", status=401)
        login = self.login()
        self.assertEqual(self.user, user)
        self.assertFalse(login["isNewUser"])
        self.assertFalse(login["needCompanionCustomization"])
        self.assertEqual(login["user"]["profile"]["ai_companion"]["preferences"]["nickname"], "小桃")
        resumed = self.chat("start", {})
        self.assertEqual(resumed["messages"], original["messages"])
        self.assertEqual(resumed["companion"]["worn"], "suit_midnight_date")
        self.assertEqual(resumed["bond"]["points"], 3)
        self.assertEqual(resumed["memories"], original["memories"])

    def test_memory_control_context_and_clear(self):
        self.login()
        old = self.chat("start", {})["sessionId"]
        self.chat("messages", {"text": "I like tea."})
        self.assertFalse(self.chat("session")["memories"])
        item = self.chat("remember", {"text": "I like tea."})["memories"][0]
        self.chat("remember", {"text": "I LIKE TEA."}, 400)
        self.chat("remember", {"text": "a" * 161}, 400)
        self.chat("remember", {"text": "I like coffee.", "memoryId": item["id"]})
        new = self.chat("clear", {"sessionId": old})
        self.assertNotEqual(old, new["sessionId"])
        self.assertEqual(len(new["messages"]), 1)
        self.assertEqual(new["bond"]["points"], 3)
        self.chat("messages", {"text": "Late message", "sessionId": old}, 409)
        recall = self.chat("messages", {"text": "What do you remember about me?"})
        self.assertIn("coffee", recall["assistantMessage"]["text"])
        self.chat("forget", {"memoryId": item["id"]})
        with patch("coach.respond", return_value=("Hi", "你好", None, "offline", {})) as reply:
            data = self.chat("messages", {"text": "Hello"})
            self.assertEqual(reply.call_args.args[2:4], ([], []))
            self.assertFalse(data["memories"])
        self.chat("forget", {"memoryId": item["id"]}, 400)

    def test_bond_caps_duplicates_and_day_rollover(self):
        self.login()
        with patch("chat.today", return_value="2026-01-01"):
            self.chat("start", {})
            for text, expected in [("!", 0), ("Hi", 3), ("HI!!", 0), ("你好", 2)]:
                self.assertEqual(self.chat("messages", {"text": text})["bond"]["gain"], expected)
            for i in range(45):
                result = self.chat("messages", {"text": f"Hello {i}"})
            self.assertEqual(result["bond"]["points"], 30)
            self.assertEqual(result["bond"]["level"], 3)
            self.assertEqual(len(result["messages"]), 81)
        with patch("chat.today", return_value="2026-01-02"):
            bond = self.chat("messages", {"text": "Hi"})["bond"]
            self.assertEqual((bond["points"], bond["earned"]), (33, 3))

    def test_provider_opt_in_payload_and_fallback(self):
        self.login()
        self.chat("start", {})
        self.chat("remember", {"text": "Coffee"})
        answer = {"reply": "Nice!", "translation": "不错！",
                  "correction": {"corrected": "I like it.", "reason": "主谓一致"}}
        env = dict(NEXIS_CHAT_URL="https://model.invalid/v1/chat/completions",
                   NEXIS_CHAT_MODEL="test", NEXIS_CHAT_KEY="test-key", NEXIS_LOCAL_AI="0")
        with patch.dict(os.environ, **env), patch("coach.build_opener") as opener:
            self.chat("messages", {"text": "A test"})
            opener.assert_not_called()
            stream = opener.return_value.open.return_value.__enter__.return_value
            stream.read.return_value = json.dumps({"choices": [{"message": {"content": json.dumps(answer)}}]}).encode()
            turn = self.chat("messages", {"text": "I likes it.", "useModel": True})
            self.assertEqual(turn["assistantMessage"]["engine"], "model")
            self.assertEqual(turn["userMessage"]["correction"], answer["correction"])
            req = opener.return_value.open.call_args.args[0]
            self.assertEqual(req.get_header("Authorization"), "Bearer test-key")
            self.assertIn(b"Coffee", req.data)
            self.assertNotIn(self.phone.encode(), req.data)
            self.assertNotIn(self.token.encode(), req.data)
            stream.read.return_value = b'{}'
            result = self.chat("messages", {"text": "Hello", "useModel": True})
            self.assertEqual(result["assistantMessage"]["engine"], "fallback")
            opener.return_value.open.side_effect = TimeoutError()
            result = self.chat("messages", {"text": "I am agree", "useModel": True})
            self.assertEqual(result["userMessage"]["correction"]["corrected"], "I agree")

    def test_grammar_avoids_common_false_positives(self):
        from coach import correction
        for text in ("Does she have coffee?", "Did he go?", "Did I go yesterday?", "I am like my father.", "I went home yesterday.", "我喜欢散步。"):
            self.assertIsNone(correction(text))
        self.assertEqual(correction("He go to school yesterday.")["corrected"], "He went to school yesterday.")
        self.assertEqual(correction("She don't like tea.")["corrected"], "She doesn't like tea.")
        self.assertEqual(correction("I want practice English.")["corrected"], "I want to practice English.")

    def test_mood_detection_override_and_opt_out(self):
        self.login()
        self.chat("start", {})
        for text, mood in (("I am not tired.", None), ("Are you happy?", None),
                           ("我现在很紧张", "anxious"), ("I feel sad, but now I am happy", "happy"),
                           ("好累", "tired"), ("😢", "sad"), ("I am furious", "angry")):
            msg = self.chat("messages", {"text": text})["userMessage"]
            self.assertEqual(msg["mood"], mood)
        change = {"messageId": msg["messageId"], "mood": "happy"}
        self.chat("mood", {**change, "mood": "unknown"}, 400)
        self.chat("mood", change)
        self.assertEqual(self.chat("session")["messages"][-2]["mood"], "happy")
        self.chat("preferences", {"mood": "false"}, 400)
        off = self.chat("preferences", {"mood": False})
        self.assertTrue(all("mood" not in m for m in off["messages"]))
        self.chat("mood", change, 400)
        self.assertIsNone(self.chat("messages", {"text": "I'm tired."})["userMessage"]["mood"])

    def test_daily_welcome_quiet_hours_dismiss_and_preferences(self):
        self.login()
        self.customize("小桃")

        def visit(day, hour):
            with patch("companion.datetime") as clock:
                clock.now.return_value = datetime(2026, 3, day, hour, tzinfo=timezone.utc)
                return self.chat("start", {"offsetMinutes": 480})["welcome"]

        self.assertIsNone(visit(1, 14))  # 22:00
        self.assertIsNone(visit(1, 22))
        morning = visit(1, 23)
        self.assertIn("早上好，小桃", morning["text"])
        self.assertEqual(visit(2, 0), morning)
        self.chat("dismiss", {})
        self.assertIsNone(visit(2, 9))
        self.chat("messages", {"text": "I am excited!"})
        self.assertIn("好消息", visit(3, 10)["text"])
        self.chat("preferences", {"greetings": False})
        self.assertIsNone(visit(4, 1))
        self.assertEqual(self.chat("session")["bond"]["points"], 3)

    def test_timeline_pin_memory_milestone_and_clear(self):
        self.login()
        initial = self.chat("start", {})["timeline"]
        self.assertEqual([e["kind"] for e in initial], ["first"])
        self.chat("pin", {"messageId": "missing"}, 400)
        for i in range(4):
            reply = self.chat("messages", {"text": f"Let's talk {i}"})
        pin = {"messageId": reply["userMessage"]["messageId"]}
        self.chat("pin", pin)
        self.chat("pin", pin)
        note = self.chat("remember", {"text": "Coffee"})["memories"][0]
        edited = self.chat("remember", {"memoryId": note["id"], "text": "Tea"})
        self.assertEqual([e["text"] for e in edited["timeline"] if e["kind"] == "note"], ["Tea"])
        self.chat("forget", {"memoryId": note["id"]})
        self.chat("clear", {})
        events = self.chat("session")["timeline"]
        self.assertCountEqual([e["kind"] for e in events], ["first", "level", "pin"])
        self.assertIn(initial[0], events)
        saved = next(e for e in events if e["kind"] == "pin")
        self.assertEqual(saved["reply"], reply["assistantMessage"]["text"])
        self.assertNotIn(saved, self.chat("unpin", pin)["timeline"])

    def test_vocabulary_matches_phrases_aliases_and_boundaries(self):
        words = app.vocabulary.extract("a little split, LIT lit! No   cap. iced coffee, 木漏れ日, 대박, 파이팅!")
        self.assertEqual([w["term"] for w in words], ["lit", "no cap", "木漏れ日", "대박", "화이팅", "iced coffee"])
        self.assertFalse(app.vocabulary.extract("a little split glitter"))
        self.assertEqual(app.vocabulary.extract("推し活")[0]["term"], "推し活")
        self.assertEqual(app.vocabulary.extract("ＹＡＢＡＩ")[0]["key"], "ja:やばい")
        self.assertEqual(app.vocabulary.extract("Iced latte")[0]["type"], "phrase")

    def test_wordbook_persistence_scope_and_review(self):
        self.login()
        with patch.object(app.chat, "today", return_value="2026-12-31"):
            start = self.chat("start", {})
            session = dict(sessionId=start["sessionId"])
            self.assertFalse(start["vocabulary"]["saved"])
            result = self.chat("messages", dict(text="Serendipity! No cap."))
            msg = result["userMessage"]
            self.assertEqual(msg["words"][0]["type"], "rare")
            save = dict(**session, op="save", messageId=msg["messageId"], key="en:serendipity", meaning="forged")
            self.chat("vocabulary", {**save, "key": "en:lit"}, 400)
            self.chat("vocabulary", {**save, "messageId": "stale"}, 400)
            self.chat("vocabulary", {**save, "key": []}, 400)
            self.chat("vocabulary", {**save, "sessionId": "stale"}, 409)
            saved = self.chat("vocabulary", save)
            self.assertEqual(saved, self.chat("vocabulary", save))
            self.assertEqual(saved["due"], 1)
            self.assertNotIn("items", saved)
            self.assertEqual(self.chat("session")["bond"]["points"], result["bond"]["points"])
            cleared = self.chat("clear", session)
            session.update(sessionId=cleared["sessionId"])
            listing = dict(**session, op="list")
            row = self.chat("vocabulary", listing)["items"][0]
            self.assertEqual(row["example"], msg["text"])
            self.assertNotEqual(row["meaning"], "forged")
            self.assertEqual(cleared["vocabulary"], saved)
            review = dict(**session, op="review", key=row["key"], known=True)
            self.chat("vocabulary", {**review, "known": 1}, 400)
            first = self.chat("vocabulary", review)
            self.assertEqual(first["items"][0]["next"], "2027-01-01")
            self.assertEqual(first, self.chat("vocabulary", review))
            self.assertEqual(first["due"], 0)
        with patch.object(app.chat, "today", return_value="2027-01-03"):
            self.assertEqual(self.chat("vocabulary", review)["items"][0]["next"], "2027-01-05")
        with patch.object(app.chat, "today", return_value="2027-01-05"):
            retry = self.chat("vocabulary", {**review, "known": False})
            self.assertEqual(retry["items"][0]["stage"], 0)
            self.assertEqual(retry["due"], 1)
        self.phone = "10000000002"
        self.login()
        other = self.chat("start", {})
        self.assertFalse(other["vocabulary"]["saved"])
        self.chat("vocabulary", {**save, "sessionId": other["sessionId"]}, 400)

    def test_wordbook_custom_and_remove(self):
        self.login()
        session = dict(sessionId=self.chat("start", {})["sessionId"])
        custom = dict(**session, op="custom", lang="en", term="  Dewdrop ", meaning="露珠")
        for invalid in (dict(lang="xx"), dict(term=" "), dict(meaning="a"*121), dict(op="unknown")):
            self.chat("vocabulary", {**custom, **invalid}, 400)
        result = self.chat("vocabulary", custom)
        self.assertEqual(result["saved"], ["en:dewdrop"])
        self.chat("vocabulary", {**custom, "term": "DEWDROP"}, 400)
        self.assertEqual(self.chat("vocabulary", dict(**session, op="remove", key="en:dewdrop"))["items"], [])

    def test_voice_vocabulary_retry_and_save(self):
        self.login()
        session = dict(sessionId=self.chat("start", {})["sessionId"])
        path = self.user + "/call/"
        self.chat("preferences", {"autoWords": "off"}, 400)
        self.chat("preferences", {"autoWords": False})
        start = self.request(path + "start", session)
        self.assertFalse(start["autoWords"])
        self.assertEqual(start["saved"], [])
        call = dict(sessionId=start["sessionId"])
        body = dict(**call, clientId="t1", transcript="대박! No cap, no cap.")
        self.request(path + "stream-turn", dict(**body, isFinal=False))
        self.assertEqual(self.request(path + "vocab-summary")["count"], 0)
        final = self.request(path + "stream-turn", body)
        self.assertEqual(final, self.request(path + "stream-turn", body))
        words = final["newVocab"]
        self.assertEqual(len(words), self.request(path + "vocab-summary")["count"])
        self.assertEqual(len(words), len(self.request(path + "session")["vocabTimeline"]))
        self.assertEqual(words[0]["term"], "대박")
        self.chat("vocabulary", dict(**session, op="save", messageId=words[0]["messageId"], key=words[0]["key"]))
        self.request(path + "end", call)
        self.assertEqual(self.chat("start", {})["vocabulary"]["saved"], ["ko:대박"])

    def test_contextual_glosses_and_personal_reencounters(self):
        words = app.vocabulary
        for text, key, expected in (
            ("The party was lit!", "en:lit", "气氛"), ("I lit a candle.", "en:lit", "点燃"),
            ("My soup is salty.", "en:salty", "咸"), ("Still salty about losing?", "en:salty", "不服气"),
            ("やばい、遅刻しそう", "ja:やばい", "糟了"), ("ヤバい、最高！", "ja:やばい", "夸赞"),
            ("영화 보고 싶어", "ko:보고 싶어", "作品"), ("네가 보고 싶어", "ko:보고 싶어", "想念"),
        ):
            entry = next(w for w in words.extract(text) if w["key"] == key)
            self.assertIn(expected, entry["meaning"])
            self.assertEqual(entry["origin"], "context")
        self.assertNotIn("origin", words.extract("lit")[0])
        self.login()
        session = dict(sessionId=self.chat("start", {})["sessionId"])
        self.chat("vocabulary", dict(**session, op="custom", lang="en", term="dew", meaning="露珠"))
        self.assertFalse(self.chat("messages", dict(text="dewdrop"))["userMessage"]["words"])
        msg = self.chat("messages", dict(text="Dew at dawn."))["userMessage"]
        row = msg["words"][0]
        self.assertEqual((row["origin"], row["meaning"], row["due"]), ("book", "露珠", True))
        self.assertNotIn("example", row)
        removed = self.chat("vocabulary", dict(**session, op="remove", key="en:dew"))
        self.assertFalse(removed["hints"][msg["messageId"]])
        self.assertFalse(self.chat("session")["messages"][-2]["words"])

    def test_reuse_is_topical_spaced_and_does_not_grade(self):
        self.login()
        session = dict(sessionId=self.chat("start", {})["sessionId"])
        msg = self.chat("messages", {"text": "Petrichor"})["userMessage"]
        self.chat("vocabulary", dict(**session, op="save", key="en:petrichor", messageId=msg["messageId"]))
        prompt = {"text": "It rained last night."}
        self.chat("preferences", {"reuseWords": False})
        self.assertNotIn("practiceKey", self.chat("messages", prompt)["assistantMessage"])
        self.chat("preferences", {"reuseWords": True})
        for text in ("A new book", "I'm sad about the rain", "What do you remember about me?"):
            self.assertNotIn("practiceKey", self.chat("messages", {"text": text})["assistantMessage"])
        first = self.chat("messages", dict(**prompt, clientId="practice"))
        retry = self.chat("messages", dict(**prompt, clientId="practice"))
        self.assertEqual(first["messages"], retry["messages"])
        reply = first["assistantMessage"]
        self.assertIn("petrichor", reply["text"])
        self.assertEqual(reply["words"][0]["key"], "en:petrichor")
        self.assertTrue(reply["words"][0]["due"])
        self.assertEqual(first["vocabulary"]["due"], 1)
        for _ in range(3):
            self.assertNotIn("practiceKey", self.chat("messages", prompt)["assistantMessage"])
        self.chat("vocabulary", dict(**session, op="review", key="en:petrichor", known=True))
        self.assertNotIn("practiceKey", self.chat("messages", prompt)["assistantMessage"])

    def test_reuse_multilingual_and_catalog(self):
        practice = app.chat.practice
        for key, (_, line, _) in practice.TOPICS.items():
            self.assertIn(key, [w["key"] for w in app.vocabulary.extract(line)])
        for lang, term, text in (("ja-JP", "木漏れ日", "公園へ行く"), ("ko-KR", "윤슬", "바다에 가자")):
            item = dict(app.vocabulary.extract(term)[0], next="2027-01-01")
            state = dict(prefs={}, messages=[], wordbook={item["key"]: item})
            selection = practice.choose(state, lang, text, "2027-01-02", False)
            self.assertIn(term, selection["line"][0])
            self.assertIsNone(practice.choose(state, "en-US", text, "2027-01-02", True))

    def test_ai_glosses_validate_source_persist_and_save(self):
        self.login()
        session = dict(sessionId=self.chat("start", {})["sessionId"])
        env = dict(NEXIS_CHAT_URL="https://model.invalid/v1/chat/completions",
                   NEXIS_CHAT_MODEL="test", NEXIS_LOCAL_AI="0")
        answer = dict(reply="Did you see the lighthouse?", translation="你看到灯塔了吗？", glosses=[
            dict(source="user", term="lit", meaning="错误的子串"),
            dict(source="user", term="invisible", meaning="未出现"),
            dict(source="reply", term="lighthouse", meaning="灯塔"),
            dict(source="user", term="drizzle", meaning="毛毛雨"),
            dict(source="user", term="little", meaning="x"*200),
            dict(source="reply", term="see", meaning="<script>文本</script>"),
        ])
        with patch.dict(os.environ, **env), patch("coach.build_opener") as opener:
            stream = opener.return_value.open.return_value.__enter__.return_value
            stream.read.return_value = json.dumps({"choices": [{"message": {"content": json.dumps(answer)}}]}).encode()
            body = dict(text="A little drizzle.", useModel=True, clientId="ai1")
            turn = self.chat("messages", body)
            self.assertEqual(turn["assistantMessage"]["engine"], "model")
            self.assertEqual([w["term"] for w in turn["userMessage"]["words"]], ["drizzle"])
            self.assertEqual([w["term"] for w in turn["assistantMessage"]["words"]], ["lighthouse"])
            self.assertEqual(self.chat("messages", body)["messages"], turn["messages"])
            self.assertEqual(opener.return_value.open.call_count, 1)
            self.chat("vocabulary", dict(**session, op="save", messageId=turn["userMessage"]["messageId"],
                                         key="en:drizzle", meaning="forged"))
            row = self.chat("vocabulary", dict(**session, op="list"))["items"][0]
            self.assertEqual((row["origin"], row["meaning"], row["example"]), ("ai", "毛毛雨", body["text"]))
            self.assertEqual(self.chat("messages", {"text": "Drizzle!"})["userMessage"]["words"][0]["origin"], "book")
            answer["glosses"] = {"malformed": True}
            stream.read.return_value = json.dumps({"choices": [{"message": {"content": json.dumps(answer)}}]}).encode()
            self.assertEqual(self.chat("messages", dict(text="hi", useModel=True))["assistantMessage"]["engine"], "model")

    def test_local_sense_is_bounded_and_independent_of_dialogue(self):
        self.login()
        self.chat("start", {})
        self.chat("remember", {"text": "confidential note"})
        sentence = "We walked along the river bank."
        model_answer = json.dumps(dict(reply="That sounds nice!", translation="听起来不错！"))
        with patch.dict(os.environ, NEXIS_LOCAL_AI="1", NEXIS_CHAT_URL="http://127.0.0.1:8123/chat",
                        NEXIS_CHAT_MODEL="test"), patch("coach.completion") as complete:
            standalone = self.chat("messages", dict(text="Petrichor.", useModel=True))
            self.assertIn("come across", standalone["assistantMessage"]["text"])
            complete.assert_not_called()
            complete.side_effect = ["B", model_answer]
            turn = self.chat("messages", dict(text=sentence, useModel=True))
            term = turn["userMessage"]["words"][0]
            self.assertEqual((term["origin"], term["meaning"]), ("ai", "河岸"))
            self.assertNotIn("confidential note", str(complete.call_args_list[0]))
            self.assertEqual(complete.call_args_list[0].args[-1], 3)
            for failure in ("C", "not an answer", TimeoutError()):
                complete.side_effect = [failure, model_answer]
                turn = self.chat("messages", dict(text=sentence, useModel=True))
                self.assertEqual(turn["assistantMessage"]["engine"], "model")
                self.assertEqual(turn["userMessage"]["words"][0]["meaning"], "银行；河岸")
            complete.side_effect = ["A", TimeoutError()]
            turn = self.chat("messages", dict(text="I went to the bank.", useModel=True))
            self.assertEqual(turn["assistantMessage"]["engine"], "fallback")
            self.assertEqual(turn["userMessage"]["words"][0]["meaning"], "银行")
            self.assertIn("long wait", turn["assistantMessage"]["text"])
            complete.side_effect = ["B", json.dumps(dict(reply=sentence + " Yes!", translation="好的"))]
            turn = self.chat("messages", dict(text=sentence, useModel=True))
            self.assertIn("across the water", turn["assistantMessage"]["text"])

    def test_short_korean_words_and_whole_sentence_guard(self):
        self.assertEqual(app.vocabulary.extract("정말 눈물이 나서 말없이 차분해졌어"), [])
        self.assertEqual(app.vocabulary.extract("눈이 내려요")[0]["meaning"], "雪")
        self.assertEqual(app.vocabulary.extract("사과를 먹었어")[0]["meaning"], "苹果")
        self.assertEqual(app.vocabulary.extract("あの山は高い。")[0]["meaning"], "高度高")
        self.assertFalse(app.vocabulary.checked_glosses(
            [{"term": "It rained last night", "meaning": "昨晚下雨了"}], "It rained last night.", "en"))

    def test_model_practice_excludes_notes_and_handles_unused_target(self):
        self.login()
        session = dict(sessionId=self.chat("start", {})["sessionId"])
        msg = self.chat("messages", {"text": "A private story about petrichor."})["userMessage"]
        self.chat("vocabulary", dict(**session, op="save", key="en:petrichor", messageId=msg["messageId"]))
        self.chat("vocabulary", dict(**session, op="custom", term="privateword", meaning="private note", lang="en"))
        self.chat("clear", session)
        with patch.dict(os.environ, NEXIS_CHAT_URL="https://model.invalid/v1/chat/completions",
                        NEXIS_CHAT_MODEL="test"), patch("coach.build_opener") as opener:
            stream = opener.return_value.open.return_value.__enter__.return_value
            stream.read.return_value = json.dumps({"choices": [{"message": {"content":
                json.dumps({"reply": "How was it?", "translation": "怎么样？"})}}]}).encode()
            resp = self.chat("messages", {"text": "It rained.", "useModel": True})
            prompt = json.loads(opener.return_value.open.call_args.args[0].data)["messages"][0]["content"]
            self.assertIn("petrichor", prompt)
            for personal in ("private story", "privateword", "private note"):
                self.assertNotIn(personal, prompt)
            self.assertNotIn("practiceKey", resp["assistantMessage"])
            self.assertEqual(resp["vocabulary"]["due"], 2)

    def test_voice_partial_final_retry_and_hangup(self):
        self.login()
        chat_id = self.chat("start", {})["sessionId"]
        path = self.user + "/call/"
        self.request(path + "start", {"sessionId": "stale"}, 409)
        call_id = self.request(path + "start", {"sessionId": chat_id})["sessionId"]
        call = {"sessionId": call_id}
        endpoint = path + "stream-turn"
        self.request(endpoint, {**call, "transcript": "I go", "isFinal": False})
        self.assertEqual(len(self.chat("session")["messages"]), 1)
        self.request(endpoint, {**call, "transcript": "no ID"}, 400)
        data = dict(**call, clientId="turn1", isFinal=True, transcript=" I go to school yesterday. ")
        turn = self.request(endpoint, data)["turn"]
        self.assertEqual(turn["correction"]["corrected"], "I went to school yesterday.")
        self.assertEqual(self.request(endpoint, data)["turn"], turn)
        self.request(endpoint, {**data, "transcript": "other"}, 409)
        self.assertEqual(self.chat("session")["bond"]["points"], 3)
        self.request(endpoint, {**data, "clientId": "turn2", "transcript": "I am tired"})
        self.assertEqual(self.request(path + "session")["turns"][-1]["mood"], "tired")
        self.chat("preferences", {"mood": False})
        self.assertNotIn("mood", self.request(path + "session")["turns"][-1])
        self.request(path + "end", call)
        self.request(path + "end", call)
        self.request(endpoint, data, 409)
        history = self.chat("session")
        self.assertEqual(len(history["messages"]), 5)
        self.assertEqual([e["turns"] for e in history["timeline"] if e["kind"] == "call"], [2])

    def test_voice_isolation_empty_call_and_clear(self):
        self.login()
        path = self.user + "/call/"
        start = {"sessionId": self.chat("start", {})["sessionId"]}
        old = self.request(path + "start", start)
        self.request(path + "end", old)
        self.assertEqual(len(self.chat("session")["timeline"]), 1)
        new = self.request(path + "start", start)
        self.request(path + "end", old, 409)
        self.assertNotIn("owner", self.request(path + "session"))
        app.CODES_BY_PHONE.clear()  # Simulate a second device after the OTP cooldown.
        self.login()
        self.request(path + "session", status=404)
        self.request(path + "vocab-summary", status=404)
        self.request(path + "end", new, 409)
        self.request(path + "stream-turn", {**new, "clientId": "1", "transcript": "hello"}, 409)
        latest = self.request(path + "start", start)
        self.chat("clear", start)
        self.request(path + "end", latest, 409)
        self.assertEqual(len(self.chat("session")["timeline"]), 1)

    def test_remote_push_opt_in_scope_and_logout(self):
        self.login()
        url = self.user + "/push"
        registration = dict(token="ExpoPushToken[testing_only]", hour=20, offsetMinutes=480)
        with patch.dict(os.environ, NEXIS_EXPO_PUSH="0"):
            self.request(url, registration, 400)
            self.assertEqual(self.request(url), {"available": False, "hour": None})
        with patch.dict(os.environ, NEXIS_EXPO_PUSH="1"):
            for invalid in (dict(hour=23), dict(offsetMinutes=999), dict(token="https://example.com")):
                self.request(url, {**registration, **invalid}, 400)
            self.assertEqual(self.request(url, registration), {"available": True, "hour": 20})
            self.request("users/other/push", {"hour": None}, 403)
            self.assertIsNone(self.request(url, {"hour": None})["hour"])
            self.request(url, registration)
            self.request(self.user + "/logout", {})
            self.request(url, status=401)
            self.assertIsNone(app.push.status(self.user.split("/")[-1])["hour"])

    @patch.dict(os.environ, NEXIS_EXPO_PUSH="1")
    def test_remote_push_local_window_receipt_and_dedup(self):
        self.login()
        url = self.user + "/push"
        registration = dict(token="ExponentPushToken[testing_only]", hour=8, offsetMinutes=480)
        self.request(url, registration)
        self.chat("start", {})
        self.chat("remember", {"text": "private memory"})
        with patch("push.post") as post:
            post.return_value = [{"status": "ok", "id": "ticket"}]
            for hour, minute in ((23, 59), (0, 15)):
                app.push.dispatch(datetime(2026, 5, 2, hour, minute, tzinfo=timezone.utc))
            post.assert_not_called()
            now = datetime(2026, 5, 3, 0, 1, tzinfo=timezone.utc)
            app.push.dispatch(now)
            app.push.dispatch(now)
            post.assert_called_once()
            self.assertEqual(post.call_args.args[0], "send")
            message = post.call_args.args[1][0]
            self.assertEqual(message["to"], registration["token"])
            self.assertNotIn("private memory", str(message))
            self.assertNotIn(self.phone, str(message))
            post.return_value = {"ticket": {"status": "error", "details": {"error": "DeviceNotRegistered"}}}
            app.push.dispatch(now.replace(minute=17))
            post.assert_called_with("getReceipts", {"ids": ["ticket"]})
            self.assertIsNone(self.request(url)["hour"])

    @patch.dict(os.environ, NEXIS_EXPO_PUSH="1")
    def test_push_recent_chat_and_timeout(self):
        self.login()
        self.request(self.user + "/push", dict(token="ExpoPushToken[testing_only]", hour=13, offsetMinutes=0))
        self.chat("start", {})
        with patch("chat.now_iso", return_value="2026-05-01T12:48:00Z"):
            self.chat("messages", {"text": "Hello"})
        with patch("push.post", side_effect=TimeoutError) as post:
            now = datetime(2026, 5, 1, 13, 0, tzinfo=timezone.utc)
            app.push.dispatch(now)
            post.assert_not_called()
            app.push.dispatch(now.replace(day=2))
            app.push.dispatch(now.replace(day=2, minute=5))
            post.assert_called_once()
            self.request(self.user + "/push", {"hour": None})
            app.push.dispatch(now.replace(day=3))
            post.assert_called_once()

    def test_layered_outfits_and_restore_original(self):
        self.login()
        self.customize("晨")
        self.chat("start", {})
        url = self.user + "/closet/"
        worn = None
        for item in self.request(url + "items")["items"]:
            change = {"itemCode": item["itemCode"]}
            preview = self.request(url + "try-on", change)
            self.assertEqual(preview["avatarCode"], "gentle_researcher")
            self.assertEqual(preview["renderEngine"], "nexis-layers-v1")
            self.assertEqual(self.chat("session")["companion"]["worn"], worn)
            if not item["isOwned"]:
                self.request(url + "wear", change, 402)
                app.economy.award(self.user.split("/")[-1], item["heartCost"], "test_unlock", item["itemCode"])
                self.request(url + "unlock", change)
            self.request(url + "wear", change)
            worn = change["itemCode"]
            self.assertEqual(self.chat("session")["companion"]["worn"], worn)
        self.request(url + "wear", {}, 404)
        self.request(url + "wear", {"itemCode": None})
        self.assertIsNone(self.chat("session")["companion"]["worn"])
        self.assertIsNone(app.storage.restore(self.phone)[1])
        self.request(url + "preview", status=404)

    def test_journey_progress_retry_and_keepsake(self):
        self.login()
        first = self.chat("start", {})
        begin = self.chat("journey", {})
        self.assertEqual(begin["practiced"], 0)
        self.assertNotIn("pattern", begin["trips"][0]["lines"][0])
        self.chat("journey", dict(trip="train", step=2, text="Let's visit the lighthouse."), 400)
        self.chat("journey", dict(trip=[], step=True, text="Hi"), 400)
        self.chat("journey", dict(trip="train", step=0, text=""), 400)
        ticket = dict(trip="train", step=0, text="Two tickets, please!")
        wrong = self.chat("journey", {**ticket, "text": "Yesterday I go to school."})
        self.assertFalse(wrong["exercise"]["matched"])
        self.assertIn("went", wrong["exercise"]["fix"]["corrected"])
        self.chat("journey", ticket)
        self.assertEqual(self.chat("journey", ticket)["practiced"], 1)
        self.chat("journey", dict(trip="train", step=1, text="I'd prefer an aisle seat."))
        last = dict(trip="train", step=2, text="Let's visit the lighthouse.")
        end = self.chat("journey", last)
        self.assertEqual(end["trips"][0]["card"][0], "灯塔来信")
        self.assertEqual(end["messages"], first["messages"])
        self.assertEqual(end["bond"]["points"], 0)
        repeat = self.chat("journey", {**last, "text": "Let's go to the beach."})
        self.assertEqual(end["timeline"], repeat["timeline"])
        self.assertEqual(len([e for e in end["timeline"] if e["kind"] == "trip"]), 1)
        self.assertEqual(self.chat("clear", {})["practiced"], 3)
        self.chat("journey", {**ticket, "sessionId": first["sessionId"]}, 409)
        self.assertNotIn(ticket["text"], str(app.storage.load_chat(self.user.split("/")[-1])))
        self.phone = "10000000002"
        self.login()
        self.assertEqual(self.chat("start", {})["practiced"], 0)

    def test_journey_samples_all_work_and_no_unearned_progress(self):
        self.login()
        self.chat("start", {})
        data = self.chat("journey", {})
        for trip in data["trips"]:
            for i, line in enumerate(trip["lines"]):
                step = dict(trip=trip["key"], step=i)
                miss = self.chat("journey", {**step, "text": "Not sure."})
                self.assertFalse(miss["exercise"]["matched"])
                data = self.chat("journey", {**step, "text": line["sample"]})
                self.assertTrue(data["exercise"]["matched"], line)
        self.assertEqual(data["practiced"], 9)
        self.assertEqual([x["card"][0] for x in data["trips"]], ["潮汐邮戳", "窗上的小画", "周末的约定"])

    def test_review_schedule_retries_and_legacy_account(self):
        self.login()
        self.chat("start", {})
        ticket = dict(trip="train", step=0, text="Two tickets, please!")
        with patch("chat.today", return_value="2026-03-01") as clock:
            miss = self.chat("journey", {**ticket, "text": "Not sure."})
            self.assertTrue(miss["growth"]["rows"][0]["retry"])
            first = self.chat("journey", ticket)
            self.assertEqual(first["growth"]["rows"][0]["due"], "2026-03-02")
            self.assertFalse(first["growth"]["rows"][0]["retry"])
            self.assertNotIn("reviewed", self.chat("journey", ticket)["exercise"])
            for count, (day, due) in enumerate([(2, "2026-03-04"), (4, "2026-03-08"), (9, None)], 1):
                clock.return_value = f"2026-03-{day:02}"
                miss = self.chat("journey", {**ticket, "text": "Not sure."})
                row = miss["growth"]["rows"][0]
                self.assertTrue(row["retry"] and row["ready"])
                self.assertEqual(row["reviews"], count - 1)
                ok = self.chat("journey", ticket)
                self.assertTrue(ok["exercise"]["reviewed"])
                repeat = self.chat("journey", ticket)
                self.assertEqual(repeat["practiced"], 1)
                row = repeat["growth"]["rows"][0]
                self.assertEqual((row["reviews"], row["due"], row["ready"]), (count, due, False))
            user = self.user.split("/")[-1]
            old = app.storage.load_chat(user)
            old.pop("practice")
            app.storage.save_chat(user, old)
            row = self.chat("journey", {})["growth"]["rows"][0]
            self.assertTrue(row["passed"] and row["ready"])
            self.assertIsNone(row["last"])
            self.assertTrue(self.chat("journey", ticket)["exercise"]["reviewed"])

    def test_dates_require_progress_and_preserve_story(self):
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        hero = "gentle_researcher"
        theme = dict(action="theme", hero=hero, scene="tokyo")
        first = dict(action="choose", hero=hero, scene="tokyo", stage=0, option=1)
        second = dict(first, stage=1, path=1, option=0)
        start = self.chat("journey", {})
        self.assertNotIn("intro", start["growth"]["dates"][0])
        self.chat("journey", theme, 400)
        self.chat("journey", first, 400)
        for trip in start["trips"]:
            for i, line in enumerate(trip["lines"]):
                data = self.chat("journey", dict(trip=trip["key"], step=i, text=line["sample"]))
        self.assertEqual([d["unlocked"] for d in data["growth"]["dates"]], [True, False, False])
        self.chat("journey", dict(first, scene="paris"), 400)
        self.chat("journey", dict(first, option=True), 400)
        self.chat("journey", second, 400)
        for idx, key in enumerate(["tokyo", "paris", "coast"]):
            self.chat("journey", dict(first, scene=key))
            self.chat("journey", dict(first, scene=key, option=0), 400)
            self.chat("journey", dict(second, scene=key, path=0), 400)
            partial = self.chat("journey", {})["growth"]["dates"][idx]
            self.assertEqual(partial["choices"], [1])
            self.assertIn("小桃", partial["letter"])
            self.assertNotIn("card", partial)
            done = self.chat("journey", dict(second, scene=key))
            retry = self.chat("journey", dict(second, scene=key))
            self.assertEqual(done["growth"], retry["growth"])
            self.assertEqual(done["timeline"], retry["timeline"])
            self.assertEqual(sum(t["score"] for t in done["growth"]["hero"]["traits"]), idx + 1)
            self.assertEqual(done["growth"]["dates"][idx]["trait"], ("体贴", "主动", "体贴")[idx])
            if idx < 2:
                card = done["growth"]["dates"][idx]["card"]
                self.assertIn(card[0], done["growth"]["dates"][idx + 1]["letter"])
        self.assertEqual(done["growth"]["stage"], "我们的地图")
        self.assertEqual(sum(e["kind"] == "date" for e in done["timeline"]), 3)
        self.chat("journey", theme)
        self.assertEqual(self.chat("clear", {})["scene"], "tokyo")
        self.assertEqual(self.chat("journey", {})["growth"]["visited"], 3)
        self.assertIsNone(self.chat("journey", dict(theme, scene=None))["scene"])
        self.assertEqual(self.chat("session")["bond"]["points"], 0)

    def test_character_choices_switching_and_daily_limits(self):
        self.login()
        self.chat("start", {})
        start = self.chat("journey", {})["growth"]
        code = start["hero"]["code"]
        daily = dict(action="accompany", hero=code, option=1, day=start["day"])
        self.chat("journey", dict(daily, day="1990-01-01"), 400)
        self.chat("journey", dict(daily, option=False), 400)
        day = self.chat("journey", daily)
        self.assertEqual(day, self.chat("journey", daily))
        self.chat("journey", dict(daily, option=0), 400)
        self.assertEqual(day["growth"]["hero"]["tendency"], "主动")
        self.assertTrue(day["growth"]["dates"][0]["unlocked"])
        self.assertIn("路线", day["growth"]["dates"][0]["letter"])
        self.assertEqual(day["practiced"], 0)
        self.chat("journey", dict(action="theme", scene="tokyo", hero=code))
        self.chat("journey", dict(trip="train", step=0, text="Two tickets, please!"))
        self.customize("小桃")
        self.chat("journey", daily, 400)
        new = self.chat("journey", {})
        self.assertIsNone(new["scene"])
        self.assertEqual(new["practiced"], 1)
        self.assertEqual(new["growth"]["hero"]["days"], 0)
        self.assertFalse(any(m["kind"] == "hero" for m in new["timeline"]))
        self.chat("journey", dict(daily, hero="gentle_researcher", option=2))
        self.assertFalse(any(m["kind"] == "level" for m in self.chat("messages", {"text": "Hi!"})["timeline"]))
        self.request(self.user + "/companion-customization", {
            "language": "en-US", "avatarCode": code, "personalityTags": ["gentle_kind"]})
        back = self.chat("journey", {})
        self.assertEqual(back["growth"]["hero"], day["growth"]["hero"])
        self.assertEqual(back["scene"], "tokyo")
        self.phone = "10000000002"
        self.login()
        self.chat("start", {})
        self.assertEqual(self.chat("journey", {})["growth"]["hero"]["days"], 0)

    def test_thirty_days_without_english_and_unlocked_diaries(self):
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        code = "gentle_researcher"
        with patch("chat.today") as clock:
            for n in range(1, 31):
                clock.return_value = f"2026-05-{n:02}"
                step = dict(action="accompany", hero=code, day=clock.return_value, option=n % 3)
                data = self.chat("journey", step)
                growth = data["growth"]
                pages = growth["hero"]["chapters"]
                self.assertEqual(sum(bool(p["text"]) for p in pages),
                                 sum(p["need"] <= n + growth["visited"] for p in pages))
                self.assertEqual([d["unlocked"] for d in growth["dates"]], [True, n >= 7, n >= 21])
                if n in (1, 7):
                    key = "tokyo" if n == 1 else "paris"
                    choice = dict(action="choose", scene=key, hero=code, stage=0, option=0)
                    self.chat("journey", choice)
                    self.chat("journey", dict(choice, stage=1, path=0))
            self.assertEqual(data["practiced"], 0)
            self.assertEqual(sum(m["kind"] == "hero" for m in data["timeline"]), 5)

    def test_all_mobile_diaries_and_branch_endings(self):
        import growth
        import hero
        self.assertEqual(set(hero.ARCS), set(app.MOBILE_TEMPLATES))
        self.assertEqual(len({situation for situation, choices in hero.DAYS if len(choices) == 3}), 30)
        self.assertEqual(len({page for title, pages in hero.ARCS.values() for page in pages}), 30)
        endings = set()
        for key in growth.DATES:
            for route in range(2):
                for option in range(2):
                    record = {"days": 21, "dates": {}}
                    for previous in growth.DATES:
                        if previous == key:
                            break
                        record["dates"][previous] = dict(at="2026-02-01", choices=[0, 0])
                    choice = dict(action="choose", scene=key, stage=0, option=route)
                    growth.choose(record, 0, choice)
                    growth.choose(record, 0, dict(choice, stage=1, option=option, path=route))
                    endings.add(growth.ending(key, record["dates"][key])[0])
                    self.assertEqual(sum(record["scores"]), 1)
        self.assertEqual(len(endings), 12)

    def test_career_order_album_favorites_and_retries(self):
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        event = dict(action="career", hero="gentle_researcher", stage=0, option=0)
        star = dict(action="favorite", hero=event["hero"], card="career-0", enabled=True)
        initial = self.chat("journey", {})["growth"]
        self.assertEqual(len(initial["cards"]), 17)
        self.assertFalse(any(c["unlocked"] or "text" in c for c in initial["cards"]))
        self.chat("journey", star, 400)
        self.chat("journey", dict(event, stage=1), 400)
        self.chat("journey", dict(event, stage=False), 400)
        self.chat("journey", dict(event, option=-1), 400)
        self.chat("journey", dict(event, hero="kr_college"), 400)
        data = self.chat("journey", event)
        self.assertEqual(data, self.chat("journey", event))
        self.assertEqual(data["relationship"]["stage"], "熟悉")
        self.assertEqual(data["growth"]["relationship"], data["relationship"])
        self.assertEqual(data["growth"]["career"]["skills"][0]["score"], 1)
        self.assertIsNone(data["growth"]["career"]["current"])
        self.assertEqual(data["bond"]["points"], 0)
        self.assertEqual(sum(m["kind"] == "career" for m in data["timeline"]), 1)
        self.chat("journey", dict(event, option=1), 400)
        self.chat("journey", dict(event, stage=1, points=30), 400)
        self.chat("journey", dict(star, enabled=1), 400)
        self.chat("journey", dict(star, card="career-1"), 400)
        self.chat("journey", dict(star, card=[]), 400)
        saved = self.chat("journey", star)
        self.assertEqual(saved, self.chat("journey", star))
        self.chat("clear", {})
        card = self.chat("journey", {})["growth"]["cards"][0]
        self.assertTrue(card["starred"])
        self.assertIn("校准", card["text"])
        self.assertIn("rings", card["english"])
        removed = self.chat("journey", dict(star, enabled=False))
        self.assertFalse(removed["growth"]["cards"][0]["starred"])
        self.assertTrue(removed["growth"]["cards"][0]["unlocked"])

    def test_legacy_saves_relationship_opt_in_and_scoping(self):
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        key = "gentle_researcher"
        accept = dict(hero=key, action="accept")
        self.chat("journey", accept, 400)
        uid = self.user.split("/")[-1]
        old = app.storage.load_chat(uid)
        old["heroes"] = {key: dict(days=29, scores=[10, 10, 10], latest=1,
                                   chapters={str(n): "2026-02-01" for n in (1, 3, 7, 14, 30)},
                                   dates={"tokyo": dict(choices=[1, 0], at="2026-02-01")})}
        app.storage.save_chat(uid, old)
        ready = self.chat("journey", {})["growth"]
        self.assertTrue(ready["relationship"]["pending"])
        self.assertEqual(ready["relationship"]["stage"], "心动")
        unlocked = {c["id"]: c for c in ready["cards"] if c["unlocked"]}
        self.assertEqual(len(unlocked), 9)
        self.assertIn("半场花雨", unlocked["date-tokyo"]["title"])
        self.assertNotIn("love-4", unlocked)
        after = self.chat("journey", accept)
        self.assertEqual(after, self.chat("journey", accept))
        self.assertEqual(after["relationship"]["stage"], "相伴")
        self.assertEqual(sum(m["kind"] == "relationship" for m in after["timeline"]), 1)
        favorite = dict(hero=key, action="favorite", card="love-4", enabled=True)
        self.chat("journey", favorite)
        self.request(self.user + "/companion-customization", dict(language="en-US",
                     avatarCode="artistic_musician", personalityTags=["gentle_kind"]))
        self.chat("journey", favorite, 400)
        empty = self.chat("journey", {})
        self.assertEqual(empty["relationship"]["stage"], "初识")
        self.assertFalse(any(c["starred"] or c["unlocked"] for c in empty["growth"]["cards"]))
        self.customize("小桃")
        self.assertEqual([c["id"] for c in self.chat("journey", {})["growth"]["cards"] if c["starred"]], ["love-4"])
        self.phone = "10000000002"
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        self.assertFalse(any(c["unlocked"] for c in self.chat("journey", {})["growth"]["cards"]))

    def test_every_career_route_and_stage_boundary(self):
        import album
        import career
        from itertools import product
        from types import SimpleNamespace
        self.assertEqual(set(career.ROUTES), set(app.MOBILE_TEMPLATES))
        for code, (_, _, roles, episodes) in career.ROUTES.items():
            persona = SimpleNamespace(avatar_code=code)
            self.assertEqual(len(episodes), len(career.GATES))
            for options in product(range(2), repeat=4):
                record = {}
                for i, option in enumerate(options):
                    record["scores"] = [career.GATES[i], 0, 0]
                    self.assertEqual(len(career.view(record, persona)["current"]["options"]), 2)
                    career.play(record, dict(stage=i, option=option))
                result = career.view(record, persona)
                winning = options[-1] if sum(options) == 2 else int(sum(options) > 2)
                self.assertEqual(result["role"], roles[winning])
                self.assertIsNone(result["current"])
                self.assertEqual([s["score"] for s in result["skills"]], [options.count(0), options.count(1)])
                for i, card in enumerate(album.cards(record, persona, [])[:4]):
                    self.assertIn(episodes[i][2+options[i]][1], card["text"])
        for points, stage in [(0, "初识"), (1, "熟悉"), (4, "暧昧"), (9, "心动"), (16, "恋爱"), (30, "相伴")]:
            record = {"scores": [points, 0, 0]}
            if points >= 16:
                self.assertTrue(album.relationship(record)["pending"])
                album.accept(record)
            self.assertEqual(album.relationship(record)["stage"], stage)

    def test_life_serial_all_routes_endings_and_rotating_schedules(self):
        from datetime import date, timedelta
        from types import SimpleNamespace
        import life
        self.assertEqual(set(life.STORIES), set(app.MOBILE_TEMPLATES))
        self.assertEqual(life.TOTAL, 30)
        origin = date(2026, 12, 1)
        day = origin.isoformat()
        scenes, endings, updates = set(), set(), set()
        for code in app.SUPPORTED_AVATAR_CODES:
            persona = SimpleNamespace(avatar_code=code, avatar_name="他")
            view = life.view({}, persona, day)
            self.assertEqual(len(view["pages"]), 1)
            self.assertEqual([s["hour"] for s in view["schedule"]], [7, 12, 14, 18])
            self.assertNotEqual(view["schedule"], life.schedule({}, persona, "2026-12-02"))
            for hour in (0, 6, 22, 23):
                self.assertEqual(life.activity({}, persona, day, hour), "休息中")
                self.assertIsNone(life.share({}, persona, day, hour))
            for slot in view["schedule"]:
                self.assertEqual(life.activity({}, persona, day, slot["hour"]), slot["task"])
            for option in (0, 1):
                record = {}
                for i in range(30):
                    current = (origin + timedelta(days=i)).isoformat()
                    today = life.view(record, persona, current)
                    self.assertEqual(len(today["pages"]), i+1)
                    self.assertIsNone(today["ending"])
                    page = today["pages"][-1]
                    scenes.add(page["text"])
                    selected = page["options"][option]
                    life.reply(record, dict(day=current, index=i, option=option), current)
                    result = life.view(record, persona, current)
                    self.assertEqual(result["pages"][-1]["choice"], selected)
                    self.assertNotIn("options", result["pages"][-1])
                    self.assertIsNone(life.share(record, persona, current, 13))
                self.assertEqual(len(list(life.moments(record, persona))), 1)
                endings.add(result["ending"])
                self.assertIsNone(life.share(record, persona, "2027-01-01", 8)["number"])
                self.assertEqual(len(life.view(record, persona, "2027-01-01")["pages"]), 30)
                for n in range(1, 5):
                    work = dict(career=[dict(option=option)]*n, careerDay=day)
                    updates.add(life.share(work, persona, "2026-12-02", 8)["text"])
                    self.assertEqual(life.activity(work, persona, day, 14), life.ROUTINES[life.route(persona)][1][option])
        self.assertEqual((len(scenes), len(endings), len(updates)), (180, 12, 48))

    def test_letter_retries_timezones_missed_days_and_hero_scope(self):
        self.login()
        self.customize("小桃")
        code = "gentle_researcher"
        with patch("chat.datetime") as clock:
            clock.now.side_effect = lambda tz: datetime(2026, 12, 1, 17, tzinfo=timezone.utc).astimezone(tz)
            session = self.chat("start", {"offsetMinutes": 480})
            sid = session["sessionId"]
            day = "2026-12-02"
            event = dict(action="letter", sessionId=sid, hero=code, day=day, index=0, option=1)
            for bad in (dict(day="2026-12-01"), dict(index=False), dict(index=1), dict(option=2),
                        dict(option=False), dict(hero="kr_college"), dict(sessionId="expired")):
                self.chat("journey", {**event, **bad}, 409 if "sessionId" in bad else 400)
            self.chat("journey", {k: v for k, v in event.items() if k != "sessionId"}, 400)
            saved = self.chat("journey", event)
            self.assertEqual(saved, self.chat("journey", event))
            self.assertEqual(saved["hearts"], session["hearts"])
            self.assertEqual(saved["relationship"], session["relationship"])
            self.assertEqual(saved["growth"]["hero"]["days"], 0)
            self.chat("journey", dict(event, option=0), 400)
            self.chat("journey", dict(event, index=1), 400)
            self.chat("journey", dict(event, day="2026-12-01", index=1, offsetMinutes=-480), 400)
        self.chat("clear", {})
        self.request(self.user + "/companion-customization", dict(language="en-US",
                     avatarCode="artistic_musician", personalityTags=["gentle_kind"]))
        self.assertEqual(self.chat("journey", {})["growth"]["life"]["completed"], 0)
        self.customize("小桃")
        with patch("chat.today", return_value="2027-01-03"):
            life = self.chat("journey", {"language": "ja-JP"})["growth"]["life"]
            self.assertEqual(len(life["pages"]), 2)
            self.assertEqual(life["pages"][0]["choice"], "带我一起去吧")
            self.assertIn("options", life["pages"][1])
        self.phone = "10000000002"
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        self.assertEqual(self.chat("journey", {})["growth"]["life"]["completed"], 0)

    def test_thirty_letters_and_secrets_with_late_conditions(self):
        from datetime import date, timedelta
        self.login()
        self.customize("小桃")
        sid = self.chat("start", {})["sessionId"]
        code = "gentle_researcher"
        event = dict(action="letter", hero=code, sessionId=sid)
        with patch("chat.today") as clock:
            for i in range(30):
                clock.return_value = (date(2026, 2, 1) + timedelta(days=i)).isoformat()
                req = dict(event, day=clock.return_value, index=i, option=i % 2)
                data = self.chat("journey", req)
                life = data["growth"]["life"]
                self.assertEqual(life["completed"], i + 1)
                self.assertEqual(len(life["pages"]), i + 1)
                self.assertEqual([bool(s["event"]) for s in life["secrets"]], [i >= 2, i >= 6, i >= 14])
                if i == 0:
                    self.chat("journey", dict(hero=code, action="career", stage=0, option=0))
                if i == 5:
                    trip = data["trips"][0]
                    for j, line in enumerate(trip["lines"]):
                        self.chat("journey", dict(trip=trip["key"], step=j, text=line["sample"]))
                if i == 13:
                    # Meet the date condition after letter 14. No second daily reply needed.
                    self.assertIsNone(life["secrets"][2]["event"])
                    for j in range(2):
                        data = self.chat("journey", dict(action="choose", hero=code, scene="tokyo",
                                                         stage=j, option=0, path=0))
                    self.assertIn("双人星座", data["growth"]["life"]["secrets"][2]["event"])
            self.assertIn("星图的下一页", life["ending"])
            self.assertEqual(self.chat("journey", req), data)
            self.assertEqual(sum(m["kind"] == "secret" for m in data["timeline"]), 3)
            self.assertEqual(sum(m["kind"] == "serial" for m in data["timeline"]), 1)
            self.chat("journey", dict(req, index=30), 400)
            self.assertEqual(self.chat("journey", {})["growth"]["life"], life)

    def test_private_work_update_next_morning_quiet_hours_and_opt_out(self):
        self.login()
        self.customize("小桃")
        with patch("companion.datetime") as clock, patch("chat.today") as date_clock:
            def visit(day, hour):
                date_clock.return_value = f"2026-07-{day:02d}"
                clock.now.return_value = datetime(2026, 7, day, hour, tzinfo=timezone.utc)
                return self.chat("start", {"offsetMinutes": 0})["welcome"]
            self.assertIsNone(visit(1, 6))
            self.assertEqual(visit(1, 7)["share"]["number"], 1)
            self.chat("journey", dict(hero="gentle_researcher", action="career", stage=0, option=0))
            self.assertIsNone(visit(1, 22))
            note = visit(2, 8)
            self.assertIn("寻星镜", note["share"]["text"])
            self.assertEqual(note, visit(2, 20))
            self.chat("dismiss", {})
            self.assertIsNone(visit(2, 21))
            self.chat("preferences", {"greetings": False})
            self.assertIsNone(visit(3, 8))
            self.chat("preferences", {"greetings": True})
            self.assertIsNotNone(visit(4, 8))
            self.request(self.user + "/companion-customization", dict(language="en-US",
                         avatarCode="jp_senior", personalityTags=["gentle_kind"]))
            self.assertIsNone(visit(4, 9))

    @patch.dict(os.environ, NEXIS_EXPO_PUSH="1")
    def test_life_remote_invite_has_no_private_data_and_respects_preferences(self):
        self.login()
        self.customize("小桃")
        self.chat("start", {})
        self.chat("remember", {"text": "secret memory"})
        self.request(self.user + "/push", dict(token="ExpoPushToken[testing_only]", hour=8, offsetMinutes=0))
        with patch("push.post", return_value=[{"status": "ok"}]) as post:
            now = datetime(2028, 5, 3, 8, 1, tzinfo=timezone.utc)
            app.push.dispatch(now)
            app.push.dispatch(now)
            post.assert_called_once()
            body = post.call_args.args[1][0]["body"]
            self.assertIn("寄往凌晨的星图", body)
            self.assertNotIn("小桃", body)
            self.assertNotIn("secret memory", body)
            self.chat("preferences", {"greetings": False})
            app.push.dispatch(now.replace(day=4))
            self.assertNotIn("星图", post.call_args.args[1][0]["body"])

    def test_live_schedule_text_and_offline_languages(self):
        import activity
        import life
        from datetime import date, timedelta
        from types import SimpleNamespace
        for code in life.ROUTINES:
            for i in range(28):
                day = (date(2026, 3, 2) + timedelta(days=i)).isoformat()
                record = {} if i < 7 else dict(career=[{"option": i % 2}])
                for item in life.schedule(record, SimpleNamespace(avatar_code=code), day):
                    self.assertIn(item["task"], activity.ACTIVITIES)
        for lang, query, expected in [("en-US", "What are you up to?", "winding down"),
                                      ("ja-JP", "今何してる？", "ひと休み"), ("ko-KR", "지금 뭐 해?", "쉬고")]:
            self.assertIn(expected, activity.answer(query, "休息中", lang)[0])
        self.assertIsNone(activity.answer("我现在在忙什么你知道吗", "休息中", "en-US"))
        self.login()
        self.customize("小桃")
        self.chat("start", {"offsetMinutes": 480})
        self.chat("journey", dict(action="career", stage=0, option=0, hero="gentle_researcher"))
        with patch("chat.datetime") as clock:
            clock.now.side_effect = lambda tz: datetime(2026, 3, 2, 6, tzinfo=timezone.utc).astimezone(tz)
            reply = self.chat("messages", {"text": "你在忙什么？"})["assistantMessage"]
            self.assertIn("장노출", reply["text"])
            self.assertIn("给长曝光照片除噪", reply["translation"])
            sid = self.chat("session")["sessionId"]
            call = self.request(self.user + "/call/start", {"sessionId": sid})
            result = self.request(self.user + "/call/stream-turn", dict(
                sessionId=call["sessionId"], clientId="schedule", transcript="지금 뭐 해?", isFinal=True))
            self.assertEqual(result["turn"]["assistantReply"], reply["text"])
