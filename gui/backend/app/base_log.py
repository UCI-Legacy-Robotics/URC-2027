import contextlib
import json
import logging
import sqlite3
import time
from pathlib import Path
from typing import Any, Literal

log = logging.getLogger(__name__)

RecordType = Literal["telemetryLink", "videoRadio"]
"""`telemetryLink` is the 900 MHz link's status, `videoRadio` the 5 GHz radio's."""

SCHEMA = """
CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY,
    started_ns INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS records (
    run_id INTEGER NOT NULL REFERENCES runs (id),
    t_ns INTEGER NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS records_t ON records (t_ns);
CREATE INDEX IF NOT EXISTS records_type_t ON records (type, t_ns);
"""
"""`runs` has a row per backend start. Times are the base's UTC clock in nanoseconds;
`data` is the JSON object the WebSocket sends."""


def connect(path: Path) -> sqlite3.Connection:
    """Opens the log database, creating it and its tables if they don't exist yet."""
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, isolation_level=None)
    # WAL lets `base-log` read while the backend writes. NORMAL can lose the last
    # records on a power cut but never corrupts the database.
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA synchronous=NORMAL")
    db.executescript(SCHEMA)
    return db


class BaseLog:
    """Appends records to the SQLite log database that every backend run shares, under
    a new run. Turned off when `path` is None.

    A database that can't be opened or written stops the log with a warning; the
    backend carries on without it.
    """

    def __init__(self, path: Path | None) -> None:
        self._path = path
        self._db: sqlite3.Connection | None = None
        self._run_id: int | None = None

    @property
    def run_id(self) -> int | None:
        return self._run_id

    def start(self) -> None:
        if self._path is None:
            return
        try:
            self._db = connect(self._path)
            cursor = self._db.execute(
                "INSERT INTO runs (started_ns) VALUES (?)", (time.time_ns(),)
            )
        except (OSError, sqlite3.Error) as err:
            log.warning("base log off: can't open %s (%s)", self._path, err)
            self.close()
            return
        self._run_id = cursor.lastrowid
        log.info("base log %s, run %d", self._path, self._run_id)

    def write(self, record_type: RecordType, data: dict[str, Any]) -> None:
        if self._db is None:
            return
        try:
            self._db.execute(
                "INSERT INTO records (run_id, t_ns, type, data) VALUES (?, ?, ?, ?)",
                (
                    self._run_id,
                    time.time_ns(),
                    record_type,
                    json.dumps(data, separators=(",", ":")),
                ),
            )
        except sqlite3.Error as err:
            log.warning("base log off: can't write %s (%s)", self._path, err)
            self.close()

    def close(self) -> None:
        if self._db:
            with contextlib.suppress(sqlite3.Error):
                self._db.close()
            self._db = None
