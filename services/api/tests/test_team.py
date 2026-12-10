"""Two kinds of staff: the emails in STAFF_EMAILS are super admins; people added in the app are admins or super admins.
An admin does the daily work; money, deleting and the team are for super admins. Everyone else is told "Not found"."""

import pytest
from fastapi.testclient import TestClient

from app import db, team
from app.deps import auth
from app.main import app

client = TestClient(app)
BOSS = {"Authorization": "Bearer boss"}
ADMIN = {"Authorization": "Bearer ada"}
BUYER = {"Authorization": "Bearer buyer"}
USERS = {
    "boss": {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
    "ada": {"id": "u2", "email": "Ada@Example.com", "email_confirmed_at": "2026-12-01T00:00:00Z"},
    "newbie": {"id": "u4", "email": "ada@example.com", "email_confirmed_at": None},
    "buyer": {"id": "u3", "email": "buyer@example.com", "email_confirmed_at": "2026-12-01T00:00:00Z"},
}


@pytest.fixture
def crew(monkeypatch):
    rows = [{"email": "ada@example.com", "role": "admin", "added_by": "boss@uncollos.test", "created_at": "2026-12-08T00:00:00Z"}]
    monkeypatch.setattr(auth, "_get_user", lambda token: USERS[token])
    monkeypatch.setattr(team, "_table", lambda: {r["email"]: r for r in rows})
    monkeypatch.setattr(db, "insert", lambda table, row, explain=False: rows.append({**row, "created_at": "2026-12-09T00:00:00Z"}) or row)
    monkeypatch.setattr(db, "update", lambda table, params, patch: [r.update(patch) for r in rows if r["email"] == params["email"][3:]])
    monkeypatch.setattr(db, "delete", lambda table, params: rows.__setitem__(slice(None), [r for r in rows if r["email"] != params["email"][3:]]))
    return rows


def test_me_says_what_you_are(crew):
    assert client.get("/v1/atelier/me", headers=BOSS).json() == {"email": "boss@uncollos.test", "role": "super_admin"}
    assert client.get("/v1/atelier/me", headers=ADMIN).json() == {"email": "ada@example.com", "role": "admin"}


def test_everyone_else_is_told_there_is_nothing_here(crew):
    assert client.get("/v1/atelier/me", headers=BUYER).status_code == 404
    assert client.get("/v1/atelier/me").status_code == 404
    # a team member who has not confirmed their email is not staff yet
    assert client.get("/v1/atelier/me", headers={"Authorization": "Bearer newbie"}).status_code == 404


def test_an_admin_cannot_touch_money_deleting_or_the_team(crew):
    for method, path in (("get", "/v1/atelier/prices"), ("put", "/v1/atelier/own-size"), ("get", "/v1/atelier/shipping"), ("get", "/v1/atelier/users"),
                         ("get", "/v1/atelier/team"), ("delete", "/v1/atelier/artworks/11111111-1111-1111-1111-111111111111"),
                         ("delete", "/v1/atelier/categories/11111111-1111-1111-1111-111111111111"), ("delete", "/v1/atelier/home/11111111-1111-1111-1111-111111111111")):
        res = getattr(client, method)(path, headers=ADMIN)
        assert res.status_code == 403 and res.json()["detail"] == "Only a super admin can do that.", (method, path, res.status_code)


def test_an_admin_does_the_daily_work(crew, monkeypatch):
    from app import orders

    monkeypatch.setattr(orders, "available", lambda: False)
    assert client.get("/v1/atelier/orders", headers=ADMIN).status_code == 200


def test_a_super_admin_adds_changes_and_removes_people(crew):
    res = client.post("/v1/atelier/team", json={"email": "  New@Example.com ", "role": "admin"}, headers=BOSS)
    assert res.status_code == 201
    listed = res.json()["members"]
    assert [(m["email"], m["role"], m["fixed"]) for m in listed] == [("boss@uncollos.test", "super_admin", True), ("second@uncollos.test", "super_admin", True), ("ada@example.com", "admin", False), ("new@example.com", "admin", False)]
    again = client.post("/v1/atelier/team", json={"email": "new@example.com", "role": "super_admin"}, headers=BOSS).json()["members"]
    assert [m["role"] for m in again if m["email"] == "new@example.com"] == ["super_admin"]
    gone = client.delete("/v1/atelier/team/new@example.com", headers=BOSS).json()["members"]
    assert "new@example.com" not in [m["email"] for m in gone]


def test_the_team_has_guards(crew):
    assert client.post("/v1/atelier/team", json={"email": "not-an-email"}, headers=BOSS).status_code == 422
    assert client.post("/v1/atelier/team", json={"email": "boss@uncollos.test"}, headers=BOSS).status_code == 409  # kept on the server
    assert client.delete("/v1/atelier/team/boss@uncollos.test", headers=BOSS).status_code == 409
    assert client.delete("/v1/atelier/team/nobody@example.com", headers=BOSS).status_code == 404
    assert client.post("/v1/atelier/team", json={"email": "x@example.com"}).status_code == 404


def test_a_removed_admin_is_out_at_once(crew):
    assert client.get("/v1/atelier/me", headers=ADMIN).status_code == 200
    client.delete("/v1/atelier/team/ada@example.com", headers=BOSS)
    assert client.get("/v1/atelier/me", headers=ADMIN).status_code == 404
