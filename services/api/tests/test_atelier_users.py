"""The Atelier's Users page: who has signed up, read from Supabase's sign-in records (faked here), and deleting a person. Super admins only."""

from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from app import accounts, audit
from app.deps import auth
from app.main import app
from app.routers import atelier_users

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}


def ago(days):
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat().replace("+00:00", "Z")


RAW = [
    {"id": "u-old", "email": "old@example.com", "created_at": ago(40), "last_sign_in_at": ago(3), "email_confirmed_at": ago(40), "app_metadata": {"provider": "email"}, "user_metadata": {}},
    {"id": "u-new", "email": "New.Person@example.com", "created_at": ago(1), "last_sign_in_at": None, "email_confirmed_at": None, "app_metadata": {"provider": "google"}, "user_metadata": {"full_name": "  Ada   Obi "}},
    {"id": "u-boss", "email": "boss@uncollos.test", "created_at": ago(100), "last_sign_in_at": ago(0), "email_confirmed_at": ago(100), "app_metadata": {}, "user_metadata": {"password_hash": "never-shown"}},
]


class Reply:
    def __init__(self, status=200, body=None, headers=None):
        self.status_code, self._body, self.headers = status, body if body is not None else {"users": RAW}, headers or {}

    def json(self):
        return self._body


@pytest.fixture
def staff(monkeypatch):
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "s1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"} if t == "staff-token" else (_ for _ in ()).throw(auth.HTTPException(status_code=401, detail="x")))
    asked = []

    def get(url, params=None, headers=None, timeout=None):
        asked.append((url, params, headers))
        return asked_reply[0]

    asked_reply = [Reply(headers={"x-total-count": "3"})]
    monkeypatch.setattr(atelier_users.httpx, "get", get)
    return asked, asked_reply


def test_staff_sees_people_newest_first_with_counts(staff):
    r = client.get("/v1/atelier/users", headers=STAFF)
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 3 and body["newThisWeek"] == 1
    assert [p["id"] for p in body["people"]] == ["u-new", "u-old", "u-boss"]
    new = body["people"][0]
    assert new["name"] == "Ada Obi" and new["signedUpWith"] == "google" and new["emailConfirmed"] is False and new["lastSignInAt"] is None and new["staff"] is False
    assert body["people"][2]["staff"] is True and body["people"][2]["signedUpWith"] == "email"


def test_nothing_secret_is_passed_on(staff):
    text = client.get("/v1/atelier/users", headers=STAFF).text
    assert "never-shown" not in text and "password" not in text.lower()


def test_it_asks_supabase_for_the_page_wanted(staff):
    asked, _ = staff
    client.get("/v1/atelier/users?page=2&per_page=20", headers=STAFF)
    url, params, headers = asked[0]
    assert url.endswith("/auth/v1/admin/users") and params == {"page": 2, "per_page": 20}
    assert headers["Authorization"].startswith("Bearer ")


def test_strangers_are_told_not_found(staff):
    assert client.get("/v1/atelier/users").status_code == 404
    assert client.get("/v1/atelier/users", headers={"Authorization": "Bearer nonsense"}).status_code == 404


def test_when_the_records_refuse_the_error_is_honest_and_leaks_nothing(staff):
    _, reply = staff
    reply[0] = Reply(status=401, body={"msg": "secret-detail"})
    r = client.get("/v1/atelier/users", headers=STAFF)
    assert r.status_code == 503 and "secret-detail" not in r.text


def test_when_the_records_cannot_be_reached(staff, monkeypatch):
    def boom(*a, **k):
        raise httpx.ConnectError("down")
    monkeypatch.setattr(atelier_users.httpx, "get", boom)
    assert client.get("/v1/atelier/users", headers=STAFF).status_code == 503


def test_no_count_header_still_gives_a_sensible_total(staff):
    _, reply = staff
    reply[0] = Reply(headers={})
    assert client.get("/v1/atelier/users", headers=STAFF).json()["total"] == 3



# ---- deleting a person

@pytest.fixture
def removal(staff, monkeypatch):
    """Supabase knows u-old, and deleting is recorded instead of done."""
    done, logged = [], []
    monkeypatch.setattr(atelier_users.httpx, "get", lambda url, **k: Reply(body=next((u for u in RAW if url.endswith(u["id"])), {}), status=200 if any(url.endswith(u["id"]) for u in RAW) else 404))
    monkeypatch.setattr(accounts, "_delete_sign_in", lambda user_id: done.append(user_id))
    monkeypatch.setattr(accounts.db, "table_exists", lambda name: False)
    monkeypatch.setattr(audit, "record", lambda user, action, target_type="", label="", detail=None: logged.append((user.email, action, target_type, label)))
    return done, logged


def test_a_super_admin_deletes_a_person_by_typing_their_email(removal):
    done, logged = removal
    r = client.request("DELETE", "/v1/atelier/users/u-old", json={"email": " OLD@example.com "}, headers=STAFF)
    assert r.status_code == 204 and done == ["u-old"]
    assert logged == [("boss@uncollos.test", "Deleted a user account", "user", "old@example.com")]


def test_a_wrong_email_deletes_nothing(removal):
    done, logged = removal
    r = client.request("DELETE", "/v1/atelier/users/u-old", json={"email": "someone@else.com"}, headers=STAFF)
    assert r.status_code == 422 and done == [] and logged == []


def test_team_members_and_yourself_are_not_deleted(removal):
    done, _ = removal
    team = client.request("DELETE", "/v1/atelier/users/u-boss", json={"email": "boss@uncollos.test"}, headers=STAFF)
    assert team.status_code == 409 and "Team page" in team.json()["detail"]
    me = client.request("DELETE", "/v1/atelier/users/s1", json={"email": "boss@uncollos.test"}, headers=STAFF)
    assert me.status_code == 409 and done == []


def test_someone_already_gone_is_told_so_without_looking_like_a_stranger(removal):
    r = client.request("DELETE", "/v1/atelier/users/nobody", json={"email": "x@y.com"}, headers=STAFF)
    assert r.status_code == 409 and "not there any more" in r.json()["detail"]


def test_strangers_cannot_delete(removal):
    done, _ = removal
    assert client.request("DELETE", "/v1/atelier/users/u-old", json={"email": "old@example.com"}).status_code == 404
    assert client.request("DELETE", "/v1/atelier/users/u-old", json={"email": "old@example.com"}, headers={"Authorization": "Bearer nonsense"}).status_code == 404
    assert done == []
