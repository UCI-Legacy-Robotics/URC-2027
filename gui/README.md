# Base station GUI

- `frontend/`: React + TypeScript UI. Runs in Electron on the base laptop (control) and in browsers on the base Wi-Fi (viewer).
- `backend/`: Python (FastAPI) server. Decodes MAVLink and streams telemetry over WebSockets.

Docs: [setup](https://docs.legacyuci.com/setup/dev-machine#gui) · [architecture](https://docs.legacyuci.com/system/gui) · [writing a widget](https://docs.legacyuci.com/base-station/writing-a-widget)
