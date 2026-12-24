"""Exercise the real HTTP handler against a disposable local server."""
from contextlib import redirect_stdout
from http.client import HTTPConnection
from http.server import HTTPServer
import io
import json
import os
import re
import threading
import unittest
from unittest.mock import patch

import demo_server as app


class DemoTest(unittest.TestCase):
    def setUp(self):
        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.CODES_BY_PHONE,
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER,
                      app.USER_TRYON_PREVIEW_BY_USER, app.AI_CUSTOMIZE_RECORDS_BY_USER):
            store.clear()
        self.enterContext(patch.dict(os.environ, NEXIS_DEMO_OTP="1",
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
