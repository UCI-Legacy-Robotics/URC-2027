# whole gesture pipeline: camera -> pose -> classifier -> filter
# plus the demo viewer (gesture_viz_node + rqt_image_view), turn off with viz:=false
#
#   ros2 launch cv_bringup gesture_pipeline.launch.py                                  # laptop webcam
#   ros2 launch cv_bringup gesture_pipeline.launch.py camera:=zed_usb camera_index:=2  # ZED as a USB webcam, left eye
#   ros2 launch cv_bringup gesture_pipeline.launch.py camera:=zed_usb camera_index:=2 zed_mode:=vga fps:=15  # lighter on USB
#   ros2 launch cv_bringup gesture_pipeline.launch.py camera:=zed_ros                  # ZED wrapper already running
#   ros2 launch cv_bringup gesture_pipeline.launch.py viz:=false

from launch import LaunchDescription
from launch.actions import DeclareLaunchArgument, OpaqueFunction
from launch_ros.actions import Node
from launch_ros.substitutions import FindPackageShare

CAMERAS = ('webcam', 'zed_usb', 'zed_ros')

# ZED over USB only has fixed side-by-side modes (full frame = both eyes)
#   vga: 15/30/60/100 fps, hd720: 15/30/60, hd1080: 15/30
ZED_MODES = {
    'vga':    {'width': 1344, 'height': 376},
    'hd720':  {'width': 2560, 'height': 720},
    'hd1080': {'width': 3840, 'height': 1080},
}


def pipeline(context):
    arg = lambda name: context.launch_configurations[name]
    camera = arg('camera')
    if camera not in CAMERAS:
        raise RuntimeError(f'camera must be one of {CAMERAS}, got "{camera}"')

    nodes = []

    # camera source, pose_node always reads /camera/image_raw
    if camera == 'webcam':
        nodes.append(Node(package='cv_camera', executable='webcam_node', output='screen',
                          parameters=[{'camera_index': int(arg('camera_index'))}]))
    elif camera == 'zed_usb':
        zed_mode = arg('zed_mode')
        if zed_mode not in ZED_MODES:
            raise RuntimeError(f'zed_mode must be one of {tuple(ZED_MODES)}, got "{zed_mode}"')
        nodes.append(Node(package='cv_camera', executable='webcam_node', output='screen',
                          parameters=[{'camera_index': int(arg('camera_index')),
                                       'stereo': arg('stereo'), 'fps': int(arg('fps')),
                                       **ZED_MODES[zed_mode]}]))
    # zed_ros: no camera node here, the ZED wrapper publishes the image

    image_remap = [('/camera/image_raw', arg('zed_topic'))] if camera == 'zed_ros' else []
    pose_model = FindPackageShare('cv_pose').perform(context) + '/models/yolo26n-pose.onnx'

    nodes += [
        Node(package='cv_pose', executable='pose_node', output='screen',
             parameters=[{'model_path': pose_model}], remappings=image_remap),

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
    ]

    # demo only
    if arg('viz').lower() == 'true':
        nodes += [
            Node(package='cv_viz', executable='gesture_viz_node', output='screen'),
            Node(package='rqt_image_view', executable='rqt_image_view', arguments=['/cv/gesture/annotated']),
        ]
    return nodes


def generate_launch_description():
    return LaunchDescription([
        DeclareLaunchArgument('camera', default_value='webcam', description='webcam | zed_usb | zed_ros'),
        DeclareLaunchArgument('camera_index', default_value='0', description='/dev/videoN for webcam and zed_usb'),
        DeclareLaunchArgument('stereo', default_value='left', description='zed_usb only: left | right | both'),
        DeclareLaunchArgument('zed_mode', default_value='hd720', description='zed_usb only: vga | hd720 | hd1080'),
        DeclareLaunchArgument('fps', default_value='30', description='zed_usb only: camera fps, must match a ZED mode'),
        DeclareLaunchArgument('zed_topic', default_value='/zed/zed_node/rgb/image_rect_color',
                              description='zed_ros only: image topic from the ZED wrapper, check your wrapper version'),
        DeclareLaunchArgument('viz', default_value='true', description='show the camera window'),
        OpaqueFunction(function=pipeline),
    ])
