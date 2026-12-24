"""Exercise the real HTTP handler against a disposable local server."""
from contextlib import redirect_stdout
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
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER,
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
        for action in ("messages", "remember", "forget", "clear"):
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
        with patch("coach.respond", return_value=("Hi", "你好", None, "offline")) as reply:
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
