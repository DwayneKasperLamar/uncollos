"""The website chat: anyone can write, only the holder of the token can read it back, only staff can answer."""

import json
import uuid

import pytest

from app import db, mailer, notices, webchat
from tests.test_home_blocks import STAFF, client, shop  # noqa: F401 - shop is a fixture


@pytest.fixture
def store(shop, monkeypatch):  # noqa: F811
    tables = {"web_chats": [], "web_messages": []}
    sent = []

    def match(row, params):
        return all(str(row.get(k)) == v[3:] for k, v in params.items() if v.startswith("eq."))

    real = db.select

    def select(table, params):
        if table not in tables:
            return real(table, params)
        rows = [r for r in tables[table] if match(r, params)]
        if params.get("order", "").endswith(".desc"):
            rows = rows[::-1]
        return rows[: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        saved = {"id": str(uuid.uuid4()), **row}
        tables[table].append(saved)
        return saved

    def update(table, params, patch):
        found = [r for r in tables[table] if match(r, params)]
        for r in found:
            r.update(patch)
        return found

    def delete(table, params):
        gone = [r for r in tables[table] if match(r, params)]
        tables[table][:] = [r for r in tables[table] if r not in gone]
        tables["web_messages"][:] = [m for m in tables["web_messages"] if m["chat_id"] not in [g["id"] for g in gone]]

    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "delete", delete)
    monkeypatch.setattr(mailer, "send", lambda to, subject, text: sent.append((to, subject, text)) or True)
    alerts = []
    monkeypatch.setattr(notices, "push_staff", lambda title, body, data: alerts.append((title, body, data)) or 1)
    tables["alerts"] = alerts
    webchat.reset_limits()
    yield tables, sent
    webchat.reset_limits()


def say(**body):
    return client.post("/v1/site/chat", content=json.dumps(body), headers={"Content-Type": "text/plain", "Origin": "https://uncollos.site"})


def test_a_visitor_writes_and_reads_back_with_their_token(store):
    res = say(body="Do you frame photos?", name="Ada")
    assert res.status_code == 200 and res.headers["access-control-allow-origin"] == "*"
    token = res.json()["token"]
    assert len(token) > 30 and res.json()["messages"][0]["body"] == "Do you frame photos?"
    again = client.post("/v1/site/chat/read", content=json.dumps({"token": token}))
    assert [m["body"] for m in again.json()["messages"]] == ["Do you frame photos?"]
    wrong = client.post("/v1/site/chat/read", content=json.dumps({"token": "x" * 43}))
    assert wrong.json() == {"token": "", "messages": []}


def test_the_team_is_emailed_once_and_staff_answer(store):
    tables, sent = store
    token = say(body="Hello", email="ada@example.com").json()["token"]
    say(body="Are you there?", token=token)
    assert [s[0] for s in sent] == ["reachus@uncollos.site"]
    # the team's phones ring for every message, and the alert opens that conversation
    assert [a[1] for a in tables["alerts"]] == ["Hello", "Are you there?"]
    assert tables["alerts"][0][2]["url"].startswith("/atelier/messages?id=")

    listed = client.get("/v1/atelier/chats", headers=STAFF).json()
    assert listed[0]["unread"] and listed[0]["preview"] == "Are you there?"
    chat_id = listed[0]["id"]
    assert client.get(f"/v1/atelier/chats/{chat_id}", headers=STAFF).json()["unread"] is False
    out = client.post(f"/v1/atelier/chats/{chat_id}/reply", json={"body": "Yes, we are."}, headers=STAFF).json()
    assert out["messages"][-1] == {**out["messages"][-1], "fromStaff": True, "body": "Yes, we are."}
    assert sent[-1][0] == "ada@example.com" and "Yes, we are." in sent[-1][2]
    seen = client.post("/v1/site/chat/read", content=json.dumps({"token": token})).json()
    assert seen["messages"][-1]["fromStaff"] is True

    assert client.delete(f"/v1/atelier/chats/{chat_id}", headers=STAFF).status_code == 200
    assert tables["web_chats"] == [] and tables["web_messages"] == []


def test_strangers_cannot_read_the_messages(store):
    say(body="Private")
    assert client.get("/v1/atelier/chats").status_code == 404
    assert client.post("/v1/atelier/chats/abc/reply", json={"body": "hi"}).status_code == 404


def test_robots_floods_and_bad_input_are_turned_away(store):
    tables, _ = store
    assert say(body="Buy pills", website="http://spam").json()["token"] == "" and tables["web_chats"] == []
    assert say(body="   ").status_code == 422
    assert say(body="x" * 1001).status_code == 422
    assert say(body="hi", email="not an address").status_code == 422
    webchat.reset_limits()
    token = say(body="1").json()["token"]
    codes = [say(body=str(n), token=token).status_code for n in range(2, 12)]
    assert 429 in codes
    assert say(body="more", token=token).headers["access-control-allow-origin"] == "*"


def test_only_the_teams_phones_are_alerted(monkeypatch):
    rows = [{"token": "A", "email": "boss@uncollos.test"}, {"token": "B", "email": "buyer@example.com"}, {"token": "C", "email": ""}]
    got = []
    monkeypatch.setattr(db, "select", lambda table, params: rows)
    monkeypatch.setattr(notices, "_send", lambda tokens, title, body, data: got.extend(tokens) or len(tokens))
    assert notices.push_staff("t", "b", {}) == 1
    assert got == ["A"]
