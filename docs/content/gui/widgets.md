# Writing a GUI widget

Everything you see in the base station GUI, apart from the shell, is a widget: a feature component such as the Jetson panel or a video tile. This guide covers how to build one and describes the ones that exist. For how widgets fit into the system, see [architecture.md](architecture.md); for the look, see [design.md](design.md).

You don't need the rover or the backend: widgets are built in Storybook against fake data.

## Folder

Each widget is a folder under `gui/frontend/src/components/`, next to the base components in `components/ui/`:

```
components/
└── <widget-name>/
    ├── <WidgetName>.tsx          # the component, its data type and the live wrapper
    ├── <WidgetName>.stories.tsx  # fake data and a story for every state
    └── …                         # anything else it needs: a details modal, format helpers
```

Use kebab-case for the folder (`drive-teleop`) and PascalCase for components (`DriveTeleop.tsx`). [`components/jetson-stats/`](../../../gui/frontend/src/components/jetson-stats/) is a complete example to copy.

## The component

`<WidgetName>.tsx` exports three things:

- **A data type**, e.g. `JetsonStatsData`: what the widget shows. Comment each field with its units and, if known, update rate; make fields that may be missing optional (`?`).
- **A panel that takes `data`**, e.g. `JetsonStatsPanel({ data })`. `data` is `undefined` until anything arrives. The stories render this with fake data.
- **The live widget**, e.g. `JetsonStats()`, which reads the store in `data/` and renders the panel. The screens place this one.

```tsx
export interface BatteryData {
  /** Pack voltage, volts. ~1 Hz. */
  voltage: number;
  /** State of charge, 0–100 %. ~1 Hz. */
  percent?: number;
}

export function BatteryPanel({
  data,
}: {
  data: BatteryData | undefined;
}): React.JSX.Element {
  // …
}

export function Battery(): React.JSX.Element {
  const { battery } = useTelemetry();
  return <BatteryPanel data={battery} />;
}
```

Read the mode with `useMode()` from `@renderer/core/mode`. Build from the base components in `components/ui/` (SectionHeader, StatusPill, DataField, Button, …) rather than raw elements.

**The message schema.** The types of what the backend sends live in one file, [`data/telemetryTypes.ts`](../../../gui/frontend/src/data/telemetryTypes.ts). The telemetry and command messages are designed from it, the widgets' data types and the MAVLink dialect, so keep the comments accurate. A widget's data type builds on `telemetryTypes.ts` rather than on another widget.

## Placing it

Import the live widget into its screen in `src/shell/`: `MainScreen.tsx` (left and right panels, map in the center), `VideoScreen.tsx` (the tile grid) or `TopBar.tsx` (every screen). The order in the file is the order on screen.

## Stories

`<WidgetName>.stories.tsx` holds the fake data at the top, not exported (Storybook treats every named export as a story), and one story per state. At minimum:

| Story         | What it covers                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------- |
| `Normal`      | Typical values while everything works                                                             |
| `Warning`     | Values that should draw attention (low battery, high current)                                     |
| `LinkLost`    | Stale data after the radio link drops                                                             |
| `NoData`      | Nothing has arrived yet                                                                           |
| `PartialData` | If the data type has optional fields: data is arriving but some aren't reported, so they show `—` |

Add more if the widget has other states worth seeing (e.g. autonomous vs. teleop). A modal or other view the widget opens doesn't get stories of its own: open it from the panel story with the same data. Give a state a story when its modal is the only place it shows. Use the Storybook toolbar toggle to check each story in both control and viewer mode.

## Rules

