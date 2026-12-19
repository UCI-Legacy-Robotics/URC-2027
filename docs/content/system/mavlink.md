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
