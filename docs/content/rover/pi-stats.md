# Pi stats

`pi_stats` (`rover_ros2_ws/src/embedded/pi_stats`) publishes a Raspberry Pi 4's CPU load and clock, memory, SoC temperature, core voltage, throttle flags, disk and uptime as [`rover_interfaces/PiStats`](../../../rover_ros2_ws/src/interfaces/rover_interfaces/msg/PiStats.msg). One instance runs on each rover Pi: the telemetry Pi and the CAN Pi. It has no MAVLink code and is the Pi counterpart of [Jetson stats](jetson-stats.md).

| | |
| - | - |
| Topic | `stats` in the Pi's namespace: `/telem_pi/stats`, `/can_pi/stats` |
| QoS | sensor data: best effort, keep last 5 |
| Rate | one message per `interval` |
| Language | Python, reading `/proc`, `/sys` and `vcgencmd` directly (no psutil) |

Units are the ROS ones (bytes, °C, V, MHz, %). Any float that couldn't be read is NaN, and `throttled` is `THROTTLED_UNKNOWN` (`UINT32_MAX`). CPU load is the average since the previous message; the node takes a sample at start, so the first message has one too. [`rover_telemetry`](rover-telemetry.md) sends each message to the base station as MAVLink `PI_STATS` (48001) in [`mavlink/rover.xml`](../../../mavlink/rover.xml), in scaled integers (MiB, cdegC, mV), with `pi_id` saying which Pi and NaN sent as the field's `invalid` value.

The Pi 4 has no power sensor, no fan reading and no GPU load, so the message has no fields for them.

| Stat | Source |
| ---- | ------ |
| CPU load, total and per core | `/proc/stat`, difference between two samples |
| CPU clock | `/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq` |
| RAM, swap | `/proc/meminfo`; used RAM is `MemTotal − MemAvailable` |
| SoC temperature | `/sys/class/thermal/thermal_zone0/temp` |
| Throttle flags | `vcgencmd get_throttled` |
| Core voltage | `vcgencmd measure_volts core` |
| Disk | root filesystem |
| Uptime | `/proc/uptime` |

## Throttle flags

`throttled` is the raw `vcgencmd get_throttled` bitmask. Bits 0–3 are what is happening now; bits 16–19 are the same conditions latched since boot.

| Now | Since boot | Meaning |
| --- | ---------- | ------- |
| 0 | 16 | Under-voltage: the 5 V supply sagged below about 4.63 V |
| 1 | 17 | ARM frequency capped |
| 2 | 18 | Throttled |
| 3 | 19 | Soft temperature limit reached |

On battery power, a supply sagging under load shows up here (bit 0, then bit 16) before anything else goes wrong.

## Parameters

| Name | Default | |
| ---- | ------- | - |
| `interval` | `1.0` | Publish period, in seconds. |
| `host` | none, required | Which Pi this is: `telem_pi` or `can_pi`. Copied into each message. |

Set the namespace to match `host`, so each Pi's topic is distinct across the switch.

## Install vcgencmd (Pi only)

On Ubuntu 24.04, `vcgencmd` isn't installed by default. Find the package that provides it on the Pi, then install it (expected to be `libraspberrypi-bin`, or `raspi-utils` on newer releases):

```bash
apt-cache policy libraspberrypi-bin raspi-utils
sudo apt install libraspberrypi-bin
```

It needs `/dev/vcio`, which the `video` group can open. Add the user and log in again:

```bash
sudo usermod -aG video $USER
vcgencmd get_throttled
vcgencmd measure_volts core
```

Check that `thermal_zone0` is the SoC sensor; it should print `cpu-thermal`:

```bash
cat /sys/class/thermal/thermal_zone0/type
```

Without `vcgencmd` the node still runs and publishes everything else; it logs a warning every 60 s.

## Run and check

```bash
cd rover_ros2_ws
colcon build --symlink-install --packages-up-to pi_stats
source install/setup.bash
ros2 run pi_stats pi_stats --ros-args -r __ns:=/telem_pi -p host:=telem_pi
```

On the CAN Pi use `__ns:=/can_pi` and `host:=can_pi`. From any rover computer (`ROS_DOMAIN_ID=42`, see [Rover setup](../setup/rover.md#ros-domain)):

```bash
ros2 topic echo /can_pi/stats
ros2 topic hz /telem_pi/stats
```

The parsing is tested with fake `/proc`, `/sys` and `vcgencmd` output, so the tests run on any machine:

```bash
colcon test --packages-select pi_stats && colcon test-result --verbose
```
