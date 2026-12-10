#include "embedded/devices/ServoDevice.hpp"

#include <cmath>
#include <cstring>
#include <utility>

// --- Construction ---
ServoDevice::ServoDevice(
    const std::string& name,
    uint8_t node_id,
    std::chrono::milliseconds rx_timeout,
    std::chrono::milliseconds control_timeout,
    std::string manager_name,
    float pos_max,
    float pos_min,
    int32_t pulse_max_us,
    int32_t pulse_min_us)
    : CanDeviceFactory<ServoDevice>(
          name,
          CanFilter::can_simple(node_id),
          rx_timeout,
          control_timeout,
          std::move(manager_name),
          node_id),
      node_id_(node_id),
      pos_max_(pos_max),
      pos_min_(pos_min),
      pulse_max_us_(pulse_max_us),
      pulse_min_us_(pulse_min_us),
      setpoint_periodic_(create_periodic(
          std::chrono::microseconds(20000),  // 50 Hz
          [this]() { return build_normal_setpoint_frame(); },
          [this]() { return build_safe_setpoint_frame(); })) {}

// --- Setpoint ---
// stores the target if it's in range and not NaN; returns false if rejected
bool ServoDevice::set_pos(float pos_deg) noexcept {
  if (pos_deg < pos_min_ || pos_deg > pos_max_ || std::isnan(pos_deg)) {
    return false;
  }
  target_pos_.store(pos_deg, std::memory_order_release);

  // records a fresh command, so the watchdog stays out of SOFT_BLOCK
  mark_control_updated();
  return true;
}

// --- RX ---
// decodes the heartbeat (the only message the servo sends)
void ServoDevice::on_rx(const CanFrame& frame) {
  if (frame.can_simple_cmd_id() == kCmdHeartbeat && frame.dlc >= 5) {
    axis_error_.store(unpack_u32(&frame.data[0]), std::memory_order_release);
    current_axis_state_.store(frame.data[4], std::memory_order_release);
  }
}

// --- Frame builders ---
std::optional<CanFrame> ServoDevice::build_normal_setpoint_frame() const noexcept {
  if (axis_error_.load(std::memory_order_acquire) == 0) {
    CanFrame f = CanFrame::make_can_simple(node_id_, kCmdSetInputPos, 8);
    // pulse width in µs (int32) in bytes 0-3
    pack_i32(&f.data[0], degree_to_pulse(target_pos_.load(std::memory_order_acquire)));
    return f;
  }
  return std::nullopt;
}

// SOFT_BLOCK: send nothing, stop the servo
std::optional<CanFrame> ServoDevice::build_safe_setpoint_frame() const noexcept {
  return std::nullopt;
}

// --- Helpers ---
void ServoDevice::pack_i32(uint8_t* dst, int32_t val) noexcept {
  std::memcpy(dst, &val, sizeof(int32_t));
}

uint32_t ServoDevice::unpack_u32(const uint8_t* src) noexcept {
  uint32_t val = 0;
  std::memcpy(&val, src, sizeof(uint32_t));
  return val;
}

// degrees -> pulse width in µs
int32_t ServoDevice::degree_to_pulse(float deg) const noexcept {
  return static_cast<int32_t>(std::lround(
      pulse_min_us_ + (deg - pos_min_) / (pos_max_ - pos_min_) * (pulse_max_us_ - pulse_min_us_)));
}