from launch import LaunchDescription
from launch.actions import TimerAction
from launch.substitutions import Command, PathJoinSubstitution
from launch_ros.actions import ComposableNodeContainer, LoadComposableNodes, Node
from launch_ros.descriptions import ComposableNode
from launch_ros.substitutions import FindPackageShare

from pathlib import Path
from ament_index_python.packages import get_package_share_directory
import xacro

DRIVE_CONTROL_RT_PRIORITY = 80

# Must match the per-motor node keys in drive_can_devices.yaml
DRIVE_MOTOR_NODES = [
    "drive_front_left",
    "drive_front_right",
    "drive_middle_left",
    "drive_middle_right",
    "drive_back_left",
    "drive_back_right",
]


def generate_launch_description():
    drive_can_yaml = PathJoinSubstitution(
        [FindPackageShare("rover_bringup"), "config", "drive_can_devices.yaml"]
    )
    drive_controllers_yaml = PathJoinSubstitution(
        [FindPackageShare("ros2_control_drive"), "config", "rover_controllers.yaml"]
    )
    drive_share = Path(get_package_share_directory("ros2_control_drive"))
    drive_urdf = xacro.process_file(
        str(drive_share / "description/drive_description.urdf"),
        mappings={"hardware_plugin": "yellowjacket_hardware/YellowjacketSystem"},
    ).toxml()

    # 1. Create the shared isolated hardware container (CanManager handles mlockall in start())
    hardware_container = ComposableNodeContainer(
        name="robot_hardware_container",
        namespace="",
        package="rclcpp_components",
        executable="component_container_isolated",
        composable_node_descriptions=[],
        output="screen",
    )

    # 2. Load all 6 embedded Drive CAN motor components first
    load_drive_can_devices = LoadComposableNodes(
        target_container="/robot_hardware_container",
        composable_node_descriptions=[
            ComposableNode(
                package="embedded_can",
                plugin="RoboclawMotorComponent",
                namespace="drive",
                name=node_name,
                parameters=[drive_can_yaml],
                extra_arguments=[{"use_intra_process_comms": True}],
            )
            for node_name in DRIVE_MOTOR_NODES
        ],
    )

    # 3. Start Drive robot_state_publisher, ControllerManager (RT 80), and spawner after 2s
    start_drive_control = TimerAction(
        period=2.0,
        actions=[
            Node(
                package="robot_state_publisher",
                executable="robot_state_publisher",
                namespace="drive",
                parameters=[{"robot_description": drive_urdf}],
                output="screen",
            ),
            LoadComposableNodes(
                target_container="/robot_hardware_container",
                composable_node_descriptions=[
                    ComposableNode(
                        package="embedded_can",
                        plugin="embedded_can::ControllerManagerComponent",
                        namespace="drive",
                        name="controller_manager",
                        parameters=[
                            drive_controllers_yaml,
                            {"thread_priority": DRIVE_CONTROL_RT_PRIORITY},
                        ],
                        remappings=[("~/robot_description", "/drive/robot_description")],
                        extra_arguments=[{"use_intra_process_comms": True}],
                    ),
                ],
            ),
            Node(
                package="controller_manager",
                executable="spawner",
                arguments=[
                    "joint_broad",
                    "diff_cont",
                    "--controller-manager",
                    "/drive/controller_manager",
                    "--controller-manager-timeout",
                    "30",
                ],
                output="screen",
            ),
        ],
    )

    return LaunchDescription([
        hardware_container,
        load_drive_can_devices,
        start_drive_control,
    ])