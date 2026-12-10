# jetson-stats

The rover Jetson at a glance: CPU and GPU load as rings, junction temperature (TJ, the hottest point on the chip, which throttling acts on), power and RAM. **DETAILS** opens a modal with every value (per-core load bars, CPU/GPU/TJ temperatures, fan, disk, power mode, jetson_clocks, and uptime counting up each second) and 5-minute graphs of RAM, TJ and power. The graphs draw a 5-second rolling mean and zoom to the data, but never to less than 0.25 GiB, 2 °C or 1 W, so sensor steps don't look like swings.

- **Area:** `main` screen, `left` panel
- **Data:** [`data.ts`](data.ts), `JETSON_STATS` at about 1 Hz over the telemetry WebSocket, read through `data/telemetry.ts`. That store keeps the last 5 minutes for the graphs, from when the window opened. See [docs/rover/jetson-stats.md](../../../../../../docs/rover/jetson-stats.md) for where the values come from.
- **Colors:** rings and bars by level, green below 50 %, amber from 50 %, red from 80 % (`components/level.ts`). TJ by its own limits: amber from 80 °C, red from 95 °C (the Orin throttles near 99 °C). A value the Jetson didn't report shows `—`.
- **Stale:** when the 900 MHz link isn't OK, or no stats arrived for 3 s, the values dim, a `STALE` pill shows their age and the uptime stops counting.
- **Commands:** none
