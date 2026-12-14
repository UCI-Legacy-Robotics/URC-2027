"""Publish jtop's Jetson stats as rover_interfaces/JetsonStats on jetson/stats."""

import threading

from jtop import jtop, JtopException
import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from rover_interfaces.msg import JetsonStats

from jetson_stats.stats import fill

RECONNECT_S = 5.0


class JetsonStatsNode(Node):

    def __init__(self):
        super().__init__('jetson_stats')
        self.interval = self.declare_parameter('interval', 1.0).value
        self.publisher = self.create_publisher(JetsonStats, 'jetson/stats', qos_profile_sensor_data)
        self.stop = threading.Event()
        self.thread = threading.Thread(target=self.run, daemon=True)
        self.thread.start()

    def run(self):
        # jetson.ok() blocks until jtop has a new sample, so this thread paces publishing.
        while not self.stop.is_set():
            try:
                with jtop(interval=self.interval) as jetson:
                    self.get_logger().info('Connected to jtop')
                    while not self.stop.is_set() and jetson.ok():
                        msg = fill(JetsonStats(), jetson)
                        msg.header.stamp = self.get_clock().now().to_msg()
                        self.publisher.publish(msg)
            except JtopException as e:
                self.get_logger().error(
                    f'jtop unavailable ({e}); is jtop.service running? '
                    f'Retrying in {RECONNECT_S:.0f} s')
            except Exception as e:
                self.get_logger().error(f'Reading jtop failed: {e!r}; retrying in {RECONNECT_S:.0f} s')
            self.stop.wait(RECONNECT_S)


def main():
    rclpy.init()
    node = JetsonStatsNode()
    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.stop.set()
        node.destroy_node()
        rclpy.try_shutdown()
