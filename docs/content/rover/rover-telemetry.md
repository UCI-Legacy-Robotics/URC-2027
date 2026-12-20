# rover_telemetry

`rover_telemetry` (`rover_ros2_ws/src/rover_telemetry`) is the rover's only ROS ↔ MAVLink bridge. Each stats message it receives goes out as one MAVLink message (see [MAVLink dialect](../system/mavlink.md)), and it sends a `HEARTBEAT` (`MAV_TYPE_GROUND_ROVER`) once a second. Over UDP the base can only answer once it has heard from the rover, so the heartbeat is what lets the base's messages through when no stats node is running.

It runs on telempi, which has the rover's RFD900x on USB, not on the Jetson, so the 900 MHz link stays up when the Jetson throttles or crashes (see [System overview](../system/overview.md)). It reaches topics on the other computers over the rover's Ethernet switch.

| Topic | Message | Sent as |
| ----- | ------- | ------- |
| `/jetson/stats` | `JetsonStats` (see [Jetson stats](jetson-stats.md)) | `JETSON_STATS` |
| `/telem_pi/stats` | `PiStats` (see [Pi stats](pi-stats.md)) | `PI_STATS`, `pi_id` = `ROVER_PI_TELEM` |
| `/can_pi/stats` | `PiStats` | `PI_STATS`, `pi_id` = `ROVER_PI_CAN` |
| `/drive/<joint>/status` for the six wheel joints | `RoboclawMotorStatus` | one `WHEEL_STATUS` for all six, 5 Hz (see [below](#wheel_status)) |

The `pi_id` for each Pi topic is fixed in `telemetry_node.py`; to listen on another topic name, remap it (`-r can_pi/stats:=<other>`).

From the base station it receives:

| Received | Published on | Message |
| -------- | ------------ | ------- |
| `MANUAL_CONTROL` from system `base_system_id` with `target` = `system_id`, 20 Hz while the base's Xbox controller is connected | `/joy` | `sensor_msgs/Joy` |

The `Joy` is laid out exactly like the `joy` package's `game_controller_node`, so a node written against a controller plugged into the rover (such as drive's `arcade`) works unchanged with the base station's controller:

- `axes`: left stick X, left stick Y, right stick X, right stick Y, left trigger, right trigger. Sticks are up and **left** positive, from -1 to 1. Triggers are 0 at rest and **-1** fully pressed.
- `buttons`: 21 entries in SDL's order: A, B, X, Y, View, Xbox, Menu, left stick click, right stick click, LB, RB, D-pad up, down, left, right, then 6 that are always 0.
- `header.frame_id` is `joy`; `header.stamp` is when this node received it.

`ros2 launch rover_bringup arcade.launch.py` starts drive's `arcade` node, which turns `/joy` into `/drive/diff_cont/cmd_vel`. With `local_gamepad:=true` it also starts `game_controller_node` for a controller plugged into the rover, for bench testing without the base station. Don't use that while `rover_telemetry` runs, or `/joy` has two publishers.

`MANUAL_CONTROL` uses the controller's own signs (see [MAVLink dialect](../system/mavlink.md#manual_control)), so `y`, `r` and the triggers change sign here. The base applies the stick deadzone before sending. Nothing is published while no `MANUAL_CONTROL` arrives.

### WHEEL_STATUS

Each drive motor's `RoboclawMotorComponent` on mainpi publishes `RoboclawMotorStatus` at 20 Hz. The node keeps the latest from each of the six wheels and sends them together as one `WHEEL_STATUS` every 0.2 s, in the order left front, right front, left middle, right middle, left back, right back (`WHEEL_JOINTS` in `wheel_status.py`):

- Numbers keep the status's own units, only scaled to integers: position (rev) to mrev, velocity (rev/s) to mrev/s, current to cA and temperature to cdegC. The base station does any unit conversion.
- The motor state, control mode and CAN state strings become the `ROVER_MOTOR_STATE`, `ROVER_MOTOR_CONTROL_MODE` and `ROVER_CAN_STATE` enums, and the error names become the Roboclaw error bits.
- A wheel with no status for 0.5 s is sent with every field at its invalid value.
- Nothing is sent while none of the six has reported for 0.5 s, so the radio isn't spent while drive is down.

It's Python, using pymavlink for code generation and the connection. The scaling from ROS units to the dialect's integers is in `jetson_stats.py`, `pi_stats.py` and `wheel_status.py`, with the shared helpers in `scaling.py`.

```mermaid
flowchart LR
    subgraph JETSON["Jetson"]
        JS["jetson_stats"]
    end
    subgraph MAINPI["mainpi"]
        PSC["pi_stats"]
        RM["6 × RoboclawMotorComponent"]
    end
    subgraph TELEMPI["telempi"]
        PST["pi_stats"]
        RT["rover_telemetry"]
    end
    JS -->|"/jetson/stats<br/>JetsonStats (Ethernet)"| RT
    PSC -->|"/can_pi/stats<br/>PiStats (Ethernet)"| RT
    PST -->|"/telem_pi/stats<br/>PiStats"| RT
    RM -->|"/drive/&lt;joint&gt;/status<br/>RoboclawMotorStatus (Ethernet)"| RT
    RT <-->|"JETSON_STATS, PI_STATS, WHEEL_STATUS, HEARTBEAT<br/>MANUAL_CONTROL<br/>MAVLink 2"| LINK(["RFD900x 900 MHz,<br/>or UDP on the bench"])
    LINK <--> BACK["gui/backend"]
    RT -->|"/joy<br/>sensor_msgs/Joy"| JOY["drive teleop"]
```

## Parameters

| Name | Default | |
| ---- | ------- | - |
| `connection` | `udpout:localhost:14550` | pymavlink connection string: a serial device and baud such as `/dev/serial/by-id/<radio>,57600` for the radio, or `udpout:<host>:<port>` to send UDP to the base. |
| `system_id` | `1` | MAVLink system ID of the rover. |
| `component_id` | `191` | MAVLink component ID (`MAV_COMP_ID_ONBOARD_COMPUTER`). |
| `base_system_id` | `255` | MAVLink system ID of the base station. Only its messages are acted on. |

## Tests

The tests scale sample messages and encode them with the generated dialect, so a field that doesn't match `rover.xml` fails:

```bash
colcon test --packages-select rover_telemetry && colcon test-result --verbose
```

## Generated code

CMake runs pymavlink's `mavgen` on [`mavlink/rover.xml`](../../../mavlink/rover.xml) during `colcon build` and installs the result as `rover_telemetry.rover_dialect`. pymavlink's `mavutil` only knows the dialects it ships with, so the node replaces the connection's encoder with `rover_dialect`.

pymavlink (rosdep key `python3-pymavlink-pip`) is needed to build and to run. Install it with rosdep as in [Rover setup](../setup/rover.md#build).

## Run over the radio

On telempi, with `jetson_stats` running on the Jetson and `pi_stats` on both Pis. The `pi` user must be in the `dialout` group to open the radio (see [Set up a Pi](../setup/rover.md#set-up-a-pi)).

```bash
ls /dev/serial/by-id/
ros2 run rover_telemetry rover_telemetry --ros-args -p connection:=/dev/serial/by-id/<radio>,57600
```

Use the `/dev/serial/by-id/` path rather than `/dev/ttyUSB0`, which can change when other USB devices are plugged in. On the base, point the backend at its own RFD900x (see [GUI setup](../setup/gui.md#telemetry-link)).

## Test without the radio

Send UDP straight to a laptop on the rover's switch instead:

```bash
ros2 run rover_telemetry rover_telemetry --ros-args -p connection:=udpout:<laptop-ip>:14550
```

telempi is also on the team tailnet, so the laptop's Tailscale address works the same away from the switch. The laptop must be on telempi's tailnet: a device only shared into your tailnet can't start connections to you.

On the laptop, check that packets arrive (a 68-byte `JETSON_STATS` and a 48-byte `PI_STATS` per Pi, each once a second):

```bash
sudo tcpdump -ni any udp port 14550
```

Or run the backend, which listens on UDP 14550 by default, and watch the 900 MHz badge in the GUI's top bar (see [GUI setup](../setup/gui.md#telemetry-link)).
