# pi_stats

Publishes a Raspberry Pi 4's load, memory, temperature and throttle flags as `rover_interfaces/PiStats` on `<namespace>/pi/stats`. Raspberry Pi only.

```bash
colcon build --symlink-install --packages-up-to pi_stats
source install/setup.bash
ros2 run pi_stats pi_stats --ros-args -r __ns:=/radio_pi -p host:=radio_pi
```

See [docs/rover/pi-stats.md](../../../../docs/rover/pi-stats.md) for installing vcgencmd, the message and parameters.
