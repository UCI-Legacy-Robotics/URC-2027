# drive_hardware

The `drive_hardware/DriveSystem` ros2_control hardware plugin: sends each wheel's velocity command to its Roboclaw through `embedded_can` and reads back position and velocity. Runs on mainpi, inside the drive launch.

```bash
colcon build --symlink-install --packages-up-to drive_hardware
source install/setup.bash
ros2 launch rover_bringup drive.launch.py
```

See [the docs](https://docs.legacyuci.com/rover/drive-control) for how drive control fits together, and [Drive](https://docs.legacyuci.com/bringup/drive) for starting and checking it.
