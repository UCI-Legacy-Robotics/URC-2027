import os

from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, IncludeLaunchDescription
from launch.conditions import IfCondition, UnlessCondition
from launch.launch_description_sources import PythonLaunchDescriptionSource
from launch.substitutions import LaunchConfiguration
from launch_ros.actions import Node


def generate_launch_description():
    pkg = get_package_share_directory('nav2_drive')
    nav2_bringup = get_package_share_directory('nav2_bringup')
    ekf_yaml = os.path.join(pkg, 'config', 'ekf.yaml')
    use_gps = LaunchConfiguration('use_gps')
    # True in Gazebo: every node must read time from /clock, not the wall clock.
    use_sim_time = LaunchConfiguration('use_sim_time')

    # Without GPS, nothing provides map -> odom, so pin them together.
    static_map_odom = Node(
        package='tf2_ros',
        executable='static_transform_publisher',
        arguments=['--frame-id', 'map', '--child-frame-id', 'odom'],
        parameters=[{'use_sim_time': use_sim_time}],
        condition=UnlessCondition(use_gps),
    )

    # Node names must match the top-level blocks in ekf.yaml.
    ekf_local = Node(
        package='robot_localization',
        executable='ekf_node',
        name='ekf_local',
        parameters=[ekf_yaml, {'use_sim_time': use_sim_time}],
        remappings=[('odometry/filtered', 'odometry/local')],
    )

    ekf_global = Node(
        package='robot_localization',
        executable='ekf_node',
        name='ekf_global',
        parameters=[ekf_yaml, {'use_sim_time': use_sim_time}],
        remappings=[('odometry/filtered', 'odometry/global')],
        condition=IfCondition(use_gps),
    )

    navsat_transform = Node(
        package='robot_localization',
        executable='navsat_transform_node',
        name='navsat_transform',
        parameters=[ekf_yaml, {'use_sim_time': use_sim_time}],
        # TODO(hardware): match /imu/data and /gps/fix to the driver topics.
        remappings=[('imu', '/imu/data'),
                    ('gps/fix', '/gps/fix'),
                    ('odometry/filtered', '/odometry/global')],
        condition=IfCondition(use_gps),
    )

    nav2 = IncludeLaunchDescription(
        PythonLaunchDescriptionSource(
            os.path.join(nav2_bringup, 'launch', 'navigation_launch.py')),
        launch_arguments={
            'params_file': os.path.join(pkg, 'config', 'nav2_params.yaml'),
            'use_sim_time': use_sim_time,
            'autostart': 'true',
        }.items(),
    )

    return LaunchDescription([
        DeclareLaunchArgument(
            'use_gps', default_value='false',
            description='Start ekf_global + navsat_transform (map -> odom). Needs GPS and IMU.'),
        DeclareLaunchArgument(
            'use_sim_time', default_value='false',
            description='Use the Gazebo /clock. rover_nav.launch.py sets it for hardware:=sim.'),
        ekf_local,
        static_map_odom,
        ekf_global,
        navsat_transform,
        nav2,
    ])
