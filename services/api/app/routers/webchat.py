"""The website chat: two public calls for visitors, and the Atelier's Messages page for staff."""

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import Field, ValidationError

from app import webchat
from app.catalogue import Camel
from app.deps.auth import CurrentUser, require_staff, require_user

router = APIRouter(include_in_schema=False)
# The site sends plain text, which a browser posts from another origin without asking permission first. So the server's
# list of allowed origins does not need the website in it, and no sign-in travels with these calls.
OPEN = {"Access-Control-Allow-Origin": "*", "Cache-Control": "no-store"}


class Token(Camel):
    token: str = Field(default="", max_length=80)


class Answer(Camel):
    body: str = Field(default="", max_length=1000)


async def _read(request: Request, shape):
    raw = await request.body()
    if len(raw) > 8000:
        raise HTTPException(413, "That message is too long.", headers=OPEN)
    try:
        return shape.model_validate_json(raw or b"{}")
    except ValidationError:
        raise HTTPException(422, "That message could not be read. Keep it under 1000 letters.", headers=OPEN) from None


def _address(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


def _open(response: Response, work):
    """Runs `work`, letting the website read the answer whether it worked or not."""
    response.headers.update(OPEN)
    try:
        return work()
    except HTTPException as exc:
        raise HTTPException(exc.status_code, exc.detail, headers=OPEN) from None


@router.post("/v1/site/chat")
async def write(request: Request, response: Response, later: BackgroundTasks) -> webchat.Thread:
    new = await _read(request, webchat.Send)
    thread, arrived = _open(response, lambda: webchat.send(new, _address(request)))
    if arrived:
        later.add_task(webchat.tell_team, arrived)
    return thread


@router.post("/v1/site/chat/read")
async def read(request: Request, response: Response) -> webchat.Thread:
    asked = await _read(request, Token)
    return _open(response, lambda: webchat.read(asked.token))


@router.get("/v1/atelier/chats", dependencies=[Depends(require_staff)])
def chats() -> list[webchat.Chat]:
    return webchat.chats()


@router.get("/v1/atelier/chats/{chat_id}", dependencies=[Depends(require_staff)])
def chat(chat_id: str) -> webchat.ChatDetail:
    return webchat.open_chat(chat_id)


@router.post("/v1/atelier/chats/{chat_id}/reply", dependencies=[Depends(require_staff)])
def answer(chat_id: str, body: Answer, later: BackgroundTasks) -> webchat.ChatDetail:
    detail, email, user_id = webchat.reply(chat_id, body.body)
    if email:
        later.add_task(webchat.email_reply, email, body.body.strip())
    if user_id:
        later.add_task(webchat.tell_person, user_id, chat_id, body.body.strip())
    return detail


@router.delete("/v1/atelier/chats/{chat_id}", dependencies=[Depends(require_staff)])
def remove(chat_id: str) -> dict:
    webchat.remove(chat_id)
    return {"ok": True}


# ----- in the app: a signed-in person's chats with staff -----
@router.get("/v1/me/chats")
def my_chats(user: CurrentUser = Depends(require_user)) -> list[webchat.MyChat]:
    return webchat.my_chats(user.user_id)


@router.get("/v1/me/chats/about/{kind}")
def my_chat_about(kind: str, subject_id: str = "", user: CurrentUser = Depends(require_user)) -> webchat.MyThread | None:
    return webchat.find_mine(user.user_id, kind, subject_id)


@router.get("/v1/me/chats/{chat_id}")
def my_chat(chat_id: str, user: CurrentUser = Depends(require_user)) -> webchat.MyThread:
    return webchat.my_thread(user.user_id, chat_id)


@router.post("/v1/me/chats")
def my_message(body: webchat.AppSend, later: BackgroundTasks, user: CurrentUser = Depends(require_user)) -> webchat.MyThread:
    thread, arrived = webchat.app_send(user.user_id, user.email, user.name, body)
    later.add_task(webchat.tell_app_team, arrived)
    return thread
