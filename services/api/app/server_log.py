"""The Atelier's Errors page: anything the server logs at ERROR or above is also written to `server_logs`, so a super admin can read it
without opening Railway. Best effort: a failure here is swallowed, and it never writes while it is already writing."""

import logging
import threading
import time

from app import db

_busy = threading.local()
_state: dict = {"ready": None, "at": 0.0}


class DbHandler(logging.Handler):
    def __init__(self) -> None:
        super().__init__(level=logging.ERROR)

    def emit(self, record: logging.LogRecord) -> None:
        if getattr(_busy, "on", False) or record.name.startswith(("httpx", "httpcore", "uncollos.audit")):
            return
        _busy.on = True
        try:
            if not _state["ready"] and time.time() - _state["at"] > 60:  # not set up yet: look again once a minute
                _state["at"] = time.time()
                _state["ready"] = db.table_exists("server_logs")
            if not _state["ready"]:
                return
            db.insert("server_logs", {"level": record.levelname, "category": record.name[:60], "message": self.format(record)[:4000]})
        except Exception:  # noqa: BLE001 - logging must never break the app
            pass
        finally:
            _busy.on = False


def install() -> None:
    root = logging.getLogger()
    if not any(isinstance(h, DbHandler) for h in root.handlers):
        root.addHandler(DbHandler())


def recent(level: str = "all", offset: int = 0, limit: int = 50, search: str = "") -> list[dict]:
    if not db.table_exists("server_logs"):
        return []
    params = {"select": "id,level,category,message,created_at", "order": "created_at.desc", "limit": str(limit), "offset": str(offset)}
    if level in ("ERROR", "CRITICAL"):
        params["level"] = f"eq.{level}"
    if search.strip():
        term = search.strip().replace(",", " ").replace("(", " ").replace(")", " ")[:60]
        params["or"] = f"(message.ilike.*{term}*,category.ilike.*{term}*)"
    return db.select("server_logs", params)
