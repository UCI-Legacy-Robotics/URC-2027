# video-link

Titled **5 GHz link**. The video link at a glance, as the base NanoBeam reports it: how much of the link's capacity toward the base video is using (ring), signal at the base, fade margin (signal above the noise floor, the worse of the two ends), video throughput, capacity and the data rate in use. **DETAILS** opens a modal with what each radio hears (signal, noise, margin, airMAX CINR, transmit power), both directions (throughput, capacity, rate, airOS's link score), the rover Rocket's CPU, temperature and uptime, and graphs of the last minute of signal, margin and video throughput against capacity.

- **Area:** `main` screen, `left` panel, under the 900 MHz link
- **Data:** [`data.ts`](data.ts), the `videoRadio` event of the telemetry WebSocket. The backend reads the base radio's airOS `/status.cgi` every 2 s with a read-only login from `gui/backend/.env`; see [GUI setup](../../../../../../docs/setup/gui.md#5-ghz-radio). `data/telemetry.ts` keeps the last minute of readings.
- **Colors:** margin red below 10 dB, amber below 20 dB; the in-use ring by level (green below 50 %, amber from 50 %, red from 80 %).
- **Commands:** none
