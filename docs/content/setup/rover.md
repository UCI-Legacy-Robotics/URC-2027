# Rover setup

Set up and build the ROS 2 workspace (`rover_ros2_ws`).

**ROS 2 distro:** Jazzy Jalisco (Ubuntu 24.04 Noble)

## Rover computers

The rover has three computers on one Ethernet switch, on the subnet `192.168.1.0/24`. The 5 GHz radio is on the same switch, so the base station and a laptop on the switch reach each one directly. Why the work is split this way is in [System overview](../system/overview.md).

| Computer | IP | Runs |
| -------- | -- | ---- |
| Jetson Orin Nano | `192.168.1.67` | Cameras, CV, Nav2, panoramas, its MediaMTX |
| telempi (Pi 4) | `192.168.1.31` | `rover_telemetry` and the RFD900x, joystick to drive command, the drive command mux and failsafe, the science camera |
| mainpi (Pi 4, CAN hat) | `192.168.1.30` | `ros2_control` and CAN |

Both Pis log in as `pi`. Other fixed addresses: the base 5 GHz radio is `192.168.1.20`, and a bench laptop on the switch uses `192.168.1.69`.

```bash
ssh pi@192.168.1.31
```

## Install

ROS 2 Jazzy requires **Ubuntu 24.04**. On Windows, install a 24.04 WSL distro:

```powershell
wsl --install -d Ubuntu-24.04
```

Inside Ubuntu 24.04, install ROS 2 Jazzy by following the [official guide](https://docs.ros.org/en/jazzy/Installation/Ubuntu-Install-Debs.html) (`ros-jazzy-desktop` plus `ros-dev-tools`), then:

```bash
sudo rosdep init   # first time only
rosdep update
echo "source /opt/ros/jazzy/setup.bash" >> ~/.bashrc
```

## Build

```bash
cd rover_ros2_ws
rosdep install --from-paths src --ignore-src -y
colcon build --symlink-install
source install/setup.bash
```

Some dependencies, such as pymavlink for `rover_telemetry`, come from pip. Ubuntu 24.04 refuses system-wide pip installs by default, so let rosdep do them:

```bash
PIP_BREAK_SYSTEM_PACKAGES=1 rosdep install --from-paths src --ignore-src -y
```

If a build works for you but not for others, check that every dependency is listed in the package's `package.xml`.

### Third-party packages (Jetson only)

Some packages aren't committed to this repo. [`rover.repos`](../../../rover_ros2_ws/rover.repos) pins them to a version, and `vcs` (from `ros-dev-tools`) fetches them into `src/external/`, which is git-ignored. Right now that's only the [ZED ROS 2 wrapper](https://github.com/stereolabs/zed-ros2-wrapper). It needs the ZED SDK and CUDA, so only import it on the Jetson. On other machines, skip this and the workspace builds without it.

On the Jetson, before the build steps above:

```bash
cd rover_ros2_ws
vcs import src < rover.repos
```

The wrapper's version must match the installed ZED SDK (`v5.6.0` for SDK 5.6). When the SDK is upgraded, update the version in `rover.repos` and run `vcs import src < rover.repos` again.

The wrapper is a heavy build. On the 8 GB Orin Nano, limit parallel jobs so it doesn't run out of memory:

```bash
MAKEFLAGS=-j4 colcon build --symlink-install --parallel-workers 2 --cmake-args -DCMAKE_BUILD_TYPE=Release
```

## Set up a Pi

Both Pis run Ubuntu Server 24.04, not Raspberry Pi OS: ROS 2 Jazzy only has binary packages for Ubuntu. These steps set up telempi; mainpi is the same with its own IP and packages.

1. In Raspberry Pi Imager, write **Ubuntu Server 24.04 LTS (64-bit)**. In its settings, set the hostname, the user `pi` and turn on SSH.
2. Give `eth0` its static IP in `/etc/netplan/60-rover.yaml`, then `sudo chmod 600 /etc/netplan/60-rover.yaml && sudo netplan apply`. `dhcp4: true` keeps internet working on the bench behind a laptop that shares its connection; the rover's switch has no DHCP server, so only the static address is used there.
   ```yaml
   network:
     version: 2
     ethernets:
       eth0:
         dhcp4: true
         addresses: [192.168.1.31/24]
   ```
3. Install ROS 2 Jazzy as in [Install](#install), but `ros-jazzy-ros-base` instead of `ros-jazzy-desktop`, then add the [ROS settings](#ros-domain) to `~/.bashrc`.
4. Build only the packages that Pi runs. The full workspace has Jetson-only packages that won't build on a Pi. For telempi:
   ```bash
   cd rover_ros2_ws
   PIP_BREAK_SYSTEM_PACKAGES=1 rosdep install --from-paths src/interfaces src/rover_telemetry --ignore-src -y
   colcon build --symlink-install --packages-up-to rover_telemetry
   ```
5. On telempi, let `pi` open the RFD900x, then log in again: `sudo usermod -aG dialout pi`. Running it is in [rover_telemetry](../rover/rover-telemetry.md#run-over-the-radio).

## ROS domain

The rover runs with `ROS_DOMAIN_ID=42`, set in `~/.bashrc` on all three rover computers. Without it, any machine on the rover's network on the default domain (0) joins the rover's ROS graph: it sees the rover's nodes, and a `ros2 topic echo` on a camera topic pulls frames over the 5 GHz link. The base station runs no ROS, so nothing there needs this domain.

For local tests on a laptop that's on the rover's network, use another domain, e.g. `export ROS_DOMAIN_ID=77`. To talk to the rover's ROS graph on purpose, use `42`.

The base station shares the rover's subnet through the 5 GHz radio, so ROS discovery would cross the video link too. To keep it on the switch, each rover computer finds the other two by address instead of by multicast. All three need the same settings and the same RMW (leave the Jazzy default):

```bash
source /opt/ros/jazzy/setup.bash
export ROS_DOMAIN_ID=42
export ROS_AUTOMATIC_DISCOVERY_RANGE=LOCALHOST
export ROS_STATIC_PEERS="192.168.1.30;192.168.1.31;192.168.1.67"
```

These discovery settings aren't tested on the rover yet. Check that `ros2 topic hz /jetson/stats` on telempi still sees the Jetson's topic, and that a laptop on the switch with `ROS_DOMAIN_ID=42` and default settings doesn't list the rover's nodes. After changing them, open a new shell and run `ros2 daemon stop`.

## Workspace layout

```
rover_ros2_ws/src/
├── interfaces/       # shared custom msgs, srvs, actions
├── description/      # URDF/xacro, meshes, ros2_control tags
├── bringup/          # top-level launch + per-scenario configs
├── embedded/         # hardware drivers: motors, cameras, sensors, science payload
├── drive/            # teleop, ros2_control configs, Nav2
├── arm/              # teleop, ros2_control configs, MoveIt, autonomous pickup
├── science/          # science sequences, panorama
├── cv/               # gesture, keyboard, object detection, ArUco
├── rover_telemetry/  # package: data to base station, controls from base station
└── external/         # git-ignored: third-party packages from rover.repos
```

Each folder under `src/` groups related ROS 2 packages. colcon finds packages recursively, so put packages directly inside the matching folder, e.g. `src/drive/drive_teleop/package.xml`. Shared messages, services, and actions go in `src/interfaces/`.

## Checks

Before marking a PR ready, from `rover_ros2_ws/`:

```bash
colcon build --symlink-install --packages-up-to <your_package>
colcon test --packages-select <your_package>
colcon test-result --verbose
```

Make sure it builds, tests pass, and you've run it in sim or on hardware.
