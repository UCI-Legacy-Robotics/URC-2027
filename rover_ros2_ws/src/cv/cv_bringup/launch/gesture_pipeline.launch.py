# whole gesture pipeline: webcam -> pose -> classifier -> filter
# plus the demo viewer (gesture_viz_node + rqt_image_view), turn off with viz:=false
#
#   ros2 launch cv_bringup gesture_pipeline.launch.py
#   ros2 launch cv_bringup gesture_pipeline.launch.py viz:=false camera_index:=2

from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument
from launch.conditions import IfCondition
from launch.substitutions import LaunchConfiguration, PathJoinSubstitution
from launch_ros.actions import Node
from launch_ros.substitutions import FindPackageShare


def generate_launch_description():
    viz = LaunchConfiguration('viz')
    camera_index = LaunchConfiguration('camera_index')

    pose_model = PathJoinSubstitution([FindPackageShare('cv_pose'), 'models', 'yolo26n-pose.onnx'])

    return LaunchDescription([
        DeclareLaunchArgument('viz', default_value='true', description='show the camera window'),
        DeclareLaunchArgument('camera_index', default_value='0'),

        Node(package='cv_camera', executable='webcam_node', output='screen',
             parameters=[{'camera_index': camera_index}]),

        Node(package='cv_pose', executable='pose_node', output='screen',
             parameters=[{'model_path': pose_model}]),

        Node(package='cv_classifier', executable='classifier_node', output='screen'),

        # filter settings, tune here
        Node(package='cv_filter', executable='filter_node', output='screen',
             parameters=[{
                 'smooth_sec': 0.3,
                 'threshold': 0.8,
                 'hold_sec': 0.5,
                 'cooldown_sec': 2.0,
                 'release_threshold': 0.4,
             }]),

        # demo only
        Node(package='cv_viz', executable='gesture_viz_node', output='screen',
             condition=IfCondition(viz)),
        Node(package='rqt_image_view', executable='rqt_image_view', arguments=['/cv/gesture/annotated'],
             condition=IfCondition(viz)),
    ])
