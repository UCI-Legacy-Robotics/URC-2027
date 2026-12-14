import os
from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration


def generate_launch_description():
    control = get_package_share_directory('ros2_control_drive')
    nav = get_package_share_directory('nav2_drive')
    hardware = LaunchConfiguration('hardware')
    return LaunchDescription([
        DeclareLaunchArgument('hardware', default_value='mock', choices=['mock', 'real']),
        DeclareLaunchArgument('use_gps', default_value='false'),
        IncludeLaunchDescription(PythonLaunchDescriptionSource(
            [control, '/launch/', hardware, '_control.launch.py'])),
        IncludeLaunchDescription(
            PythonLaunchDescriptionSource(os.path.join(nav, 'launch', 'nav2.launch.py')),
            launch_arguments={'use_gps': LaunchConfiguration('use_gps')}.items()),
    ])