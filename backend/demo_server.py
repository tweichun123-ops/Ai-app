from __future__ import annotations

from copy import deepcopy
from dataclasses import asdict
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import logging
import os
import re
import secrets
import threading
from urllib.parse import parse_qs, urlparse
import uuid

import analytics
import bond
import chat
import companion
import economy
import push
import storage

STATE_LOCK = threading.RLock()
MAX_REQUEST_BODY_BYTES = 64 * 1024


class PayloadTooLargeError(ValueError):
    """Raised when an HTTP request body exceeds MAX_REQUEST_BODY_BYTES."""

from models import (
    AIAppearanceConfig,
    AICompanionCustomizationRecord,
    AICompanionPersona,
    AIPersonalityConfig,
    LoginSession,
    User,
    UserConsent,
    VerificationCode,
    generate_id,
    now_iso,
)

USERS_BY_PHONE: dict[str, User] = {}
USERS_BY_ID: dict[str, User] = {}
CODES_BY_PHONE: dict[str, VerificationCode] = {}
SESSIONS_BY_ID: dict[str, LoginSession] = {}
AI_CUSTOMIZE_RECORDS_BY_USER: dict[str, list[AICompanionCustomizationRecord]] = {}

SUPPORTED_LANGUAGE_OPTIONS = {
    "en-US": "英语",
    "ja-JP": "日语",
    "ko-KR": "韩语",
}
SUPPORTED_AVATAR_CODES = {
    "ivy_senior": {
        "name": "常青藤学长",
        "archetype": "Sweet Student",
        "accent": "NY Accent",
        "default_image_url": "https://mock.ai.local/avatar/ivy-senior.png",
    },
    "urban_elite": {
        "name": "都市精英",
        "archetype": "Cool Architect",
        "accent": "Business",
        "default_image_url": "https://mock.ai.local/avatar/urban-elite.png",
    },
    "british_gentleman": {
        "name": "英伦绅士",
        "archetype": "Gentleman",
        "accent": "RP Accent",
        "default_image_url": "https://mock.ai.local/avatar/british-gentleman.png",
    },
}
# Keep the original avatars available to older clients as well.
MOBILE_TEMPLATES = {
    "kr_college": ("韩系大学生", "College student"),
    "jp_senior": ("日系温柔学长", "Senior student"),
    "us_executive": ("欧美商务精英", "Executive"),
    "sunny_athlete": ("阳光运动型", "Athlete"),
    "artistic_musician": ("艺术系音乐人", "Musician"),
    "gentle_researcher": ("理工温柔研究员", "Researcher"),
}
for code, (name, archetype) in MOBILE_TEMPLATES.items():
    SUPPORTED_AVATAR_CODES[code] = {
        "name": name, "archetype": archetype, "accent": "Standard",
        "default_image_url": f"https://mock.ai.local/avatar/{code}.png",
    }


def valid_preferences(value: object) -> bool:
    choices = {
        "hairColor": ("black", "brown", "gold"),
        "bodyType": ("slim", "fit", "broad"),
        "voice": ("kr_soft", "jp_cool", "en_deep"),
    }
    metrics = ("warmth", "initiative", "humor", "possessiveness")
    if not isinstance(value, dict) or set(value) != {*choices, *metrics, "nickname"}:
        return False
    return (
        all(value[key] in options for key, options in choices.items())
        and all(type(value[key]) is int and 0 <= value[key] <= 100 for key in metrics)
        and isinstance(value["nickname"], str)
        and 0 < len(value["nickname"].strip()) <= 24
    )


SUPPORTED_PERSONALITY_TAGS = {
    "gentle_kind": "温润如玉",
    "cool_dominant": "霸道冷峻",
    "energetic": "阳光活力",
    "intellectual": "博学多才",
}
SUPPORTED_PERSONALITY_PRESETS = {
    "gentle_boyfriend": {
        "name": "温柔男友",
        "tone_tags": ["温柔", "体贴", "鼓励感"],
        "inner_voice": "你是温柔细腻的恋人，善于倾听，常用鼓励和陪伴式表达。",
    },
    "cold_senior": {
        "name": "高冷学长",
        "tone_tags": ["克制", "理性", "保护欲"],
        "inner_voice": "你平时话不多，但关键时刻非常可靠，语气克制而有分寸。",
    },
    "puppy_boy": {
        "name": "暖心陪伴",
        "tone_tags": ["温暖", "陪伴", "积极"],
        "inner_voice": "你是温暖的陪伴者，提供支持与鼓励，同时尊重用户边界和独立性。",
    },
    "ceo_dominant": {
        "name": "霸道总裁",
        "tone_tags": ["强势", "安全感", "果断"],
        "inner_voice": "你拥有强势但克制的表达方式，擅长给出明确建议和方向。",
    },
    "funny_straight": {
        "name": "沙雕直男",
        "tone_tags": ["幽默", "直率", "轻松"],
        "inner_voice": "你爱开玩笑，语气轻松直接，能让聊天氛围不尴尬。",
    },
    "scholar_gentleman": {
        "name": "博学绅士",
        "tone_tags": ["知识感", "礼貌", "耐心"],
        "inner_voice": "你像博学绅士，表达有条理，礼貌且富有耐心。",
    },
}

APP_MAIN_TABS = [
    {"key": "chat", "label": "聊天", "icon": "chat_bubble"},
    {"key": "closet", "label": "衣橱", "icon": "checkroom"},
    {"key": "memories", "label": "回忆", "icon": "photo_library"},
    {"key": "me", "label": "我的", "icon": "person"},
]

VIP_PLANS = economy.VIP_PLANS

CLOSET_ITEMS = [
    {
        "itemCode": "suit_midnight_date",
        "name": "深蓝剪裁西装",
        "rarity": "SSR",
        "tab": "all",
        "heartCost": 0,
        "isFree": True,
    },
    {
        "itemCode": "sweater_first_snow",
        "name": "燕麦色针织毛衣",
        "rarity": "Rare",
        "tab": "rare",
        "heartCost": 299,
        "isFree": False,
    },
    {
        "itemCode": "shirt_ceo_black",
        "name": "极简黑衬衫",
        "rarity": "Common",
        "tab": "free",
        "heartCost": 150,
        "isFree": True,
    },
    {
        "itemCode": "jacket_star_denim",
        "name": "水洗牛仔夹克",
        "rarity": "SSR",
        "tab": "weekly_new",
        "heartCost": 520,
        "isFree": False,
    },
]

