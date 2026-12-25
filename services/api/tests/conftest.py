import os

# Settings() refuses to start without these, so give tests harmless fake values before anything
# imports app.config. Real environment variables and .env are never needed for tests.
os.environ.setdefault("SUPABASE_URL", "http://supabase.test")
os.environ.setdefault("SUPABASE_ANON_KEY", "test-anon-key")
os.environ.setdefault("SUPABASE_SERVICE_KEY", "test-service-key")
# Tests must not depend on a developer's local .env, which may enable the docs page.
os.environ.setdefault("ENABLE_DOCS", "false")
os.environ.setdefault("CORS_ORIGINS", "https://staff.test")
# Never ask Cloudinary to remove backgrounds from a test (test_clean_frames.py turns it on with a stand-in).
os.environ.setdefault("CLEAN_FRAMED_PHOTOS", "false")

# The one staff account the Atelier tests sign in as.
os.environ.setdefault("STAFF_EMAILS", "boss@uncollos.test, Second@Uncollos.test")


import pytest  # noqa: E402


@pytest.fixture(autouse=True)
def _no_team_table(monkeypatch):
    """Staff are the emails above unless a test adds a team (the people added in the app)."""
    from app import team

    monkeypatch.setattr(team, "_table", lambda: {})


@pytest.fixture(autouse=True)
def _kind_column_exists(monkeypatch):
    """Tests assume migration 0005 has been run; the ones about it not being run say otherwise themselves."""
    from app import db

    monkeypatch.setattr(db, "column_exists", lambda table, column: True)


@pytest.fixture(autouse=True)
def _tables_exist(monkeypatch):
    """Same for the table migration 0006 adds."""
    from app import db

    monkeypatch.setattr(db, "table_exists", lambda table: True)


@pytest.fixture(autouse=True)
def _no_activity_log(monkeypatch):
    """Staff actions write to the activity log; most tests do not have that table, so it is off unless a test turns it on."""
    from app import audit

    monkeypatch.setattr(audit, "available", lambda: False)
