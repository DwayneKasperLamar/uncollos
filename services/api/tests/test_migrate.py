"""The automatic migration runner, with a pretend database connection."""

from pathlib import Path

import pytest

from app import migrate


class Result:
    def __init__(self, rows):
        self.rows = rows

    def fetchone(self):
        return self.rows[0]

    def fetchall(self):
        return self.rows


class FakeConn:
    """Remembers what it was asked, and plays a database that may already have a schema_migrations table."""

    def __init__(self, has_table=False, recorded=(), fail_on=None, lock=True):
        self.has_table, self.recorded, self.fail_on, self.lock = has_table, list(recorded), fail_on, lock
        self.ran, self.log = [], []

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def execute(self, sql, params=None):
        self.log.append(sql)
        if "pg_try_advisory_lock" in sql:
            return Result([(self.lock,)])
        if "to_regclass" in sql:
            return Result([(not self.has_table,)])
        if sql.startswith("select name from schema_migrations"):
            return Result([(n,) for n in self.recorded])
        if sql.startswith("insert into schema_migrations"):
            self.recorded.append(params[0])
            return Result([])
        if self.fail_on and self.fail_on in sql:
            raise RuntimeError("syntax error at or near \"oops\"\nLINE 1")
        if sql.startswith("-- "):  # a migration file
            self.ran.append(sql.splitlines()[0])
        return Result([])


@pytest.fixture
def folder(tmp_path, monkeypatch):
    for name in ["0001_a.sql", "0002_b.sql", "0008_c.sql", "0009_d.sql", "0010_e.sql", "0009_d.down.sql", "notes.txt"]:
        (tmp_path / name).write_text(f"-- {name}\nselect 1;", encoding="utf-8")
    monkeypatch.setattr(migrate, "MIGRATIONS_DIR", tmp_path)
    monkeypatch.setitem(migrate._state, "status", "x")
    return tmp_path


def go(conn, url="postgresql://x"):
    migrate.run(url, connect=lambda u: conn)


def test_without_a_database_address_nothing_happens(folder):
    migrate.run("", connect=lambda u: pytest.fail("must not connect"))


def test_only_numbered_up_files_count_not_down_files_or_notes(folder):
    assert [p.name for p in migrate.pending_files()] == ["0001_a.sql", "0002_b.sql", "0008_c.sql", "0009_d.sql", "0010_e.sql"]


def test_the_first_run_records_the_old_ones_and_runs_only_the_new_ones(folder):
    conn = FakeConn(has_table=False)
    go(conn)
    assert conn.ran == ["-- 0009_d.sql", "-- 0010_e.sql"]
    assert set(conn.recorded) == {"0001_a.sql", "0002_b.sql", "0008_c.sql", "0009_d.sql", "0010_e.sql"}
    assert migrate.status()["status"] == "up to date" and migrate.status()["applied"] == ["0009_d.sql", "0010_e.sql"]
    assert any("notify pgrst" in s for s in conn.log)  # the data API is told about the new tables


def test_later_runs_apply_only_what_is_missing_and_stay_quiet_when_nothing_is(folder):
    conn = FakeConn(has_table=True, recorded=["0001_a.sql", "0002_b.sql", "0008_c.sql", "0009_d.sql", "0010_e.sql"])
    go(conn)
    assert conn.ran == [] and not any("notify pgrst" in s for s in conn.log)
    assert migrate.status()["status"] == "up to date"


def test_a_failing_file_stops_the_rest_and_is_not_recorded(folder):
    (folder / "0009_d.sql").write_text("-- 0009_d.sql\noops", encoding="utf-8")
    conn = FakeConn(has_table=True, recorded=["0001_a.sql", "0002_b.sql", "0008_c.sql"], fail_on="oops")
    go(conn)
    assert "0009_d.sql" not in conn.recorded and "0010_e.sql" not in conn.recorded and conn.ran == []
    st = migrate.status()
    assert st["status"] == "stopped at 0009_d.sql" and st["failed"].startswith("0009_d.sql: syntax error")


def test_a_connection_problem_is_reported_not_raised(folder):
    def boom(url):
        raise OSError("connection refused")
    migrate.run("postgresql://x", connect=boom)
    assert migrate.status()["status"] == "could not connect or migrate" and "OSError" in migrate.status()["failed"] and "refused" not in migrate.status()["failed"]


def test_when_another_copy_holds_the_lock_this_one_does_nothing(folder):
    conn = FakeConn(has_table=True, lock=False)
    go(conn)
    assert conn.ran == [] and migrate.status()["status"] == "another copy of the server is migrating"


def test_health_shows_the_migration_status():
    from fastapi.testclient import TestClient
    from app.main import app
    assert "status" in TestClient(app).get("/health").json()["migrations"]


def test_the_real_migration_files_are_all_found():
    names = [p.name for p in Path(migrate.__file__).resolve().parent.parent.joinpath("migrations").glob("*.sql") if not p.name.endswith(".down.sql")]
    assert "0010_events.sql" in names and "0011_picture_size_columns.sql" in names


def test_a_password_with_an_at_sign_is_made_safe_and_nothing_secret_reaches_health():
    from urllib.parse import urlsplit, unquote
    from app import migrate

    raw = "postgresql://postgres.abc:pa@ss/w#rd@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
    fixed = migrate.normalise(raw)
    parts = urlsplit(fixed)
    assert parts.hostname == "aws-0-eu-west-1.pooler.supabase.com" and parts.port == 5432 and parts.path == "/postgres"
    assert unquote(parts.password) == "pa@ss/w#rd" and parts.username == "postgres.abc"
    assert migrate.normalise("postgresql://u:plain@host:5432/postgres") == "postgresql://u:plain@host:5432/postgres"

    def refuse(u):
        raise OSError("failed to resolve host 'secretpart@aws-0'")

    migrate.run(url=raw, connect=refuse)
    assert "secretpart" not in str(migrate.status()) and migrate.status()["status"] == "could not connect or migrate"
