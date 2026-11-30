"""Run the drive stack in Gazebo Harmonic with gz_ros2_control.

    ros2 launch drive_control sim.launch.py
    ros2 launch drive_control sim.launch.py world:=/path/to/world.sdf

Gazebo loads the gz_ros2_control plugin from the URDF, which starts controller_manager
with config/controllers.yaml and use_sim_time:=true. Drive it with the teleop package
(publishes TwistStamped on /diff_cont/cmd_vel).
"""
import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import (AppendEnvironmentVariable, DeclareLaunchArgument,
                            IncludeLaunchDescription)
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    control_share = get_package_share_directory('drive_control')
    description_share = get_package_share_directory('drive_description')

    gazebo = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(os.path.join(
            get_package_share_directory('ros_gz_sim'), 'launch', 'gz_sim.launch.py')),
        launch_arguments={'gz_args': ['-r ', LaunchConfiguration('world')]}.items(),
    )

    control = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(os.path.join(control_share, 'launch', 'control.launch.py')),
        launch_arguments={'sim': 'true'}.items(),
    )

    spawn = Node(
        package='ros_gz_sim',
        executable='create',
        arguments=['-topic', 'robot_description', '-name', 'rover', '-z', '0.494'],
        output='screen',
    )

    clock_bridge = Node(
        package='ros_gz_bridge',
        executable='parameter_bridge',
        arguments=['/clock@rosgraph_msgs/msg/Clock[gz.msgs.Clock'],
        output='screen',
    )

    return LaunchDescription([
        DeclareLaunchArgument('world', default_value='empty.sdf',
                              description='Gazebo world file'),
        # Lets Gazebo resolve package://drive_description/meshes/...
        AppendEnvironmentVariable('GZ_SIM_RESOURCE_PATH', os.path.dirname(description_share)),
        gazebo,
        control,
        spawn,
        clock_bridge,
    ])
