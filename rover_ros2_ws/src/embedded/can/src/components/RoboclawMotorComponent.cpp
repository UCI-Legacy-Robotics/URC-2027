#include "embedded/devices/RoboclawMotorDevice.hpp"

#include <rclcpp/rclcpp.hpp>
#include <rclcpp_components/register_node_macro.hpp>
#include <rover_interfaces/msg/roboclaw_motor_control.hpp>
#include <rover_interfaces/msg/roboclaw_motor_status.hpp>

#include <chrono>
#include <memory>
#include <stdexcept>
#include <string>

namespace embedded_can {

using namespace std::chrono_literals;

class RoboclawMotorComponent : public rclcpp::Node {
public:
  explicit RoboclawMotorComponent(const rclcpp::NodeOptions& options)
      : Node("roboclaw_motor", options) {
    const std::string name =
        declare_parameter<std::string>("name", "roboclaw_motor");
    const int64_t can_id = declare_parameter<int64_t>("can_id", 8);
    const int64_t rx_timeout_ms =
        declare_parameter<int64_t>("rx_timeout", 200);
    const int64_t control_timeout_ms =
        declare_parameter<int64_t>("control_timeout", 100);
    const double motor_to_output_ratio =
        declare_parameter<double>("motor_to_output_ratio", 188.61);
    const int64_t encoder_ticks_per_rev =
        declare_parameter<int64_t>("encoder_ticks_per_rev", 28);
    const std::string manager_name =
        declare_parameter<std::string>("manager_name", "can0");

    if (can_id < 0 || can_id > 255) {
      throw std::invalid_argument("can_id must be between 0 and 255");
    }
    if (rx_timeout_ms < 0 || control_timeout_ms < 0) {
      throw std::invalid_argument("CAN timeout parameters must be non-negative");
    }
    if (motor_to_output_ratio <= 0.0) {
      throw std::invalid_argument("motor_to_output_ratio must be positive");
    }
    if (encoder_ticks_per_rev <= 0) {
      throw std::invalid_argument("encoder_ticks_per_rev must be positive");
    }
    if (encoder_ticks_per_rev > 255) {
      throw std::invalid_argument("encoder_ticks_per_rev must fit in uint8");
    }

    motor_ = RoboclawMotorDevice::register_device(
        name,
        static_cast<uint8_t>(can_id),
        std::chrono::milliseconds(rx_timeout_ms),
        std::chrono::milliseconds(control_timeout_ms),
        static_cast<float>(motor_to_output_ratio),
        static_cast<uint8_t>(encoder_ticks_per_rev),
        manager_name);

    status_pub_ =
        create_publisher<rover_interfaces::msg::RoboclawMotorStatus>(
            "status", rclcpp::QoS(10));
    control_sub_ =
        create_subscription<rover_interfaces::msg::RoboclawMotorControl>(
            "control", rclcpp::QoS(10),
            [this](const rover_interfaces::msg::RoboclawMotorControl::SharedPtr
                       message) {
              apply_control(*message);
            });
    status_timer_ = create_wall_timer(
        100ms, [this]() { publish_status(); });

    RCLCPP_INFO(
        get_logger(), "Registered Roboclaw motor '%s' at CAN ID %lld",
        name.c_str(), static_cast<long long>(can_id));
  }

private:
  void apply_control(
      const rover_interfaces::msg::RoboclawMotorControl& message) {
    switch (message.control_mode) {
      case rover_interfaces::msg::RoboclawMotorControl::POSITION:
        motor_->set_pos(message.desired_position);
        break;
      case rover_interfaces::msg::RoboclawMotorControl::VELOCITY:
        motor_->set_vel(message.desired_velocity);
        break;
      case rover_interfaces::msg::RoboclawMotorControl::DUTY_CYCLE:
        motor_->set_duty(message.desired_duty_cycle);
        break;
      case rover_interfaces::msg::RoboclawMotorControl::NO_CONTROL:
        motor_->disable_control();
        break;
      case rover_interfaces::msg::RoboclawMotorControl::CURRENT_LOOP:
        RCLCPP_WARN_THROTTLE(
            get_logger(), *get_clock(), 1000,
            "CURRENT_LOOP mode is not implemented by the Roboclaw CAN device");
        break;
      default:
        RCLCPP_WARN_THROTTLE(
            get_logger(), *get_clock(), 1000,
            "Unknown Roboclaw control mode: %u",
            static_cast<unsigned>(message.control_mode));
        break;
    }
  }

