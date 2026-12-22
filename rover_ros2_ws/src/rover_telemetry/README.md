# rover_telemetry

The rover's only ROS ↔ MAVLink bridge. Sends rover stats to the base station over the telemetry link and publishes the base station's Xbox controller on `/joy`.

```bash
colcon build --symlink-install --packages-up-to rover_telemetry
source install/setup.bash
ros2 run rover_telemetry rover_telemetry --ros-args -p connection:=udpout:<base-ip>:14550
```

See [the docs](https://docs.legacyuci.com/rover/rover-telemetry) for installing pymavlink and the parameters, and [Telemetry](https://docs.legacyuci.com/bringup/telemetry) for running it over the radio or UDP.
