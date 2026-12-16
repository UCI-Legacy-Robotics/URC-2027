# rover_telemetry

The rover's only ROS ↔ MAVLink bridge. Sends `JETSON_STATS` to the base station over the telemetry link.

```bash
colcon build --symlink-install --packages-up-to rover_telemetry
source install/setup.bash
ros2 run rover_telemetry rover_telemetry --ros-args -p connection:=udpout:<base-ip>:14550
```

See [docs/content/rover/rover-telemetry.md](../../../docs/content/rover/rover-telemetry.md) for installing pymavlink, parameters, running over the radio and testing without it.
