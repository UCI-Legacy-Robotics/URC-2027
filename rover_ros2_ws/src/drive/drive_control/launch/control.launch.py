"""Start robot_state_publisher, controller_manager and the drive controllers.

Mock hardware (default):
    ros2 launch drive_control control.launch.py
Real motors (once the transport is implemented):
    ros2 launch drive_control control.launch.py \
        hardware_plugin:=yellowjacket_hardware/YellowjacketSystem
"""
from pathlib import Path

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.substitutions import Command, LaunchConfiguration
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue


def generate_launch_description():
    share = Path(get_package_share_directory('drive_control'))
    hardware_plugin = LaunchConfiguration('hardware_plugin')

    robot_description = ParameterValue(
        Command(['xacro ', str(share / 'urdf' / 'rover.urdf.xacro'),
                 ' hardware_plugin:=', hardware_plugin]),
        value_type=str)

    return LaunchDescription([
        DeclareLaunchArgument(
            'hardware_plugin', default_value='mock_components/GenericSystem',
            description='ros2_control hardware plugin for the wheel joints'),
        Node(package='robot_state_publisher', executable='robot_state_publisher',
             parameters=[{'robot_description': robot_description, 'use_sim_time': False}],
             output='screen'),
        Node(package='controller_manager', executable='ros2_control_node',
             parameters=[str(share / 'config' / 'controllers.yaml')],
             remappings=[('~/robot_description', '/robot_description')],
             output='screen'),
        Node(package='controller_manager', executable='spawner',
             arguments=['joint_broad', 'diff_cont', '--controller-manager',
                        '/controller_manager', '--controller-manager-timeout', '30'],
             output='screen'),
    ])
