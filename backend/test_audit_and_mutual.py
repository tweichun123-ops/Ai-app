"""Regression & integration tests for v0.6.0 audit hardening, JA/KO chat, and bidirectional nurturing."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import json
import os
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch

import chat
import demo_server as app


class AuditAndMutualTest(unittest.TestCase):
    def setUp(self):
        for store in (
            app.USERS_BY_PHONE,
            app.USERS_BY_ID,
            app.CODES_BY_PHONE,
            app.SESSIONS_BY_ID,
            app.USER_WORN_ITEM_BY_USER,
            app.CALL_SESSIONS_BY_USER,
            app.USER_TRYON_PREVIEW_BY_USER,
            app.AI_CUSTOMIZE_RECORDS_BY_USER,
        ):
            store.clear()
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(
            patch.dict(
                os.environ,
                NEXIS_DEMO_OTP="1",
                NEXIS_CHAT_URL="",
                NEXIS_DB=os.path.join(directory, "audit_mutual.sqlite3"),
                NEXIS_WEB_ORIGINS="http://localhost:8081",
            )
        )
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.JsonHandler)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.01,), daemon=True)
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)

    def raw_request(self, method, path, body_bytes=None, headers=None, token=None):
        conn = HTTPConnection(*self.server.server_address, timeout=5)
        req_headers = dict(headers or {})
        if token:
            req_headers["Authorization"] = "Bearer " + token
        try:
            conn.request(method, "/api/" + path, body_bytes, req_headers)
            response = conn.getresponse()
            raw = response.read()
            payload = json.loads(raw) if raw else {}
            return response.status, payload
        finally:
            conn.close()

    def request(self, path, data=None, token=None, headers=None, expected=200):
        body = None if data is None else json.dumps(data).encode("utf-8")
        status, payload = self.raw_request(
            "GET" if data is None else "POST",
            path,
            body_bytes=body,
            headers=headers,
            token=token,
        )
        self.assertEqual(status, expected, payload)
        return payload.get("data", {})

    def guest(self, **kwargs):
        data = self.request("auth/guest", {"quickStart": True, **kwargs})
        return data["session"]["access_token"], "users/" + data["user"]["user_id"], data["user"]["user_id"]

    def _run_pair(self, fn):
        barrier = threading.Barrier(2)

        def wrapped():
            barrier.wait(timeout=3)
            return fn()

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(wrapped)
            f2 = pool.submit(wrapped)
            return sorted([f1.result(), f2.result()], key=lambda x: x[0])

    def test_concurrent_wallet_and_growth_mutations_are_atomic(self):
        # 1) Concurrent buy_streak_freeze (100 hearts, cost 80 -> 1 succeeds, 1 fails, balance == 20)
        token, user_path, _uid = self.guest(language="en-US")
        results = self._run_pair(
            lambda: self.raw_request(
                "POST",
                user_path + "/growth/streak-freeze/buy",
                b"{}",
                token=token,
            )
        )
        self.assertEqual([r[0] for r in results], [200, 400], results)
        self.assertEqual(results[0][1]["data"]["hearts"], 20)

        # 2) Concurrent claim_checkin (1 succeeds, 1 fails 400, zero 500s)
        results = self._run_pair(
            lambda: self.raw_request(
                "POST",
                user_path + "/growth/checkin/claim",
                b"{}",
                token=token,
            )
        )
        self.assertEqual([r[0] for r in results], [200, 400], results)

        # 3) Concurrent redeem_referral (1 succeeds, 1 fails 400)
        _inv_token, inv_path, _inv_uid = self.guest(language="en-US")
        inv_code = self.request(inv_path + "/growth/referral", token=_inv_token)["inviteCode"]
        payload = json.dumps({"inviteCode": inv_code}).encode("utf-8")
        results = self._run_pair(
            lambda: self.raw_request(
                "POST",
                user_path + "/growth/referral/redeem",
                payload,
                token=token,
            )
        )
        self.assertEqual([r[0] for r in results], [200, 400], results)

    def test_request_body_size_and_content_length_guards(self):
        oversized = b"{" + (b"a" * (app.MAX_REQUEST_BODY_BYTES + 128)) + b"}"
        status, payload = self.raw_request("POST", "auth/guest", body_bytes=oversized)
        self.assertEqual(status, 413, payload)

        # Non-numeric Content-Length should return HTTP 400 cleanly
        conn = HTTPConnection(*self.server.server_address, timeout=5)
        try:
            conn.putrequest("POST", "/api/auth/guest")
            conn.putheader("Content-Length", "not-a-number")
            conn.endheaders()
            response = conn.getresponse()
            response.read()
            self.assertEqual(response.status, 400)
        finally:
            conn.close()

    def test_growth_dashboard_requires_demo_flag_or_admin_key(self):
        token, user_path, _uid = self.guest(language="en-US")
        env = dict(os.environ)
        env.pop("NEXIS_DEMO_OTP", None)
        env.pop("NEXIS_DEMO_DASHBOARD", None)
        env.pop("NEXIS_ADMIN_KEY", None)
        with patch.dict(os.environ, env, clear=True):
            status, _ = self.raw_request("GET", user_path + "/growth/dashboard", token=token)
            self.assertEqual(status, 403)

            with patch.dict(os.environ, {"NEXIS_ADMIN_KEY": "secret-admin-token"}):
                status, _ = self.raw_request("GET", user_path + "/growth/dashboard", token=token)
                self.assertEqual(status, 403)
                status, body = self.raw_request(
                    "GET",
                    user_path + "/growth/dashboard",
                    headers={"X-Admin-Key": "secret-admin-token"},
                    token=token,
                )
                self.assertEqual(status, 200, body)
                self.assertIn("data", body)

    def test_ja_and_ko_corrections_and_foreign_script_bond_bonus(self):
        # Japanese correction + kana bond bonus (+3: 2 base + 1 foreign script)
        ja_token, ja_path, _ = self.guest(language="ja-JP", avatarCode="jp_senior")
        started = self.request(ja_path + "/chat/start", {"offsetMinutes": 480}, token=ja_token)
        before_pts = started["bond"]["points"]
        replied = self.request(
            ja_path + "/chat/messages",
            {"sessionId": started["sessionId"], "text": "コーヒーを飲みますください。"},
            token=ja_token,
        )
        self.assertIsNotNone(replied["userMessage"]["correction"])
        self.assertEqual(replied["userMessage"]["correction"]["corrected"], "コーヒーをお願いします。")
        self.assertEqual(replied["bond"]["points"] - before_pts, 3)

        # Korean correction + Hangul bond bonus (+3: 2 base + 1 foreign script)
        ko_token, ko_path, _ = self.guest(language="ko-KR", avatarCode="kr_college")
        started_ko = self.request(ko_path + "/chat/start", {"offsetMinutes": 480}, token=ko_token)
        before_ko = started_ko["bond"]["points"]
        replied_ko = self.request(
            ko_path + "/chat/messages",
            {"sessionId": started_ko["sessionId"], "text": "아이스 라떼 주세요해요."},
            token=ko_token,
        )
        self.assertIsNotNone(replied_ko["userMessage"]["correction"])
        self.assertIn("주세요", replied_ko["userMessage"]["correction"]["corrected"])
        self.assertNotIn("주세요해요", replied_ko["userMessage"]["correction"]["corrected"])
        self.assertEqual(replied_ko["bond"]["points"] - before_ko, 3)

    def test_bidirectional_nurturing_cycles_echo_scrubbing_and_resonance(self):
        token1, path1, _uid1 = self.guest(language="ja-JP", avatarCode="jp_senior")
        token2, path2, _uid2 = self.guest(language="ja-JP", avatarCode="artistic_musician")

        started = self.request(path1 + "/chat/start", {"offsetMinutes": 480}, token=token1)
        hero_code = "jp_senior"
        session_id = started["sessionId"]

        # Pledge focus
        jour = self.request(
            path1 + "/chat/journey",
            {
                "action": "mutual_pledge",
                "hero": hero_code,
                "ritualKey": "growth_sprint",
                "focus": "每天读 10 分钟日语轻小说",
            },
            token=token1,
        )
        mutual = jour["growth"]["mutual"]
        self.assertEqual(mutual["activeRitual"]["key"], "growth_sprint")
        self.assertIn("每天读 10 分钟日语轻小说", mutual["companionShift"]["mirrorNote"])

        # Wallet starts at 100 hearts. 3 check-ins across 3 consecutive days: +15*3 + 25 cycle bonus = 170.
        base_day = datetime(2026, 12, 20, 4, 0, tzinfo=timezone.utc)
        notes = [
            "今天读了两页，顺便留个电话测试 13812345678 脱敏",
            "第二天继续读，记住了两个自然表达",
            "第三天打卡完成第一轮约定",
        ]
        for idx, note in enumerate(notes):
            fake_day = (base_day + timedelta(days=idx)).strftime("%Y-%m-%d")
            with patch.object(chat, "today", return_value=fake_day):
                jour = self.request(
                    path1 + "/chat/journey",
                    {
                        "action": "mutual_checkin",
                        "hero": hero_code,
                        "sessionId": session_id,
                        "day": fake_day,
                        "note": note,
                        "shareToSquare": idx == 0,
                    },
                    token=token1,
                )

        mutual = jour["growth"]["mutual"]
        self.assertEqual(mutual["activeRitual"]["cycle"], 2)
        self.assertEqual(mutual["completedCycles"], 1)
        self.assertEqual(mutual["totalCheckins"], 3)

        wallet = self.request(path1 + "/growth/config", token=token1)["wallet"]["hearts"]
        self.assertEqual(wallet, 100 + 15 * 3 + 25)

        # User 2 sees scrubbed echo in anonymous square and resonates idempotently
        echoes = self.request(path2 + "/mutual/echoes?lang=ja-JP", token=token2)["echoes"]
        shared = next((e for e in echoes if "脱敏" in e["text"]), None)
        self.assertIsNotNone(shared, echoes)
        self.assertNotIn("13812345678", shared["text"])
        self.assertIn("***", shared["text"])
        self.assertFalse(shared["isMine"])

        first_res = self.request(
            path2 + "/mutual/echoes/resonate",
            {"echoId": shared["echoId"]},
            token=token2,
        )
        second_res = self.request(
            path2 + "/mutual/echoes/resonate",
            {"echoId": shared["echoId"]},
            token=token2,
        )
        self.assertTrue(first_res["added"])
        self.assertFalse(second_res["added"])
        self.assertEqual(first_res["resonates"], 1)
        self.assertEqual(second_res["resonates"], 1)


if __name__ == "__main__":
    unittest.main()
