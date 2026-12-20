# GUI setup

Set up, run and check the base station GUI (`gui/`). It doesn't run ROS, so work natively on macOS, Windows or Linux. You don't need WSL.

## Frontend

### Frontend install

1. Install Node 22 LTS, e.g. with [nvm](https://github.com/nvm-sh/nvm) (or [nvm-windows](https://github.com/coreybutler/nvm-windows)):
   ```bash
   nvm install 22
   ```
2. Enable Corepack. It installs the pnpm version pinned in `gui/frontend/package.json`:
   ```bash
   corepack enable
   ```
3. Install dependencies. This also installs the git hooks:
   ```bash
   cd gui/frontend
   pnpm install
   ```

### Run

From `gui/frontend`:

| Command | What it does |
| ------- | ------------ |
| `pnpm dev` | Opens the Electron app in control mode |
| `pnpm dev:web` | Serves only the UI at http://localhost:5174, for a normal browser in viewer mode. Also reachable from other devices on your network |
| `pnpm storybook` | Opens Storybook at http://localhost:6006 to build widgets against fake data |
| `pnpm build` | Production build into `out/` (see below) |

You don't need the rover or the backend to work on widgets. See [Writing a widget](../gui/widgets.md).

The Electron window has no OS title bar: the app's top bar is the title bar. Drag it to move the window; the minimize, maximize and close buttons are at its right end (macOS keeps its own buttons on the left).

### Build output

`pnpm build` writes to `gui/frontend/out/`:

| Folder | What it is |
| ------ | ---------- |
| `out/renderer/` | **The UI as static files** (`index.html` + `assets/`). The backend serves this folder to browser viewers. Asset paths are relative, so it works from any URL. |
| `out/main/`, `out/preload/` | Electron's main process and preload script |

Packaging the Electron app for the base laptop (`pnpm build:linux`, AppImage/.deb) is a later release step.

### Frontend checks

[Lefthook](https://lefthook.dev) runs these for you. `pnpm install` installs the hooks, and the config is `lefthook.yml` at the repo root:

| When | What runs | On |
| ---- | --------- | -- |
| `git commit` | Prettier (fixes formatting and re-stages) and ESLint | Staged files in `gui/frontend` |
| `git push` | Full typecheck and lint | Only if the push touches `gui/frontend` |

Commits that don't touch the GUI skip these checks. If you staged only part of a file, only that part is formatted and committed; your unstaged changes stay unstaged.

Hooks can be skipped with `--no-verify`, so CI ([`.github/workflows/gui.yml`](../../../.github/workflows/gui.yml)) runs everything again on every pull request that touches the GUI: typecheck, lint, format check, the production build and the Storybook build.

To run them by hand, from `gui/frontend`:

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm build
```

`pnpm format` applies Prettier formatting.

## Backend

### Backend install

Install [uv](https://docs.astral.sh/uv/getting-started/installation/), then:

```bash
cd gui/backend
uv sync
```

### Run the backend

From `gui/backend`:

```bash
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

`GET /api/health` reports whether the base MediaMTX is running.

`ws://<host>:8000/ws/telemetry` streams rover telemetry as JSON, read by `data/telemetry.ts` in the frontend. It's read-only: the backend ignores anything a client sends. Every event has a `type` and `data`:

- **Rover messages**, pushed as soon as each MAVLink message is decoded, with `ageMs` since it arrived. A new client first gets the latest of each, and of `PI_STATS` the latest from each Pi. The backend converts them to display units (°C, W, V, %), with `null` where the rover didn't report a value. `app/messages.py` lists what's sent:
  - `jetsonStats` (`JETSON_STATS`, see [Jetson stats](../rover/jetson-stats.md)).
  - `piStats` (`PI_STATS`, see [Pi stats](../rover/pi-stats.md)), one per Pi. `pi` says which: `telem` or `can`. `throttle` is the throttle bitmask as named flags, `underVoltage`, `freqCapped`, `throttled` and `softTempLimit`, each under `now` and `sinceBoot`; it's `null` when the Pi couldn't read it.
- **`videoLink`**, the rover's side of the 5 GHz link, sent with each `link`. Every 2 s the backend asks the rover's MediaMTX for each camera path (`BASE_ROVER_STREAM_PATHS`, default `["rover/front", "rover/arm"]`) with an RTSP `DESCRIBE` on port 8554. `state` is `ok` if the rover answered any of them, `unreachable` if it answered none and `unknown` before the first probe. `streams` maps each path to whether the rover is streaming it (a 200 rather than a 404), e.g. `{"rover/front": true, "rover/arm": false}` when the arm camera isn't launched. `mediamtx` says whether the base MediaMTX is running. The top bar's 5 GHz badge uses `state`; the video widget's error messages use all three.
- **`videoStats`**, every second: running totals since the backend started for each path in `BASE_ROVER_STREAM_PATHS`, from the base MediaMTX. `rtpPacketsLost` between the rover and the base (counted from MediaMTX's log), `ready` (whether the base has the stream), and `inboundBytes` and `inboundFramesInError` (damaged frames), which are missing while the base MediaMTX doesn't answer. The video widget's STATS panel graphs the change each second.
- **`link`**, the telemetry link's health, every second and as soon as its state changes: `state` (`ok`, `degraded` or `lost`, the `LinkState` of the link-status widget), `lastSeenMs` since the last MAVLink packet from the rover, and `lossPercent` over the last 10 s, counted from gaps in MAVLink sequence numbers. It's `degraded` after 2.5 s of silence or above 20% loss, and `lost` after 5 s. Also `messagesPerSecond` and `bytesPerSecond` from the rover over the last 10 s, and `radio`: the RFD900x's own `RADIO_STATUS` (RSSI, noise floor and fade margin at each end in dBm and dB, `txBufferPercent` (how full; the radio reports the free space and the backend turns it around), and its `rxErrors` and `corrected` counters), or `null` when there is none. The backend reads RSSI and noise as -dBm, so both radios need `S27:RSSI_IN_DBM=1`. The radio only sends it with MAVLink framing on (`S6:MAVLINK=1`) and once it has seen MAVLink from the laptop, from its own system and component ID (`'3'`, `'D'`), and never over UDP. That's why the backend sends a ground-station `HEARTBEAT` once a second; the rover doesn't act on it yet. The backend logs the first message from each system and component it hears, which shows whether it arrives.

```json
{"type": "jetsonStats", "ageMs": 3, "data": {"cpuPercent": 1, "cpuTempC": 48.09, "powerW": 6.72, "nvpmodel": "MAXN_SUPER", ...}}
{"type": "piStats", "ageMs": 2, "data": {"pi": "telem", "cpuPercent": 1, "cpuFreqMHz": 600, "cpuTempC": 43.82, "coreVolts": 0.914, "throttle": {"now": {"underVoltage": false, ...}, "sinceBoot": {...}}, ...}}
{"type": "videoLink", "data": {"state": "ok", "detail": null, "streams": {"rover/front": true, "rover/arm": false}, "roverHost": "192.168.1.67", "lastSeenMs": 1200, "mediamtx": true}}
{"type": "videoStats", "data": {"rover/front": {"rtpPacketsLost": 12, "ready": true, "inboundBytes": 48211337, "inboundFramesInError": 0}, "rover/arm": {...}}}
{"type": "link", "data": {"state": "ok", "lastSeenMs": 340, "lossPercent": 0.0, "messagesPerSecond": 1.0, "bytesPerSecond": 68, "radio": {"ageMs": 400, "local": {"rssiDbm": -69.0, "noiseDbm": -103.0, "marginDb": 34.0}, "remote": {...}, "txBufferPercent": 4, "rxErrors": 3, "corrected": 41}}}
```

### Telemetry link

The backend reads MAVLink from the rover on `BASE_TELEMETRY_CONNECTION`, a pymavlink connection string. The default, `udpin:0.0.0.0:14550`, listens for UDP from [`rover_telemetry`](../rover/rover-telemetry.md), for bench tests without the radio (see [Test without the radio](../rover/rover-telemetry.md#test-without-the-radio)). For the radio, set the base RFD900x's serial device, e.g. `BASE_TELEMETRY_CONNECTION=/dev/serial/by-id/<radio>,57600`. On Linux, your user must be in the `dialout` group to open it. Only packets from `BASE_ROVER_SYSTEM_ID` (default `1`) are used. The backend starts without the radio plugged in: the link reports `lost`, and the backend tries to open it again every 2 s, so plugging the radio in (or back in after it's unplugged) brings the link up without a restart.

### Xbox controller

The backend reads the Xbox controller for drive teleop itself, with [evdev](https://python-evdev.readthedocs.io), so it works whether or not the GUI is open. Plug the controller into the base laptop with a USB cable or the Xbox Wireless Adapter. Both use the kernel's `xpad` driver. Bluetooth reports a different layout and isn't supported. evdev is Linux-only: on macOS and Windows the backend runs without a controller and `/api/gamepad` always reports it disconnected. The backend uses the first controller it finds, or `BASE_GAMEPAD_DEVICE` if set (an evdev path, e.g. `/dev/input/by-id/usb-Microsoft_Controller_...-event-joystick`). If the controller is unplugged, the backend looks for it again every second.

The left trigger is a deadman switch: hold it at least `BASE_GAMEPAD_DEADMAN_THRESHOLD` (default `0.5`) of the way to drive. While it's released, the backend keeps sending `MANUAL_CONTROL` with every stick and trigger at 0, so the rover gets a stop 20 times a second; buttons still go through. See [MANUAL_CONTROL](../system/mavlink.md#manual_control).

`GET /api/gamepad` shows what the backend reads. `deadman` is whether the deadman switch is held:

```json
{"connected": true, "name": "Microsoft X-Box One S pad", "deadman": true, "axes": {"leftX": 0.0, "leftY": 0.62, "rightX": 0.0, "rightY": 0.0, "leftTrigger": 0.8, "rightTrigger": 1.0}, "buttons": {"a": false, "b": false, "x": false, "y": false, "lb": true, "rb": false, "view": false, "menu": false, "xbox": false, "leftStick": false, "rightStick": false, "dpadLeft": false, "dpadRight": false, "dpadUp": false, "dpadDown": false}}
```

`/ws/gamepad` pushes the same at the rate `MANUAL_CONTROL` goes to the rover (`BASE_MANUAL_CONTROL_RATE_HZ`, default 20 Hz), so a client sees every input the rover gets; the GUI's [gamepad widget](../gui/widgets.md#gamepad) reads it. For bench testing without the GUI, http://localhost:8000/debug/gamepad shows it too: whether the deadman switch is held, a bar per axis, and the buttons light up while pressed.

Sticks go from -1 to 1, with up and right positive. Triggers go from 0 to 1. A stick that's less than `BASE_GAMEPAD_DEADZONE` (default `0.1`) of full tilt from center reads 0, and the rest of its travel is rescaled to still reach ±1.

While a controller is connected, the backend sends it to the rover on the telemetry link as `MANUAL_CONTROL`, `BASE_MANUAL_CONTROL_RATE_HZ` times a second (default `20`). Which field carries which input is in [MAVLink dialect](../system/mavlink.md#manual_control). With no controller connected it sends nothing.

On Ubuntu the logged-in desktop user can read controllers without extra setup. If the backend runs as a service or over SSH and `/api/gamepad` stays disconnected with the controller plugged in, add that user to the `input` group (`sudo usermod -aG input $USER`, then log in again).

### Base station video

The backend runs the base station [MediaMTX](../system/video.md), which pulls the rover's camera streams over the 5 GHz link and serves them to the GUI over WebRTC on port 18889.

1. Before going to the field (it needs internet), download the pinned MediaMTX into `gui/backend/bin/`:
   ```bash
   scripts/install_mediamtx.sh
   ```
2. Set the rover's 5 GHz IP if it isn't the default `192.168.1.67`, in `gui/backend/.env` or the environment:
   ```bash
   BASE_ROVER_HOST=192.168.1.67
   ```

The rover sends video to UDP ports that the base MediaMTX picks at random, so the base's firewall must accept UDP from the rover.

### 5 GHz radio

The backend reads the base 5 GHz radio's stats from its airOS web interface every 2 s: signal, noise and fade margin at both ends, throughput and capacity in each direction, the data rate in use, and the rover radio's CPU and temperature. It sends them on the telemetry WebSocket as `{"type": "videoRadio", "data"}` every second, for the GUI's 5 GHz link widget. The base radio (a NanoBeam 5AC, the station) reports the rover radio's side (a Rocket 5AC Lite, the access point) too, so the backend only talks to the base radio.

It needs the base radio's address and a login, in `gui/backend/.env`:

```bash
BASE_VIDEO_RADIO_HOST=192.168.1.20
BASE_VIDEO_RADIO_USER=...
BASE_VIDEO_RADIO_PASSWORD=...
```

Use the radio's read-only account (airOS: **System** → **System Accounts** → **Read-Only Account**, then **Save** and **Apply**), never the admin one: the backend only reads `/status.cgi`. Without `BASE_VIDEO_RADIO_HOST` the stats are off. The radio's HTTPS certificate is self-signed, so the backend doesn't verify it. After a rejected login the backend waits 30 s before trying again, since airOS can lock out repeated failures.

`data.state` is `ok`, `no-link` (the base radio answers but isn't linked to the rover radio), `unreachable`, `login-failed`, `unknown` (not read yet) or `off`.

### Base log

The backend records the 900 MHz and 5 GHz stats above to a SQLite database whenever it runs. See [Base log](../gui/base-log.md) for its settings and for listing runs and exporting time ranges with `uv run base-log`.

### Backend checks

From `gui/backend`:

```bash
uv run ruff check . && uv run ruff format --check .
uv run pytest -q
```

CI ([`.github/workflows/gui-backend.yml`](../../../.github/workflows/gui-backend.yml)) runs the same checks on every pull request that touches `gui/backend`.

### Regenerate MAVLink code

After changing `mavlink/rover.xml`, see [MAVLink dialect](../system/mavlink.md#regenerating).

## Offline

The field has no internet. Install all dependencies before you leave, and never add runtime downloads: no CDNs, web fonts or online map tiles. The production build loads nothing from outside its own folder, and the page's Content-Security-Policy (in `src/index.html`) blocks anything else.
