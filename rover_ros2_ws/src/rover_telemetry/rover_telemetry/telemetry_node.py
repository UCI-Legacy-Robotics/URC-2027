"""Forward rover ROS topics to the base station as MAVLink."""

from pymavlink import mavutil
import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from rover_interfaces.msg import JetsonStats, PiStats

from rover_telemetry import rover_dialect
from rover_telemetry.jetson_stats import jetson_stats_fields
from rover_telemetry.pi_stats import pi_stats_fields

PI_STATS_TOPICS = {
    'telem_pi/stats': rover_dialect.ROVER_PI_TELEM,
    'can_pi/stats': rover_dialect.ROVER_PI_CAN,
}


class RoverTelemetry(Node):

    def __init__(self):
        super().__init__('rover_telemetry')
        connection = self.declare_parameter('connection', 'udpout:localhost:14550').value
        system_id = self.declare_parameter('system_id', 1).value
        component_id = self.declare_parameter(
            'component_id', rover_dialect.MAV_COMP_ID_ONBOARD_COMPUTER).value

        self.link = mavutil.mavlink_connection(
            connection, source_system=system_id, source_component=component_id)
        # mavutil only knows the dialects bundled with pymavlink, so swap in ours.
        self.link.mav = rover_dialect.MAVLink(
            self.link, srcSystem=system_id, srcComponent=component_id)
        self.get_logger().info(f'Sending MAVLink to {connection}')

        self.create_subscription(
            JetsonStats, 'jetson/stats', self.on_jetson_stats, qos_profile_sensor_data)
        for topic, pi_id in PI_STATS_TOPICS.items():
            self.create_subscription(
                PiStats, topic, lambda msg, pi_id=pi_id: self.on_pi_stats(msg, pi_id),
                qos_profile_sensor_data)

    def on_jetson_stats(self, msg: JetsonStats):
        try:
            self.link.mav.jetson_stats_send(**jetson_stats_fields(msg))
        except OSError as e:
            self.get_logger().warn(f'Sending JETSON_STATS failed: {e}', throttle_duration_sec=5.0)

    def on_pi_stats(self, msg: PiStats, pi_id: int):
        try:
            self.link.mav.pi_stats_send(**pi_stats_fields(msg, pi_id))
        except OSError as e:
            self.get_logger().warn(f'Sending PI_STATS failed: {e}', throttle_duration_sec=5.0)

    def destroy_node(self):
        self.link.close()
        super().destroy_node()


def main():
    rclpy.init()
    node = RoverTelemetry()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
