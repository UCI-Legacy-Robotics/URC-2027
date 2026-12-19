"""Forward rover topics to the base station as MAVLink, and its controller input to ROS."""

import time

from pymavlink import mavutil
import rclpy
from rclpy.node import Node
from rclpy.qos import qos_profile_sensor_data
from rover_interfaces.msg import JetsonStats, PiStats, RoboclawMotorStatus
from sensor_msgs.msg import Joy

from rover_telemetry import rover_dialect
from rover_telemetry.jetson_stats import jetson_stats_fields
from rover_telemetry.manual_control import joy_from_manual_control
from rover_telemetry.pi_stats import pi_stats_fields
from rover_telemetry.wheel_status import WHEEL_JOINTS, wheel_status_fields

PI_STATS_TOPICS = {
    'telem_pi/stats': rover_dialect.ROVER_PI_TELEM,
    'can_pi/stats': rover_dialect.ROVER_PI_CAN,
}

WHEEL_STATUS_PERIOD_S = 0.2
# Motors publish status at 20 Hz; a wheel silent this long is sent as invalid.
WHEEL_STALE_S = 0.5


class RoverTelemetry(Node):

    def __init__(self):
        super().__init__('rover_telemetry')
        connection = self.declare_parameter('connection', 'udpout:localhost:14550').value
        system_id = self.declare_parameter('system_id', 1).value
        component_id = self.declare_parameter(
            'component_id', rover_dialect.MAV_COMP_ID_ONBOARD_COMPUTER).value
        self.system_id = system_id
        self.base_system_id = self.declare_parameter('base_system_id', 255).value

        self.link = mavutil.mavlink_connection(
            connection, source_system=system_id, source_component=component_id)
        # mavutil only knows the dialects bundled with pymavlink, so swap in ours.
        self.link.mav = rover_dialect.MAVLink(
            self.link, srcSystem=system_id, srcComponent=component_id)
        # A serial radio delivers stray bytes and partial packets; without this the first
        # non-MAVLink byte raises.
        self.link.mav.robust_parsing = True
        # Otherwise mavutil swaps in its own dialect on the first packet it receives.
        self.link.first_byte = False
        self.get_logger().info(f'Sending MAVLink to {connection}')

        self.create_subscription(
            JetsonStats, 'jetson/stats', self.on_jetson_stats, qos_profile_sensor_data)
        for topic, pi_id in PI_STATS_TOPICS.items():
            self.create_subscription(
                PiStats, topic, lambda msg, pi_id=pi_id: self.on_pi_stats(msg, pi_id),
                qos_profile_sensor_data)
        # Latest status of each wheel and its monotonic arrival time, in WHEEL_JOINTS order.
        self.wheels = [None] * len(WHEEL_JOINTS)
        for i, joint in enumerate(WHEEL_JOINTS):
            self.create_subscription(
                RoboclawMotorStatus, f'drive/{joint}/status',
                lambda msg, i=i: self.on_wheel_status(msg, i), qos_profile_sensor_data)
        self.create_timer(WHEEL_STATUS_PERIOD_S, self.send_wheel_status)

        # Over UDP the base can only answer once it has heard from the rover.
        self.create_timer(1.0, self.send_heartbeat)
        self.joy_pub = self.create_publisher(Joy, 'joy', 10)
        # MANUAL_CONTROL arrives at 20 Hz; reading at 100 Hz adds at most 10 ms.
        self.create_timer(0.01, self.read_link)

    def send_heartbeat(self):
        try:
            self.link.mav.heartbeat_send(
                rover_dialect.MAV_TYPE_GROUND_ROVER, rover_dialect.MAV_AUTOPILOT_INVALID,
                0, 0, rover_dialect.MAV_STATE_ACTIVE)
        except OSError as e:
            self.get_logger().warn(f'Sending HEARTBEAT failed: {e}', throttle_duration_sec=5.0)

    def read_link(self):
        while True:
            try:
                msg = self.link.recv_match(blocking=False)
            except (OSError, rover_dialect.MAVError) as e:
                self.get_logger().warn(
                    f'Reading the telemetry link failed: {e}', throttle_duration_sec=5.0)
                return
            if msg is None:
                return
            if msg.get_srcSystem() != self.base_system_id:
                continue
            if msg.get_type() == 'MANUAL_CONTROL' and msg.target == self.system_id:
                self.joy_pub.publish(
                    joy_from_manual_control(msg, self.get_clock().now().to_msg()))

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

    def on_wheel_status(self, msg: RoboclawMotorStatus, index: int):
        self.wheels[index] = (time.monotonic(), msg)

    def send_wheel_status(self):
        now = time.monotonic()
        latest = [
            wheel[1] if wheel is not None and now - wheel[0] < WHEEL_STALE_S else None
            for wheel in self.wheels]
        # Nothing while drive is down, so the radio isn't spent on six invalid wheels.
        if not any(latest):
            return
        try:
            self.link.mav.wheel_status_send(**wheel_status_fields(latest))
        except OSError as e:
            self.get_logger().warn(f'Sending WHEEL_STATUS failed: {e}', throttle_duration_sec=5.0)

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