  void publish_status() {
    rover_interfaces::msg::RoboclawMotorStatus status;
    status.header.stamp = now();
    status.header.frame_id = motor_->name();
    status.control_mode =
        control_mode_name(motor_->get_motor_control_mode());
    status.motor_state =
        motor_state_name(motor_->get_motor_state());
    status.position = motor_->get_pos();
    status.velocity = motor_->get_vel();
    status.current = motor_->get_current();
    status.temperature = motor_->get_temp();
    status.can_state = can_state_name(motor_->state());

    for (const auto& error : motor_->get_errors()) {
      rover_interfaces::msg::RoboclawMotorError record;
      record.is_error = error.isError;
      record.name = error_name(error.errorFlag);
      status.errors.push_back(std::move(record));
    }

    status_pub_->publish(status);
  }

  static std::string control_mode_name(
      RoboclawMotorDevice::ControlMode mode) {
    switch (mode) {
      case RoboclawMotorDevice::ControlMode::NO_CONTROL:
        return "NO_CONTROL";
      case RoboclawMotorDevice::ControlMode::DUTY_CYCLE:
        return "DUTY_CYCLE";
      case RoboclawMotorDevice::ControlMode::CURRENT_LOOP:
        return "CURRENT_LOOP";
      case RoboclawMotorDevice::ControlMode::VELOCITY:
        return "VELOCITY";
      case RoboclawMotorDevice::ControlMode::POSITION:
        return "POSITION";
      default:
        return "UNKNOWN";
    }
  }

  static std::string motor_state_name(
      RoboclawMotorDevice::MotorState state) {
    switch (state) {
      case RoboclawMotorDevice::MotorState::DISABLED:
        return "DISABLED";
      case RoboclawMotorDevice::MotorState::ENABLED:
        return "ENABLED";
      case RoboclawMotorDevice::MotorState::ESTOP:
        return "ESTOP";
      case RoboclawMotorDevice::MotorState::FAULT:
        return "FAULT";
      default:
        return "UNKNOWN";
    }
  }

  static std::string can_state_name(DeviceState state) {
    switch (state) {
      case DeviceState::NORMAL:
        return "NORMAL";
      case DeviceState::SOFT_BLOCK:
        return "SOFT_BLOCK";
      case DeviceState::ERROR_HARD_BLOCK:
        return "HARD_BLOCK";
      default:
        return "UNKNOWN";
    }
  }

  static std::string error_name(RoboclawMotorDevice::ErrorFlag flag) {
    switch (flag) {
      case RoboclawMotorDevice::ErrorFlag::ESTOP_ERROR:
        return "ESTOP_ERROR";
      case RoboclawMotorDevice::ErrorFlag::OVER_TEMP_ERROR:
        return "OVER_TEMP_ERROR";
      case RoboclawMotorDevice::ErrorFlag::LOGIC_BATT_HIGH_ERROR:
        return "LOGIC_BATT_HIGH_ERROR";
      case RoboclawMotorDevice::ErrorFlag::LOGIC_BATT_LOW_ERROR:
        return "LOGIC_BATT_LOW_ERROR";
      case RoboclawMotorDevice::ErrorFlag::MOTOR_ERROR:
        return "MOTOR_ERROR";
      case RoboclawMotorDevice::ErrorFlag::MOTOR_SPEED_ERROR:
        return "MOTOR_SPEED_ERROR";
      case RoboclawMotorDevice::ErrorFlag::MOTOR_POSITION_ERROR:
        return "MOTOR_POSITION_ERROR";
      case RoboclawMotorDevice::ErrorFlag::MOTOR_CURRENT_ERROR:
        return "MOTOR_CURRENT_ERROR";
      case RoboclawMotorDevice::ErrorFlag::OVER_CURRENT_WARN:
        return "OVER_CURRENT_WARN";
      case RoboclawMotorDevice::ErrorFlag::MAIN_BATT_HIGH_WARN:
        return "MAIN_BATT_HIGH_WARN";
      case RoboclawMotorDevice::ErrorFlag::MAIN_BATT_LOW_WARN:
        return "MAIN_BATT_LOW_WARN";
      case RoboclawMotorDevice::ErrorFlag::TEMP_WARN:
        return "TEMP_WARN";
      case RoboclawMotorDevice::ErrorFlag::IDLE_WARN:
        return "IDLE_WARN";
      case RoboclawMotorDevice::ErrorFlag::RESET_WARN:
        return "RESET_WARN";
      case RoboclawMotorDevice::ErrorFlag::OVER_REGEN_WARN:
        return "OVER_REGEN_WARN";
      default:
        return "NONE";
    }
  }

  std::shared_ptr<RoboclawMotorDevice> motor_;
  rclcpp::Publisher<rover_interfaces::msg::RoboclawMotorStatus>::SharedPtr
      status_pub_;
  rclcpp::Subscription<rover_interfaces::msg::RoboclawMotorControl>::SharedPtr
      control_sub_;
  rclcpp::TimerBase::SharedPtr status_timer_;
};

}  // namespace embedded_can

RCLCPP_COMPONENTS_REGISTER_NODE(embedded_can::RoboclawMotorComponent)
