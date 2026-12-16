# rover_telemetry

`rover_telemetry` (`rover_ros2_ws/src/rover_telemetry`) is the rover's only ROS ↔ MAVLink bridge. It runs on the telemetry Pi, which has the RFD900x on USB, and gets the other computers' topics over the rover's Ethernet switch. Right now it only sends: each stats message it receives goes out as one MAVLink message (see [MAVLink dialect](../system/mavlink.md)). Commands from the base station and heartbeats aren't implemented yet.

| Topic | Message | Sent as |
| ----- | ------- | ------- |
| `/jetson/stats` | `JetsonStats` (see [Jetson stats](jetson-stats.md)) | `JETSON_STATS` |
| `/telem_pi/stats` | `PiStats` (see [Pi stats](pi-stats.md)) | `PI_STATS`, `pi_id` = `ROVER_PI_TELEM` |
| `/can_pi/stats` | `PiStats` | `PI_STATS`, `pi_id` = `ROVER_PI_CAN` |

The `pi_id` for each Pi topic is fixed in `telemetry_node.py`; to listen on another topic name, remap it (`-r can_pi/stats:=<other>`).

It's Python, using pymavlink for code generation and the connection. The scaling from ROS units to the dialect's integers is in `jetson_stats.py` and `pi_stats.py`, with the shared helpers in `scaling.py`.

```mermaid
flowchart LR
    subgraph JETSON["Jetson"]
        JS["jetson_stats"]
    end
    subgraph CANPI["CAN Pi"]
        PSC["pi_stats"]
    end
    subgraph TELEMPI["Telemetry Pi"]
        PST["pi_stats"]
        RT["rover_telemetry"]
    end
    JS -->|"/jetson/stats<br/>JetsonStats"| RT
    PSC -->|"/can_pi/stats<br/>PiStats"| RT
    PST -->|"/telem_pi/stats<br/>PiStats"| RT
    RT -->|"JETSON_STATS, PI_STATS<br/>MAVLink 2"| LINK(["telemetry link<br/>UDP over Tailscale for now,<br/>RFD900x later"])
    LINK --> BACK["gui/backend"]
```

## Parameters

| Name | Default | |
| ---- | ------- | - |
| `connection` | `udpout:localhost:14550` | pymavlink connection string: `udpout:<host>:<port>` to send UDP to the base, or a serial device such as `/dev/ttyUSB0,57600` for the radio. |
| `system_id` | `1` | MAVLink system ID of the rover. |
| `component_id` | `191` | MAVLink component ID (`MAV_COMP_ID_ONBOARD_COMPUTER`). |

## Tests

The tests scale sample messages and encode them with the generated dialect, so a field that doesn't match `rover.xml` fails:

```bash
colcon test --packages-select rover_telemetry && colcon test-result --verbose
```

## Generated code

CMake runs pymavlink's `mavgen` on [`mavlink/rover.xml`](../../mavlink/rover.xml) during `colcon build` and installs the result as `rover_telemetry.rover_dialect`. pymavlink's `mavutil` only knows the dialects it ships with, so the node replaces the connection's encoder with `rover_dialect`.

pymavlink (rosdep key `python3-pymavlink-pip`) is needed to build and to run. Install it with rosdep as in [Rover setup](../setup/rover.md#build).

## Test over Tailscale

Until the RFD900x is up, send to the base laptop's Tailscale address instead. On the telemetry Pi, with the stats nodes running:

```bash
ros2 run rover_telemetry rover_telemetry --ros-args -p connection:=udpout:<laptop-tailscale-ip>:14550
```

The laptop must be on the rover computer's tailnet: a device only shared into your tailnet can't start connections to you. On the laptop, check that packets arrive (a 68-byte `JETSON_STATS` and a 48-byte `PI_STATS` per Pi, each once a second):

```bash
sudo tcpdump -ni tailscale0 udp port 14550
```

Or run the backend, which listens on UDP 14550 by default, and watch the 900 MHz badge in the GUI's top bar (see [GUI setup](../setup/gui.md#telemetry-link)).
