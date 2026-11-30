"""Start robot_state_publisher, controller_manager and the drive controllers.

Mock hardware (default):
    ros2 launch drive_control control.launch.py
Real motors (once the transport is implemented):
    ros2 launch drive_control control.launch.py \
        hardware_plugin:=yellowjacket_hardware/YellowjacketSystem
Gazebo: use sim.launch.py, which includes this file with sim:=true. In that mode
controller_manager runs inside Gazebo (gz_ros2_control), so ros2_control_node is not started.
"""
from pathlib import Path

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.conditions import UnlessCondition
from launch.substitutions import Command, LaunchConfiguration
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue


def generate_launch_description():
    share = Path(get_package_share_directory('drive_control'))
    hardware_plugin = LaunchConfiguration('hardware_plugin')
    sim = LaunchConfiguration('sim')

    robot_description = ParameterValue(
        Command(['xacro ', str(share / 'urdf' / 'rover.urdf.xacro'),
                 ' hardware_plugin:=', hardware_plugin,
                 ' sim:=', sim]),
        value_type=str)

    return LaunchDescription([
        DeclareLaunchArgument(
            'hardware_plugin', default_value='mock_components/GenericSystem',
            description='ros2_control hardware plugin for the wheel joints (ignored when sim:=true)'),
        DeclareLaunchArgument(
            'sim', default_value='false',
            description='true: Gazebo runs controller_manager and provides /clock'),
        # gz_ros2_control reads robot_description from this node, so keep the default name.
        Node(package='robot_state_publisher', executable='robot_state_publisher',
             parameters=[{'robot_description': robot_description,
                          'use_sim_time': ParameterValue(sim, value_type=bool)}],
             output='screen'),
        Node(package='controller_manager', executable='ros2_control_node',
             parameters=[str(share / 'config' / 'controllers.yaml')],
             remappings=[('~/robot_description', '/robot_description')],
             output='screen',
             condition=UnlessCondition(sim)),
        Node(package='controller_manager', executable='spawner',
             arguments=['joint_broad', 'diff_cont', '--controller-manager',
                        '/controller_manager', '--controller-manager-timeout', '30'],
             output='screen'),
    ])
