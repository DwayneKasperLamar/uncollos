import httpx
import pytest
from fastapi.testclient import TestClient

from app.deps import auth
from app.main import app

client = TestClient(app)


def test_no_token_is_401():
    assert client.get("/v1/me").status_code == 401


@pytest.mark.parametrize("header", ["Bearer", "Bearer ", "Basic abc", "token abc", ""])
def test_malformed_authorization_is_401(header):
    assert client.get("/v1/me", headers={"Authorization": header}).status_code == 401


def test_a_token_supabase_refuses_is_401(monkeypatch):
    class Refused:
        status_code = 401

    monkeypatch.setattr(auth.httpx, "get", lambda *a, **k: Refused())
    assert client.get("/v1/me", headers={"Authorization": "Bearer bad"}).status_code == 401


def test_a_good_token_returns_who_it_belongs_to(monkeypatch):
    seen = {}

    class Fine:
        status_code = 200

        @staticmethod
        def json():
            return {"id": "user-123", "email": "amaka@example.com", "role": "authenticated"}

    def fake_get(url, headers, timeout):
        seen["url"], seen["headers"] = url, headers
        return Fine()

    monkeypatch.setattr(auth.httpx, "get", fake_get)
    resp = client.get("/v1/me", headers={"Authorization": "Bearer good-token"})
    assert resp.status_code == 200
    assert resp.json() == {"user_id": "user-123", "email": "amaka@example.com"}
    # It asked Supabase, with the buyer's token, and used the public key (never the service key) to do it.
    assert seen["url"] == "http://supabase.test/auth/v1/user"
    assert seen["headers"]["Authorization"] == "Bearer good-token"
    assert seen["headers"]["apikey"] == "test-anon-key"


def test_supabase_being_down_is_503_not_a_wrong_sign_in(monkeypatch):
    def boom(*a, **k):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(auth.httpx, "get", boom)
    assert client.get("/v1/me", headers={"Authorization": "Bearer x"}).status_code == 503
