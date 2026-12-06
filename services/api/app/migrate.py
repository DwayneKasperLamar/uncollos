"""Applies database migrations by itself when the server starts, so nobody has to paste SQL into Supabase.

How it works, in plain words:
  * The files in services/api/migrations (0001_..., 0002_... and so on; the ".down" ones are only for undoing) are the changes to the database.
  * A small table, schema_migrations, remembers which ones have been applied. On every start the server applies the ones that are missing, in order.
  * It needs one secret, DATABASE_URL (Supabase: Connect > Session pooler). Without it nothing happens and the server runs exactly as before.
  * Each file is applied all-or-nothing. If one fails, the later ones wait and the failure is shown on /health; the server keeps serving.
  * The first time it ever runs, 0001-0008 are only RECORDED as done (they were already run by hand), not run again.
"""

import logging
import re
import threading
from pathlib import Path
from urllib.parse import quote, unquote

from app.config import settings

log = logging.getLogger("uncollos.migrate")

MIGRATIONS_DIR = Path(__file__).resolve().parent.parent / "migrations"
_FILE = re.compile(r"^(\d{4})_[a-z0-9_]+\.sql$")
LOCK_KEY = 7_204_513_001  # so two copies of the server starting together do not both migrate
BASELINE_THROUGH = "0008"  # already applied by hand before this runner existed

_state = {"status": "not connected (DATABASE_URL is not set)", "applied": [], "failed": None}


def normalise(url: str) -> str:
    """Makes a pasted database address safe to read. A password with an @, a #, a / or a space in it breaks the address
    (the server then looks for a host that does not exist), so the user name and password are written the safe way here.
    The LAST @ is where the host starts."""
    url = url.strip()
    m = re.match(r"^(postgres(?:ql)?://)(.*)$", url, re.S)
    if not m or "@" not in m.group(2):
        return url
    userinfo, _, hostpath = m.group(2).rpartition("@")
    user, colon, password = userinfo.partition(":")
    return f"{m.group(1)}{quote(unquote(user), safe='')}{colon}{quote(unquote(password), safe='')}@{hostpath}"


def status() -> dict:
    return dict(_state)


def pending_files() -> list[Path]:
    return sorted(p for p in MIGRATIONS_DIR.glob("*.sql") if _FILE.match(p.name))


def run(url: str | None = None, connect=None) -> None:
    """Apply every migration that has not been applied. Never raises: problems are logged and shown in status()."""
    url = settings.database_url if url is None else url
    if not url:
        return
    url = normalise(url)
    try:
        if connect is None:
            import psycopg
            connect = lambda u: psycopg.connect(u, autocommit=True, connect_timeout=15)  # noqa: E731
        with connect(url) as conn:
            if not conn.execute("select pg_try_advisory_lock(%s)" % LOCK_KEY).fetchone()[0]:
                _state["status"] = "another copy of the server is migrating"
                return
            try:
                _apply(conn)
            finally:
                conn.execute("select pg_advisory_unlock(%s)" % LOCK_KEY)
    except Exception as exc:  # the server must keep serving whatever happens here
        # /health is public, and a connection error can repeat part of the address (and so of the password): say only what to check.
        _state.update(status="could not connect or migrate", failed=f"{type(exc).__name__}: check DATABASE_URL in Railway (Supabase > Connect > Session pooler, port 5432, with the database password). The details are in the Railway logs.")
        log.error("migrations: %s", exc)


def _apply(conn) -> None:
    first_time = conn.execute("select to_regclass('public.schema_migrations') is null").fetchone()[0]
    conn.execute("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())")
    conn.execute("alter table schema_migrations enable row level security")  # like every table: only the server may read it
    done = {r[0] for r in conn.execute("select name from schema_migrations").fetchall()}
    files = pending_files()
    if first_time:
        for p in files:
            if p.name[:4] <= BASELINE_THROUGH:
                conn.execute("insert into schema_migrations (name) values (%s) on conflict do nothing", (p.name,))
                done.add(p.name)
        log.info("migrations: first run, recorded 0001-%s as already applied", BASELINE_THROUGH)
    ran = []
    for p in files:
        if p.name in done:
            continue
        try:
            conn.execute(p.read_text(encoding="utf-8"))  # one string, no parameters: Postgres runs it as a single all-or-nothing batch
            conn.execute("insert into schema_migrations (name) values (%s)", (p.name,))
        except Exception as exc:
            msg = str(exc).strip().splitlines()[0][:200] if str(exc).strip() else type(exc).__name__
            _state.update(status=f"stopped at {p.name}", failed=f"{p.name}: {msg}", applied=ran)
            log.error("migration %s failed: %s", p.name, exc)
            return
        ran.append(p.name)
        log.info("migration %s applied", p.name)
    if ran:
        conn.execute("notify pgrst, 'reload schema'")  # so the data API notices the new tables and columns
        from app import catalogue
        catalogue.clear_cache()
    _state.update(status="up to date", failed=None, applied=ran)


def start_in_background() -> None:
    """Called when the server starts. In a thread, so a slow database never delays the server coming up."""
    if settings.database_url:
        threading.Thread(target=run, name="migrations", daemon=True).start()
