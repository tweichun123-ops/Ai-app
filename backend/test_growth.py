"""Integration tests for Nexis user growth infrastructure, retention, referral, and monetization."""
from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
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


class GrowthTest(unittest.TestCase):
    def setUp(self):
        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.CODES_BY_PHONE,
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER, app.CALL_SESSIONS_BY_USER,
                      app.USER_TRYON_PREVIEW_BY_USER, app.AI_CUSTOMIZE_RECORDS_BY_USER):
            store.clear()
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, NEXIS_DEMO_OTP="1", NEXIS_CHAT_URL="",
                                     NEXIS_DB=os.path.join(directory, "growth.sqlite3"),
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
            self.request("auth/send-code", {"phone": phone})
        return re.search(r"code=(\d{6})", log.getvalue())[1]

    def guest(self, **kwargs):
        data = self.request("auth/guest", {"quickStart": True, **kwargs})
        self.token = data["session"]["access_token"]
        self.user = "users/" + data["user"]["user_id"]
        return data

    def test_guest_quickstart_and_bind_phone_preserves_data(self):
        guest = self.guest(language="en-US", nickname="旅人")
        self.assertTrue(guest["isGuest"])
        self.assertFalse(guest["needCompanionCustomization"])
        self.request(self.user + "/chat/start", {"offsetMinutes": 480})
        self.request(self.user + "/chat/remember", {"text": "I love matcha latte."})
        cfg = self.request(self.user + "/growth/config")
        self.assertEqual(cfg["wallet"]["hearts"], 100)
        self.assertTrue(cfg["isGuest"])

        phone = "13800000099"
        code = self.send_code(phone)
        bound = self.request(self.user + "/bind-phone", {
            "phone": phone, "code": code, "agreeTerms": True, "agreePrivacy": True,
        })
        self.assertFalse(bound["user"]["is_guest"])
        self.assertEqual(bound["user"]["phone"], phone)
        self.request(self.user + "/bind-phone", {
            "phone": phone, "code": code, "agreeTerms": True, "agreePrivacy": True,
        }, status=400)
        session = self.request(self.user + "/chat/session")
        self.assertEqual(session["memories"][0]["text"], "I love matcha latte.")
        self.assertEqual(session["hearts"], 100)

    def test_session_persistence_refresh_and_otp_lockout(self):
        phone = "13900000011"
        code = self.send_code(phone)
        for _ in range(4):
            self.request("auth/login", {"phone": phone, "code": "000000", "agreeTerms": True, "agreePrivacy": True}, 401)
        self.request("auth/login", {"phone": phone, "code": "000000", "agreeTerms": True, "agreePrivacy": True}, 429)
        self.request("auth/login", {"phone": phone, "code": code, "agreeTerms": True, "agreePrivacy": True}, 401)

        # Consent failure must NOT consume attempts.
        phone2 = "13900000012"
        code2 = self.send_code(phone2)
        for _ in range(6):
            self.request("auth/login", {"phone": phone2, "code": code2, "agreeTerms": False, "agreePrivacy": True}, 400)
        login_data = self.request("auth/login", {"phone": phone2, "code": code2, "agreeTerms": True, "agreePrivacy": True})
        old_access = login_data["session"]["access_token"]
        old_refresh = login_data["session"]["refresh_token"]
        uid = login_data["user"]["user_id"]

        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER):
            store.clear()
        self.request("users/" + uid, token=old_access)

        refreshed = self.request("auth/refresh", {"refreshToken": old_refresh})
        new_access = refreshed["session"]["access_token"]
        self.assertNotEqual(old_access, new_access)
        self.request("users/" + uid, token=old_access, status=401)
        self.request("users/" + uid, token=new_access)
        self.request("auth/refresh", {"refreshToken": old_refresh}, status=401)

    def test_heart_economy_idempotency_and_closet_entitlements(self):
        guest = self.guest()
        uid = guest["user"]["user_id"]
        self.request(self.user + "/chat/start", {})
        items = self.request(self.user + "/closet/items")["items"]
        self.assertEqual([i["isOwned"] for i in items], [True, False, True, False])

        # Locked outfit must return 402 with heartCost details.
        self.request(self.user + "/closet/wear", {"itemCode": "sweater_first_snow"}, status=402)
        # Insufficient hearts (100 < 299) fails cleanly.
        self.request(self.user + "/closet/unlock", {"itemCode": "sweater_first_snow"}, status=400)

        # Idempotent award never double-credits.
        created1, bal1 = app.economy.award(uid, 200, "test_bonus", "same-ref")
        created2, bal2 = app.economy.award(uid, 200, "test_bonus", "same-ref")
        self.assertTrue(created1)
        self.assertFalse(created2)
        self.assertEqual(bal1, 300)
        self.assertEqual(bal2, 300)

        unlocked = self.request(self.user + "/closet/unlock", {"itemCode": "sweater_first_snow"})
        self.assertTrue(unlocked["isOwned"])
        self.assertEqual(unlocked["hearts"], 1)
        self.request(self.user + "/closet/wear", {"itemCode": "sweater_first_snow"})
        items_after = self.request(self.user + "/closet/items?tab=rare")["items"]
        self.assertTrue(any(i["itemCode"] == "sweater_first_snow" and i["isOwned"] and i["isWearing"] for i in items_after))

    def test_vip_plans_trial_once_and_vip_closet_unlock(self):
        self.guest()
        plans = self.request(self.user + "/vip/plans")
        self.assertEqual(plans["currency"]["code"], "CNY")
        self.assertTrue(plans["subscription"]["trialEligible"])
        self.assertIn(plans["vipValueAnchor"], ("control", "treatment"))

        trial = self.request(self.user + "/vip/subscribe", {"planCode": "deep_guard", "billingCycle": "trial"})
        self.assertTrue(trial["subscription"]["active"])
        self.assertTrue(trial["subscription"]["allClosetIncluded"])
        self.assertFalse(trial["subscription"]["trialEligible"])
        self.request(self.user + "/vip/subscribe", {"planCode": "deep_guard", "billingCycle": "trial"}, status=400)

        # VIP unlocks SSR outfit without spending hearts.
        items = self.request(self.user + "/closet/items")["items"]
        self.assertTrue(all(i["isOwned"] for i in items))
        self.request(self.user + "/closet/wear", {"itemCode": "jacket_star_denim"})

        paid = self.request(self.user + "/vip/subscribe", {"planCode": "eternal_vow", "billingCycle": "lifetime"})
        self.assertIsNone(paid["subscription"]["expiresAt"])
        self.assertEqual(paid["wallet"]["hearts"], 300)

    def test_referral_redeem_anti_abuse_and_share_cards(self):
        alice = self.guest()
        alice_token = self.token
        alice_user = self.user
        alice_ref = self.request(alice_user + "/growth/referral")
        code = alice_ref["inviteCode"]
        self.assertTrue(code.startswith("NX"))

        # Self-redeem must fail.
        self.request(alice_user + "/growth/referral/redeem", {"inviteCode": code}, status=400)

        # Bob redeems Alice's invite code -> both receive +150 Hearts.
        bob = self.guest()
        redeem = self.request(self.user + "/growth/referral/redeem", {"inviteCode": code})
        self.assertEqual(redeem["wallet"]["hearts"], 250)
        self.request(self.user + "/growth/referral/redeem", {"inviteCode": code}, status=400)

        alice_cfg = self.request(alice_user + "/growth/config", token=alice_token)
        self.assertEqual(alice_cfg["wallet"]["hearts"], 250)
        self.assertEqual(alice_cfg["referral"]["invitedCount"], 1)

        # Share card awards +10 once per day.
        self.request(self.user + "/chat/start", {})
        card1 = self.request(self.user + "/growth/share-card", {"kind": "profile"})
        card2 = self.request(self.user + "/growth/share-card", {"kind": "hero"})
        bob_ref = self.request(self.user + "/growth/referral")
        self.assertEqual(card1["bonusHearts"], 10)
        self.assertEqual(card2["bonusHearts"], 0)
        self.assertIn("邀请码", card1["shareText"])
        self.assertEqual(card1["inviteCode"], bob_ref["inviteCode"])
        self.assertIn(card1["inviteCode"], card1["shareText"])

    def test_growth_events_dashboard_and_experiment_bucketing(self):
        g = self.guest()
        uid = g["user"]["user_id"]
        self.request(self.user + "/chat/start", {})
        # PII props must be stripped without failing valid events.
        self.request(self.user + "/growth/events", {
            "events": [
                {"name": "onboarding_step_viewed", "props": {"step": 1, "text": "SECRET", "phone": "13800000000"}},
                {"name": "vip_paywall_viewed", "props": {"source": "header"}},
            ]
        })
        self.request(self.user + "/chat/messages", {"text": "Hello Nexis!"})
        self.request(self.user + "/chat/messages", {"text": "Let us practice today."})
        self.request(self.user + "/chat/messages", {"text": "Can I get a latte?"})

        with app.storage.database() as db:
            props_raw = db.execute(
                "SELECT props FROM growth_events WHERE event_name='onboarding_step_viewed' AND user_id=?",
                (uid,),
            ).fetchone()[0]
        self.assertNotIn("SECRET", props_raw)
        self.assertNotIn("13800000000", props_raw)

        dash = self.request(self.user + "/growth/dashboard?days=14")
        self.assertEqual(dash["totals"]["accounts"], 1)
        self.assertEqual(dash["active"]["dau"], 1)
        self.assertGreaterEqual(dash["active"]["waec"], 1)
        self.assertEqual(len(dash["funnel"]), 6)
        self.assertEqual(app.analytics.variant(uid, "quick_onboarding"), app.analytics.variant(uid, "quick_onboarding"))

    def test_date_pacing_guard_experiment_treatment(self):
        with patch.dict(os.environ, NEXIS_EXP_DATE_PACING_GUARD="treatment"):
            self.guest(avatarCode="gentle_researcher")
            start = self.request(self.user + "/chat/start", {})
            sid = start["sessionId"]
            journeys = self.request(self.user + "/chat/journey", {"sessionId": sid})
            for trip in journeys["trips"]:
                for i, line in enumerate(trip["lines"]):
                    res = self.request(self.user + "/chat/journey", {
                        "sessionId": sid, "trip": trip["key"], "step": i, "text": line["sample"],
                    })
            # Finish Tokyo date on day 0/1.
            self.request(self.user + "/chat/journey", {
                "sessionId": sid, "action": "choose", "hero": "gentle_researcher",
                "scene": "tokyo", "stage": 0, "option": 0,
            })
            after_tokyo = self.request(self.user + "/chat/journey", {
                "sessionId": sid, "action": "choose", "hero": "gentle_researcher",
                "scene": "tokyo", "stage": 1, "path": 0, "option": 0,
            })
            # Under treatment pacing guard, Paris MUST stay locked until 3 accompany days!
            self.assertEqual([d["unlocked"] for d in after_tokyo["growth"]["dates"]], [True, False, False])
            self.request(self.user + "/chat/journey", {
                "sessionId": sid, "action": "choose", "hero": "gentle_researcher",
                "scene": "paris", "stage": 0, "option": 0,
            }, status=400)

    def test_dynamic_contextual_push_and_timezone_consistency(self):
        self.guest()
        start = self.request(self.user + "/chat/start", {"offsetMinutes": -480})
        state = app.storage.load_chat(self.user.split("/")[-1])
        self.assertEqual(state["tzOffset"], -480)
        self.assertEqual(app.chat.today(-480), (datetime.now(timezone.utc) + timedelta(minutes=-480)).date().isoformat())

        # Due review produces privacy-safe review nudge without leaking user text.
        review_state = {
            "journeys": {"train": {"completed": 1}},
            "practice": {"train-0": {"reviews": 0, "due": "2026-03-01", "retry": False}},
            "messages": [{"role": "user", "text": "PRIVATE SECRET"}],
        }
        msg = app.push.pick_message("u1", 20, datetime(2026, 3, 2, 20, 0, tzinfo=timezone.utc), review_state)
        self.assertIn("复习", msg)
        self.assertNotIn("PRIVATE SECRET", msg)

        date_state = {"heroes": {"kr_college": {"days": 1, "dates": {}}}}
        msg_date = app.push.pick_message("u1", 20, datetime(2026, 3, 2, 20, 0, tzinfo=timezone.utc), date_state)
        self.assertIn("约会", msg_date)

        # Verify contextual push also triggers push_opt_in tracking.
        with patch.dict(os.environ, NEXIS_EXPO_PUSH="1"):
            self.request(self.user + "/push", {
                "token": "ExpoPushToken[abcdefghijkl]", "hour": 20, "offsetMinutes": 480,
            })
        dash = self.request(self.user + "/growth/dashboard?days=14")
        push_stage = next(s for s in dash["funnel"] if s["stage"] == "push_opt_in")
        self.assertEqual(push_stage["users"], 1)
        self.assertIn("dueReviews", start["nudge"])

    def test_multilingual_jp_kr_offline_coach_variety(self):
        import coach
        from models import AICompanionPersona

        ja_persona = AICompanionPersona(
            persona_id="p_ja", language="ja-JP", language_label="日语",
            accent="Standard", avatar_code="jp_senior", avatar_name="学长",
            archetype="Senior", personality_tags=["gentle_kind"],
            preferences={"warmth": 70, "nickname": "小桃"},
        )
        ja_replies = {coach.local_reply(ja_persona, "こんにちは", [], t)[0] for t in range(6)}
        self.assertEqual(len(ja_replies), 6)
        self.assertIn("カフェ", coach.local_reply(ja_persona, "コーヒーが飲みたい", [], 0)[0])

        ko_persona = AICompanionPersona(
            persona_id="p_ko", language="ko-KR", language_label="韩语",
            accent="Standard", avatar_code="kr_college", avatar_name="学长",
            archetype="Student", personality_tags=["gentle_kind"],
            preferences={"warmth": 70, "nickname": "小桃"},
        )
        ko_replies = {coach.local_reply(ko_persona, "안녕하세요", [], t)[0] for t in range(6)}
        self.assertEqual(len(ko_replies), 6)
        self.assertIn("카페", coach.local_reply(ko_persona, "아이스 라떼 마시고 싶어", [], 0)[0])
