"""The chat on uncollos.site and inside the app. A visitor writes, staff answer from the Atelier, and the visitor sees the answer
in the same box. In the app the person is signed in and a chat is about one thing (a piece of furniture, a piece of art, or
nothing in particular); the answer reaches their phone as an alert instead of an email.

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
    in_app: bool = False  # written in the app by a signed-in person (answers go to their phone)
    about: str = ""  # what the chat is about, e.g. "Furniture: Oak side table"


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


# ----- in the app -----
SUBJECTS = ("furniture", "art", "general")
SUBJECT_WORDS = {"furniture": "Furniture", "art": "Art", "general": "A question"}


class AppSend(Camel):
    subject_kind: str = Field(default="general", max_length=20)
    subject_id: str = Field(default="", max_length=60)
    body: str = Field(default="", max_length=1000)


class MyChat(Camel):
    id: str
    subject_kind: str
    subject_id: str
    subject_title: str
    last_at: str
    preview: str = ""
    unread: bool = False  # staff answered and the person has not opened it yet


class MyThread(MyChat):
    messages: list[Line] = []


def _subject_title(kind: str, subject_id: str) -> str:
    """The name of what the chat is about, looked up here so nobody can make up a title."""
    from app import catalogue, furniture

    if kind == "furniture":
        piece = furniture.get_public(subject_id)
        if not piece:
            raise HTTPException(404, "That piece of furniture is no longer available.")
        return piece.name
    if kind == "art":
        art = catalogue.get_artwork(subject_id)
        if not art:
            raise HTTPException(404, "That piece is no longer available.")
        return art.title
    return ""


def _mine(row: dict, preview: str = "") -> MyChat:
    return MyChat(id=row["id"], subject_kind=row.get("subject_kind") or "general", subject_id=row.get("subject_id") or "",
                  subject_title=row.get("subject_title") or "", last_at=row["last_at"], preview=preview, unread=bool(row.get("user_unread")))


def my_chats(user_id: str) -> list[MyChat]:
    if not db.table_exists("web_chats"):
        return []
    rows = db.select("web_chats", {"select": "*", "user_id": f"eq.{user_id}", "order": "last_at.desc", "limit": "50"})
    out = []
    for row in rows:
        last = db.select("web_messages", {"select": "body", "chat_id": f"eq.{row['id']}", "order": "created_at.desc", "limit": "1"})
        out.append(_mine(row, last[0]["body"][:120] if last else ""))
    return out


def _my_row(user_id: str, chat_id: str) -> dict:
    _ready()
    rows = db.select("web_chats", {"select": "*", "id": f"eq.{chat_id}", "user_id": f"eq.{user_id}", "limit": "1"}) if _uuid(chat_id) else []
    if not rows:
        raise HTTPException(404, "That chat is gone.")
    return rows[0]


def _uuid(value: str) -> bool:
    import uuid

    try:
        uuid.UUID(value)
        return True
    except ValueError:
        return False


def my_thread(user_id: str, chat_id: str) -> MyThread:
    row = _my_row(user_id, chat_id)
    if row.get("user_unread"):
        db.update("web_chats", {"id": f"eq.{chat_id}"}, {"user_unread": False})
        row = {**row, "user_unread": False}
    return MyThread(**_mine(row).model_dump(), messages=_lines(chat_id))


def find_mine(user_id: str, kind: str, subject_id: str) -> MyThread | None:
    """The person's chat about this thing, if there is one, so the app carries on the same conversation."""
    if kind not in SUBJECTS:
        raise HTTPException(422, "That is not something we can chat about.")
    if not db.table_exists("web_chats"):
        return None
    rows = db.select("web_chats", {"select": "id", "user_id": f"eq.{user_id}", "subject_kind": f"eq.{kind}", "subject_id": f"eq.{subject_id}",
                                   "order": "last_at.desc", "limit": "1"})
    return my_thread(user_id, rows[0]["id"]) if rows else None


