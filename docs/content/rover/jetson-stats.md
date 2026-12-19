# Jetson stats

`jetson_stats` (`rover_ros2_ws/src/embedded/jetson_stats`) publishes the Jetson's CPU and GPU load, memory, temperatures, power and fan as [`rover_interfaces/JetsonStats`](../../../rover_ros2_ws/src/interfaces/rover_interfaces/msg/JetsonStats.msg). It reads them from [jtop](https://github.com/rbonghi/jetson_stats) and has no MAVLink code: [`rover_telemetry`](rover-telemetry.md) carries them to the base station, where the GUI's `jetson-stats` widget shows them.

| | |
| - | - |
| Topic | `/jetson/stats` |
| QoS | sensor data: best effort, keep last 5 |
| Rate | one message per jtop sample, set by `interval` |
| Language | Python, because jtop's client library is Python only |

Units are the ROS ones (bytes, °C, W, %). Any float jtop doesn't report is NaN. Over the radio the same data goes as the MAVLink message `JETSON_STATS` (48000) in [`mavlink/rover.xml`](../../../mavlink/rover.xml), in scaled integers (MiB, cdegC, mW) with NaN sent as the field's `invalid` value.

## Parameters

| Name | Default | |
| ---- | ------- | - |
| `interval` | `1.0` | jtop sample period, in seconds. jtop's service uses one interval for all its clients, so this also changes what `jtop` shows. |

## Install jtop (Jetson only)

jtop runs as a root service (`jtop.service`) that reads sysfs; the node talks to it over `/run/jtop.sock`. Install it system-wide so ROS's `python3` can import it, then restart the service:

```bash
sudo pip3 install -U jetson-stats --break-system-packages
sudo systemctl restart jtop.service
python3 -c "import jtop; print(jtop.__version__)"
```

If the node logs a permission error on the socket, add the user to the `jtop` group and log in again: `sudo usermod -aG jtop $USER`.

jtop has no rosdep key, so `package.xml` doesn't list it and `rosdep install` won't install it.

## Run and check

```bash
cd rover_ros2_ws
colcon build --symlink-install --packages-up-to jetson_stats
source install/setup.bash
ros2 run jetson_stats jetson_stats
```

In another shell on the Jetson (`ROS_DOMAIN_ID=42`, see [Rover setup](../setup/rover.md#ros-domain)):

```bash
ros2 topic echo /jetson/stats
ros2 topic hz /jetson/stats
```

If jtop isn't running, the node logs an error and retries every 5 s instead of exiting.
