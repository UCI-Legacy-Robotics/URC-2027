# link-status

Health of the two radio links as pills in the top bar: **900 MHz** (MAVLink telemetry and commands) and **5 GHz** (video). Green when OK, amber when degraded, red when lost; once a link isn't OK, the pill also shows the time since the last packet.

- **Area:** `top-bar`
- **Data:** [`data.ts`](data.ts), about 1 Hz
  - **5 GHz:** the backend probes the rover's MediaMTX every 2 s (`GET /api/video/link`, read through `data/videoLink.ts`). Lost when the rover doesn't answer; OK when it answers, even if it isn't streaming. While OK, it also shows the signal at the base radio, from the backend's poll of the base 5 GHz radio when that's configured.
  - **900 MHz:** the backend's health of the MAVLink telemetry link, pushed over the telemetry WebSocket (`/ws/telemetry`, read through `data/telemetry.ts`). Shows `—` until the rover has been heard from since the backend started. While OK, it also shows the signal strength the base radio measures (RSSI, from the radio's `RADIO_STATUS`) when the radio sends one.
- **Commands:** none
