"""Run the drive stack in Gazebo Harmonic with gz_ros2_control.

    ros2 launch ros2_control_drive sim_control.launch.py
    ros2 launch ros2_control_drive sim_control.launch.py world:=/path/to/world.sdf

Or with Nav2: ros2 launch nav2_drive rover_nav.launch.py hardware:=sim

Gazebo loads the gz_ros2_control plugin from the URDF (sim:=true), which starts controller_manager
inside the simulator with config/rover_controllers.yaml and use_sim_time:=true, so there is no
ros2_control_node here. Drive it with the teleop package (publishes TwistStamped on /diff_cont/cmd_vel).
"""
import os
from pathlib import Path

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import (AppendEnvironmentVariable, DeclareLaunchArgument,
                            IncludeLaunchDescription)
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node
import xacro


def generate_launch_description():
    control_share = Path(get_package_share_directory('ros2_control_drive'))
    description_share = get_package_share_directory('drive_description')

    description = xacro.process_file(
        str(control_share / 'description/drive_description.urdf'),
        mappings={'sim': 'true'}).toxml()

    gazebo = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(os.path.join(
            get_package_share_directory('ros_gz_sim'), 'launch', 'gz_sim.launch.py')),
        launch_arguments={'gz_args': ['-r ', LaunchConfiguration('world')]}.items(),
    )

    robot_state_publisher = Node(
        package='robot_state_publisher',
        executable='robot_state_publisher',
        parameters=[{'robot_description': description, 'use_sim_time': True}],
        output='screen',
    )

    spawn = Node(
        package='ros_gz_sim',
        executable='create',
        arguments=['-topic', 'robot_description', '-name', 'rover', '-z', '0.494'],
        output='screen',
    )

    # controller_manager comes up once Gazebo spawns the rover; the timeout covers that wait.
    controllers = Node(
        package='controller_manager',
        executable='spawner',
        arguments=['joint_broad', 'diff_cont', '--controller-manager',
                   '/controller_manager', '--controller-manager-timeout', '30'],
        output='screen',
    )

    gz_bridge = Node(
        package='ros_gz_bridge',
        executable='parameter_bridge',
        name='gz_bridge',
        arguments=['/clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock',
                '/zed/points@sensor_msgs/msg/PointCloud2[gz.msgs.PointCloudPacked',
                '/imu/data@sensor_msgs/msg/Imu[gz.msgs.IMU'],
        output='screen',
    )

    return LaunchDescription([
        DeclareLaunchArgument('world',
                              default_value=str(control_share / 'worlds/obstacles.sdf'),
                              description='Gazebo world file'),
        # Lets Gazebo resolve package://drive_description/meshes/...
        AppendEnvironmentVariable('GZ_SIM_RESOURCE_PATH', os.path.dirname(description_share)),
        gazebo,
        robot_state_publisher,
        spawn,
        controllers,
        gz_bridge,
    ])
