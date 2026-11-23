#pragma once

#include "embedded/core/CanDevice.hpp"
#include "embedded/core/CanFrame.hpp"
#include "embedded/messages/ImmediateMessage.hpp"
#include "embedded/messages/PeriodicMessage.hpp"

#include <atomic>
#include <chrono>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>

// Science payload blender motor
class BlenderDevice : public CanDeviceFactory<BlenderDevice> {
public:
  static constexpr uint8_t kDefaultNodeId = 0x25;

  static constexpr uint8_t kStateDisabled = 0;
  static constexpr uint8_t kStateEnabled = 1;
  static constexpr uint8_t kStateEstop = 2;

  bool set_speed(float speed_fraction) noexcept;   // 0.0 .. 1.0
  void stop() noexcept { set_speed(0.0f); }
  bool estop();
  bool clear_errors();

  bool heartbeat_seen() const noexcept { return heartbeat_seen_.load(std::memory_order_acquire); }
  uint8_t motor_state() const noexcept { return motor_state_.load(std::memory_order_acquire); }
  uint32_t error_flags() const noexcept { return error_flags_.load(std::memory_order_acquire); }
  float applied_speed() const noexcept { return applied_pct_.load(std::memory_order_acquire) / 100.0f; }
  float target_speed() const noexcept { return target_speed_.load(std::memory_order_acquire); }

protected:
  void on_rx(const CanFrame& frame) override;

private:
  friend class CanDeviceFactory<BlenderDevice>;

  BlenderDevice(const std::string& name,
                uint8_t node_id = kDefaultNodeId,
                std::chrono::milliseconds rx_timeout = std::chrono::milliseconds(1000),
                std::chrono::milliseconds control_timeout = std::chrono::milliseconds(500),
                std::string manager_name = "can0");

  static constexpr uint8_t kCmdHeartbeat = 0x001;
  static constexpr uint8_t kCmdEstop = 0x002;
  static constexpr uint8_t kCmdSetInputVel = 0x00D;
  static constexpr uint8_t kCmdClearErrors = 0x018;

  CanFrame speed_frame(float speed_fraction) const noexcept;
  std::optional<CanFrame> build_normal_setpoint_frame() const noexcept;
  std::optional<CanFrame> build_safe_setpoint_frame() const noexcept;

  const uint8_t node_id_;

  std::atomic<float> target_speed_{0.0f};

  std::atomic<bool> heartbeat_seen_{false};
  std::atomic<uint8_t> motor_state_{kStateDisabled};
  std::atomic<uint32_t> error_flags_{0};
  std::atomic<uint8_t> applied_pct_{0};

  std::shared_ptr<PeriodicMessage> setpoint_periodic_;
  ImmediateCommand estop_cmd_;
  ImmediateCommand clear_errors_cmd_;
};