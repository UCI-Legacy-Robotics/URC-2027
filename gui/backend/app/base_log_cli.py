"""`uv run base-log`: list the backend runs in the log database and export records."""

import argparse
import os
import sqlite3
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import TextIO, get_args

from app.base_log import RecordType
from app.settings import Settings


def parse_time(value: str) -> int:
    """An ISO 8601 date or time as UTC nanoseconds. Without an offset it's local time."""
    try:
        moment = datetime.fromisoformat(value)
    except ValueError as err:
        raise argparse.ArgumentTypeError(f"not an ISO 8601 time: {value!r}") from err
    since_epoch = moment.astimezone() - datetime(1970, 1, 1, tzinfo=UTC)
    return since_epoch // timedelta(microseconds=1) * 1000


def _local(t_ns: int) -> str:
    return datetime.fromtimestamp(t_ns / 1e9).strftime("%Y-%m-%d %H:%M:%S")


def _open(path: Path) -> sqlite3.Connection:
    if not path.exists():
        sys.exit(f"base-log: no log database at {path}")
    return sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)


def list_runs(db: sqlite3.Connection, out: TextIO) -> None:
    rows = db.execute(
        """
        SELECT runs.id, runs.started_ns, max(records.t_ns), records.type,
            count(records.t_ns)
        FROM runs LEFT JOIN records ON records.run_id = runs.id
        GROUP BY runs.id, records.type
        ORDER BY runs.id
        """
    ).fetchall()
    runs: dict[int, tuple[int, int, list[str]]] = {}
    for run_id, started_ns, last_ns, record_type, count in rows:
        _, ended_ns, counts = runs.get(run_id, (started_ns, started_ns, []))
        if record_type is not None:
            counts.append(f"{record_type} {count}")
            ended_ns = max(ended_ns, last_ns)
        runs[run_id] = (started_ns, ended_ns, counts)
    zone = datetime.now().astimezone().tzname()
    out.write(
        f"{'run':>5}  {'started (' + str(zone) + ')':<19}  {'last record':<19}  "
        f"{'duration':>9}  records\n"
    )
    for run_id, (started_ns, ended_ns, counts) in runs.items():
        duration = timedelta(seconds=round((ended_ns - started_ns) / 1e9))
        out.write(
            f"{run_id:>5}  {_local(started_ns):<19}  {_local(ended_ns):<19}  "
            f"{duration!s:>9}  {', '.join(counts) or '-'}\n"
        )


def export(
    db: sqlite3.Connection,
    out: TextIO,
    start_ns: int | None,
    end_ns: int | None,
    types: list[str] | None,
    run_id: int | None,
) -> int:
    """Writes the matching records to `out` as JSON Lines, oldest first, and returns how
    many there were. Each line is `{"t", "run", "type", "data"}`, `t` in UTC ns."""
    where: list[str] = []
    params: list[int | str] = []
    if start_ns is not None:
        where.append("t_ns >= ?")
        params.append(start_ns)
    if end_ns is not None:
        where.append("t_ns < ?")
        params.append(end_ns)
    if types:
        where.append(f"type IN ({', '.join('?' * len(types))})")
        params.extend(types)
    if run_id is not None:
        where.append("run_id = ?")
        params.append(run_id)
    query = "SELECT t_ns, run_id, type, data FROM records"
    if where:
        query += " WHERE " + " AND ".join(where)
    count = 0
    # `data` is stored as JSON already, so it's written as is rather than re-encoded.
    for t_ns, run, record_type, data in db.execute(query + " ORDER BY t_ns", params):
        out.write(f'{{"t":{t_ns},"run":{run},"type":"{record_type}","data":{data}}}\n')
        count += 1
    return count


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="base-log",
        description="Read the base station's log database. Times without a UTC offset "
        "are local time.",
    )
    parser.add_argument(
        "--db", type=Path, help="log database (default: BASE_LOG_DB setting)"
    )
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("runs", help="list backend runs and their record counts")
    export_parser = commands.add_parser(
        "export", help="write records as JSON Lines, oldest first"
    )
    export_parser.add_argument(
        "--from",
        dest="start",
        type=parse_time,
        help="first time, inclusive, e.g. 2026-12-18T14:00",
    )
    export_parser.add_argument(
        "--to", dest="end", type=parse_time, help="last time, exclusive"
    )
    export_parser.add_argument(
        "--type",
        dest="types",
        action="append",
        choices=get_args(RecordType),
        help="only this record type; repeat for more",
    )
    export_parser.add_argument("--run", type=int, help="only this backend run")
    export_parser.add_argument(
        "-o", "--output", type=Path, help="file to write (default: stdout)"
    )
    args = parser.parse_args(argv)

    db = _open(args.db or Settings().log_db)
    if args.command == "runs":
        list_runs(db, sys.stdout)
        return
    if args.output:
        with args.output.open("w") as out:
            count = export(db, out, args.start, args.end, args.types, args.run)
        print(f"{count} records to {args.output}", file=sys.stderr)
    else:
        try:
            export(db, sys.stdout, args.start, args.end, args.types, args.run)
        except BrokenPipeError:
            # Piped into something that stopped reading, like `head`. Point stdout at
            # devnull so Python's own flush on exit doesn't raise again.
            os.dup2(os.open(os.devnull, os.O_WRONLY), sys.stdout.fileno())
