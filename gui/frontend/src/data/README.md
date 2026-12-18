# data

Zustand stores that widgets read through their `useData` hook, and how they're filled from the backend.

- `backend.ts`: the backend's URL.
- `telemetryTypes.ts`: the types of what `/ws/telemetry` carries, shared by `telemetry.ts` and the widgets.
- `telemetry.ts`: rover telemetry and the telemetry link's health, streamed from the backend over one WebSocket per window (`/ws/telemetry`). Holds the latest `JETSON_STATS`, link status and 5 GHz radio reading, and the last minute of each for the detail graphs, plus the rover's side of the 5 GHz link and the base MediaMTX's per-stream totals. Used by the link-status badge, the video feed and the jetson-stats, telemetry-link and video-link widgets.
