# pi_stats

Publishes a Raspberry Pi 4's load, memory, temperature and throttle flags as `rover_interfaces/PiStats` on `/<namespace>/stats`. Raspberry Pi only.

```bash
colcon build --symlink-install --packages-up-to pi_stats
source install/setup.bash
ros2 run pi_stats pi_stats --ros-args -r __ns:=/telem_pi -p host:=telem_pi
```

See [docs/content/rover/pi-stats.md](../../../../docs/content/rover/pi-stats.md) for installing vcgencmd, the message and parameters.
