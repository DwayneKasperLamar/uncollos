"""The chat on uncollos.site. A visitor writes, staff answer from the Atelier, and the visitor sees the answer in the same box.

There is no account: each conversation has a long random token that only the visitor's browser holds. Anyone can write here,
so there are limits on how long, how often and how many.
"""

import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import HTTPException
from pydantic import Field

from app import db, mailer, notices
from app.catalogue import Camel

TEAM_ADDRESS = "reachus@uncollos.site"
MAX_WAITING = 20          # messages a visitor can send before anyone answers
PER_MINUTE = 8            # from one address
NEW_CHATS_PER_HOUR = 60   # from everybody together: a flood cannot fill the database


class Line(Camel):
    from_staff: bool
    body: str
    at: str


class Thread(Camel):
    token: str
    messages: list[Line]


class Send(Camel):
    token: str = Field(default="", max_length=80)
    name: str = Field(default="", max_length=60)
    email: str = Field(default="", max_length=120)
    body: str = Field(default="", max_length=1000)
    website: str = Field(default="", max_length=200)  # a box people cannot see: only a robot fills it


class Chat(Camel):
    id: str
    name: str
    email: str
    unread: bool
    last_at: str
    preview: str = ""


class ChatDetail(Chat):
    messages: list[Line] = []


_lock = threading.Lock()
_hits: dict[str, deque] = defaultdict(deque)
_new: deque = deque()


def reset_limits() -> None:
    with _lock:
        _hits.clear()
        _new.clear()


def _allow(queue: deque, most: int, seconds: int) -> None:
    now = time.monotonic()
    with _lock:
        while queue and now - queue[0] > seconds:
            queue.popleft()
        if len(queue) >= most:
            raise HTTPException(429, "That is a lot of messages. Wait a little and try again.")
        queue.append(now)


def _ready() -> None:
    if not db.table_exists("web_chats"):
        raise HTTPException(503, "The chat is not ready yet. Write to " + TEAM_ADDRESS + ".")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _lines(chat_id: str) -> list[Line]:
    rows = db.select("web_messages", {"select": "from_staff,body,created_at", "chat_id": f"eq.{chat_id}", "order": "created_at.asc", "limit": "200"})
    return [Line(from_staff=r["from_staff"], body=r["body"], at=r["created_at"]) for r in rows]


def _by_token(token: str) -> dict | None:
    if len(token) < 20:
        return None
    rows = db.select("web_chats", {"select": "*", "token": f"eq.{token}", "limit": "1"})
    return rows[0] if rows else None


def read(token: str) -> Thread:
    _ready()
    chat = _by_token(token)
    if not chat:
        return Thread(token="", messages=[])
    return Thread(token=chat["token"], messages=_lines(chat["id"]))


class Arrived(Camel):
    chat_id: str
    who: str
    body: str
    first: bool  # nobody was already waiting in this conversation: worth an email as well as a phone alert


def send(new: Send, address: str) -> tuple[Thread, Arrived | None]:
    """The thread as it now stands, and what to tell the team."""
    _ready()
    body = new.body.strip()
    if new.website.strip():
        return Thread(token="", messages=[]), None
    if not body:
        raise HTTPException(422, "Write a message first.")
    _allow(_hits[address], PER_MINUTE, 60)
    email = new.email.strip()
    if email and ("@" not in email or " " in email):
        raise HTTPException(422, "That email address does not look right.")

    chat = _by_token(new.token)
    waiting = 0
    if chat:
        for line in reversed(_lines(chat["id"])):
            if line.from_staff:
                break
            waiting += 1
        if waiting >= MAX_WAITING:
            raise HTTPException(429, "We have your messages and will answer. You can also write to " + TEAM_ADDRESS + ".")
        patch = {"unread": True, "last_at": _now()}
        if email:
            patch["email"] = email
        if new.name.strip():
            patch["name"] = new.name.strip()
        db.update("web_chats", {"id": f"eq.{chat['id']}"}, patch)
    else:
        _allow(_new, NEW_CHATS_PER_HOUR, 3600)
        chat = db.insert("web_chats", {"token": secrets.token_urlsafe(32), "name": new.name.strip(), "email": email, "unread": True, "last_at": _now()})
    db.insert("web_messages", {"chat_id": chat["id"], "from_staff": False, "body": body, "created_at": _now()})

    who = chat.get("name") or new.name.strip() or email or "A visitor"
    return Thread(token=chat["token"], messages=_lines(chat["id"])), Arrived(chat_id=chat["id"], who=who, body=body, first=waiting == 0)


def tell_team(arrived: Arrived) -> None:
    """Every message rings the team's phones at once; the first of a conversation is emailed too."""
    notices.push_staff(f"{arrived.who} wrote on the website", arrived.body[:200], {"url": f"/atelier/messages?id={arrived.chat_id}"})
    if arrived.first:
        mailer.send(TEAM_ADDRESS, "New message on uncollos.site", f"{arrived.who} wrote in the website chat:\n\n{arrived.body}\n\nAnswer in the Atelier, under Messages.")


# ----- staff -----
def _chat(row: dict, preview: str = "") -> Chat:
    return Chat(id=row["id"], name=row.get("name") or "", email=row.get("email") or "", unread=bool(row.get("unread")), last_at=row["last_at"], preview=preview)


def chats() -> list[Chat]:
    if not db.table_exists("web_chats"):
        return []
    rows = db.select("web_chats", {"select": "*", "order": "last_at.desc", "limit": "100"})
    out = []
    for row in rows:
        last = db.select("web_messages", {"select": "body", "chat_id": f"eq.{row['id']}", "order": "created_at.desc", "limit": "1"})
        out.append(_chat(row, last[0]["body"][:120] if last else ""))
    return out


def _row(chat_id: str) -> dict:
    _ready()
    rows = db.select("web_chats", {"select": "*", "id": f"eq.{chat_id}", "limit": "1"})
    if not rows:
        raise HTTPException(404, "That conversation is gone.")
    return rows[0]


def open_chat(chat_id: str) -> ChatDetail:
    row = _row(chat_id)
    if row.get("unread"):
        db.update("web_chats", {"id": f"eq.{chat_id}"}, {"unread": False})
        row = {**row, "unread": False}
    return ChatDetail(**_chat(row).model_dump(), messages=_lines(chat_id))


def reply(chat_id: str, body: str) -> tuple[ChatDetail, str]:
    """Saves the answer. Returns the address to email it to ("" when the visitor gave none)."""
    row = _row(chat_id)
    body = body.strip()
    if not body:
        raise HTTPException(422, "Write an answer first.")
    db.insert("web_messages", {"chat_id": chat_id, "from_staff": True, "body": body[:1000], "created_at": _now()})
    db.update("web_chats", {"id": f"eq.{chat_id}"}, {"unread": False, "last_at": _now()})
    return open_chat(chat_id), row.get("email") or ""


def email_reply(to: str, body: str) -> None:
    mailer.send(to, "Uncollos answered your message", f"{body}\n\n— Uncollos\nYou can carry on the chat on uncollos.site, or write to {TEAM_ADDRESS}.")


def remove(chat_id: str) -> None:
    _row(chat_id)
    db.delete("web_chats", {"id": f"eq.{chat_id}"})