def app_send(user_id: str, email: str | None, name: str | None, new: AppSend) -> tuple[MyThread, Arrived]:
    _ready()
    body = new.body.strip()
    kind = new.subject_kind if new.subject_kind in SUBJECTS else ""
    if not kind:
        raise HTTPException(422, "That is not something we can chat about.")
    if not body:
        raise HTTPException(422, "Write a message first.")
    subject_id = new.subject_id.strip() if kind != "general" else ""
    _allow(_hits[f"user:{user_id}"], PER_MINUTE, 60)
    rows = db.select("web_chats", {"select": "*", "user_id": f"eq.{user_id}", "subject_kind": f"eq.{kind}", "subject_id": f"eq.{subject_id}",
                                   "order": "last_at.desc", "limit": "1"})
    waiting = 0
    if rows:
        chat = rows[0]
        for line in reversed(_lines(chat["id"])):
            if line.from_staff:
                break
            waiting += 1
        if waiting >= MAX_WAITING:
            raise HTTPException(429, "We have your messages and will answer soon.")
        db.update("web_chats", {"id": f"eq.{chat['id']}"}, {"unread": True, "last_at": _now()})
    else:
        title = _subject_title(kind, subject_id)
        chat = db.insert("web_chats", {"token": secrets.token_urlsafe(32), "name": (name or "").strip()[:60], "email": (email or "").strip()[:120],
                                       "unread": True, "last_at": _now(), "user_id": user_id, "subject_kind": kind, "subject_id": subject_id,
                                       "subject_title": title[:120]})
    db.insert("web_messages", {"chat_id": chat["id"], "from_staff": False, "body": body, "created_at": _now()})
    who = chat.get("name") or name or email or "Someone"
    about = f" about {chat.get('subject_title')}" if chat.get("subject_title") else ""
    return my_thread(user_id, chat["id"]), Arrived(chat_id=chat["id"], who=f"{who}{about}", body=body, first=waiting == 0)


def tell_app_team(arrived: Arrived) -> None:
    notices.push_staff(f"{arrived.who} wrote in the app", arrived.body[:200], {"url": f"/atelier/messages?id={arrived.chat_id}"})
    if arrived.first:
        mailer.send(TEAM_ADDRESS, "New message in the Uncollos app", f"{arrived.who} wrote in the app:\n\n{arrived.body}\n\nAnswer in the Atelier, under Messages.")


def tell_person(user_id: str, chat_id: str, body: str) -> None:
    notices.push_to(user_id, "Uncollos answered", body[:200], {"url": f"/chat/{chat_id}"})


# ----- staff -----
def _chat(row: dict, preview: str = "") -> Chat:
    kind = row.get("subject_kind") or ""
    title = row.get("subject_title") or ""
    about = f"{SUBJECT_WORDS.get(kind, '')}: {title}" if title else (SUBJECT_WORDS.get(kind, "") if row.get("user_id") else "")
    return Chat(id=row["id"], name=row.get("name") or "", email=row.get("email") or "", unread=bool(row.get("unread")), last_at=row["last_at"],
                preview=preview, in_app=bool(row.get("user_id")), about=about)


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


def reply(chat_id: str, body: str) -> tuple[ChatDetail, str, str]:
    """Saves the answer. Returns the address to email it to ("" when the visitor gave none, or wrote in the app),
    and the account to alert instead ("" for the website chat)."""
    row = _row(chat_id)
    body = body.strip()
    if not body:
        raise HTTPException(422, "Write an answer first.")
    db.insert("web_messages", {"chat_id": chat_id, "from_staff": True, "body": body[:1000], "created_at": _now()})
    patch = {"unread": False, "last_at": _now()}
    if row.get("user_id"):
        patch["user_unread"] = True
    db.update("web_chats", {"id": f"eq.{chat_id}"}, patch)
    user_id = row.get("user_id") or ""
    return open_chat(chat_id), "" if user_id else (row.get("email") or ""), user_id


def email_reply(to: str, body: str) -> None:
    mailer.send(to, "Uncollos answered your message", f"{body}\n\n— Uncollos\nYou can carry on the chat on uncollos.site, or write to {TEAM_ADDRESS}.")


def remove(chat_id: str) -> None:
    _row(chat_id)
    db.delete("web_chats", {"id": f"eq.{chat_id}"})
