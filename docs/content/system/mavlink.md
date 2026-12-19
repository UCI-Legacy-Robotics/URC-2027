# MAVLink dialect

[`mavlink/rover.xml`](../../../mavlink/rover.xml) defines every message sent over the 900 MHz telemetry radio between the rover and the base station. It includes the standard `common.xml`.

**Both the rover (`rover_ros2_ws/src/rover_telemetry`) and the base station (`gui/backend`) generate code from this file.** A change here changes the wire format on both sides, so PRs touching `mavlink/` need review from both the rover telemetry and GUI owners, and both sides must regenerate in the same PR.

## Files

All in `mavlink/`:

| File | What it is |
| ---- | ---------- |
| `rover.xml` | Our dialect: custom enums, commands, and messages |
| `common.xml`, `standard.xml`, `minimal.xml` | Upstream MAVLink definitions, copied unchanged from pymavlink 2.4.50 so both sides build from identical XML. Don't edit them. |

## IDs

| What | Value |
| ---- | ----- |
| Rover system ID | `1` |
| Base station system ID | `255` (ground station convention), component `190` (`MAV_COMP_ID_MISSIONPLANNER`) |
| RFD900x radio (its own `RADIO_STATUS`) | system `51`, component `68` (`'3'`, `'D'`), fixed by the SiK firmware |
| Custom message IDs | `48000`–`48999` |
| Custom `MAV_CMD` values | `48000`–`48999` |

System IDs are configured in each side's settings (for the backend, `gui/backend/app/settings.py`), not hardcoded. No dialect bundled with pymavlink uses the 48000–48999 range.

Allocated so far:

| ID | Name | Kind |
| -- | ---- | ---- |
| 48000 | `JETSON_STATS` | message, 1 Hz, 56-byte payload (see [Jetson stats](../rover/jetson-stats.md)) |
| 48001 | `PI_STATS` | message, 1 Hz per Pi, 36-byte payload; `pi_id` is a `ROVER_PI` enum (see [Pi stats](../rover/pi-stats.md)) |
| 48002 | `WHEEL_STATUS` | message, 5 Hz while any drive motor reports, 90-byte payload; the six drive wheels' Roboclaw status (see [rover_telemetry](../rover/rover-telemetry.md#wheel_status)) |

## Standard messages we use

| Message | From → to | Rate | Use |
| ------- | --------- | ---- | --- |
| `HEARTBEAT` | base → rover | 1 Hz | Ground station heartbeat. The RFD900x only sends its own `RADIO_STATUS` once it has seen MAVLink from the base. |
| `HEARTBEAT` | rover → base | 1 Hz | Lets the base answer over UDP before any stats arrive. |
| `RADIO_STATUS` | each RFD900x → its end | about 1 Hz | Signal, noise and error counters of the 900 MHz link. |
| `MANUAL_CONTROL` | base → rover | 20 Hz while the Xbox controller is connected | Teleop input. Nothing is sent while no controller is connected. `rover_telemetry` publishes it as `/joy` (see [rover_telemetry](../rover/rover-telemetry.md)). |

### MANUAL_CONTROL

The base station sends the Xbox controller's input as it is: the rover decides what each stick and button does. `target` is the rover's system ID. Axes are scaled to ±1000 with up and right positive, after the base station's stick deadzone. While the left trigger (the deadman switch) isn't held, every axis is sent as 0 and only `buttons` carry input (see [GUI setup](../setup/gui.md#xbox-controller)):

| Field | Input |
| ----- | ----- |
| `x` | left stick, up/down |
| `y` | left stick, left/right |
| `z` | right stick, up/down |
| `r` | right stick, left/right |
| `aux1`, `aux2` | left and right triggers, 0 (released) to 1000; `enabled_extensions` is `0b1100` to mark them |
| `buttons` | one bit per button, lowest first: A, B, X, Y, View, Xbox, Menu, left stick click, right stick click, LB, RB, D-pad up, down, left, right |

The button order is SDL's game controller order, which ROS `joy`'s `game_controller_node` uses for `sensor_msgs/Joy` buttons, so bit *n* is `buttons[n]`. The field signs don't follow MAVLink's vehicle conventions (`r` counter-clockwise positive): they're the controller's own.

## Adding a message

1. Take the next free ID in the range and add the `<message>` to `mavlink/rover.xml`. Add it to the table above.
2. Keep it small. The radio carries tens of kbps shared in both directions, so prefer scaled integers (`cdegC`, `mV`, `degE7`) over floats, and decide on a send rate.
3. Use a standard `common.xml` message instead if one fits.
4. Prefer `COMMAND_LONG` with a new `MAV_CMD` for commands that need an acknowledgement. The receiver replies with `COMMAND_ACK`.
5. Regenerate on both sides (below) and commit the generated code.

Never change the fields or the order of a message that's already in use. Add a new message instead, or coordinate a breaking change across both sides.

## Regenerating

Base station (generated code is committed, in `gui/backend/app/generated/`):

```bash
gui/backend/scripts/gen_mavlink.sh
```

Commit the regenerated `gui/backend/app/generated/rover.py` with the XML change.

Rover: `rover_telemetry` generates `rover_dialect.py` from `rover.xml` with mavgen on every `colcon build`, so nothing is committed. Rebuild it after a dialect change. See [rover_telemetry](../rover/rover-telemetry.md).
