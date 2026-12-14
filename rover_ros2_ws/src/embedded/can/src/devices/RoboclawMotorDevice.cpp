#include "embedded/devices/RoboclawMotorDevice.hpp"

#include <cstring>
#include <utility>

RoboclawMotorDevice::RoboclawMotorDevice(
    const std::string& name,
    uint8_t node_id,
    std::chrono::milliseconds rx_timeout,
    std::chrono::milliseconds control_timeout,
    float motorToOutputRatio,
    uint8_t encoderTicksPerRev,
    std::string manager_name)
    : CanDeviceFactory<RoboclawMotorDevice>(
          name,
          CanFilter::can_simple(node_id),
          rx_timeout,
          control_timeout,
          std::move(manager_name),
          node_id),
      node_id_(node_id),
      motorToOutputRatio_(motorToOutputRatio),
      encoderTicksPerRev_(encoderTicksPerRev),
      setpoint_periodic_(create_periodic(
          std::chrono::microseconds(20000),
          [this]() { return build_normal_setpoint_frame(); },
          [this]() { return build_safe_setpoint_frame(); })),
      set_controller_mode_cmd_(create_immediate([this]() { return build_control_mode_frame(); })) {}

void RoboclawMotorDevice::set_pos(float pos_rev) noexcept {
  target_pos_.store(pos_rev, std::memory_order_release);
  if (target_control_mode_.load(std::memory_order_acquire) != ControlMode::POSITION 
    || get_motor_control_mode() != ControlMode::POSITION) {
    target_control_mode_.store(ControlMode::POSITION, std::memory_order_release);
    set_controller_mode_cmd_.send();
  }
  mark_control_updated();
}

void RoboclawMotorDevice::set_vel(float vel_rev_s) noexcept {
  target_vel_.store(vel_rev_s, std::memory_order_release);
  if (target_control_mode_.load(std::memory_order_acquire) != ControlMode::VELOCITY 
    || get_motor_control_mode() != ControlMode::VELOCITY) {
    target_control_mode_.store(ControlMode::VELOCITY, std::memory_order_release);
    set_controller_mode_cmd_.send();
  }
  mark_control_updated();
}

void RoboclawMotorDevice::set_duty(int32_t duty_pwm) noexcept {
  // -32768 to 32767 range corresponding to -100% to 100% duty cycle
  target_duty_.store(duty_pwm, std::memory_order_release);
  if (target_control_mode_.load(std::memory_order_acquire) != ControlMode::DUTY_CYCLE 
    || get_motor_control_mode() != ControlMode::DUTY_CYCLE) {
    target_control_mode_.store(ControlMode::DUTY_CYCLE, std::memory_order_release);
    set_controller_mode_cmd_.send();
  }
  mark_control_updated();
}

void RoboclawMotorDevice::disable_control() noexcept {
  if (target_control_mode_.load(std::memory_order_acquire) != ControlMode::NO_CONTROL 
    || get_motor_control_mode() != ControlMode::NO_CONTROL) {
    target_control_mode_.store(ControlMode::NO_CONTROL, std::memory_order_release);
    set_controller_mode_cmd_.send();
  }
  mark_control_updated();
}

std::vector<RoboclawMotorDevice::ErrorStatus> RoboclawMotorDevice::get_errors() noexcept {
  uint16_t error_flags = error_flags_.fetch_and(0x00FF, std::memory_order_acq_rel); // Clear the upper byte of error flags after reading
  std::vector<RoboclawMotorDevice::ErrorStatus> errors;
  for (uint16_t i = 0; i < 8; ++i) {
    if (error_flags & (1 << i)) {
      errors.push_back({true, static_cast<RoboclawMotorDevice::ErrorFlag>(i+1)});
    }
  }
  for (uint16_t i = 8; i < 15; ++i) {
    if (error_flags & (1 << i)) {
      errors.push_back({false, static_cast<RoboclawMotorDevice::ErrorFlag>(i+1)});
    }
  }
  return errors;
}

