"""Local demo storage. Credentials, verification codes and sessions stay in memory."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import sqlite3

from models import AIAppearanceConfig, AICompanionPersona, AIPersonalityConfig, User


@contextmanager
def database():
    path = Path(os.environ.get("NEXIS_DB") or Path(__file__).parent / ".data" / "nexis.sqlite3")
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    try:
        with db:
            db.execute("""CREATE TABLE IF NOT EXISTS accounts (
                phone TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, created_at TEXT,
                persona TEXT, worn TEXT, chat TEXT)""")
            db.execute("""CREATE TABLE IF NOT EXISTS deliveries (
                user_id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, hour INTEGER NOT NULL,
                offset INTEGER NOT NULL, day TEXT NOT NULL DEFAULT '', ticket TEXT, sent_at REAL)""")
            yield db
    finally:
        db.close()


def restore(phone):
    with database() as db:
        row = db.execute("SELECT user_id, created_at, persona, worn FROM accounts WHERE phone=?",
                         (phone,)).fetchone()
    if not row:
        return None, None
    user = User(user_id=row[0], phone=phone, created_at=row[1])
    if row[2]:
        data = json.loads(row[2])
        for key, cls in (("appearance", AIAppearanceConfig), ("personality_profile", AIPersonalityConfig)):
            if data.get(key):
                data[key] = cls(**data[key])
        user.profile.ai_companion = AICompanionPersona(**data)
        user.profile.onboarding_completed = True
    return user, row[3]


def save_account(user, worn):
    persona = user.profile.ai_companion
    saved = json.dumps(persona.to_dict(), ensure_ascii=False) if user.profile.onboarding_completed else None
    with database() as db:
        db.execute("""INSERT INTO accounts(phone, user_id, created_at, persona, worn)
                      VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
                      persona=excluded.persona, worn=excluded.worn""",
                   (user.phone, user.user_id, user.created_at, saved, worn))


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
