"""Integration tests for JA/KO journeys, spaced repetition, and Duolingo x Otome growth loops."""
from datetime import datetime, timezone
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import json
import os
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch

import demo_server as app


class MultilingualGrowthTest(unittest.TestCase):
    def setUp(self):
        for store in (app.USERS_BY_PHONE, app.USERS_BY_ID, app.CODES_BY_PHONE,
                      app.SESSIONS_BY_ID, app.USER_WORN_ITEM_BY_USER, app.CALL_SESSIONS_BY_USER,
                      app.USER_TRYON_PREVIEW_BY_USER, app.AI_CUSTOMIZE_RECORDS_BY_USER):
            store.clear()
        directory = self.enterContext(TemporaryDirectory())
        self.enterContext(patch.dict(os.environ, NEXIS_DEMO_OTP="1", NEXIS_CHAT_URL="",
                                     NEXIS_DB=os.path.join(directory, "multi.sqlite3"),
                                     NEXIS_WEB_ORIGINS="http://localhost:8081"))
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), app.JsonHandler)
        thread = threading.Thread(target=self.server.serve_forever, args=(0.01,), daemon=True)
        thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.token = ""
        self.user = ""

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

    def guest(self, **kwargs):
        data = self.request("auth/guest", {"quickStart": True, **kwargs})
        self.token = data["session"]["access_token"]
        self.user = "users/" + data["user"]["user_id"]
        return data

    def test_hero_choices_across_languages_do_not_reset_lessons_or_duplicate_rewards(self):
        hero = "gentle_researcher"
        self.guest(language="ko-KR", avatarCode=hero)
        start = self.request(self.user + "/chat/start", {})

        def journey(language, **params):
            return self.request(self.user + "/chat/journey", dict(
                sessionId=start["sessionId"], language=language, hero=hero, **params))

        event = dict(action="career", stage=0, option=1)
        first = journey("ko-KR", **event)
        self.assertEqual(first["hearts"], start["hearts"])
        daily = dict(action="accompany", day=first["growth"]["day"], option=1)
        journey("en-US", **daily)
        for lang in ("en-US", "ja-JP", "ko-KR"):
            current = journey(lang, **event)
            trip = current["trips"][0]
            self.assertEqual(trip["lang"], lang)
            journey(lang, trip=trip["key"], step=0, text=trip["lines"][0]["sample"])
            journey(lang, action="favorite", card="career-0", enabled=True)
        end = journey("ja-JP", **daily)
        self.assertEqual(end["hearts"], start["hearts"] + app.economy.REWARD_ACCOMPANY +
                         3 * app.economy.REWARD_JOURNEY_STEP)
        self.assertEqual(end["relationship"]["points"], 2)
        self.assertTrue(end["growth"]["cards"][0]["starred"])
        self.assertEqual(end["growth"]["career"]["completed"], 1)
        self.assertEqual([v["practiced"] for v in end["growth"]["languagesSummary"].values()], [1, 1, 1])

    def test_japanese_and_korean_journeys_native_and_romaji_matching(self):
        self.guest(language="ja-JP", avatarCode="jp_senior")
        sid = self.request(self.user + "/chat/start", {})["sessionId"]

        # Japanese: test native samples, wrong mistake feedback, and romaji acceptance.
        ja_data = self.request(self.user + "/chat/journey", {"sessionId": sid, "language": "ja-JP"})
        self.assertEqual([t["key"] for t in ja_data["trips"]], ["ja_station", "ja_cafe", "ja_hanabi"])

        bad = self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 0, "text": "切符二枚ますください",
        })
        self.assertFalse(bad["exercise"]["matched"])
        self.assertIsNotNone(bad["exercise"]["fix"])

        # Complete all 3 Japanese trips using alternate branch on ja_station (Enoshima via romaji!).
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 0, "text": "kippu nimai onegaishimasu",
        })
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 1, "text": "hoomu wa doko desu ka",
        })
        ja_end = self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 2, "text": "enoshima ni ikimashou",
        })
        self.assertEqual(ja_end["trips"][0]["card"][0], "江之岛的猫与阶梯")

        for trip in ja_data["trips"][1:]:
            for i, line in enumerate(trip["lines"]):
                res = self.request(self.user + "/chat/journey", {
                    "sessionId": sid, "language": "ja-JP", "trip": trip["key"], "step": i, "text": line["sample"],
                })
                self.assertTrue(res["exercise"]["matched"], line)

        # Korean: test grammar correction, romaji matching, and all samples.
        ko_data = self.request(self.user + "/chat/journey", {"sessionId": sid, "language": "ko-KR"})
        self.assertEqual([t["key"] for t in ko_data["trips"]], ["ko_cafe", "ko_hanriver", "ko_cinema"])
        bad_ko = self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ko-KR", "trip": "ko_cafe", "step": 0, "text": "라떼 주세요해요",
        })
        self.assertFalse(bad_ko["exercise"]["matched"])
        self.assertIsNotNone(bad_ko["exercise"]["fix"])

        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ko-KR", "trip": "ko_cafe", "step": 0, "text": "latte juseyo",
        })
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ko-KR", "trip": "ko_cafe", "step": 1, "text": "deol dalge",
        })
        ko_end = self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ko-KR", "trip": "ko_cafe", "step": 2, "text": "teraseu johayo",
        })
        self.assertEqual(ko_end["trips"][0]["card"][0], "露台的微风小憩")

        for trip in ko_data["trips"][1:]:
            for i, line in enumerate(trip["lines"]):
                res = self.request(self.user + "/chat/journey", {
                    "sessionId": sid, "language": "ko-KR", "trip": trip["key"], "step": i, "text": line["sample"],
                })
                self.assertTrue(res["exercise"]["matched"], line)

        # Spaced repetition for JA works on Day+1.
        with patch("chat.today", return_value="2099-01-01"):
            rev = self.request(self.user + "/chat/journey", {
                "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 0, "text": "切符を二枚お願いします。",
            })
            self.assertTrue(rev["exercise"]["reviewed"])

    def test_multilingual_stage_clamp_and_languages_summary(self):
        self.guest(language="en-US", avatarCode="kr_college")
        sid = self.request(self.user + "/chat/start", {})["sessionId"]
        for lang in ("en-US", "ja-JP", "ko-KR"):
            data = self.request(self.user + "/chat/journey", {"sessionId": sid, "language": lang})
            for trip in data["trips"]:
                for i, line in enumerate(trip["lines"]):
                    res = self.request(self.user + "/chat/journey", {
                        "sessionId": sid, "language": lang, "trip": trip["key"], "step": i, "text": line["sample"],
                    })
        # All 9 trips completed (27 lines) without IndexError on STAGES!
        summary = res["growth"]["languagesSummary"]
        self.assertEqual(summary["en-US"]["practiced"], 9)
        self.assertEqual(summary["ja-JP"]["practiced"], 9)
        self.assertEqual(summary["ko-KR"]["practiced"], 9)
        self.assertEqual(summary["ja-JP"]["completedTrips"], 3)
        self.assertEqual(summary["ko-KR"]["completedTrips"], 3)
        self.assertEqual(res["growth"]["stage"], "心有灵犀")

    def test_checkin_seven_day_stamp_rally_and_day3_freeze_reward(self):
        self.guest()
        self.request(self.user + "/chat/start", {})
        with patch("chat.today") as clock:
            expected_hearts = 100
            for d in range(1, 8):
                clock.return_value = f"2026-06-0{d}"
                res = self.request(self.user + "/growth/checkin/claim", {})
                self.assertEqual(res["claimedCount"], d)
                self.request(self.user + "/growth/checkin/claim", {}, status=400)
                if d == 3:
                    self.assertEqual(res["streakFreezes"], 1)
                else:
                    expected_hearts += res["granted"]["amount"]
                self.assertEqual(res["hearts"], expected_hearts)
            # Completed 7-day rally cannot claim Day 8.
            clock.return_value = "2026-06-08"
            self.request(self.user + "/growth/checkin/claim", {}, status=400)

    def test_daily_quests_completion_and_chest_idempotency(self):
        self.guest(language="ja-JP", avatarCode="jp_senior")
        sid = self.request(self.user + "/chat/start", {})["sessionId"]
        day = app.chat.today()

        q0 = self.request(self.user + "/growth/quests")
        self.assertEqual(q0["completedCount"], 0)
        self.request(self.user + "/growth/quests/claim", {}, status=400)

        # 1. Accompany
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "action": "accompany", "hero": "jp_senior", "day": day, "option": 0,
        })
        # 2. Practice 1 Japanese sentence
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ja-JP", "trip": "ja_station", "step": 0, "text": "切符を二枚お願いします。",
        })
        # 3. 2 chat messages
        self.request(self.user + "/chat/messages", {"sessionId": sid, "text": "今日は晴れだね"})
        self.request(self.user + "/chat/messages", {"sessionId": sid, "text": "コーヒー飲みたいな"})

        q3 = self.request(self.user + "/growth/quests")
        self.assertEqual(q3["completedCount"], 3)
        self.assertTrue(q3["canClaimChest"])

        chest = self.request(self.user + "/growth/quests/claim", {})
        self.assertEqual(chest["reward"], 30)
        self.assertTrue(chest["quests"]["chestClaimed"])
        self.request(self.user + "/growth/quests/claim", {}, status=400)

    def test_streak_freeze_purchase_and_auto_protection(self):
        self.guest(avatarCode="kr_college")
        sid = self.request(self.user + "/chat/start", {})["sessionId"]
        bought = self.request(self.user + "/growth/streak-freeze/buy", {})
        self.assertEqual(bought["streakFreezes"], 1)
        self.assertEqual(bought["hearts"], 20)
        self.request(self.user + "/growth/streak-freeze/buy", {}, status=400)

        with patch("chat.today") as clock:
            clock.return_value = "2026-07-01"
            self.request(self.user + "/chat/journey", {
                "sessionId": sid, "action": "accompany", "hero": "kr_college", "day": "2026-07-01", "option": 0,
            })
            # Skip 2026-07-02 and come back on 2026-07-03 -> freeze auto-protects!
            clock.return_value = "2026-07-03"
            res = self.request(self.user + "/chat/journey", {
                "sessionId": sid, "action": "accompany", "hero": "kr_college", "day": "2026-07-03", "option": 1,
            })
            self.assertEqual(res["growth"]["hero"]["streak"]["current"], 3)
            self.assertEqual(res["growth"]["hero"]["streak"]["frozenDaysCount"], 1)
        cfg = self.request(self.user + "/growth/config")
        self.assertEqual(cfg["streakFreezes"], 0)

    def test_playful_streak_push_copy_and_weekly_share_card(self):
        self.guest(language="ko-KR", avatarCode="kr_college")
        sid = self.request(self.user + "/chat/start", {})["sessionId"]
        self.request(self.user + "/chat/journey", {
            "sessionId": sid, "language": "ko-KR", "trip": "ko_cafe", "step": 0, "text": "아이스 아메리카노 한 잔 주세요.",
        })
        state = {
            "heroes": {"kr_college": {"day": "2026-08-02", "history": ["2026-08-01", "2026-08-02"]}},
            "messages": [{"role": "user", "text": "CONFIDENTIAL CHAT"}],
        }
        msg = app.push.pick_message("u1", 20, datetime(2026, 8, 3, 20, 0, tzinfo=timezone.utc), state)
        self.assertIn("连续 2 天", msg)
        self.assertNotIn("CONFIDENTIAL CHAT", msg)

        card = self.request(self.user + "/growth/share-card", {"kind": "weekly"})
        self.assertEqual(card["kind"], "weekly")
        self.assertEqual(card["rarityLabel"], "周度成长战报")
        self.assertIn("KO 1", card["quoteEn"])
        self.assertIn("邀请码", card["shareText"])
