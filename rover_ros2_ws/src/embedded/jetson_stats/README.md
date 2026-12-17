# jetson_stats

Publishes the Jetson's load, memory, temperatures and power from jtop as `rover_interfaces/JetsonStats` on `/jetson/stats`. Jetson only.

```bash
colcon build --symlink-install --packages-up-to jetson_stats
source install/setup.bash
ros2 run jetson_stats jetson_stats
```

See [docs/content/rover/jetson-stats.md](../../../../docs/content/rover/jetson-stats.md) for installing jtop, the message and parameters.
