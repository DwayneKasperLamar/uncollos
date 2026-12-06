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
