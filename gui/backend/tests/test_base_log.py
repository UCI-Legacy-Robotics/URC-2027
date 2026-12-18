import json
import logging
import sqlite3
import time
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest

from app.base_log import BaseLog, connect
from app.base_log_cli import main, parse_time

# 2026-12-18T10:00:00Z
T0 = 1_797_588_000_000_000_000
SECOND = 1_000_000_000


@pytest.fixture
def pacific(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("TZ", "America/Los_Angeles")
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


@pytest.fixture
def db_path(tmp_path: Path) -> Path:
    """Two runs: run 1 has a telemetryLink at T0 and a videoRadio at T0 + 1 s, run 2
    a telemetryLink at T0 + 10 s, and run 3 nothing."""
    path = tmp_path / "base.sqlite3"
    db = connect(path)
    db.executemany(
        "INSERT INTO runs (id, started_ns) VALUES (?, ?)",
        [(1, T0), (2, T0 + 10 * SECOND), (3, T0 + 20 * SECOND)],
    )
    db.executemany(
        "INSERT INTO records (run_id, t_ns, type, data) VALUES (?, ?, ?, ?)",
        [
            (1, T0, "telemetryLink", '{"state":"ok"}'),
            (1, T0 + SECOND, "videoRadio", '{"state":"no-link"}'),
            (2, T0 + 10 * SECOND, "telemetryLink", '{"state":"lost"}'),
        ],
    )
    db.close()
    return path


def _records(path: Path) -> list[tuple[int, int, str, str]]:
    db = sqlite3.connect(path)
    rows = db.execute("SELECT run_id, t_ns, type, data FROM records").fetchall()
    db.close()
    return rows


def _export(
    db_path: Path, capsys: pytest.CaptureFixture[str], *args: str
) -> list[dict[str, Any]]:
    main(["--db", str(db_path), "export", *args])
    return [json.loads(line) for line in capsys.readouterr().out.splitlines()]


def test_each_start_adds_a_run(tmp_path: Path) -> None:
    path = tmp_path / "logs" / "base.sqlite3"
    before = time.time_ns()
    for state in ("ok", "lost"):
        base_log = BaseLog(path)
        base_log.start()
        base_log.write("telemetryLink", {"state": state, "radio": None})
        base_log.close()
    after = time.time_ns()

    rows = _records(path)
    assert [(run, kind, json.loads(data)) for run, _, kind, data in rows] == [
        (1, "telemetryLink", {"state": "ok", "radio": None}),
        (2, "telemetryLink", {"state": "lost", "radio": None}),
    ]
    assert all(before <= t_ns <= after for _, t_ns, _, _ in rows)


def test_off_without_a_path() -> None:
    base_log = BaseLog(None)
    base_log.start()
    base_log.write("videoRadio", {"state": "off"})
    assert base_log.run_id is None


def test_unopenable_database_turns_the_log_off(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    (tmp_path / "logs").write_text("a file where the folder should be")
    base_log = BaseLog(tmp_path / "logs" / "base.sqlite3")
    with caplog.at_level(logging.WARNING):
        base_log.start()
        base_log.write("videoRadio", {"state": "ok"})
    assert base_log.run_id is None
    assert "base log off" in caplog.text


def test_failed_write_turns_the_log_off(
    tmp_path: Path, caplog: pytest.LogCaptureFixture
) -> None:
    path = tmp_path / "base.sqlite3"
    base_log = BaseLog(path)
    base_log.start()
    assert base_log._db is not None
    base_log._db.close()
    with caplog.at_level(logging.WARNING):
        base_log.write("videoRadio", {"state": "ok"})
        base_log.write("videoRadio", {"state": "ok"})
    assert caplog.text.count("base log off") == 1
    assert _records(path) == []


@pytest.mark.usefixtures("pacific")
def test_times_without_an_offset_are_local() -> None:
    assert parse_time("2026-12-18T02:00") == T0
    assert parse_time("2026-12-18T10:00Z") == T0
    assert parse_time("2026-12-18T10:00:00.000001+00:00") == T0 + 1000


def test_export_everything_oldest_first(
    db_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert _export(db_path, capsys) == [
        {"t": T0, "run": 1, "type": "telemetryLink", "data": {"state": "ok"}},
        {
            "t": T0 + SECOND,
            "run": 1,
            "type": "videoRadio",
            "data": {"state": "no-link"},
        },
        {
            "t": T0 + 10 * SECOND,
            "run": 2,
            "type": "telemetryLink",
            "data": {"state": "lost"},
        },
    ]


@pytest.mark.parametrize(
    ("args", "times"),
    [
        (["--from", "2026-12-18T10:00:01Z"], [T0 + SECOND, T0 + 10 * SECOND]),
        (["--to", "2026-12-18T10:00:01Z"], [T0]),
        (["--type", "telemetryLink"], [T0, T0 + 10 * SECOND]),
        (
            ["--type", "telemetryLink", "--type", "videoRadio"],
            [T0, T0 + SECOND, T0 + 10 * SECOND],
        ),
        (["--run", "1", "--type", "telemetryLink"], [T0]),
        (["--run", "3"], []),
    ],
)
def test_export_filters(
    db_path: Path, capsys: pytest.CaptureFixture[str], args: list[str], times: list[int]
) -> None:
    assert [r["t"] for r in _export(db_path, capsys, *args)] == times


def test_export_to_a_file(
    db_path: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    out = tmp_path / "out.jsonl"
    main(["--db", str(db_path), "export", "--run", "1", "-o", str(out)])
    assert len(out.read_text().splitlines()) == 2
    assert "2 records" in capsys.readouterr().err


@pytest.mark.usefixtures("pacific")
def test_runs(db_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    main(["--db", str(db_path), "runs"])
    lines = capsys.readouterr().out.splitlines()
    assert "started (PST)" in lines[0]
    assert lines[1].split() == [
        "1", "2026-12-18", "02:00:00", "2026-12-18", "02:00:01", "0:00:01",
        "telemetryLink", "1,", "videoRadio", "1",
    ]  # fmt: skip
    assert lines[3].split()[-2:] == ["0:00:00", "-"]


def test_missing_database(tmp_path: Path) -> None:
    with pytest.raises(SystemExit, match="no log database"):
        main(["--db", str(tmp_path / "nope.sqlite3"), "runs"])
