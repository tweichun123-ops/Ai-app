"""Integration tests for pre-login anonymous telemetry, attribution stitching, and dashboard v2 breakdowns."""
from contextlib import redirect_stdout
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import io
import json
import os
import re
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch

import demo_server as app


class GrowthAttributionTest(unittest.TestCase):
    def setUp(self):
        app.analytics.reset_public_rate_limits()
        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.CODES_BY_PHONE,
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER, app.CALL_SESSIONS_BY_USER,
                      app.USER_TRYON_PREVIEW_BY_USER, app.AI_CUSTOMIZE_RECORDS_BY_USER):
            store.clear()
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, NEXIS_DEMO_OTP="1", NEXIS_CHAT_URL="",
                                     NEXIS_DB=os.path.join(directory, "attrib.sqlite3"),
                                     NEXIS_WEB_ORIGINS="http://localhost:8081"))
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.JsonHandler)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.01,), daemon=True)
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.token = ""
        self.user = ""

    def request(self, path, data=None, status=200, token=None):
        conn = HTTPConnection(*self.server.server_address, timeout=3)
        use_token = self.token if token is None else token
        headers = {"Authorization": "Bearer " + use_token} if use_token else {}
        try:
            conn.request("GET" if data is None else "POST", "/api/" + path,
                         None if data is None else json.dumps(data), headers)
            response = conn.getresponse()
            body = json.loads(response.read())
            self.assertEqual(response.status, status, body)
            return body.get("data", {})
        finally:
            conn.close()

    def send_code(self, phone):
        log = io.StringIO()
        with redirect_stdout(log):
            self.request("auth/send-code", {"phone": phone}, token="")
        return re.search(r"code=(\d{6})", log.getvalue())[1]

    def test_public_events_allowlist_pii_stripping_and_rate_limit(self):
        anon = "anon_test_0001"
        res = self.request("growth/public-events", {
            "anonymousId": anon,
            "events": [
                {
                    "name": "landing_viewed",
                    "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu", "phone": "13800001111", "text": "LEAK"},
                },
                {
                    "name": "voice_teaser_played",
                    "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu", "token": "SECRET_TOK"},
                },
            ],
        }, token="")
        self.assertEqual(res["accepted"], 2)

        with app.storage.database() as db:
            rows = db.execute(
                "SELECT event_name, props, user_id FROM growth_events WHERE anonymous_id=?",
                (anon,),
            ).fetchall()
        self.assertEqual(len(rows), 2)
        for _, props_raw, uid in rows:
            self.assertIsNone(uid)
            self.assertNotIn("13800001111", props_raw)
            self.assertNotIn("LEAK", props_raw)
            self.assertNotIn("SECRET_TOK", props_raw)

        # Reject non-allowlisted event, invalid anonymousId, and batch > 10.
        self.request("growth/public-events", {
            "anonymousId": anon, "events": [{"name": "vip_subscribed"}],
        }, status=400, token="")
        self.request("growth/public-events", {
            "anonymousId": "bad", "events": [{"name": "landing_viewed"}],
        }, status=400, token="")
        self.request("growth/public-events", {
            "anonymousId": anon,
            "events": [{"name": "landing_viewed"} for _ in range(11)],
        }, status=400, token="")

        # Rate limit per anonymous_id inside 60s window.
        app.analytics.reset_public_rate_limits()
        limited_anon = "anon_limit_0002"
        with patch.object(app.analytics, "PUBLIC_EVENT_RATE_LIMIT", 3):
            for _ in range(3):
                self.request("growth/public-events", {
                    "anonymousId": limited_anon, "name": "landing_viewed", "props": {"channel": "douyin"},
                }, token="")
            self.request("growth/public-events", {
                "anonymousId": limited_anon, "name": "landing_viewed", "props": {"channel": "douyin"},
            }, status=429, token="")

    def test_anonymous_stitching_and_channel_attribution_on_guest_and_sms_login(self):
        # Guest login stitches pre-login anonymous events.
        anon_guest = "anon_guest_1234"
        self.request("growth/public-events", {
            "anonymousId": anon_guest,
            "events": [
                {"name": "landing_viewed", "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu"}},
                {"name": "voice_teaser_played", "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu"}},
            ],
        }, token="")
        guest_data = self.request("auth/guest", {
            "quickStart": True,
            "language": "ja-JP",
            "avatarCode": "jp_senior",
            "anonymousId": anon_guest,
            "channel": "xiaohongshu",
            "utmCampaign": "spring_jp",
        }, token="")
        guest_uid = guest_data["user"]["user_id"]

        with app.storage.database() as db:
            stitched = db.execute(
                "SELECT event_name, user_id, props FROM growth_events WHERE anonymous_id=?",
                (anon_guest,),
            ).fetchall()
        self.assertGreaterEqual(len(stitched), 4)
        self.assertTrue(all(uid == guest_uid for _, uid, _ in stitched))
        guest_start_props = next(json.loads(p) for name, _, p in stitched if name == "auth_guest_start")
        self.assertEqual(guest_start_props["channel"], "xiaohongshu")
        self.assertEqual(guest_start_props["utmCampaign"], "spring_jp")
        self.assertEqual(guest_start_props["language"], "ja-JP")
        self.assertEqual(guest_start_props["avatarCode"], "jp_senior")

        # SMS login stitches pre-login anonymous events too.
        anon_sms = "anon_sms_5678"
        self.request("growth/public-events", {
            "anonymousId": anon_sms,
            "events": [
                {"name": "landing_viewed", "props": {"lang": "ko-KR", "template": "kr_college", "channel": "douyin"}},
                {"name": "invite_link_landed", "props": {"lang": "ko-KR", "template": "kr_college", "channel": "douyin"}},
            ],
        }, token="")
        phone = "13800009999"
        code = self.send_code(phone)
        sms_data = self.request("auth/login", {
            "phone": phone,
            "code": code,
            "agreeTerms": True,
            "agreePrivacy": True,
            "anonymousId": anon_sms,
            "channel": "douyin",
            "utmCampaign": "hanriver_ko",
        }, token="")
        sms_uid = sms_data["user"]["user_id"]

        with app.storage.database() as db:
            sms_rows = db.execute(
                "SELECT event_name, user_id, props FROM growth_events WHERE anonymous_id=?",
                (anon_sms,),
            ).fetchall()
        self.assertTrue(all(uid == sms_uid for _, uid, _ in sms_rows))
        login_props = next(json.loads(p) for name, _, p in sms_rows if name == "auth_login_success")
        self.assertEqual(login_props["channel"], "douyin")
        self.assertEqual(login_props["utmCampaign"], "hanriver_ko")

    def test_dashboard_multilingual_otome_channels_and_hero_popularity(self):
        # Visitor 1: Xiaohongshu -> converts as Japanese guest with jp_senior.
        anon1 = "anon_dash_0001"
        self.request("growth/public-events", {
            "anonymousId": anon1,
            "events": [
                {"name": "landing_viewed", "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu"}},
                {"name": "hero_preview_selected", "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu"}},
                {"name": "voice_teaser_played", "props": {"lang": "ja-JP", "template": "jp_senior", "channel": "xiaohongshu"}},
            ],
        }, token="")
        g1 = self.request("auth/guest", {
            "quickStart": True, "language": "ja-JP", "avatarCode": "jp_senior",
            "anonymousId": anon1, "channel": "xiaohongshu",
        }, token="")
        self.token = g1["session"]["access_token"]
        self.user = "users/" + g1["user"]["user_id"]
        sid = self.request(self.user + "/chat/start", {})["sessionId"]
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 0, "text": "切符を二枚お願いします。",
        })
        self.request(self.user + "/growth/checkin/claim", {})
        self.request(self.user + "/growth/streak-freeze/buy", {})
        self.request(self.user + "/growth/events", {
            "name": "share_poster_downloaded", "props": {"kind": "weekly", "mode": "downloaded"},
        })

        # Visitor 2: Douyin -> bounces without signing up.
        anon2 = "anon_dash_0002"
        self.request("growth/public-events", {
            "anonymousId": anon2,
            "events": [
                {"name": "landing_viewed", "props": {"lang": "ko-KR", "template": "kr_college", "channel": "douyin"}},
            ],
        }, token="")

        # User 2: Direct Korean guest.
        g2 = self.request("auth/guest", {
            "quickStart": True, "language": "ko-KR", "avatarCode": "kr_college", "channel": "direct",
        }, token="")
        u2_token = g2["session"]["access_token"]
        u2_path = "users/" + g2["user"]["user_id"]
        sid2 = self.request(u2_path + "/chat/start", {}, token=u2_token)["sessionId"]
        self.request(u2_path + "/chat/journey", {
            "sessionId": sid2, "language": "ko-KR", "trip": "ko_cafe", "step": 0, "text": "아이스 아메리카노 한 잔 주세요.",
        }, token=u2_token)

        dash = self.request(self.user + "/growth/dashboard?days=14")
        self.assertEqual(dash["multilingual"]["ja-JP"]["accounts"], 1)
        self.assertEqual(dash["multilingual"]["ja-JP"]["practices"], 1)
        self.assertEqual(dash["multilingual"]["ja-JP"]["teasers"], 1)
        self.assertEqual(dash["multilingual"]["ko-KR"]["accounts"], 1)
        self.assertEqual(dash["multilingual"]["ko-KR"]["practices"], 1)

        loops = dash["otomeLoops"]
        self.assertEqual(loops["landingVisitors"], 2)
        self.assertEqual(loops["voiceTeasersPlayed"], 1)
        self.assertEqual(loops["checkinsClaimed"], 1)
        self.assertEqual(loops["checkinUsers"], 1)
        self.assertEqual(loops["streakFreezesPurchased"], 1)
        self.assertEqual(loops["postersDownloaded"], 1)
        self.assertAlmostEqual(loops["landingToSignupRate"], 0.5)

        ch_map = {c["channel"]: c for c in dash["channels"]}
        self.assertEqual(ch_map["xiaohongshu"]["landings"], 1)
        self.assertEqual(ch_map["xiaohongshu"]["signups"], 1)
        self.assertAlmostEqual(ch_map["xiaohongshu"]["conversionRate"], 1.0)
        self.assertEqual(ch_map["douyin"]["landings"], 1)
        self.assertEqual(ch_map["douyin"]["signups"], 0)

        hero_map = {h["avatarCode"]: h for h in dash["heroPopularity"]}
        self.assertEqual(hero_map["jp_senior"]["previews"], 1)
        self.assertEqual(hero_map["jp_senior"]["teasers"], 1)
        self.assertEqual(hero_map["jp_senior"]["signups"], 1)

    def test_share_card_and_referral_attribution_urls(self):
        g = self.request("auth/guest", {"quickStart": True, "language": "ja-JP", "avatarCode": "jp_senior"}, token="")
        self.token = g["session"]["access_token"]
        self.user = "users/" + g["user"]["user_id"]
        sid = self.request(self.user + "/chat/start", {})["sessionId"]
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 0, "text": "切符を二枚お願いします。",
        })

        ref = self.request(self.user + "/growth/referral")
        code = ref["inviteCode"]
        self.assertIn(f"?invite={code}&utm_source=referral", ref["shareLink"])

        card = self.request(self.user + "/growth/share-card", {"kind": "trip", "refId": "ja_station"})
        expected = f"?invite={code}&lang=ja-JP&hero=jp_senior&utm_source=share_card"
        self.assertIn(expected, card["shareUrl"])
        self.assertIn(expected, card["shareText"])

    def test_first_touch_and_return_logins_do_not_inflate_signup_rate(self):
        phone = "10000006810"
        for visit in ("visit_first", "visit_return"):
            for channel in ("xiaohongshu", "douyin"):
                self.request("growth/public-events", dict(anonymousId=visit, name="landing_viewed",
                                                          props=dict(channel=channel)))
            app.CODES_BY_PHONE.clear()
            self.request("auth/login", dict(phone=phone, code=self.send_code(phone), agreeTerms=True,
                                            agreePrivacy=True, anonymousId=visit, channel="douyin"))
        dash = app.analytics.dashboard()
        self.assertEqual(dash["channels"], [dict(channel="xiaohongshu", landings=2, signups=1, conversionRate=0.5)])
        self.assertEqual(dash["otomeLoops"]["landingToSignupRate"], 0.5)

    def test_closed_visit_and_atomic_public_batch(self):
        visit = "anon_two_accounts"
        event = dict(name="landing_viewed", props=dict(channel="direct"))
        self.request("growth/public-events", dict(anonymousId=visit, events=[event, {"name": "bad"}]), 400)
        self.assertEqual(app.analytics.dashboard()["totals"]["totalEvents"], 0)
        self.request("growth/public-events", dict(anonymousId=visit, events=[event]))
        first = self.request("auth/guest", dict(quickStart=True, anonymousId=visit))
        self.assertEqual(self.request("growth/public-events",
                                     dict(anonymousId=visit, name="voice_teaser_played"))["accepted"], 0)
        self.request("auth/guest", dict(quickStart=True, anonymousId=visit))
        with app.storage.database() as db:
            rows = db.execute("SELECT DISTINCT user_id FROM growth_events WHERE anonymous_id=?", (visit,)).fetchall()
        self.assertEqual(rows, [(first["user"]["user_id"],)])
        self.assertEqual(app.analytics.dashboard()["channels"][0]["signups"], 1)

    def test_guest_refresh_after_restart_and_expiry(self):
        from datetime import datetime, timedelta, timezone
        now = datetime.now(timezone.utc)
        guest = self.request("auth/guest", dict(quickStart=True))
        old = guest["session"]
        path = "users/" + guest["user"]["user_id"] + "/chat/"
        start = self.request(path + "start", {}, token=old["access_token"])
        app.SESSIONS_BY_ID.clear()
        app.USERS_BY_ID.clear()
        with patch("demo_server._utc_now", return_value=now + timedelta(days=2)):
            self.request(path + "session", status=401, token=old["access_token"])
            rotated = self.request("auth/refresh", dict(refreshToken=old["refresh_token"]))["session"]
            self.request("auth/refresh", dict(refreshToken=old["refresh_token"]), 401)
            current = self.request(path + "session", token=rotated["access_token"])
            self.assertEqual(current["sessionId"], start["sessionId"])
        with patch("demo_server._utc_now", return_value=now + timedelta(days=33)):
            self.request("auth/refresh", dict(refreshToken=rotated["refresh_token"]), 401)

    def test_freeze_rollback_and_pacing_for_legacy_dates(self):
        from datetime import date, timedelta
        guest = self.request("auth/guest", dict(quickStart=True, avatarCode="jp_senior"))
        uid = guest["user"]["user_id"]
        self.token = guest["session"]["access_token"]
        path = "users/" + uid + "/chat/"
        sid = self.request(path + "start", dict(offsetMinutes=480))["sessionId"]
        day = app.chat.today(480)
        older = (date.fromisoformat(day) - timedelta(days=2)).isoformat()
        old = app.storage.load_chat(uid)
        dates = {k: dict(choices=[0, 1], at="2026-01-01") for k in ("tokyo", "paris", "coast")}
        old["heroes"] = {"jp_senior": dict(day=older, history=[older], days=1, dates=dates, scores=[1, 0, 0], latest=0)}
        app.storage.save_chat(uid, old)
        app.economy.add_streak_freeze(uid)
        req = dict(action="accompany", option=1, day=day, sessionId=sid, hero="jp_senior")
        with patch.dict(os.environ, NEXIS_EXP_DATE_PACING_GUARD="treatment"):
            self.request(path + "journey", dict(req, day=older), 400)
            self.assertEqual(app.economy.get_streak_freezes(uid), 1)
            with patch("economy.award", side_effect=ValueError("test failure after inventory update")):
                self.request(path + "journey", req, 400)
            self.assertEqual(app.economy.get_streak_freezes(uid), 1)
            self.assertEqual(app.storage.load_chat(uid), old)
            result = self.request(path + "journey", req)["growth"]
            self.assertTrue(all(d["unlocked"] and d["card"] for d in result["dates"]))
            self.assertEqual(app.economy.get_streak_freezes(uid), 0)
            self.assertEqual(self.request(path + "journey", req)["growth"], result)
            self.assertEqual(len(app.storage.load_chat(uid)["heroes"]["jp_senior"]["frozenDays"]), 1)
