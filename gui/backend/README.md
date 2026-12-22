# GUI backend

FastAPI server on the base laptop. Owns the 900 MHz radio and the Xbox controller, runs the base station MediaMTX and streams telemetry to the GUI.

```bash
uv sync                          # install dependencies
scripts/install_mediamtx.sh      # download the pinned MediaMTX into bin/ (needs internet)
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
uv run ruff check . && uv run ruff format --check .
uv run pytest -q
uv run base-log runs             # list backend runs in the log database; `export` for records
scripts/gen_mavlink.sh           # after changing mavlink/rover.xml
```

Settings are `BASE_*` environment variables or `.env` here, e.g. `BASE_ROVER_HOST=192.168.1.67`.

Docs: [setup](https://docs.legacyuci.com/setup/dev-machine#gui) · [settings, endpoints and events](https://docs.legacyuci.com/base-station/backend) · [architecture](https://docs.legacyuci.com/system/gui) · [base log](https://docs.legacyuci.com/base-station/base-log) · [video](https://docs.legacyuci.com/system/video) · [MAVLink dialect](https://docs.legacyuci.com/base-station/mavlink)
