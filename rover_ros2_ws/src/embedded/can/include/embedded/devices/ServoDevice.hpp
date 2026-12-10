#pragma once

#include "embedded/core/CanDevice.hpp"
#include "embedded/core/CanFrame.hpp"
#include "embedded/messages/PeriodicMessage.hpp"

#include <atomic>
#include <chrono>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>

class ServoDevice : public CanDeviceFactory<ServoDevice> {
public:
  // --- Setpoint (sent periodically by the TX thread) ---
  // returns false if rejected (out of range or NaN)
  bool set_pos(float pos_deg) noexcept;

protected:
  // decodes the received CAN frame (only heartbeat for the servo)
  void on_rx(const CanFrame& frame) override;

private:
  friend class CanDeviceFactory<ServoDevice>;

  // --- Construction (private: create via ServoDevice::register_device) ---
  // pos_max is the angle at pulse_max_us, pos_min is the angle at pulse_min_us
  ServoDevice(
      const std::string& name,
      uint8_t node_id,
      std::chrono::milliseconds rx_timeout = std::chrono::milliseconds(1750),
      std::chrono::milliseconds control_timeout = std::chrono::milliseconds(50),
      std::string manager_name = "can0",
      float pos_max = 90.0f,
      float pos_min = -90.0f,
      int32_t pulse_max_us = 2500,
      int32_t pulse_min_us = 500);

  // --- Constants ---
  // CANSimple command IDs
  static constexpr uint8_t kCmdHeartbeat = 0x001;
  static constexpr uint8_t kCmdSetInputPos = 0x00C;

  // --- Frame builders (called by setpoint_periodic_) ---
  std::optional<CanFrame> build_normal_setpoint_frame() const noexcept;
  std::optional<CanFrame> build_safe_setpoint_frame() const noexcept;

  // --- Helpers ---
  static void pack_i32(uint8_t* dst, int32_t val) noexcept;
  static uint32_t unpack_u32(const uint8_t* src) noexcept;
  int32_t degree_to_pulse(float deg) const noexcept;

  // --- Data ---
  const uint8_t node_id_;
  const float pos_max_;
  const float pos_min_;
  const int32_t pulse_max_us_;
  const int32_t pulse_min_us_;
  std::shared_ptr<PeriodicMessage> setpoint_periodic_;

  // target position (degrees)
  std::atomic<float> target_pos_{0.0f};

  // decoded from the heartbeat 
  std::atomic<uint32_t> axis_error_{0};
  std::atomic<uint32_t> current_axis_state_{0};
};