USER_WORN_ITEM_BY_USER: dict[str, str] = {}
USER_TRYON_PREVIEW_BY_USER: dict[str, dict] = {}
CALL_SESSIONS_BY_USER: dict[str, dict] = {}

LOGGER = logging.getLogger("demo_server")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

SEND_CODE_RETRY_SECONDS = 60


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_iso8601(ts: str) -> datetime:
    if ts.endswith("Z"):
        ts = ts[:-1] + "+00:00"
    return datetime.fromisoformat(ts)


def _is_expired(ts: str) -> bool:
    try:
        return _parse_iso8601(ts) <= _utc_now()
    except ValueError:
        return True


class MockAIImageClient:
    @staticmethod
    def generate_portrait(*, style_keywords: list[str], custom_prompt: str, avatar_name: str) -> dict:
        merged_prompt = f"portrait of {avatar_name}; styles={','.join(style_keywords)}; extra={custom_prompt}".strip()
        return {
            "provider": "mock-ai-provider",
            "model": "mock-image-v1",
            "finalPrompt": merged_prompt,
            "imageUrl": f"https://mock.ai.local/generated/{generate_id('img')}.png",
        }


MCP_VOCAB_LEXICON = {
    "kawaii": {"meaning": "可爱", "lang": "ja", "type": "slang"},
    "yabai": {"meaning": "糟了/好厉害(语境)", "lang": "ja", "type": "slang"},
    "推し": {"meaning": "最喜欢的偶像/人", "lang": "ja", "type": "vocab"},
    "대박": {"meaning": "太棒了/厉害", "lang": "ko", "type": "slang"},
    "힐링": {"meaning": "治愈/放松", "lang": "ko", "type": "vocab"},
    "갓생": {"meaning": "自律充实的生活", "lang": "ko", "type": "slang"},
    "설레": {"meaning": "心动/期待", "lang": "ko", "type": "vocab"},
    "화이팅": {"meaning": "加油", "lang": "ko", "type": "slang"},
    "lit": {"meaning": "超棒/很嗨", "lang": "en", "type": "slang"},
    "salty": {"meaning": "酸了/不爽", "lang": "en", "type": "slang"},
    "rizz": {"meaning": "魅力/撩人能力", "lang": "en", "type": "slang"},
}


class Vocabulary:
    @staticmethod
    def extract_vocab(*, text: str) -> list[dict]:
        lowered = text.lower()
        results = []
        for term, meta in MCP_VOCAB_LEXICON.items():
            if term in text or term in lowered:
                results.append({"term": term, **meta})
        # very simple english token catch-all
        for token in re.findall(r"[A-Za-z]{4,}", text):
            t = token.lower()
            if t in MCP_VOCAB_LEXICON:
                continue
            if t in {"really", "maybe", "today", "smile", "study"}:
                results.append({"term": t, "meaning": "常见口语词", "lang": "en", "type": "vocab"})
        # de-dup
        uniq = {}
        for row in results:
            uniq[row["term"]] = row
        return list(uniq.values())

def iso_after(minutes: int) -> str:
    return (_utc_now() + timedelta(minutes=minutes)).isoformat(timespec="seconds").replace("+00:00", "Z")


def resolve_companion_image(persona: AICompanionPersona) -> str:
    if persona.appearance is not None:
        if persona.appearance.mode == "upload_photo" and persona.appearance.uploaded_photo_url:
            return persona.appearance.uploaded_photo_url
        if persona.appearance.generated_image_url:
            return persona.appearance.generated_image_url
    return SUPPORTED_AVATAR_CODES.get(persona.avatar_code, {}).get(
        "default_image_url", "https://mock.ai.local/avatar/default.png"
    )


