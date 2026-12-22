"""Drive teleop: teleop's arcade node turns /joy into stamped drive velocity commands.

On the rover, rover_telemetry publishes /joy from the base station's Xbox
controller (see docs/content/rover/rover-telemetry.mdx). local_gamepad:=true
also starts joy's game_controller_node for a controller plugged into the rover;
don't use it while rover_telemetry is running, or /joy has two publishers.

    ros2 launch rover_bringup arcade.launch.py
    ros2 launch rover_bringup arcade.launch.py local_gamepad:=true   # bench, no base station
"""

from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.conditions import IfCondition
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node
from launch_ros.parameter_descriptions import ParameterValue


def generate_launch_description():
    device_id = ParameterValue(LaunchConfiguration('device_id'), value_type=int)
    use_sim_time = ParameterValue(LaunchConfiguration('use_sim_time'), value_type=bool)

    return LaunchDescription([
        DeclareLaunchArgument(
            'local_gamepad', default_value='false', choices=['true', 'false'],
            description='Also read a controller plugged into this computer and publish it on /joy.'),
        DeclareLaunchArgument(
            'device_id', default_value='0',
            description='SDL device ID of the local controller, from '
                        'ros2 run joy joy_enumerate_devices. Only with local_gamepad:=true.'),
        DeclareLaunchArgument(
            'use_sim_time', default_value='false', choices=['true', 'false'],
            description='Use the simulator clock for both nodes.'),
        Node(
            package='joy',
            executable='game_controller_node',
            name='game_controller',
            parameters=[{
                'device_id': device_id,
                'deadzone': 0.1,
                # Keep commands flowing while a stick is held steady.
                'autorepeat_rate': 20.0,
                'use_sim_time': use_sim_time,
            }],
            remappings=[('joy', '/joy')],
            output='screen',
            condition=IfCondition(LaunchConfiguration('local_gamepad')),
        ),
        Node(
            package='teleop',
            executable='arcade',
            name='arcade',
            parameters=[{'use_sim_time': use_sim_time}],
            output='screen',
        ),
    ])
