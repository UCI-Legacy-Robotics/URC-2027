# Base station GUI

- `frontend/`: React + TypeScript UI. Runs in Electron on the base laptop (control) and in browsers on the base Wi-Fi (viewer).
- `backend/`: Python (FastAPI) server. Decodes MAVLink and streams telemetry over WebSockets.

Docs: [setup](../docs/content/setup/gui.md) · [architecture](../docs/content/gui/architecture.md) · [writing a widget](../docs/content/gui/widgets.md)