- **Widgets don't import each other.** Shared types go in `data/`, shared helpers in `lib/`, shared pieces of UI in `components/ui/`.
- **No commands in viewer mode.** Disable controls based on the mode flag. The backend blocks commands from viewers anyway, but the UI must not suggest viewers can control the rover.
- **Same data states everywhere.** Show no data, stale data and a lost link with `FreshnessPill` and `StaleDim`, and work out staleness with `lib/freshness.ts`, as described in [Data states](design.md#data-states). Explain errors and warnings with `StatusNote`.
- **Theme tokens only.** All colors, spacing and font sizes come from the Tailwind theme. Don't hard-code hex values or arbitrary pixel values.
- **No runtime internet.** No CDNs, web fonts or online map tiles. Bundle everything.
- **No new libraries** outside the [tech stack](architecture.md#tech-stack) without checking with Ethan.
- **Describe it below** in the same PR: what it shows, where it sits, where its data comes from, what its colors mean and which commands it sends.

## Checklist

Before opening a PR for a widget:

- [ ] Data type fields are commented with units (and rates where known)
- [ ] Stories for normal, warning, link lost and no data, and partial data if any field is optional
- [ ] Each story looks right in both control and viewer mode
- [ ] Controls are disabled in viewer mode
- [ ] No hard-coded colors or sizes
- [ ] Described under [Widgets](#widgets)
- [ ] Checks pass (see [GUI setup](../setup/gui.md#frontend-checks))

## Widgets

None of these send commands.

### Link status

`components/link-status/`, in the top bar on every screen. Health of the two radio links as pills: **900 MHz** (MAVLink telemetry and commands) and **5 GHz** (video). Green when OK, amber when degraded, red when lost; once a link isn't OK, the pill also shows the time since the last packet (`4.2s`, `42s`, `3m`, `1h 05m`). A red `BACKEND DOWN` pill comes first while this window's telemetry WebSocket to the backend is closed; the other widgets then show `NO DATA`.

- **5 GHz:** the base radio, as the [5 GHz link](#5-ghz-link) panel reads it (the telemetry WebSocket's `videoRadio` event, every 2 s). OK with the signal at the base while the radio has the rover radio; red `LOST` with the time since it last had it; `—` while the radio can't be read, isn't configured or its last answer is over 6 s old. Whether the rover's cameras are streaming shows on the video screen.
- **900 MHz:** the backend's health of the MAVLink telemetry link, pushed over the telemetry WebSocket (`/ws/telemetry`, read through `data/telemetry.ts`). Shows `—` until the rover has been heard from since the backend started. While OK, it also shows the signal strength the base radio measures (RSSI, from the radio's `RADIO_STATUS`) when the radio sends one.

### 900 MHz link

`components/telemetry-link/`, main screen, top of the left panel. The telemetry link at a glance: packet loss and the base radio's transmit buffer as rings, the signal strength the base radio measures (RSSI), the fade margin (signal above the noise floor, the worse of the two ends) and the data rate from the rover. **DETAILS** opens a modal with what each radio hears (RSSI, noise floor, margin), the radio's error counters and graphs of the last minute of signal, margin, loss and transmit buffer.

- **Data:** the `link` event of the telemetry WebSocket about once a second, read through `data/telemetry.ts`, which keeps the last minute. Loss, rate and packet age are measured by the backend; signal, noise, buffer and error counts come from the RFD900x's own `RADIO_STATUS`, which it only sends with MAVLink framing on (`S6:MAVLINK=1`) and once the backend's heartbeat reaches it. Over UDP there is none, and those fields show `—`.
- **Colors:** margin red below 10 dB, amber below 20 dB; loss amber above 2 %, red above 20 % (where the backend calls the link degraded); the buffer by level (green below 50 %, amber from 50 %, red from 80 %).
- **Lost and missing:** `NO DATA` until the backend sends the first link status. While the link isn't OK, amber `DEGRADED` or red `LOST` shows the time since the last packet, and while it's lost the values dim. Without a fresh `RADIO_STATUS`, an amber `NO STATUS` pill shows while the link is OK, and an amber line in the panel and the modal says why.

### 5 GHz link

`components/video-link/`, main screen, left panel, under the 900 MHz link. The video link at a glance, as the base NanoBeam reports it: how much of the link's capacity toward the base video is using (ring), signal at the base, fade margin (signal above the noise floor, the worse of the two ends), video throughput, capacity and the data rate in use. **DETAILS** opens a modal with what each radio hears (signal, noise, margin, airMAX CINR, transmit power), both directions (throughput, capacity, rate, airOS's link score), the rover Rocket's CPU, temperature and uptime (it and the link's uptime count up each second while the values are fresh), and graphs of the last minute of signal, margin and video throughput against capacity.

- **Data:** the `videoRadio` event of the telemetry WebSocket. The backend reads the base radio's airOS `/status.cgi` every 2 s with a read-only login from `gui/backend/.env`; see [GUI setup](../setup/gui.md#5-ghz-radio). `data/telemetry.ts` keeps the last minute of readings.
- **Colors:** margin red below 10 dB, amber below 20 dB; the in-use ring by level (green below 50 %, amber from 50 %, red from 80 %).
- **Lost, stale and missing:** `NO DATA` until the backend sends the first radio status. When the base radio has lost the rover radio, red `LOST` shows the age of the last values it reported, and those stay on screen dimmed (dashes once they're over a minute old). While the radio is read but its last answer is over 6 s old (3 missed polls), the values dim and `STALE` shows their age. When it can't be read, a red `UNREACHABLE` or amber `LOGIN FAILED` pill shows, with the backend's reason under the values in the same color.

### Jetson stats

`components/jetson-stats/`, main screen, left panel, under the links. The rover Jetson at a glance: CPU and GPU load as rings, junction temperature (TJ, the hottest point on the chip, which throttling acts on), power and RAM. **DETAILS** opens a modal with every value (per-core load bars, CPU/GPU/TJ temperatures, fan, disk, power mode, jetson_clocks, and uptime counting up each second) and graphs of the last minute of RAM, TJ and power, which zoom to the data.

- **Data:** `JETSON_STATS` at about 1 Hz over the telemetry WebSocket, read through `data/telemetry.ts`. That store keeps the last minute for the graphs. See [Jetson stats](../rover/jetson-stats.md) for where the values come from.
- **Colors:** rings and bars by level, green below 50 %, amber from 50 %, red from 80 % (`lib/level.ts`). TJ by its own limits: amber from 80 °C, red from 95 °C (the Orin throttles near 99 °C). A value the Jetson didn't report shows `—`.
- **Stale:** when the 900 MHz link isn't OK, or no stats arrived for 3 s, the values dim, a `STALE` pill shows their age and the uptime stops counting.

### Pi stats

`components/pi-stats/`, main screen, left panel, under the Jetson. One card for each rover Raspberry Pi, **TELEM PI** (the radio) then **CAN PI** (the motors): CPU load as a ring, SoC temperature, ARM clock, core voltage and RAM. **DETAILS** on each card opens a modal with every value (per-core load bars, swap, disk, uptime counting up each second), a table of the four throttle conditions now and since boot, and graphs of the last minute of temperature, clock and load.

- **Data:** `PI_STATS` at about 1 Hz from each Pi over the telemetry WebSocket, as `piStats` events with `pi` set to `telem` or `can`. `data/telemetry.ts` keeps the latest and the last minute for each Pi. See [Pi stats](../rover/pi-stats.md) for where the values come from and what the throttle bits mean.
- **Header pill**, at most one, most urgent first: red `UNDER-VOLTAGE` while the supply is sagging now, amber `THROTTLED` while the clock is capped, throttled or at the soft temperature limit now, then a gray `UV SINCE BOOT` or `THR SINCE BOOT` when one of those happened earlier and has stopped. Since-boot flags clear only when the Pi reboots. No pill when the Pi couldn't read the flags (no `vcgencmd`); the modal says so.
- **Colors:** the CPU ring and bars by level (green below 50 %, amber from 50 %, red from 80 %). Temperature amber from 75 °C, red from 80 °C, where the Pi 4 starts throttling. The clock amber while it's being held down; 600 MHz when idle is normal.
- **Stale and missing,** per Pi: when the 900 MHz link isn't OK, or no stats arrived from that Pi for 3 s, its values dim and a `STALE` pill shows their age in place of the throttle pill (only one pill fits next to the title). Until a Pi's first message arrives, its card shows `NO DATA`.

### Gamepad

`components/gamepad/`, main screen, top of the right panel. The base laptop's Xbox controller as the backend reads it and sends it to the rover: both sticks as a dot in a square with their values, both triggers as bars. **DETAILS** opens a modal with the controller's name, both sticks, a bar and value for every axis (stick axes fill out from the center), and every button grouped by where it sits on the controller (face, bumpers, D-pad, stick clicks, center), lit while pressed.

- **Data:** `/ws/gamepad` at 20 Hz, read through `data/gamepad.ts`. See [Xbox controller](../setup/gui.md#xbox-controller) for how the backend reads the controller and what the deadman switch does.
- **Header pill:** green `DRIVE ENABLED` while the left trigger (the deadman switch) is held, so stick input reaches the rover; amber `HOLD LT` while it's released and the rover gets zeros; red `NO CONTROLLER` when none is plugged into the base laptop; gray `NO DATA` until the backend sends the first status, and while it's down (the top bar shows `BACKEND DOWN`).
- **Colors:** the stick dots and trigger bars are green while the deadman is held and gray while the rover gets zeros. Pressed buttons in the modal are amber.
- **Stale:** when no status arrived for 3 s while the backend is still connected, the values dim, the dots and bars turn gray and a `STALE` pill shows their age in place of the header pill.

### Wheel status

`components/wheel-status/`, main screen, right panel, under the gamepad. The six drive wheels laid out as on the rover, front at the top: each wheel's state pill, ground speed (m/s), motor current and controller temperature. Clicking a wheel opens a modal with every value its controller reports and graphs of the last minute of the four motion values. Ground speed (m/s), wheel speed (rev/s), current and temperature are 270° dials with the label in the open bottom: speed and wheel have zero at the top and fill clockwise driving forward and counter-clockwise in reverse, full at the ±10 rad/s command limit (1.15 m/s, 1.59 rev/s); current is full at 20 A and temperature at 100 °C, placeholders in `format.ts` until the motor and Roboclaw limits are known. State, control mode and CAN state are pills: state green when enabled, gray when disabled, red at e-stop or fault; CAN shows the CAN manager's state as the rover reports it: green `NORMAL`, amber `SOFT BLOCK` (no new command from drive within the control timeout, so the CAN Pi sends that controller 0 velocity; the controller is still answering), red `HARD BLOCK` (no CAN frames from the controller within the receive timeout, so the CAN Pi stops sending to it until it hears 3 frames again), with that meaning in a line under it while blocked. The timeouts are parameters of the CAN component. A scrolling log down the right side lists every error (red) and warning (amber, idle included) the wheel has set since the GUI connected, newest first: one line per time a flag turned on, with a tone bar while it's still set, dimmed with the time it cleared once it's off. The store builds it from each `wheelStatus` (`updateWheelLog` in `data/wheelLog.ts`), ignores a wheel while it isn't reporting, keeps the last 1000 entries and clears it when the connection drops.

- **Data:** `WHEEL_STATUS` at 5 Hz over the telemetry WebSocket, as the `wheelStatus` event, read through `data/telemetry.ts`, which keeps the last minute for the graphs. `rover_telemetry` builds it from each motor's `RoboclawMotorStatus` (see [rover_telemetry](../rover/rover-telemetry.md#wheel_status)) and sends nothing while drive isn't running. The backend converts it to display units in `gui/backend/app/messages.py`, ground speed included: the wheel's rev/s times its circumference, from `WHEEL_RADIUS_M`, which copies the provisional `wheel_radius` in `rover_controllers.yaml`.
- **Pill,** one per wheel, most urgent first: red `E-STOP`, `FAULT`, `ERROR` (any error flag) or `NO REPLY` (hard block: the controller stopped answering on CAN), amber `NO CMD` (soft block: no drive command reached the CAN Pi in time, so it's sending 0 velocity) or `WARNING` (any warning flag but idle, which is set whenever the motor isn't driven), gray `OFF` when the controller is disabled, green `OK`. Amber `NO STATUS` when the rover hasn't heard from that controller for 0.5 s. The tile's border takes the pill's color when it's red or amber.
- **Colors:** current and temperature turn amber or red only when the controller flags them (over-current warning or current error; temperature warning or over-temperature error). The GUI sets no thresholds of its own.
- **Stale and missing:** when the 900 MHz link isn't OK, or nothing arrived for 3 s, the values dim, the pills turn gray and a `STALE` pill in the header shows their age. Until the first `WHEEL_STATUS` arrives, the header shows `NO DATA`.

### Video feed

`components/video-feed/`, the video screen's grid. One tile per rover camera (`tiles` in `source.ts`: front, arm), each playing from MediaMTX over WebRTC with its connection state, why it's missing when it is, and a stats panel of live graphs. See [Video feed widget](video-feed.md) for how to read it.

- **Data:** `types.ts`. Video comes straight from MediaMTX (WHEP), not the message schema; the rover link and radio loss come from the backend's `videoLink` and `videoStats` events on the telemetry WebSocket.
- **Controls:** SOURCE and RELOAD only change what this tile plays, so they work in viewer mode too.
