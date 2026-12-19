from pathlib import Path
from ament_index_python.packages import get_package_share_directory
from launch import LaunchDescription
from launch.actions import RegisterEventHandler
from launch.event_handlers import OnProcessIO
from launch.substitutions import PathJoinSubstitution
from launch_ros.actions import ComposableNodeContainer, Node
from launch_ros.descriptions import ComposableNode
from launch_ros.substitutions import FindPackageShare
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
        mappings={"hardware_plugin": "drive_hardware/DriveSystem"},
    ).toxml()

    # 1. Publish and latch /drive/robot_description immediately
    drive_rsp = Node(
        package="robot_state_publisher",
        executable="robot_state_publisher",
        namespace="drive",
        parameters=[{"robot_description": drive_urdf}],
        output="screen",
    )

    # 2. Load the 6 motors first, then ControllerManagerComponent 7th (sequentially)
    hardware_container = ComposableNodeContainer(
        name="robot_hardware_container",
        namespace="",
        package="rclcpp_components",
        executable="component_container_isolated",
        composable_node_descriptions=[
            *[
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
            # Make sure to list controller manager underneath all hardware nodes
            # to avoid trying to find CAN devices in CAN Manager before registering.
            # The launch script with launch each node in list order
            ComposableNode(
                package="embedded_can",
                plugin="ControllerManagerComponent",
                namespace="drive",
                name="controller_manager",
                parameters=[
                    {
                        "controllers_yaml": drive_controllers_yaml,
                        "thread_priority": DRIVE_CONTROL_RT_PRIORITY,
                    }
                ],
                remappings=[("~/robot_description", "/drive/robot_description")],
                extra_arguments=[{"use_intra_process_comms": True}],
            ),
        ],
        output="screen",
    )

    # 3. Launch spawner as soon as ControllerManager finishes init and starts its RT thread
    drive_spawner = Node(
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
    )

    spawner_started = False

    def on_container_output(event):
        nonlocal spawner_started
        if not spawner_started and "Spawning controller_manager RT thread" in event.text.decode(
            "utf-8", errors="ignore"
        ):
            spawner_started = True
            return [drive_spawner]
        return []

    start_spawner_when_ready = RegisterEventHandler(
        OnProcessIO(
            target_action=hardware_container,
            on_stdout=on_container_output,
            on_stderr=on_container_output,
        )
    )

    return LaunchDescription([
        drive_rsp,
        hardware_container,
        start_spawner_when_ready,
    ])