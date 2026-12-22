# rover_bringup

Top-level launch files and configs for the rover.

## Run

```bash
colcon build --symlink-install --packages-up-to rover_bringup
source install/setup.bash
ros2 launch rover_bringup video.launch.py                    # ZED + stream manager (Jetson)
ros2 launch rover_bringup video.launch.py test_source:=true  # test images, no ZED
ros2 launch rover_bringup video.launch.py arm_camera:=true   # also the arm OV9281
ros2 launch rover_bringup front_camera.launch.py             # one camera on its own
ros2 launch rover_bringup arm_camera.launch.py
ros2 launch rover_bringup arcade.launch.py                   # drive teleop from rover_telemetry's /joy
ros2 launch rover_bringup arcade.launch.py local_gamepad:=true  # bench: controller plugged into the rover
```

See [the docs](https://docs.legacyuci.com/rover/video-stream-manager) for the video launch and its configs, and [Drive bringup](https://docs.legacyuci.com/bringup/drive) for `arcade.launch.py`.
