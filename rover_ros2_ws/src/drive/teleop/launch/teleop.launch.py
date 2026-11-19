"""Xbox controller teleop: joy_node reads the gamepad, arcade turns it into drive commands.

Run alongside the controllers:
    ros2 launch drive_control control.launch.py
    ros2 launch teleop teleop.launch.py
"""
from launch import LaunchDescription
from launch_ros.actions import Node


def generate_launch_description():
    return LaunchDescription([
        Node(package='joy', executable='joy_node', output='screen'),
        Node(package='teleop', executable='arcade', output='screen'),
    ])
