# data

Zustand stores that widgets read through their `useData` hook, and how they're filled from the backend.

- `backend.ts`: the backend's URL.
- `videoLink.ts`: the 5 GHz video link and the rover's stream as the backend probes them (`GET /api/video/link`). Used by the link-status badge and the video feed.
- `telemetryTypes.ts`: the types of what `/ws/telemetry` carries, shared by `telemetry.ts` and the widgets.
- `telemetry.ts`: rover telemetry and the telemetry link's health, streamed from the backend over one WebSocket per window (`/ws/telemetry`). Holds the latest `JETSON_STATS`, link status and 5 GHz radio reading, and the last minute of each for the detail graphs. Used by the link-status badge and the jetson-stats, telemetry-link and video-link widgets.
