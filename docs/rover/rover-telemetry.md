# rover_telemetry

`rover_telemetry` (`rover_ros2_ws/src/rover_telemetry`) is the rover's only ROS ↔ MAVLink bridge. Right now it only sends: each `rover_interfaces/JetsonStats` on `/jetson/stats` (see [Jetson stats](jetson-stats.md)) goes out as one MAVLink `JETSON_STATS` (see [MAVLink dialect](../system/mavlink.md)). Commands from the base station and heartbeats aren't implemented yet.

It's Python, using pymavlink for code generation and the connection.

```mermaid
flowchart LR
    JS["jetson_stats"] -->|"/jetson/stats<br/>JetsonStats"| RT["rover_telemetry"]
    RT -->|"JETSON_STATS<br/>MAVLink 2"| LINK(["telemetry link<br/>UDP over Tailscale for now,<br/>RFD900x later"])
    LINK --> BACK["gui/backend"]
```

## Parameters

| Name | Default | |
| ---- | ------- | - |
| `connection` | `udpout:localhost:14550` | pymavlink connection string: `udpout:<host>:<port>` to send UDP to the base, or a serial device such as `/dev/ttyUSB0,57600` for the radio. |
| `system_id` | `1` | MAVLink system ID of the rover. |
| `component_id` | `191` | MAVLink component ID (`MAV_COMP_ID_ONBOARD_COMPUTER`). |

## Generated code

CMake runs pymavlink's `mavgen` on [`mavlink/rover.xml`](../../mavlink/rover.xml) during `colcon build` and installs the result as `rover_telemetry.rover_dialect`. pymavlink's `mavutil` only knows the dialects it ships with, so the node replaces the connection's encoder with `rover_dialect`.

pymavlink (rosdep key `python3-pymavlink-pip`) is needed to build and to run. Install it with rosdep as in [Rover setup](../setup/rover.md#build).

## Test over Tailscale

Until the RFD900x is up, send to the base laptop's Tailscale address instead. On the Jetson, with `jetson_stats` running:

```bash
ros2 run rover_telemetry rover_telemetry --ros-args -p connection:=udpout:<laptop-tailscale-ip>:14550
```

The laptop must be on the Jetson's tailnet: a device only shared into your tailnet can't start connections to you. On the laptop, check that packets arrive (about 68 bytes, once a second):

```bash
sudo tcpdump -ni tailscale0 udp port 14550
```

Or run the backend, which listens on UDP 14550 by default, and watch the 900 MHz badge in the GUI's top bar (see [GUI setup](../setup/gui.md#telemetry-link)).
