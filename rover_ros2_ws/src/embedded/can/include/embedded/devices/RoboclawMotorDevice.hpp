#pragma once

#include "embedded/core/CanDevice.hpp"
#include "embedded/core/CanFrame.hpp"
#include "embedded/messages/ImmediateMessage.hpp"
#include "embedded/messages/PeriodicMessage.hpp"
#include "embedded/messages/ServiceMessage.hpp"

#include <atomic>
#include <chrono>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>

class RoboclawMotorDevice : public CanDeviceFactory<RoboclawMotorDevice> {
public:
  enum class ControlMode : uint8_t {
    NO_CONTROL = 0,
    DUTY_CYCLE = 1,
    CURRENT_LOOP = 2,
    VELOCITY = 3,
    POSITION = 4
  };

  enum class MotorState : uint8_t {
    DISABLED = 0,
    ENABLED = 1,
    ESTOP = 2,
    FAULT = 3
  };

  enum class ErrorFlag : uint16_t {
    NONE = 0,
    ESTOP_ERROR = 1,
    OVER_TEMP_ERROR = 2,
    LOGIC_BATT_HIGH_ERROR = 3,
    LOGIC_BATT_LOW_ERROR = 4,
    MOTOR_ERROR = 5,
    MOTOR_SPEED_ERROR = 6,
    MOTOR_POSITION_ERROR = 7,
    MOTOR_CURRENT_ERROR = 8,
    OVER_CURRENT_WARN = 9,
    MAIN_BATT_HIGH_WARN = 10,
    MAIN_BATT_LOW_WARN = 11,
    TEMP_WARN = 12,
    IDLE_WARN = 13,
    RESET_WARN = 14,
    OVER_REGEN_WARN = 15
  };

  struct ErrorStatus {
    bool isError;
    ErrorFlag errorFlag;
  };

  // --- Continuous Setpoints (Sampled at 200 Hz by setpoint_periodic_) ---
  void set_pos(float pos_rev) noexcept;
  void set_vel(float vel_rev_s) noexcept;
  void set_duty(int32_t duty_pwm) noexcept;
  void disable_control() noexcept;

  // --- Lock-Free Telemetry Getters (Updated by rx_loop) ---
  float get_pos() const noexcept { return pos_est_.load(std::memory_order_acquire); }
  float get_vel() const noexcept { return vel_est_.load(std::memory_order_acquire); }
  float get_current() const noexcept { return current_est_.load(std::memory_order_acquire); }
  float get_temp() const noexcept { return temp_est_.load(std::memory_order_acquire); }
  MotorState get_motor_state() const noexcept { return motor_state_.load(std::memory_order_acquire); }
  ControlMode get_motor_control_mode() const noexcept { return motor_control_mode_.load(std::memory_order_acquire); }
  std::vector<ErrorStatus> get_errors() noexcept;

protected:
  void on_rx(const CanFrame& frame) override;

private:
  friend class CanDeviceFactory<RoboclawMotorDevice>;

  RoboclawMotorDevice(
      const std::string& name,
      uint8_t node_id,
      std::chrono::milliseconds rx_timeout = std::chrono::milliseconds(200),
      std::chrono::milliseconds control_timeout = std::chrono::milliseconds(100),
      float motorToOutputRatio = 188.61f,
      uint8_t encoderTicksPerRev = 28,
      std::string manager_name = "can0");

  // YellowJacket CANSimple Command IDs
  static constexpr uint8_t kCmdHeartbeat = 0x001;
  static constexpr uint8_t kCmdGetEncoderEstimates = 0x009;
  static constexpr uint8_t kCmdSetControllerMode = 0x00B;
  static constexpr uint8_t kCmdSetInputPos = 0x00C;
  static constexpr uint8_t kCmdSetInputVelandDuty = 0x00D;

  std::optional<CanFrame> build_normal_setpoint_frame() const noexcept;
  std::optional<CanFrame> build_safe_setpoint_frame() const noexcept;
  std::optional<CanFrame> build_control_mode_frame() const noexcept;

  const uint8_t node_id_;
  const float motorToOutputRatio_;
  const uint8_t encoderTicksPerRev_;
  
  std::atomic<ControlMode> target_control_mode_{ControlMode::NO_CONTROL};
  std::atomic<float> target_pos_{0.0f};
  std::atomic<float> target_vel_{0.0f};
  std::atomic<int32_t> target_duty_{0};

  std::atomic<float> pos_est_{0.0f}; // output shaft revolutions
  std::atomic<float> vel_est_{0.0f}; // output shaft revolutions per second
  std::atomic<float> current_est_{0.0f}; // A
  std::atomic<float> temp_est_{0.0f}; // C
  std::atomic<uint16_t> error_flags_{0}; // bitfield of Roboclaw error flags
  std::atomic<MotorState> motor_state_{MotorState::DISABLED};
  std::atomic<ControlMode> motor_control_mode_{ControlMode::NO_CONTROL};

  // Explicit TX Message Members
  std::shared_ptr<PeriodicMessage> setpoint_periodic_;
  ImmediateCommand set_controller_mode_cmd_;
};