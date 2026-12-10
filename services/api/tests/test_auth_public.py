"""What the phone is told so it can sign people in."""

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_the_phone_gets_the_public_address_and_key_and_no_secret():
    body = client.get("/v1/auth/config").json()
    assert body == {"url": "http://supabase.test", "anonKey": "test-anon-key"}
    assert "test-service-key" not in str(body)


def test_the_confirmed_page_says_to_log_in():
    page = client.get("/confirmed?x=<script>")
    assert page.status_code == 200 and "log in" in page.text and "<script>" not in page.text


def test_the_reset_page_and_its_script_are_served_with_a_strict_policy():
    page = client.get("/reset")
    assert page.status_code == 200 and "Choose a new password" in page.text
    assert "default-src 'none'" in page.headers["content-security-policy"] and page.headers["cache-control"] == "no-store"
    script = client.get("/reset.js")
    assert script.status_code == 200 and "recovery" in script.text


def test_the_logo_is_served_for_emails():
    resp = client.get("/brand/logo.png")
    assert resp.status_code == 200 and resp.headers["content-type"] == "image/png" and resp.content[:4] == b"\x89PNG"
