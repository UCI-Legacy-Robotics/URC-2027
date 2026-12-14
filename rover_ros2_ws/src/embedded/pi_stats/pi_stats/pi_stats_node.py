"""Publish a Raspberry Pi 4's stats as rover_interfaces/PiStats on stats, in the Pi's namespace."""

import rclpy
from rclpy.executors import ExternalShutdownException
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from rover_interfaces.msg import PiStats

from pi_stats.stats import PiStatsReader


class PiStatsNode(Node):

    def __init__(self):
        super().__init__('pi_stats')
        interval = self.declare_parameter('interval', 1.0).value
        self.host = self.declare_parameter('host', '').value
        if not self.host:
            raise ValueError('Set the host parameter, e.g. -p host:=telem_pi')
        self.reader = PiStatsReader()
        self.publisher = self.create_publisher(PiStats, 'stats', qos_profile_sensor_data)
        self.create_timer(interval, self.publish)

    def publish(self):
        msg = PiStats()
        failed = self.reader.fill(msg)
        if failed:
            self.get_logger().warn(
                f'Could not read: {", ".join(failed)}', throttle_duration_sec=60.0)
        msg.header.stamp = self.get_clock().now().to_msg()
        msg.host = self.host
        self.publisher.publish(msg)


def main():
    rclpy.init()
    node = PiStatsNode()
    try:
        rclpy.spin(node)
    except (KeyboardInterrupt, ExternalShutdownException):
        pass
    finally:
        node.destroy_node()
        rclpy.try_shutdown()