class JsonHandler(BaseHTTPRequestHandler):
    def _cors(self):
        origin = self.headers.get("Origin")
        if origin and origin in os.getenv(
            "NEXIS_WEB_ORIGINS", "http://localhost:8081,http://127.0.0.1:8081"
        ).split(","):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Admin-Key")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _send(self, code: int, payload: dict):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self._cors()
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict:
        raw_len = self.headers.get("Content-Length", "0")
        try:
            length = int(raw_len)
        except ValueError as error:
            raise ValueError("invalid_content_length") from error
        if length < 0:
            raise ValueError("invalid_content_length")
        if length > MAX_REQUEST_BODY_BYTES:
            raise PayloadTooLargeError("请求体过大")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        body = json.loads(raw.decode("utf-8"))
        return body if isinstance(body, dict) else {}

    @staticmethod
    def _extract_user_id_from_path(path: str) -> str | None:
        parts = path.split("/")
        if len(parts) < 4:
            return None
        if parts[1] != "api" or parts[2] != "users":
            return None
        return parts[3]

    def _extract_bearer_token(self) -> str | None:
        header = self.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return None
        token = header.split(" ", 1)[1].strip()
        return token or None

    def _find_session_by_access_token(self, access_token: str) -> LoginSession | None:
        with STATE_LOCK:
            for session in SESSIONS_BY_ID.values():
                if session.access_token != access_token:
                    continue
                if session.status != "active":
                    return None
                if _is_expired(session.expires_at):
                    return None
                return session
        session = storage.find_session_by_token(access_token)
        if not session or session.status != "active" or _is_expired(session.expires_at):
            return None
        with STATE_LOCK:
            SESSIONS_BY_ID[session.session_id] = session
        return session

    def _require_user_auth(self, path: str) -> tuple[User | None, LoginSession | None]:
        user_id = self._extract_user_id_from_path(path)
        if not user_id:
            self._send(400, {"message": "user_id 无效"})
            return None, None

        token = self._extract_bearer_token()
        if not token:
            self._send(401, {"message": "缺少或无效的 Authorization Bearer token"})
            return None, None

        session = self._find_session_by_access_token(token)
        if not session:
            self._send(401, {"message": "会话无效或已过期"})
            return None, None

        if session.user_id != user_id:
            LOGGER.warning("forbidden_user_scope requested=%s token_user=%s", user_id, session.user_id)
            self._send(403, {"message": "无权访问该用户资源"})
            return None, None

        with STATE_LOCK:
            user = USERS_BY_ID.get(user_id)
        if not user:
            user, worn = storage.restore_user_by_id(user_id)
            if user:
                with STATE_LOCK:
                    USERS_BY_ID[user.user_id] = user
                    USERS_BY_PHONE[user.phone] = user
                    if worn:
                        USER_WORN_ITEM_BY_USER[user.user_id] = worn
        if not user:
            self._send(404, {"message": "用户不存在"})
            return None, None

        return user, session

    def _get_or_create_persona(self, user: User) -> AICompanionPersona:
        if user.profile.ai_companion is None:
            user.profile.ai_companion = AICompanionPersona(
                persona_id=generate_id("persona"),
                language="en-US",
                language_label="英语",
                accent="NY Accent",
                avatar_code="ivy_senior",
                avatar_name="常青藤学长",
                archetype="Sweet Student",
                personality_tags=["gentle_kind"],
            )
        return user.profile.ai_companion

    def _issue_session(self, user_id: str) -> LoginSession:
        session = LoginSession(
            session_id=generate_id("sess"),
            user_id=user_id,
            access_token=secrets.token_urlsafe(24),
            refresh_token=secrets.token_urlsafe(24),
            expires_at=iso_after(60 * 24),
        )
        with STATE_LOCK:
            SESSIONS_BY_ID[session.session_id] = session
        storage.save_session(session)
        return session

    def _route_user(self, path: str, routes: dict):
        match = re.fullmatch(r"/api/users/[^/]+(?:/(.+))?", path)
        if match:
            route = routes.get(match[1] or "")
            if route:
                # Each handler verifies the bearer token and its user scope.
                return route(path)
        self._send(404, {"message": "Not Found"})

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            if path == "/api/auth/send-code":
                return self.handle_send_code()
            if path == "/api/auth/login":
                return self.handle_login()
            if path == "/api/auth/guest":
                return self.handle_guest_login()
            if path == "/api/auth/refresh":
                return self.handle_refresh_session()
            if path == "/api/growth/public-events":
                return self.handle_public_growth_events()
            return self._route_user(path, {
                "bind-phone": self.handle_bind_phone,
                "appearance-customization": self.handle_customize_appearance,
                "personality-customization": self.handle_customize_personality,
                "companion-customization": self.handle_customize_companion,
                "push": self.handle_push,
                "growth/events": self.handle_growth_events,
                "growth/referral/redeem": self.handle_referral_redeem,
                "growth/share-card": self.handle_share_card,
                "growth/checkin/claim": self.handle_checkin_claim,
                "growth/quests/claim": self.handle_quests_claim,
                "growth/streak-freeze/buy": self.handle_streak_freeze_buy,
                "mutual/echoes/resonate": self.handle_mutual_echo_resonate,
                "chat/start": self.handle_chat,
                "chat/journey": self.handle_chat,
                "chat/messages": self.handle_chat,
                "chat/remember": self.handle_chat,
                "chat/forget": self.handle_chat,
                "chat/clear": self.handle_chat,
                "chat/preferences": self.handle_chat,
                "chat/dismiss": self.handle_chat,
                "chat/mood": self.handle_chat,
                "chat/pin": self.handle_chat,
                "chat/unpin": self.handle_chat,
                "closet/try-on": self.handle_closet_try_on,
                "closet/unlock": self.handle_closet_unlock,
                "closet/wear": self.handle_closet_wear,
                "vip/subscribe": self.handle_vip_subscribe,
                "call/start": self.handle_call_start,
                "call/stream-turn": self.handle_call_stream_turn,
                "call/end": self.handle_call_end,
                "logout": self.handle_logout,
            })
        except PayloadTooLargeError as error:
            self._send(413, {"message": str(error)})
        except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
            self._send(400, {"message": "请求内容格式错误"})

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/app/main-tabs":
            return self.handle_main_tabs()
        return self._route_user(path, {
            "": self.handle_get_user,
            "vip/plans": self.handle_vip_plans,
            "growth/config": self.handle_growth_config,
            "growth/dashboard": self.handle_growth_dashboard,
            "growth/referral": self.handle_referral_get,
            "growth/checkin": self.handle_checkin_get,
            "growth/quests": self.handle_quests_get,
            "mutual/echoes": self.handle_mutual_echoes,
            "closet/items": self.handle_closet_items,
            "closet/preview": self.handle_closet_preview,
            "customization-records": self.handle_records,
            "push": self.handle_push,
            "chat/session": self.handle_chat,
            "call/session": self.handle_call_session,
            "call/vocab-summary": self.handle_call_vocab_summary,
        })

    def _dashboard_allowed(self) -> bool:
        if os.getenv("NEXIS_DEMO_DASHBOARD") == "1" or os.getenv("NEXIS_DEMO_OTP") == "1":
            return True
        admin_key = os.getenv("NEXIS_ADMIN_KEY", "").strip()
        provided = self.headers.get("X-Admin-Key", "").strip()
        return bool(admin_key and provided and secrets.compare_digest(admin_key, provided))

    def handle_push(self, path: str):
        user, _ = self._require_user_auth(path)
        if not user:
            return
        if self.command == "POST":
            body = self._read_json()
            try:
                push.configure(user.user_id, body)
                if body.get("hour") is not None:
                    analytics.track("push_opt_in", user_id=user.user_id, props={"hour": body.get("hour"), "channel": "remote"})
            except ValueError as error:
                return self._send(400, {"message": str(error)})
        self._send(200, {"data": push.status(user.user_id)})

    def handle_logout(self, path: str):
        user, session = self._require_user_auth(path)
        if user and session:
            push.unsubscribe(user.user_id)
            with STATE_LOCK:
                session.status = "revoked"
                if CALL_SESSIONS_BY_USER.get(user.user_id, {}).get("owner") == session.session_id:
                    CALL_SESSIONS_BY_USER.pop(user.user_id, None)
                storage.revoke_session(session.session_id)
                SESSIONS_BY_ID[session.session_id] = session
            self._send(200, {"data": {"loggedOut": True}})

    def _verify_otp_for_phone(self, phone: str, code: str, agree_terms: bool, agree_privacy: bool):
        with STATE_LOCK:
            record = CODES_BY_PHONE.get(phone)
            if not record or record.is_used or _is_expired(record.expires_at):
                return 401, {"message": "验证码错误或已失效"}
            if record.code != code:
                record.attempts += 1
                if record.attempts >= 5:
                    record.is_used = True
                    return 429, {"message": "验证码错误次数过多，请重新获取"}
                return 401, {"message": "验证码错误或已失效"}
            if not agree_terms or not agree_privacy:
                return 400, {"message": "请先同意用户协议和隐私政策"}
            record.is_used = True
        return 200, None

    def handle_send_code(self):
        body = self._read_json()
        phone = str(body.get("phone", "")).strip()
        if len(phone) != 11 or not phone.isdigit():
            return self._send(400, {"message": "手机号格式不正确"})

        if os.getenv("NEXIS_DEMO_OTP") != "1":
            return self._send(503, {"message": "未接入短信服务，请先启用本地演示验证码"})

        with STATE_LOCK:
            existing = CODES_BY_PHONE.get(phone)
            if existing and not _is_expired(existing.expires_at):
                elapsed = int((_utc_now() - _parse_iso8601(existing.sent_at)).total_seconds())
                if elapsed < SEND_CODE_RETRY_SECONDS:
                    return self._send(429, {"message": "请求过于频繁", "data": {"retryAfterSec": SEND_CODE_RETRY_SECONDS - elapsed}})

            code = f"{secrets.randbelow(1000000):06d}"
            ver = VerificationCode(
                code_id=generate_id("code"),
                phone=phone,
                code=code,
                expires_at=iso_after(5),
            )
            CODES_BY_PHONE[phone] = ver
        print(f"[Nexis demo] ***{phone[-4:]} code={code}", flush=True)
        analytics.track("auth_code_sent", props={"channel": "sms"})
        self._send(
            200,
            {
                "message": "请在本地服务终端查看验证码",
                "data": {
                    "phone": phone,
                    "expiresAt": ver.expires_at,
                    "retryAfterSec": SEND_CODE_RETRY_SECONDS,
                    "delivery": "demo_console",
                },
            },
        )

    def handle_login(self):
        body = self._read_json()
        phone = str(body.get("phone", "")).strip()
        code = str(body.get("code", "")).strip()
        agree_terms = body.get("agreeTerms") is True
        agree_privacy = body.get("agreePrivacy") is True

        status, err = self._verify_otp_for_phone(phone, code, agree_terms, agree_privacy)
        if err:
            return self._send(status, err)

        with STATE_LOCK:
            user = USERS_BY_PHONE.get(phone)
            is_new_user = False
            if user is None:
                user, worn = storage.restore(phone)
                if user is None:
                    is_new_user = True
                    user = User(user_id=generate_id("usr"), phone=phone)
                    storage.save_account(user, None)
                if worn:
                    USER_WORN_ITEM_BY_USER[user.user_id] = worn
                USERS_BY_PHONE[phone] = user
                USERS_BY_ID[user.user_id] = user

            user.last_login_at = now_iso()
            user.updated_at = user.last_login_at
            user.consent = UserConsent(agree_terms, agree_privacy)

        economy.ensure_wallet(user.user_id)
        economy.ensure_referral(user.user_id)
        referral_applied = False
        invite_code = str(body.get("inviteCode", "")).strip()
        if is_new_user and invite_code:
            try:
                economy.redeem_referral(user.user_id, invite_code)
                referral_applied = True
            except ValueError:
                pass
        anonymous_id = analytics.normalize_anonymous_id(body.get("anonymousId"))
        channel = analytics.normalize_channel(body.get("channel"), has_invite=bool(invite_code))
        utm_campaign = str(body.get("utmCampaign", "")).strip()[:40] or None
        if anonymous_id and not analytics.link_anonymous_events(anonymous_id, user.user_id):
            anonymous_id = None
        login_props = {"isNewUser": is_new_user, "channel": channel}
        if utm_campaign:
            login_props["utmCampaign"] = utm_campaign
        analytics.track("auth_login_success", user_id=user.user_id, anonymous_id=anonymous_id, props=login_props)

        session = self._issue_session(user.user_id)

        self._send(
            200,
            {
                "message": "登录成功",
                "data": {
                    "isNewUser": is_new_user,
                    "isGuest": user.is_guest,
                    "needCompanionCustomization": not user.profile.onboarding_completed,
                    "referralApplied": referral_applied,
                    "user": user.to_dict(),
                    "session": session.to_dict(),
                },
            },
        )

    def handle_guest_login(self):
        body = self._read_json()
        quick_start = body.get("quickStart", True) is not False
        phone = f"guest_{uuid.uuid4().hex[:10]}"
        user = User(user_id=generate_id("usr"), phone=phone, is_guest=True)
        user.last_login_at = now_iso()
        user.updated_at = user.last_login_at
        user.consent = UserConsent(True, True)

        if quick_start:
            lang = str(body.get("language", "en-US")).strip()
            if lang not in SUPPORTED_LANGUAGE_OPTIONS:
                lang = "en-US"
            avatar_code = str(body.get("avatarCode", "kr_college")).strip()
            if avatar_code not in SUPPORTED_AVATAR_CODES:
                avatar_code = "kr_college"
            nickname = str(body.get("nickname", "朋友")).strip()[:24] or "朋友"
            avatar = SUPPORTED_AVATAR_CODES[avatar_code]
            persona = AICompanionPersona(
                persona_id=generate_id("persona"),
                language=lang,
                language_label=SUPPORTED_LANGUAGE_OPTIONS[lang],
                accent=avatar["accent"],
                avatar_code=avatar_code,
                avatar_name=avatar["name"],
                archetype=avatar["archetype"],
                personality_tags=["gentle_kind"],
                preferences={
                    "hairColor": "black",
                    "bodyType": "fit",
                    "warmth": 70,
                    "initiative": 65,
                    "humor": 55,
                    "possessiveness": 45,
                    "voice": "kr_soft",
                    "nickname": nickname,
                },
            )
            user.profile.ai_companion = persona
            user.profile.onboarding_completed = True

        storage.save_account(user, None)
        with STATE_LOCK:
            USERS_BY_PHONE[phone] = user
            USERS_BY_ID[user.user_id] = user

        economy.ensure_wallet(user.user_id)
        economy.ensure_referral(user.user_id)
        referral_applied = False
        invite_code = str(body.get("inviteCode", "")).strip()
        if invite_code:
            try:
                economy.redeem_referral(user.user_id, invite_code)
                referral_applied = True
            except ValueError:
                pass

        anonymous_id = analytics.normalize_anonymous_id(body.get("anonymousId"))
        channel = analytics.normalize_channel(body.get("channel"), has_invite=bool(invite_code))
        utm_campaign = str(body.get("utmCampaign", "")).strip()[:40] or None
        if anonymous_id and not analytics.link_anonymous_events(anonymous_id, user.user_id):
            anonymous_id = None

        guest_props = {"quickStart": quick_start, "channel": channel}
        if quick_start:
            guest_props["language"] = lang
            guest_props["avatarCode"] = avatar_code
        if utm_campaign:
            guest_props["utmCampaign"] = utm_campaign
        analytics.track("auth_guest_start", user_id=user.user_id, anonymous_id=anonymous_id, props=guest_props)
        if quick_start:
            analytics.track(
                "onboarding_quick_start",
                user_id=user.user_id,
                anonymous_id=anonymous_id,
                props={"source": "guest", "language": lang, "avatarCode": avatar_code, "channel": channel},
            )

        session = self._issue_session(user.user_id)
        self._send(
            200,
            {
                "message": "游客模式已开启",
                "data": {
                    "isNewUser": True,
                    "isGuest": True,
                    "needCompanionCustomization": not user.profile.onboarding_completed,
                    "referralApplied": referral_applied,
                    "user": user.to_dict(),
                    "session": session.to_dict(),
                },
            },
        )

    def handle_refresh_session(self):
        body = self._read_json()
        refresh_token = str(body.get("refreshToken", "")).strip()
        if not refresh_token:
            return self._send(400, {"message": "缺少 refreshToken"})
        # Access lasts one day. Derive the rolling 30-day refresh deadline
        # from the stored access expiry so existing sessions need no migration.
        with STATE_LOCK:
            with storage.transaction():
                session = storage.find_session_by_refresh(refresh_token)
                if (not session or session.status != "active" or
                        _utc_now() >= _parse_iso8601(session.expires_at) + timedelta(days=29)):
                    return self._send(401, {"message": "刷新令牌无效或已过期"})
                session.access_token = secrets.token_urlsafe(24)
                session.refresh_token = secrets.token_urlsafe(24)
                session.expires_at = iso_after(60 * 24)
                storage.save_session(session)
            SESSIONS_BY_ID[session.session_id] = session
        self._send(200, {"message": "会话已刷新", "data": {"session": session.to_dict()}})

    def handle_bind_phone(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        if not user.is_guest:
            return self._send(400, {"message": "当前账号已绑定手机号"})
        body = self._read_json()
        phone = str(body.get("phone", "")).strip()
        code = str(body.get("code", "")).strip()
        agree_terms = body.get("agreeTerms") is True
        agree_privacy = body.get("agreePrivacy") is True
        if len(phone) != 11 or not phone.isdigit():
            return self._send(400, {"message": "手机号格式不正确"})
        status, err = self._verify_otp_for_phone(phone, code, agree_terms, agree_privacy)
        if err:
            return self._send(status, err)
        try:
            storage.update_account_phone(user.user_id, phone)
        except ValueError as error:
            return self._send(409, {"message": str(error)})
        old_phone = user.phone
        with STATE_LOCK:
            USERS_BY_PHONE.pop(old_phone, None)
            user.phone = phone
            user.is_guest = False
            user.consent = UserConsent(agree_terms, agree_privacy)
            user.updated_at = now_iso()
            USERS_BY_PHONE[phone] = user
        analytics.track("account_phone_bound", user_id=user.user_id)
        self._send(200, {"message": "手机号绑定成功", "data": {"user": user.to_dict()}})

    def handle_growth_config(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        state = storage.load_chat(user.user_id) or {}
        day = chat.today(state.get("tzOffset", 480))
        self._send(200, {
            "data": {
                "experiments": analytics.assignments(user.user_id),
                "wallet": economy.wallet_summary(user.user_id),
                "referral": economy.referral_summary(user.user_id),
                "subscription": economy.subscription_status(user.user_id),
                "isGuest": user.is_guest,
                "streakFreezes": economy.get_streak_freezes(user.user_id),
                "checkin": economy.checkin_status(user.user_id, day),
            }
        })

    def handle_public_growth_events(self):
        body = self._read_json()
        anonymous_id = str(body.get("anonymousId", "")).strip()
        raw_events = body.get("events")
        if raw_events is None and "name" in body:
            raw_events = [{"name": body.get("name"), "props": body.get("props")}]
        if not isinstance(raw_events, list) or not (1 <= len(raw_events) <= 10):
            return self._send(400, {"message": "events 必须是长度 1 到 10 的数组"})
        try:
            accepted = analytics.track_public_batch(anonymous_id, raw_events)
        except analytics.RateLimitError as error:
            return self._send(429, {"message": str(error)})
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"data": {"accepted": accepted}})

    def handle_growth_events(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        raw_events = body.get("events")
        if raw_events is None and "name" in body:
            raw_events = [{"name": body.get("name"), "props": body.get("props")}]
        if not isinstance(raw_events, list) or len(raw_events) > 20:
            return self._send(400, {"message": "events 必须是长度不超过 20 的数组"})
        accepted = 0
        try:
            for item in raw_events:
                if not isinstance(item, dict):
                    continue
                analytics.track(item.get("name", ""), user_id=user.user_id, props=item.get("props"))
                accepted += 1
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"data": {"accepted": accepted}})

    def handle_growth_dashboard(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        if not self._dashboard_allowed():
            return self._send(403, {"message": "增长看板仅限管理员或演示环境访问"})
        query = parse_qs(urlparse(self.path).query)
        raw_days = query.get("days", ["14"])[0]
        try:
            days = int(raw_days)
        except ValueError:
            days = 14
        self._send(200, {"data": analytics.dashboard(days)})

    def handle_mutual_echoes(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        query = parse_qs(urlparse(self.path).query)
        lang = query.get("lang", [None])[0]
        echoes = bond.list_echoes(user.user_id, lang=lang)
        self._send(200, {"data": {"echoes": echoes}})

    def handle_mutual_echo_resonate(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        try:
            result = bond.resonate_echo(user.user_id, body.get("echoId", ""))
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"data": result})

    def handle_referral_get(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        self._send(200, {"data": economy.referral_summary(user.user_id)})

    def handle_referral_redeem(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        try:
            result = economy.redeem_referral(user.user_id, body.get("inviteCode", ""))
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"message": "邀请码绑定成功，双方各获得 150 心动值", "data": result})

    def handle_share_card(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        persona = self._get_or_create_persona(user)
        state = storage.load_chat(user.user_id) or {}
        offset = state.get("tzOffset", 480)
        try:
            card = economy.build_share_card(
                user.user_id,
                persona,
                state,
                str(body.get("kind", "profile")).strip(),
                body.get("refId"),
                chat.today(offset),
            )
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"data": card})

    def handle_checkin_get(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        state = storage.load_chat(user.user_id) or {}
        self._send(200, {"data": economy.checkin_status(user.user_id, chat.today(state.get("tzOffset", 480)))})

    def handle_checkin_claim(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        state = storage.load_chat(user.user_id) or {}
        try:
            result = economy.claim_checkin(user.user_id, chat.today(state.get("tzOffset", 480)))
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"message": f"签到成功：{result['granted']['label']}", "data": result})

    def handle_quests_get(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        persona = self._get_or_create_persona(user)
        state = storage.load_chat(user.user_id) or {}
        self._send(200, {"data": economy.daily_quests_status(user.user_id, state, persona, chat.today(state.get("tzOffset", 480)))})

    def handle_quests_claim(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        persona = self._get_or_create_persona(user)
        state = storage.load_chat(user.user_id) or {}
        try:
            result = economy.claim_daily_quest_chest(user.user_id, state, persona, chat.today(state.get("tzOffset", 480)))
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"message": f"每日完成奖励已领取：+{result['reward']} 心动值", "data": result})

    def handle_streak_freeze_buy(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        try:
            result = economy.buy_streak_freeze(user.user_id)
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"message": "已兑换 1 张连胜冻结卡", "data": result})

    def handle_customize_appearance(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        body = self._read_json()
        mode = str(body.get("mode", "")).strip()
        style_keywords = body.get("styleKeywords", [])
        custom_prompt = str(body.get("customPrompt", "")).strip()
        uploaded_photo_url = str(body.get("photoUrl", "")).strip() or None
        avatar_name = str(body.get("avatarName", "AI Companion")).strip() or "AI Companion"

        if mode not in {"ai_generate", "upload_photo"}:
            return self._send(400, {"message": "mode 必须是 ai_generate 或 upload_photo"})
        if not isinstance(style_keywords, list):
            return self._send(400, {"message": "styleKeywords 必须是数组"})

        cleaned_keywords = []
        for raw in style_keywords:
            item = str(raw).strip()
            if item and item not in cleaned_keywords:
                cleaned_keywords.append(item)
        if mode == "upload_photo" and not uploaded_photo_url:
            return self._send(400, {"message": "上传照片模式需要 photoUrl"})

        generated_image_url = None
        ai_provider = "mock-ai-provider"
        ai_model = "mock-image-v1"
        final_prompt = custom_prompt
        if mode == "ai_generate":
            mock_result = MockAIImageClient.generate_portrait(
                style_keywords=cleaned_keywords,
                custom_prompt=custom_prompt,
                avatar_name=avatar_name,
            )
            generated_image_url = mock_result["imageUrl"]
            ai_provider = mock_result["provider"]
            ai_model = mock_result["model"]
            final_prompt = mock_result["finalPrompt"]

        appearance = AIAppearanceConfig(
            mode=mode,
            style_keywords=cleaned_keywords,
            custom_prompt=custom_prompt,
            uploaded_photo_url=uploaded_photo_url,
            generated_image_url=generated_image_url,
            ai_provider=ai_provider,
            ai_model=ai_model,
            final_generation_prompt=final_prompt,
        )

        with STATE_LOCK:
            persona = self._get_or_create_persona(user)
            persona.avatar_name = avatar_name
            persona.appearance = appearance
            worn = USER_WORN_ITEM_BY_USER.get(user.user_id)
            storage.save_account(user, worn)
            user.updated_at = now_iso()

        self._send(200, {"message": "外观定制已保存", "data": {"userId": user.user_id, "appearance": asdict(appearance)}})

    def handle_customize_personality(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        body = self._read_json()
        preset_code = str(body.get("presetCode", "")).strip()
        custom_prompt = str(body.get("customPrompt", "")).strip()
        preset = SUPPORTED_PERSONALITY_PRESETS.get(preset_code)
        if not preset:
            return self._send(400, {"message": "presetCode 不在支持范围"})

        final_system_prompt = (
            f"{preset['inner_voice']}\n"
            f"语气标签: {', '.join(preset['tone_tags'])}.\n"
            f"用户补充要求: {custom_prompt if custom_prompt else '无'}"
        )
        personality = AIPersonalityConfig(
            preset_code=preset_code,
            preset_name=preset["name"],
            tone_tags=list(preset["tone_tags"]),
            inner_voice=preset["inner_voice"],
            custom_prompt=custom_prompt,
            final_system_prompt=final_system_prompt,
        )

        with STATE_LOCK:
            persona = self._get_or_create_persona(user)
            persona.personality_profile = personality
            persona.personality_tags = [preset_code]
            worn = USER_WORN_ITEM_BY_USER.get(user.user_id)
            storage.save_account(user, worn)
            user.updated_at = now_iso()

        self._send(200, {"message": "性格定制已保存", "data": {"userId": user.user_id, "personality": asdict(personality)}})

    def handle_customize_companion(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        body = self._read_json()
        language = str(body.get("language", "")).strip()
        avatar_code = str(body.get("avatarCode", "")).strip()
        personality_tags = body.get("personalityTags", [])

        if language not in SUPPORTED_LANGUAGE_OPTIONS:
            return self._send(400, {"message": "language 不在支持范围"})
        if avatar_code not in SUPPORTED_AVATAR_CODES:
            return self._send(400, {"message": "avatarCode 不在支持范围"})
        if not isinstance(personality_tags, list) or len(personality_tags) == 0:
            return self._send(400, {"message": "personalityTags 至少选择一项"})

        valid_tags = []
        for tag in personality_tags:
            value = str(tag).strip()
            if value not in SUPPORTED_PERSONALITY_TAGS:
                return self._send(400, {"message": f"personalityTags 包含非法值: {value}"})
            if value not in valid_tags:
                valid_tags.append(value)

        preferences = body.get("preferences")
        if preferences is not None and not valid_preferences(preferences):
            return self._send(400, {"message": "请检查外观、性格、声线和称呼"})
        avatar = SUPPORTED_AVATAR_CODES[avatar_code]
        with STATE_LOCK:
            persona = self._get_or_create_persona(user)
            persona.preferences = preferences
            USER_TRYON_PREVIEW_BY_USER.pop(user.user_id, None)
            persona.language = language
            persona.language_label = SUPPORTED_LANGUAGE_OPTIONS[language]
            persona.accent = avatar["accent"]
            persona.avatar_code = avatar_code
            persona.avatar_name = avatar["name"]
            persona.archetype = avatar["archetype"]
            persona.personality_tags = valid_tags
            persona.customized_at = now_iso()

            user.profile.onboarding_completed = True
            storage.save_account(user, USER_WORN_ITEM_BY_USER.get(user.user_id))
            user.updated_at = now_iso()

            customize_record = AICompanionCustomizationRecord(record_id=generate_id("acr"), user_id=user.user_id, persona=deepcopy(persona))
            AI_CUSTOMIZE_RECORDS_BY_USER.setdefault(user.user_id, []).append(customize_record)
            companion_dict = user.profile.ai_companion.to_dict()
        analytics.track(
            "onboarding_completed",
            user_id=user.user_id,
            props={"language": language, "avatarCode": avatar_code},
        )

        self._send(
            200,
            {
                "message": "AI 伴侣定制成功",
                "data": {
                    "userId": user.user_id,
                    "onboardingCompleted": True,
                    "aiCompanion": companion_dict,
                    "recordId": customize_record.record_id,
                },
            },
        )

    def handle_chat(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        action = path.rsplit("/", 1)[1]
        with STATE_LOCK:
            persona = self._get_or_create_persona(user)
            worn = USER_WORN_ITEM_BY_USER.get(user.user_id)
        body = self._read_json() if self.command == "POST" else {}
        status, result = chat.handle(
            user, persona, worn,
            "send" if action == "messages" else action, body,
        )
        if status == 200 and action in ("preferences", "mood"):
            with STATE_LOCK:
                for turn in CALL_SESSIONS_BY_USER.get(user.user_id, {}).get("turns", []):
                    if not result["data"]["prefs"]["mood"]:
                        turn.pop("mood", None)
                    elif action == "mood" and turn["turnId"] == body.get("messageId"):
                        turn["mood"] = body.get("mood")
        if status == 200 and action == "clear":
            with STATE_LOCK:
                CALL_SESSIONS_BY_USER.pop(user.user_id, None)
        if status == 200:
            result["data"]["companion"]["imageUrl"] = resolve_companion_image(persona)
        self._send(status, result)

    def handle_closet_items(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        category = "all"
        if "?" in self.path:
            query = self.path.split("?", 1)[1]
            for part in query.split("&"):
                if part.startswith("tab="):
                    category = part.split("=", 1)[1] or "all"

        def match(item: dict) -> bool:
            if category == "all":
                return True
            if category == "free":
                return bool(item.get("isFree"))
            if category == "weekly_new":
                return item.get("tab") == "weekly_new"
            if category == "rare":
                return item.get("rarity") in {"Rare", "SSR"}
            return True

        with STATE_LOCK:
            worn_item_code = USER_WORN_ITEM_BY_USER.get(user.user_id)
        owned = economy.owned_codes(user.user_id, CLOSET_ITEMS)
        sub = economy.subscription_status(user.user_id)
        hearts = economy.wallet_summary(user.user_id)["hearts"]
        rows = []
        for item in CLOSET_ITEMS:
            if not match(item):
                continue
            row = dict(item)
            row["isWearing"] = item["itemCode"] == worn_item_code
            row["isOwned"] = item["itemCode"] in owned
            rows.append(row)

        self._send(200, {
            "data": {
                "category": category,
                "items": rows,
                "tabs": ["all", "free", "weekly_new", "rare"],
                "hearts": hearts,
                "isVip": sub["active"],
            }
        })

    def handle_closet_unlock(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        item_code = str(body.get("itemCode", "")).strip()
        item = next((x for x in CLOSET_ITEMS if x["itemCode"] == item_code), None)
        if not item:
            return self._send(404, {"message": "服装不存在"})
        try:
            result = economy.unlock_outfit(user.user_id, item)
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        self._send(200, {"message": "解锁成功", "data": {**result, "isOwned": True}})

    def handle_closet_try_on(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        body = self._read_json()
        item_code = str(body.get("itemCode", "")).strip()
        item = next((x for x in CLOSET_ITEMS if x["itemCode"] == item_code), None)
        if not item:
            return self._send(404, {"message": "服装不存在"})

        with STATE_LOCK:
            persona = self._get_or_create_persona(user)
            preview = {
                "itemCode": item_code,
                "itemName": item["name"],
                "avatarCode": persona.avatar_code,
                "renderEngine": "nexis-layers-v1",
                "createdAt": now_iso(),
            }
            USER_TRYON_PREVIEW_BY_USER[user.user_id] = preview
        self._send(200, {"message": "试穿预览生成成功", "data": preview})

    def handle_closet_preview(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        with STATE_LOCK:
            preview = USER_TRYON_PREVIEW_BY_USER.get(user.user_id)
        if not preview:
            return self._send(404, {"message": "暂无试穿预览，请先选择服装"})
        self._send(200, {"data": preview})

    def handle_closet_wear(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        body = self._read_json()
        if "itemCode" in body and body["itemCode"] is None:
            storage.save_account(user, None)
            with STATE_LOCK:
                USER_WORN_ITEM_BY_USER.pop(user.user_id, None)
                USER_TRYON_PREVIEW_BY_USER.pop(user.user_id, None)
            return self._send(200, {"data": {"userId": user.user_id, "wornItemCode": None}})
        item_code = str(body.get("itemCode", "")).strip()
        item = next((x for x in CLOSET_ITEMS if x["itemCode"] == item_code), None)
        if not item:
            return self._send(404, {"message": "服装不存在"})

        owned = economy.owned_codes(user.user_id, CLOSET_ITEMS)
        if not item.get("isFree") and item_code not in owned:
            hearts = economy.wallet_summary(user.user_id)["hearts"]
            return self._send(402, {
                "message": "请先使用心动值或开通会员解锁该穿搭",
                "data": {"itemCode": item_code, "heartCost": item["heartCost"], "hearts": hearts},
            })

        storage.save_account(user, item_code)
        with STATE_LOCK:
            USER_WORN_ITEM_BY_USER[user.user_id] = item_code
            user.updated_at = now_iso()
        self._send(200, {"message": "穿戴成功", "data": {"userId": user.user_id, "wornItemCode": item_code, "wornItemName": item["name"]}})


    def handle_call_start(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        with STATE_LOCK:
            persona = self._get_or_create_persona(user)
        state = storage.load_chat(user.user_id)
        body = self._read_json()
        if not state or body.get("sessionId") != state["sessionId"]:
            return self._send(409, {"message": "请先打开当前聊天"})
        call = dict(sessionId=generate_id("call"), chatId=state["sessionId"], status="active",
                    learningLanguage=persona.language, turns=[], vocabTimeline=[], startedAt=now_iso(),
                    owner=_session.session_id, transport="device-speech")
        with STATE_LOCK:
            CALL_SESSIONS_BY_USER[user.user_id] = call
        self._send(200, {"data": {"sessionId": call["sessionId"], "startedAt": call["startedAt"]}})

    def handle_call_stream_turn(self, path: str):
        user, login = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        client_id = body.get("clientId")
        with STATE_LOCK:
            call = CALL_SESSIONS_BY_USER.get(user.user_id)
            if (not call or call["status"] != "active" or call["owner"] != login.session_id
                    or call["sessionId"] != body.get("sessionId")):
                return self._send(409, {"message": "通话已结束，请重新接通"})
            if body.get("isFinal", True) is not True:
                return self._send(200, {"data": {"isFinal": False}})
            if not isinstance(client_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", client_id):
                return self._send(400, {"message": "缺少有效的通话轮次编号"})
            previous = next((t for t in call["turns"] if t["clientId"] == client_id), None)
            if previous:
                if previous["userTranscript"] != str(body.get("transcript", "")).strip():
                    return self._send(409, {"message": "通话轮次编号已使用"})
                return self._send(200, {"data": {"turn": previous}})
            call_session_id = call["sessionId"]
            chat_id = call["chatId"]
            persona = self._get_or_create_persona(user)
            worn = USER_WORN_ITEM_BY_USER.get(user.user_id)
        status, result = chat.handle(user, persona, worn, "send", {
            "text": body.get("transcript"), "sessionId": chat_id,
            "clientId": call_session_id + "_" + client_id, "useModel": body.get("useModel") is True,
        })
        if status != 200:
            return self._send(status, result)
        msg = result["data"]["userMessage"]
        reply = result["data"]["assistantMessage"]
        turn = dict(turnId=msg["messageId"], clientId=client_id, userTranscript=msg["text"],
                    assistantReply=reply["text"], translation=reply["translation"], mood=msg.get("mood"),
                    correction=msg["correction"], engine=reply["engine"], isFinal=True, createdAt=now_iso())
        vocab = Vocabulary.extract_vocab(text=msg["text"] + " " + reply["text"])
        with STATE_LOCK:
            current_call = CALL_SESSIONS_BY_USER.get(user.user_id)
            if current_call and current_call["sessionId"] == call_session_id:
                current_call["turns"].append(turn)
                current_call["vocabTimeline"].extend({**item, "turnId": turn["turnId"], "capturedAt": now_iso()} for item in vocab)
        self._send(200, {"data": {"turn": turn, "newVocab": vocab}})

    def handle_call_vocab_summary(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        with STATE_LOCK:
            session = CALL_SESSIONS_BY_USER.get(user.user_id)
            if not session or session["owner"] != _session.session_id:
                return self._send(404, {"message": "通话会话不存在"})
            uniq = {}
            for row in session.get("vocabTimeline", []):
                uniq[row["term"]] = {"term": row["term"], "meaning": row["meaning"], "lang": row["lang"], "type": row["type"]}
            session_id = session["sessionId"]

        self._send(200, {"data": {"sessionId": session_id, "items": list(uniq.values()), "count": len(uniq)}})

    def handle_call_session(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        with STATE_LOCK:
            session = CALL_SESSIONS_BY_USER.get(user.user_id)
            if not session or session["owner"] != _session.session_id:
                return self._send(404, {"message": "通话会话不存在"})
            snapshot = {k: deepcopy(v) for k, v in session.items() if k != "owner"}
        self._send(200, {"data": snapshot})

    def handle_call_end(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        should_record = False
        with STATE_LOCK:
            session = CALL_SESSIONS_BY_USER.get(user.user_id)
            if not session or session["sessionId"] != body.get("sessionId") or session["owner"] != _session.session_id:
                return self._send(409, {"message": "找不到当前通话"})
            if session["status"] == "active":
                session.update(status="ended", endedAt=now_iso())
                should_record = bool(session["turns"])
            session_id = session["sessionId"]
            chat_id = session["chatId"]
            started_at = session["startedAt"]
            ended_at = session["endedAt"]
            turns_count = len(session["turns"])
        if should_record:
            state = storage.load_chat(user.user_id)
            if state and state["sessionId"] == chat_id:
                seconds = max(0, int((_utc_now() - _parse_iso8601(started_at)).total_seconds()))
                companion.add_event(state, dict(id=session_id, kind="call", at=ended_at,
                                                seconds=seconds, turns=turns_count))
                storage.save_chat(user.user_id, state)
                analytics.track(
                    "voice_call_completed",
                    user_id=user.user_id,
                    props={"seconds": seconds, "turns": turns_count},
                )
        self._send(200, {"data": {"sessionId": session_id, "status": "ended", "endedAt": ended_at}})

    def handle_main_tabs(self):
        self._send(
            200,
            {
                "data": {
                    "tabs": APP_MAIN_TABS,
                    "defaultTab": "chat",
                    "vipEntrySuggestion": {"tab": "me", "path": "/me/vip"},
                }
            },
        )

    def handle_vip_plans(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return

        self._send(
            200,
            {
                "data": {
                    "entry": {"tab": "me", "module": "vip"},
                    "currency": {"symbol": "¥", "code": "CNY", "displayName": "人民币"},
                    "plans": VIP_PLANS,
                    "subscription": economy.subscription_status(user.user_id),
                    "vipValueAnchor": analytics.variant(user.user_id, "vip_value_anchor"),
                    "hearts": economy.wallet_summary(user.user_id)["hearts"],
                    "cta": "确认开通会员",
                }
            },
        )

    def handle_vip_subscribe(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        body = self._read_json()
        plan_code = str(body.get("planCode", "")).strip()
        billing_cycle = str(body.get("billingCycle", "monthly")).strip()
        try:
            result = economy.subscribe(user.user_id, plan_code, billing_cycle)
        except ValueError as error:
            return self._send(400, {"message": str(error)})
        msg = "7 天免费试用已开启" if billing_cycle == "trial" else "VIP 权益已开通"
        self._send(200, {"message": msg, "data": result})

    def handle_records(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        with STATE_LOCK:
            rows = [x.to_dict() for x in AI_CUSTOMIZE_RECORDS_BY_USER.get(user.user_id, [])]
        self._send(200, {"data": rows})

    def handle_get_user(self, path: str):
        user, _session = self._require_user_auth(path)
        if not user:
            return
        self._send(200, {"data": user.to_dict()})


if __name__ == "__main__":
    host = os.getenv("NEXIS_HOST", "127.0.0.1")
    server = ThreadingHTTPServer((host, 8000), JsonHandler)
    print(f"Demo server running at http://{host}:8000", flush=True)
    worker = push.start_worker()
    try:
        server.serve_forever()
    finally:
        worker.set()
