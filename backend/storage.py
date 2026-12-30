"""Local SQLite storage with WAL mode, persistent sessions, growth analytics, and economy tables."""
from contextlib import contextmanager
from contextvars import ContextVar
import json
import os
from pathlib import Path
import sqlite3
import threading

from models import AIAppearanceConfig, AICompanionPersona, AIPersonalityConfig, LoginSession, User

_SCHEMA_LOCK = threading.Lock()
_INITIALIZED_DBS: dict[str, int] = {}

_SCHEMA_SQL = (
    """CREATE TABLE IF NOT EXISTS accounts (
        phone TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, created_at TEXT,
        persona TEXT, worn TEXT, chat TEXT)""",
    """CREATE TABLE IF NOT EXISTS deliveries (
        user_id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, hour INTEGER NOT NULL,
        offset INTEGER NOT NULL, day TEXT NOT NULL DEFAULT '', ticket TEXT, sent_at REAL)""",
    """CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
        access_token TEXT UNIQUE NOT NULL, refresh_token TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS idx_sessions_access ON sessions(access_token)",
    """CREATE TABLE IF NOT EXISTS growth_events (
        event_id TEXT PRIMARY KEY, user_id TEXT, anonymous_id TEXT,
        event_name TEXT NOT NULL, props TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS idx_growth_events_name_time ON growth_events(event_name, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_growth_events_user_time ON growth_events(user_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_growth_events_anon ON growth_events(anonymous_id, created_at)",
    """CREATE TABLE IF NOT EXISTS attribution_links (
        anonymous_id TEXT PRIMARY KEY, user_id TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS wallets (
        user_id TEXT PRIMARY KEY, hearts INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS heart_ledger (
        entry_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, delta INTEGER NOT NULL,
        reason TEXT NOT NULL, ref_id TEXT, created_at TEXT NOT NULL)""",
    """CREATE UNIQUE INDEX IF NOT EXISTS idx_heart_ledger_dedup
        ON heart_ledger(user_id, reason, ref_id) WHERE ref_id IS NOT NULL""",
    """CREATE TABLE IF NOT EXISTS owned_outfits (
        user_id TEXT NOT NULL, item_code TEXT NOT NULL, unlocked_at TEXT NOT NULL,
        PRIMARY KEY(user_id, item_code))""",
    """CREATE TABLE IF NOT EXISTS subscriptions (
        user_id TEXT PRIMARY KEY, plan_code TEXT NOT NULL, status TEXT NOT NULL,
        billing_cycle TEXT NOT NULL, trial_used INTEGER NOT NULL DEFAULT 0,
        started_at TEXT NOT NULL, expires_at TEXT, updated_at TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS referrals (
        user_id TEXT PRIMARY KEY, invite_code TEXT UNIQUE NOT NULL,
        referred_by TEXT, redeemed_at TEXT, created_at TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS inventory (
        user_id TEXT PRIMARY KEY, streak_freezes INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS checkin_stamps (
        user_id TEXT NOT NULL, day TEXT NOT NULL, stamp_index INTEGER NOT NULL,
        reward_desc TEXT NOT NULL, claimed_at TEXT NOT NULL,
        PRIMARY KEY(user_id, day))""",
    """CREATE TABLE IF NOT EXISTS community_echoes (
        echo_id TEXT PRIMARY KEY, user_id TEXT, lang TEXT NOT NULL,
        hero_code TEXT NOT NULL, tag TEXT NOT NULL, text TEXT NOT NULL,
        resonates INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)""",
    "CREATE INDEX IF NOT EXISTS idx_community_echoes_time ON community_echoes(created_at DESC)",
    """CREATE TABLE IF NOT EXISTS echo_resonances (
        echo_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL,
        PRIMARY KEY(echo_id, user_id))""",
)


def _ensure_schema(db: sqlite3.Connection, path: Path) -> None:
    resolved = str(path.resolve())
    try:
        inode = os.stat(resolved).st_ino
    except OSError:
        inode = -1
    if _INITIALIZED_DBS.get(resolved) == inode:
        return
    with _SCHEMA_LOCK:
        try:
            inode = os.stat(resolved).st_ino
        except OSError:
            inode = -1
        if _INITIALIZED_DBS.get(resolved) == inode:
            return
        db.execute("PRAGMA journal_mode=WAL")
        with db:
            for statement in _SCHEMA_SQL:
                db.execute(statement)
        _INITIALIZED_DBS[resolved] = inode


def _hydrate_user(row) -> tuple[User, str | None]:
    user_id, phone, created_at, persona_raw, worn = row
    user = User(
        user_id=user_id,
        phone=phone,
        created_at=created_at,
        is_guest=phone.startswith("guest_"),
    )
    if persona_raw:
        data = json.loads(persona_raw)
        for key, cls in (("appearance", AIAppearanceConfig), ("personality_profile", AIPersonalityConfig)):
            if data.get(key):
                data[key] = cls(**data[key])
        user.profile.ai_companion = AICompanionPersona(**data)
        user.profile.onboarding_completed = True
    return user, worn


_active = ContextVar("active_growth_db", default=None)


@contextmanager
def transaction():
    """A journey's state, inventory, rewards and events must commit together."""
    if _active.get() is not None:
        yield _active.get()
        return
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        token = _active.set(db)
        try:
            yield db
        finally:
            _active.reset(token)


@contextmanager
def database():
    if _active.get() is not None:
        yield _active.get()
        return
    raw_path = os.environ.get("NEXIS_DB") or os.environ.get("NEXIS_DB_PATH")
    path = Path(raw_path) if raw_path else Path(__file__).parent / ".data" / "nexis.sqlite3"
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10.0)
    try:
        db.execute("PRAGMA busy_timeout=5000")
        db.execute("PRAGMA synchronous=NORMAL")
        _ensure_schema(db, path)
        with db:
            yield db
    finally:
        db.close()


def restore(phone):
    with database() as db:
        row = db.execute(
            "SELECT user_id, phone, created_at, persona, worn FROM accounts WHERE phone=?",
            (phone,),
        ).fetchone()
    if not row:
        return None, None
    return _hydrate_user(row)


def restore_user_by_id(user_id):
    with database() as db:
        row = db.execute(
            "SELECT user_id, phone, created_at, persona, worn FROM accounts WHERE user_id=?",
            (user_id,),
        ).fetchone()
    if not row:
        return None, None
    return _hydrate_user(row)


def save_account(user, worn):
    persona = user.profile.ai_companion
    saved = json.dumps(persona.to_dict(), ensure_ascii=False) if user.profile.onboarding_completed else None
    with database() as db:
        db.execute("""INSERT INTO accounts(phone, user_id, created_at, persona, worn)
                      VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
                      phone=excluded.phone, persona=excluded.persona, worn=excluded.worn""",
                   (user.phone, user.user_id, user.created_at, saved, worn))


def update_account_phone(user_id, new_phone):
    with database() as db:
        conflict = db.execute(
            "SELECT user_id FROM accounts WHERE phone=? AND user_id<>?",
            (new_phone, user_id),
        ).fetchone()
        if conflict:
            raise ValueError("该手机号已注册")
        result = db.execute("UPDATE accounts SET phone=? WHERE user_id=?", (new_phone, user_id))
        if not result.rowcount:
            raise LookupError("Account missing")


def save_session(session: LoginSession):
    with database() as db:
        db.execute("""INSERT INTO sessions(session_id, user_id, access_token, refresh_token, status, created_at, expires_at)
                      VALUES(?,?,?,?,?,?,?) ON CONFLICT(session_id) DO UPDATE SET
                      access_token=excluded.access_token, refresh_token=excluded.refresh_token,
                      status=excluded.status, expires_at=excluded.expires_at""",
                   (session.session_id, session.user_id, session.access_token, session.refresh_token,
                    session.status, session.created_at, session.expires_at))


def find_session_by_token(access_token: str) -> LoginSession | None:
    with database() as db:
        row = db.execute(
            """SELECT session_id, user_id, access_token, refresh_token, status, created_at, expires_at
               FROM sessions WHERE access_token=?""",
            (access_token,),
        ).fetchone()
    return LoginSession(*row) if row else None


def find_session_by_refresh(refresh_token: str) -> LoginSession | None:
    with database() as db:
        row = db.execute(
            """SELECT session_id, user_id, access_token, refresh_token, status, created_at, expires_at
               FROM sessions WHERE refresh_token=?""",
            (refresh_token,),
        ).fetchone()
    return LoginSession(*row) if row else None


def revoke_session(session_id: str):
    with database() as db:
        db.execute("UPDATE sessions SET status='revoked' WHERE session_id=?", (session_id,))


def load_chat(user_id):
    with database() as db:
        row = db.execute("SELECT chat FROM accounts WHERE user_id=?", (user_id,)).fetchone()
    return json.loads(row[0]) if row and row[0] else None


def save_chat(user_id, chat):
    with database() as db:
        result = db.execute("UPDATE accounts SET chat=? WHERE user_id=?",
                            (json.dumps(chat, ensure_ascii=False), user_id))
        if not result.rowcount:
            raise LookupError("Account missing")
