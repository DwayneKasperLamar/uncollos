import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.main import app


def make(**over) -> Settings:
    base = dict(supabase_url="http://x", supabase_anon_key="a", supabase_service_key="s")
    return Settings(_env_file=None, **{**base, **over})


def test_the_service_refuses_to_start_when_a_secret_is_missing(monkeypatch):
    monkeypatch.delenv("SUPABASE_SERVICE_KEY")
    with pytest.raises(ValidationError):
        Settings(_env_file=None)


def test_an_empty_secret_is_refused():
    with pytest.raises(ValidationError):
        make(supabase_service_key="   ")


def test_a_line_break_pasted_into_a_key_is_removed():
    s = make(supabase_service_key="abc\ndef \n")
    assert s.supabase_service_key == "abcdef"


def test_origin_list_is_parsed_and_normalised():
    s = make(cors_origins="https://staff.example.com/, http://localhost:3000")
    assert s.cors_origin_list == ["https://staff.example.com", "http://localhost:3000"]


@pytest.mark.parametrize(
    "bad",
    ["https://example.com/admin", "*", "example.com", "https://example.com?x=1", "ftp://example.com"],
)
def test_bad_origins_are_rejected_loudly(bad):
    with pytest.raises(ValueError):
        make(cors_origins=bad).cors_origin_list


def test_a_website_from_another_origin_gets_no_cors_permission():
    resp = TestClient(app).options(
        "/v1/me",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in {k.lower() for k in resp.headers}


def test_the_staff_origin_is_allowed():
    resp = TestClient(app).options(
        "/v1/me",
        headers={"Origin": "https://staff.test", "Access-Control-Request-Method": "GET"},
    )
    assert resp.headers.get("access-control-allow-origin") == "https://staff.test"
