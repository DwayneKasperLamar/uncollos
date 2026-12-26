"""Chat inside the app (furniture and art questions), the Home look staff choose, and the Marketing page."""

from datetime import datetime, timezone

import pytest

from app import catalogue, db, furniture, home_look, marketing, notices
from app.deps import auth
from tests.test_home_blocks import STAFF, client, shop  # noqa: F401 - shop is a fixture
from tests.test_webchat import store  # noqa: F401 - store is a fixture

BUYER = {"Authorization": "Bearer buyer"}
PIECE_ID = "11111111-1111-1111-1111-111111111111"


@pytest.fixture
def people(store, monkeypatch):  # noqa: F811
    users = {
        "staff-token": {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
        "buyer": {"id": "b1b1b1b1-0000-0000-0000-000000000001", "email": "ada@example.test", "email_confirmed_at": "2026-12-01T00:00:00Z",
                  "user_metadata": {"full_name": "Ada"}},
    }
    monkeypatch.setattr(auth, "_get_user", lambda token: users[token])

    class Piece:
        name = "Oak side table"

    monkeypatch.setattr(furniture, "get_public", lambda piece_id: Piece() if piece_id == PIECE_ID else None)
    monkeypatch.setattr(catalogue, "get_artwork", lambda art_id: None)
    pushed = []
    monkeypatch.setattr(notices, "push_to", lambda user_id, title, body="", data=None: pushed.append((user_id, title, body, data)))
    tables, sent = store
    tables["pushed"] = pushed
    return tables, sent


def test_a_furniture_chat_reaches_staff_and_the_answer_reaches_the_phone(people):
    tables, sent = people
    res = client.post("/v1/me/chats", json={"subjectKind": "furniture", "subjectId": PIECE_ID, "body": "How long to make it in walnut?"}, headers=BUYER)
    assert res.status_code == 200, res.text
    thread = res.json()
    assert thread["subjectTitle"] == "Oak side table" and thread["messages"][0]["body"] == "How long to make it in walnut?"
    assert "Oak side table" in tables["alerts"][0][0]

    # The same piece carries on the same chat.
    again = client.post("/v1/me/chats", json={"subjectKind": "furniture", "subjectId": PIECE_ID, "body": "And in oak?"}, headers=BUYER).json()
    assert again["id"] == thread["id"] and len(again["messages"]) == 2
    assert client.get(f"/v1/me/chats/about/furniture?subject_id={PIECE_ID}", headers=BUYER).json()["id"] == thread["id"]

    # Staff see it in Messages, marked as from the app and what it is about, and answer.
    listed = client.get("/v1/atelier/chats", headers=STAFF).json()[0]
    assert listed["inApp"] is True and listed["about"] == "Furniture: Oak side table"
    before = len(sent)
    client.post(f"/v1/atelier/chats/{thread['id']}/reply", json={"body": "About 3 weeks."}, headers=STAFF)
    assert len(sent) == before  # no email: the answer goes to the phone
    assert tables["pushed"][0][0] == "b1b1b1b1-0000-0000-0000-000000000001"

    mine = client.get("/v1/me/chats", headers=BUYER).json()
    assert mine[0]["unread"] is True and mine[0]["preview"] == "About 3 weeks."
    opened = client.get(f"/v1/me/chats/{thread['id']}", headers=BUYER).json()
    assert opened["messages"][-1] == {"fromStaff": True, "body": "About 3 weeks.", "at": opened["messages"][-1]["at"]}
    assert client.get("/v1/me/chats", headers=BUYER).json()[0]["unread"] is False


def test_nobody_reads_someone_elses_chat_or_chats_about_nothing(people):
    thread = client.post("/v1/me/chats", json={"subjectKind": "general", "body": "Hello"}, headers=BUYER).json()
    assert client.get(f"/v1/me/chats/{thread['id']}", headers=STAFF).status_code == 404  # staff's own account is not the buyer
    assert client.get("/v1/me/chats").status_code == 401
    assert client.post("/v1/me/chats", json={"subjectKind": "furniture", "subjectId": "nope", "body": "Hi"}, headers=BUYER).status_code == 404
    assert client.post("/v1/me/chats", json={"subjectKind": "cars", "body": "Hi"}, headers=BUYER).status_code == 422
    assert client.post("/v1/me/chats", json={"subjectKind": "general", "body": "  "}, headers=BUYER).status_code == 422


@pytest.fixture
def kept(monkeypatch):
    rows = {}
    monkeypatch.setattr(db, "select", lambda table, params: [{"value": rows[params["key"][3:]]}] if params.get("key", "")[3:] in rows else [])
    monkeypatch.setattr(db, "upsert", lambda table, row, on: rows.__setitem__(row["key"], row["value"]))
    return rows


def test_the_home_look_is_fixed_or_takes_turns(kept):
    assert home_look.for_app().template == "classic"
    home_look.save(home_look.HomeLook(mode="fixed", template="mosaic"))
    assert home_look.for_app().template == "mosaic"
    home_look.save(home_look.HomeLook(mode="daily", turns=["cards", "spotlight"]))
    day = datetime(2026, 12, 25, tzinfo=timezone.utc)
    first, second = home_look.for_app(day), home_look.for_app(day.replace(day=26))
    assert {first.template, second.template} == {"cards", "spotlight"} and first.each_open == []
    home_look.save(home_look.HomeLook(mode="each_open", turns=["classic", "cards", "mosaic"]))
    assert home_look.for_app().each_open == ["classic", "cards", "mosaic"]
    with pytest.raises(Exception):
        home_look.save(home_look.HomeLook(mode="daily", turns=["cards"]))


def test_only_the_owner_changes_the_look(shop, monkeypatch):  # noqa: F811
    monkeypatch.setattr(db, "table_exists", lambda table: False)  # before the settings table: the Classic look
    assert client.get("/v1/atelier/home-look").status_code == 404
    page = client.get("/v1/atelier/home-look", headers=STAFF).json()
    assert set(page["templates"]) == {"classic", "cards", "mosaic", "spotlight", "gallery", "ribbon", "magazine", "night", "festive", "bento"}


def test_fal_answers_are_read_for_the_made_file():
    assert marketing.find_output({"video": {"url": "https://v3.fal.media/a.mp4"}}) == "https://v3.fal.media/a.mp4"
    assert marketing.find_output({"images": [{"url": "https://v3.fal.media/b.png"}], "seed": 4}) == "https://v3.fal.media/b.png"
    assert marketing.find_output({"data": {"output": ["https://v3.fal.media/c.png"]}}) == "https://v3.fal.media/c.png"
    assert marketing.find_output({"nothing": 1}) == ""


def test_model_names_must_look_like_fal_models(kept, monkeypatch):
    with pytest.raises(Exception):
        marketing.save_models(marketing.AiModels(text_to_image="https://evil.test/x"))
    kept_models = marketing.save_models(marketing.AiModels(text_to_image=" fal-ai/flux/dev/ "))
    assert kept_models.text_to_image == "fal-ai/flux/dev"


def test_marketing_is_for_the_owner_only(shop, monkeypatch):  # noqa: F811
    monkeypatch.setattr(db, "table_exists", lambda table: False)  # before migration 0030: an empty page, not an error
    assert client.get("/v1/atelier/marketing").status_code == 404
    page = client.get("/v1/atelier/marketing", headers=STAFF)
    assert page.status_code == 200 and "models" in page.json()


def test_a_job_needs_what_it_starts_from(shop, monkeypatch):  # noqa: F811
    monkeypatch.setattr(marketing, "ai_ready", lambda: True)
    res = client.post("/v1/atelier/marketing/jobs", data={"kind": "image-to-video", "prompt": "slow turn"}, headers=STAFF)
    assert res.status_code == 422 and "picture" in res.json()["detail"]
    assert client.post("/v1/atelier/marketing/jobs", data={"kind": "nonsense"}, headers=STAFF).status_code == 422


def test_the_email_preview_is_drawn_by_the_server_and_never_runs_what_was_typed(shop):  # noqa: F811
    body = {"layout": "offer", "subject": "20% off <b>Nature</b>", "body": "Until Sunday.\n\n<script>alert(1)</script>",
            "imageUrl": "https://res.cloudinary.com/x/image/upload/a.jpg", "buttonText": "See the prints", "buttonUrl": "https://uncollos.site/nature"}
    page = client.post("/v1/atelier/marketing/emails/preview", json=body, headers=STAFF).json()["html"]
    assert "&lt;script&gt;" in page and "<script>" not in page and "&lt;b&gt;Nature" in page
    assert "https://res.cloudinary.com/x/image/upload/a.jpg" in page and "See the prints" in page
    elsewhere = client.post("/v1/atelier/marketing/emails/preview", json={**body, "imageUrl": "https://evil.test/a.jpg", "buttonUrl": "javascript:alert(1)"}, headers=STAFF).json()["html"]
    assert "evil.test" not in elsewhere and "javascript:" not in elsewhere and "See the prints" not in elsewhere
    assert client.post("/v1/atelier/marketing/emails/preview", json={**body, "layout": "nonsense"}, headers=STAFF).status_code == 422
