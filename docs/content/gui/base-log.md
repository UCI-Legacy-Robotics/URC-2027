# Base log

The backend records the 900 MHz and 5 GHz radio stats to a SQLite database on the base laptop, `gui/backend/logs/base.sqlite3`, whenever it runs. Every backend run adds to the same database, so a day of starting and stopping the backend ends up in one file you can read by date and time. Nothing is ever deleted: it grows by roughly 3 MB per hour the backend runs. To start fresh, move or delete the file while the backend is stopped.

## What's recorded

| Type | What | When |
| ---- | ---- | ---- |
| `telemetryLink` | The 900 MHz telemetry link's health and the RFD900x's `RADIO_STATUS`: the `link` event in [Run the backend](../setup/gui.md#run-the-backend) | Every second, and as soon as the link's state changes |
| `videoRadio` | The 5 GHz radio's stats from airOS: the `videoRadio` event in [5 GHz radio](../setup/gui.md#5-ghz-radio) | After every poll of the radio: every 2 s, or every 30 s after a rejected login. Failed polls are recorded too, so a dropped link shows as `unreachable` or `no-link` |

Each record holds exactly the `data` the telemetry WebSocket sends, so the field names and units are the ones documented there. A record's time is the base laptop's clock when the backend recorded it, in UTC nanoseconds. Logs from the rover only line up with it if the rover computers' clocks are synced to the base laptop.

## Settings

In `gui/backend/.env` or the environment:

| Setting | Default | Meaning |
| ------- | ------- | ------- |
| `BASE_LOG_ENABLED` | `true` | `false` stops the backend recording |
| `BASE_LOG_DB` | `gui/backend/logs/base.sqlite3` | The database file. Its folder is created if needed |

`gui/backend/logs/` is gitignored. If the database can't be opened or written (a read-only folder, a full disk), the backend logs a warning, stops recording and carries on.

## Read it

`base-log` reads the database, from `gui/backend`. It opens it read-only, so it's safe to run while the backend is recording.

```bash
uv run base-log runs
```

lists every backend run: when it started, its last record, how long it ran and how many records of each type it has. Times are the laptop's local time.

```bash
uv run base-log export --from 2026-12-18T14:00 --to 2026-12-18T15:30 -o range-test.jsonl
```

writes records as [JSON Lines](https://jsonlines.org), oldest first, one record per line:

```json
{"t": 1797588190222322239, "run": 2, "type": "telemetryLink", "data": {"state": "ok", "lastSeenMs": 340, "lossPercent": 0.0, ...}}
```

| Option | Meaning |
| ------ | ------- |
| `--from` | First time, inclusive. ISO 8601: a date (`2026-12-18`, midnight), a time (`2026-12-18T14:00`, `2026-12-18 14:00:30`), or with a UTC offset (`2026-12-18T22:00Z`, `...-08:00`). Without an offset it's local time |
| `--to` | Last time, exclusive, in the same forms |
| `--type` | Only `telemetryLink` or `videoRadio`. Repeat it for both |
| `--run` | Only this backend run, a number from `runs` |
| `-o` | File to write. Without it the records go to the terminal |
| `--db` | Before the command (`base-log --db other.sqlite3 runs`): read another database instead of `BASE_LOG_DB` |

### Plot an export

With [pandas](https://pandas.pydata.org) on your own machine (it isn't a backend dependency), the 900 MHz fade margin at both ends over a range test:

```python
import pandas as pd

records = pd.read_json("range-test.jsonl", lines=True)
link = records[records["type"] == "telemetryLink"]
margins = pd.json_normalize(link["data"].tolist())[
    ["radio.local.marginDb", "radio.remote.marginDb"]
]
margins.index = pd.to_datetime(link["t"].values, utc=True).tz_convert("America/Los_Angeles")
margins.plot()
```

## Database layout

| Table | Columns |
| ----- | ------- |
| `runs` | `id`, `started_ns`: one row per backend start |
| `records` | `run_id`, `t_ns`, `type`, `data`: the record's JSON as text |

Times are UTC nanoseconds. `records` is indexed on `t_ns` and on `(type, t_ns)`, so reading a time range stays fast as the database grows. New record types need no change to the tables. The database is in WAL mode, which lets readers open it while the backend writes; you'll see `base.sqlite3-wal` and `base.sqlite3-shm` beside it while the backend runs.

To query it directly, with the `sqlite3` command-line tool (`sudo apt install sqlite3`), SQLite's JSON operators reach into `data`:

```bash
sqlite3 gui/backend/logs/base.sqlite3 \
  "SELECT datetime(t_ns / 1e9, 'unixepoch', 'localtime'), data ->> '$.link.base.marginDb'
   FROM records WHERE type = 'videoRadio' ORDER BY t_ns DESC LIMIT 10"
```

`app/base_log.py` writes the database and `app/base_log_cli.py` is `base-log`.
