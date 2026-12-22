# pi_stats

Publishes a Raspberry Pi's load, memory, temperature and throttle flags as `rover_interfaces/PiStats` on `/<namespace>/stats`. Raspberry Pi only.

```bash
colcon build --symlink-install --packages-up-to pi_stats
source install/setup.bash
ros2 run pi_stats pi_stats --ros-args -r __ns:=/telem_pi -p host:=telem_pi
```

See [the docs](https://docs.legacyuci.com/rover/pi-stats) for the message and parameters, and [Rover computers](https://docs.legacyuci.com/setup/rover-computers#pis-only-install-vcgencmd) for installing vcgencmd.
