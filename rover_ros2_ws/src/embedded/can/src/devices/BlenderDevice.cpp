#include "embedded/devices/BlenderDevice.hpp"

#include <cmath>
#include <cstring>
#include <utility>

BlenderDevice::BlenderDevice(
    const std::string& name,
    uint8_t node_id,
    std::chrono::milliseconds rx_timeout,
    std::chrono::milliseconds control_timeout,
    std::string manager_name)
    : CanDeviceFactory<BlenderDevice>(
          name,
          CanFilter::can_simple(node_id),
          rx_timeout,
          control_timeout,
          std::move(manager_name),
          node_id),
      node_id_(node_id),
      setpoint_periodic_(create_periodic(
          std::chrono::microseconds(20000),
          [this]() { return build_normal_setpoint_frame(); },   // normal
          [this]() { return build_safe_setpoint_frame(); })),   // soft block
      estop_cmd_(create_immediate([this]() -> std::optional<CanFrame> {
          return CanFrame::make_can_simple(node_id_, kCmdEstop, 0);
      })),
      clear_errors_cmd_(create_immediate([this]() -> std::optional<CanFrame> {
          return CanFrame::make_can_simple(node_id_, kCmdClearErrors, 0);
      })){}

bool BlenderDevice::set_speed(float speed_fraction) noexcept {
  if (std::isnan(speed_fraction) || speed_fraction < 0.0f || speed_fraction > 1.0f) {
    return false;
  }
  target_speed_.store(speed_fraction, std::memory_order_release);
  mark_control_updated();
  return true;
}

bool BlenderDevice::estop() {
  target_speed_.store(0.0f, std::memory_order_release);  // forget the old speed
  return estop_cmd_.send();
}

bool BlenderDevice::clear_errors() {
  return clear_errors_cmd_.send();
}

void BlenderDevice::on_rx(const CanFrame& frame) {
  if (frame.can_simple_cmd_id() == kCmdHeartbeat && frame.dlc >= 6) {
    uint32_t errors = 0;
    std::memcpy(&errors, &frame.data[0], sizeof(errors));            // bytes 0-3
    error_flags_.store(errors, std::memory_order_release);
    motor_state_.store(frame.data[4], std::memory_order_release);    // byte 4
    applied_pct_.store(frame.data[5], std::memory_order_release);    // byte 5
    heartbeat_seen_.store(true, std::memory_order_release);
  }
}

CanFrame BlenderDevice::speed_frame(float speed_fraction) const noexcept {
  CanFrame f = CanFrame::make_can_simple(node_id_, kCmdSetInputVel, 8);
  std::memcpy(&f.data[0], &speed_fraction, sizeof(float));
  return f;
}

std::optional<CanFrame> BlenderDevice::build_normal_setpoint_frame() const noexcept {
  if (heartbeat_seen_.load(std::memory_order_acquire)) {
    return speed_frame(target_speed_.load(std::memory_order_acquire));
  }
  return std::nullopt;
}

std::optional<CanFrame> BlenderDevice::build_safe_setpoint_frame() const noexcept {
  return speed_frame(0.0f);
}