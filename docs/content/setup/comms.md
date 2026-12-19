# Comms setup

Set up and run the rover's telemetry link, from the rover computers to the base station GUI, top to bottom.

This page is put together from sections of the other docs. On the [docs site](https://docs.legacyuci.com/setup/comms) it reads as one page; on GitHub each `::embed` line names the section it pulls in from another doc.

## What works today

| Piece | Status |
| ----- | ------ |
| `jetson_stats` on the Jetson to the base GUI | Working: one `JETSON_STATS` a second |
| `rover_telemetry` on telempi sending to the base | Working, send-only |
| Base backend reading the RFD900x, link and radio stats in the GUI | Working |
| Commands from the base (drive, mode, video settings) | Not built yet |
| Joystick to drive command, command mux and link-loss failsafe on telempi | Not built yet |
| Science camera and its MediaMTX on telempi | Not built yet |

## Rover computers

::embed[./rover.md#rover-computers]

## ROS settings

::embed[./rover.md#ros-domain]

## Set up telempi

::embed[./rover.md#set-up-a-pi]

## Run jetson_stats on the Jetson

::embed[../rover/jetson-stats.md#run-and-check]

## Run rover_telemetry on telempi

### Over the radio

::embed[../rover/rover-telemetry.md#run-over-the-radio]

### Without the radio

::embed[../rover/rover-telemetry.md#test-without-the-radio]

### Parameters

::embed[../rover/rover-telemetry.md#parameters]

## Run the base station

Install the backend and frontend as in [GUI setup](gui.md) (`uv sync` in `gui/backend`, `pnpm install` in `gui/frontend`), at home: the field has no internet.

### Telemetry link

::embed[./gui.md#telemetry-link]

### Start it

From `gui/backend`, then from `gui/frontend` in a second terminal:

```bash
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```bash
pnpm dev
```

The 900 MHz badge in the app's top bar shows the telemetry link, and the Jetson stats widget fills in once `rover_telemetry` is running.

## Check it works

Work from the rover outward: the computers see each other, then the ROS topic crosses the switch, then the radio carries it to the GUI.

1. From telempi, ping the other two: `ping 192.168.1.30` and `ping 192.168.1.67`.
2. On telempi, with `jetson_stats` running on the Jetson, check the topic arrives about once a second: `ros2 topic hz /jetson/stats`.
3. With `rover_telemetry` and the backend running, the GUI's 900 MHz badge turns green and the Jetson stats widget fills in.
4. On the bench over UDP, check packets reach the laptop (about 68 bytes, once a second): `sudo tcpdump -ni any udp port 14550`.

## Troubleshooting

| Symptom | Likely cause and fix |
| ------- | -------------------- |
| `Package 'rover_telemetry' not found` | Run `source install/setup.bash` in `rover_ros2_ws/` in this shell |
| telempi doesn't see `/jetson/stats` | `ROS_DOMAIN_ID` or `ROS_STATIC_PEERS` differ between the computers, or the shell was opened before `~/.bashrc` changed. Open a new shell and run `ros2 daemon stop` |
| `Permission denied` opening `/dev/serial/...` | The user isn't in `dialout`. Add it, then log out and back in |
| `rover_telemetry` runs but the 900 MHz badge stays red | Wrong device or baud on either side, radios with different net ID or air speed, or `BASE_TELEMETRY_CONNECTION` unset so the base listens for UDP |
| Link is up but no radio signal stats | MAVLink framing is off on the radios (`ATS6=1`) |
| 900 MHz signal reads below the noise floor (negative margin) on a good link | RSSI isn't reported in dBm on the radios (`ATS27=1`) |
| `jetson_stats` logs a jtop error | The jtop service isn't running: `sudo systemctl restart jtop.service` on the Jetson |
