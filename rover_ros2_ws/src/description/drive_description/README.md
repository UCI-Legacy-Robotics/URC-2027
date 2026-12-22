# drive_description

## Run

```bash
colcon build --symlink-install --packages-up-to drive_description
source install/setup.bash
ros2 launch drive_description display.launch.py   # RViz2 + joint sliders
ros2 launch drive_description gazebo.launch.py    # Gazebo Harmonic, spawn only
```

See [the docs](https://docs.legacyuci.com/rover/drive-description) for the frames, joints and known gaps.
