#pragma once

#include "embedded/devices/RoboclawMotorDevice.hpp"

#include <rclcpp/rclcpp.hpp>
#include <rover_interfaces/msg/roboclaw_motor_control.hpp>
#include <rover_interfaces/msg/roboclaw_motor_status.hpp>

#include <memory>
#include <string>

class RoboclawMotorComponent : public rclcpp::Node {
public:
  explicit RoboclawMotorComponent(const rclcpp::NodeOptions& options);

private:
  void apply_control(
      const rover_interfaces::msg::RoboclawMotorControl& message);
  void publish_status();

  static std::string control_mode_name(
      RoboclawMotorDevice::ControlMode mode);
  static std::string motor_state_name(
      RoboclawMotorDevice::MotorState state);
  static std::string can_state_name(DeviceState state);
  static std::string error_name(RoboclawMotorDevice::ErrorFlag flag);

  std::shared_ptr<RoboclawMotorDevice> motor_;
  rclcpp::Publisher<rover_interfaces::msg::RoboclawMotorStatus>::SharedPtr
      status_pub_;
  rclcpp::Subscription<rover_interfaces::msg::RoboclawMotorControl>::SharedPtr
      control_sub_;
  rclcpp::TimerBase::SharedPtr status_timer_;
};
