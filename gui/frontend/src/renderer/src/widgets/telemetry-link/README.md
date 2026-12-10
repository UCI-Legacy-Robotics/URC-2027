# telemetry-link

Titled **900 MHz link**. The telemetry link at a glance: packet loss and the base radio's transmit buffer as rings, the signal strength the base radio measures (RSSI), the fade margin (signal above the noise floor, the worse of the two ends) and the data rate from the rover. **DETAILS** opens a modal with what each radio hears (RSSI, noise floor, margin), the radio's error counters and graphs of the last minute of signal, margin, loss and transmit buffer.

- **Area:** `main` screen, `left` panel, above the Jetson widget
- **Data:** [`data.ts`](data.ts), the `link` event of the telemetry WebSocket about once a second, read through `data/telemetry.ts`, which keeps the last minute. Loss, rate and packet age are measured by the backend; signal, noise, buffer and error counts come from the RFD900x's own `RADIO_STATUS`, which it only sends with MAVLink framing on (`S6:MAVLINK=1`) and once the backend's heartbeat reaches it. Over UDP there is none, and those fields show `—`.
- **Colors:** margin red below 10 dB, amber below 20 dB; loss amber above 2 %, red above 20 % (where the backend calls the link degraded); the buffer by level (green below 50 %, amber from 50 %, red from 80 %).
- **Commands:** none