void RoboclawMotorDevice::on_rx(const CanFrame& frame) {
  switch (frame.can_simple_cmd_id()) {
    case kCmdHeartbeat: {
      MotorState state = static_cast<MotorState>(frame.data[0]);
      motor_state_.store(state, std::memory_order_release);

      int16_t temp_0_1C;
      std::memcpy(&temp_0_1C, &frame.data[1], sizeof(int16_t));
      temp_est_.store(static_cast<float>(temp_0_1C) / 10.0f, std::memory_order_release);

      int16_t current_10mA;
      std::memcpy(&current_10mA, &frame.data[3], sizeof(int16_t));
      current_est_.store(static_cast<float>(current_10mA) / 100.0f, std::memory_order_release);

      uint16_t error_flags;
      std::memcpy(&error_flags, &frame.data[5], sizeof(uint16_t));
      error_flags_.fetch_or(error_flags, std::memory_order_release);

      ControlMode mode = static_cast<ControlMode>(frame.data[7]);
      motor_control_mode_.store(mode, std::memory_order_release);
      break;
    }
    case kCmdGetEncoderEstimates: {
      int32_t enc_tick_pos;
      int32_t enc_tick_vel;
      std::memcpy(&enc_tick_pos, &frame.data[0], sizeof(int32_t));
      std::memcpy(&enc_tick_vel, &frame.data[4], sizeof(int32_t));
      pos_est_.store(static_cast<float>(enc_tick_pos) / (motorToOutputRatio_ * encoderTicksPerRev_), std::memory_order_release);
      vel_est_.store(static_cast<float>(enc_tick_vel) / (motorToOutputRatio_ * encoderTicksPerRev_), std::memory_order_release);
      break;
    }
    default:
      break;
  }
}

std::optional<CanFrame> RoboclawMotorDevice::build_normal_setpoint_frame() const noexcept {
  switch (target_control_mode_.load(std::memory_order_acquire)) {
    case ControlMode::POSITION: {
      CanFrame f = CanFrame::make_can_simple(node_id_, kCmdSetInputPos, 8);
      int32_t enc_tick_pos = target_pos_.load(std::memory_order_acquire) * motorToOutputRatio_ * encoderTicksPerRev_;
      std::memcpy(&f.data[0], &enc_tick_pos, sizeof(int32_t));
      return f;
    }

    case ControlMode::VELOCITY: {
      CanFrame f = CanFrame::make_can_simple(node_id_, kCmdSetInputVelandDuty, 8);
      int32_t enc_tick_vel = target_vel_.load(std::memory_order_acquire) * motorToOutputRatio_ * encoderTicksPerRev_;
      std::memcpy(&f.data[0], &enc_tick_vel, sizeof(int32_t));
      return f;
    }

    case ControlMode::DUTY_CYCLE: {
      CanFrame f = CanFrame::make_can_simple(node_id_, kCmdSetInputVelandDuty, 8);
      int32_t duty = target_duty_.load(std::memory_order_acquire);
      std::memcpy(&f.data[0], &duty, sizeof(int32_t));
      return f;
    }
    case ControlMode::NO_CONTROL: {}
    case ControlMode::CURRENT_LOOP: {}
    default: {}
  }
  return std::nullopt;
}

std::optional<CanFrame> RoboclawMotorDevice::build_safe_setpoint_frame() const noexcept {
  // Degraded SOFT_BLOCK behavior when control commands go stale: command 0 velocity & 0 torque FF
  return CanFrame::make_can_simple(node_id_, kCmdSetInputVelandDuty, 8);
}

std::optional<CanFrame> RoboclawMotorDevice::build_control_mode_frame() const noexcept {
  CanFrame frame = CanFrame::make_can_simple(node_id_, kCmdSetControllerMode, 8);
  const uint8_t control_mode_bytes[8] = {5, 0, 0, 0, static_cast<uint8_t>(target_control_mode_.load(std::memory_order_acquire)), 0, 0, 0};
  std::memcpy(frame.data.data(), control_mode_bytes, sizeof(control_mode_bytes));
  return frame;
}