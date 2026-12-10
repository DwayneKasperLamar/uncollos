from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_says_ok():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_health_reports_the_railway_commit_when_there_is_one(monkeypatch):
    monkeypatch.setenv("RAILWAY_GIT_COMMIT_SHA", "abcdef1234567890")
    assert client.get("/health").json()["commit"] == "abcdef1"


def test_health_has_no_commit_field_off_railway(monkeypatch):
    monkeypatch.delenv("RAILWAY_GIT_COMMIT_SHA", raising=False)
    assert "commit" not in client.get("/health").json()


def test_api_docs_are_not_public_by_default():
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
    assert client.get("/redoc").status_code == 404


def test_health_says_whether_payment_is_on_but_never_the_key(monkeypatch):
    from app import paystack

    monkeypatch.setattr(paystack.settings, "paystack_secret_key", "")
    assert client.get("/health").json()["payments"] == "off"
    monkeypatch.setattr(paystack.settings, "paystack_secret_key", "sk_live_do_not_show")
    body = client.get("/health")
    assert body.json()["payments"] == "on" and "sk_live" not in body.text
