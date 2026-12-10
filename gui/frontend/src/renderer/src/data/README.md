# data

Zustand stores that widgets read through their `useData` hook, and how they're filled from the backend.

- `backend.ts`: the backend's URL.
- `videoLink.ts`: the 5 GHz video link and the rover's stream as the backend probes them (`GET /api/video/link`). Used by the link-status badge and the video feed.
- `telemetry.ts`: rover telemetry and the telemetry link's health, streamed from the backend over one WebSocket per window (`/ws/telemetry`). Holds the latest `JETSON_STATS` and the last 5 minutes of them. Used by the link-status badge and the jetson-stats widget.
