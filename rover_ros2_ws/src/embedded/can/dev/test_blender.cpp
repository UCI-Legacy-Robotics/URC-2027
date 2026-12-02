// Test driver for BlenderDevice.
//
//   ./test_blender <iface> run <speed 0..1> <seconds>   spin the blender, then stop
//   ./test_blender <iface> selftest                     scripted checks with PASS/FAIL
//
// Works against the fake STM32 (fake_stm32_blender on vcan0) or the real one (can0).
// Ctrl+C at any time: the program exits, the CAN thread dies, the Pi stops sending, and
// the STM32's own 250 ms watchdog stops the motor.

#include "embedded/devices/BlenderDevice.hpp"

#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <thread>

using namespace std::chrono_literals;
using Clock = std::chrono::steady_clock;

namespace {
int g_failures = 0;

void check(bool ok, const char* what) {
  std::printf("  [%s] %s\n", ok ? "PASS" : "FAIL", what);
  if (!ok) ++g_failures;
}

const char* state_name(uint8_t s) {
  switch (s) {
    case BlenderDevice::kStateDisabled: return "DISABLED";
    case BlenderDevice::kStateEnabled: return "ENABLED";
    case BlenderDevice::kStateEstop: return "ESTOP";
    default: return "?";
  }
}

void print_status(const BlenderDevice& b, double t_s) {
  std::printf("  t=%5.2fs  target=%4.0f%%  applied=%4.0f%%  state=%-8s errors=0x%X  healthy=%s\n",
              t_s, b.target_speed() * 100.0, b.applied_speed() * 100.0,
              state_name(b.motor_state()), b.error_flags(), b.is_healthy() ? "yes" : "NO");
}

// Hold `speed` for `dur`, calling set_speed() every 20 ms like a real control loop would.
// If speed < 0 we deliberately do NOT call set_speed() (simulates a hung caller).
void hold(BlenderDevice& b, float speed, std::chrono::milliseconds dur, bool verbose = true) {
  const auto start = Clock::now();
  auto next_print = start;
  while (Clock::now() - start < dur) {
    if (speed >= 0.0f) b.set_speed(speed);
    if (verbose && Clock::now() >= next_print) {
      print_status(b, std::chrono::duration<double>(Clock::now() - start).count());
      next_print += 250ms;
    }
    std::this_thread::sleep_for(20ms);
  }
}

bool wait_for_heartbeat(BlenderDevice& b, std::chrono::milliseconds timeout) {
  const auto start = Clock::now();
  while (!b.heartbeat_seen() && Clock::now() - start < timeout) {
    std::this_thread::sleep_for(10ms);
  }
  return b.heartbeat_seen();
}

int run_mode(BlenderDevice& b, float speed, double seconds) {
  std::printf("Running blender at %.0f%% for %.1f s...\n", speed * 100.0, seconds);
  hold(b, speed, std::chrono::milliseconds(static_cast<int>(seconds * 1000)));
  std::printf("Stopping (ramping down)...\n");
  hold(b, 0.0f, 1500ms);
  return 0;
}

int selftest_mode(BlenderDevice& b) {
  std::printf("\n1) Ramp up to 60%% and hold\n");
  hold(b, 0.6f, 2000ms);
  check(b.applied_speed() > 0.55f && b.applied_speed() < 0.65f, "applied speed reached ~60%");
  check(b.motor_state() == BlenderDevice::kStateEnabled, "STM32 reports ENABLED");

  std::printf("\n2) Command 0 -> ramps down\n");
  hold(b, 0.0f, 1500ms);
  check(b.applied_speed() < 0.01f, "applied speed back to 0");

  std::printf("\n3) Caller goes quiet (stop calling set_speed) -> Pi SOFT_BLOCK sends 0\n");
  hold(b, 0.5f, 1500ms, false);
  check(b.applied_speed() > 0.45f, "running at 50% before going quiet");
  hold(b, -1.0f, 1500ms);  // -1 = don't call set_speed
  check(b.state() == DeviceState::SOFT_BLOCK, "Pi side is in SOFT_BLOCK");
  check(b.applied_speed() < 0.01f, "motor stopped by SOFT_BLOCK zero commands");

  std::printf("\n4) E-stop latches until clear_errors()\n");
  hold(b, 0.5f, 1500ms, false);
  b.estop();
  hold(b, 0.5f, 800ms);  // keeps asking for 50% ...
  check(b.motor_state() == BlenderDevice::kStateEstop, "STM32 reports ESTOP");
  check(b.applied_speed() < 0.01f, "... but motor stays stopped");
  b.clear_errors();
  hold(b, 0.5f, 1500ms);
  check(b.applied_speed() > 0.45f, "after clear_errors() it runs again");

  std::printf("\n5) Bad input rejected on the Pi side\n");
  check(!b.set_speed(1.5f), "set_speed(1.5) rejected");
  check(!b.set_speed(-0.2f), "set_speed(-0.2) rejected");

  hold(b, 0.0f, 1500ms, false);
  std::printf("\n%s (%d failure%s)\n", g_failures ? "SELFTEST FAILED" : "SELFTEST PASSED",
              g_failures, g_failures == 1 ? "" : "s");
  return g_failures ? 1 : 0;
}
}  // namespace

int main(int argc, char** argv) {
  if (argc < 3) {
    std::fprintf(stderr,
                 "usage: %s <iface> run <speed 0..1> <seconds>\n"
                 "       %s <iface> selftest\n",
                 argv[0], argv[0]);
    return 2;
  }
  const std::string iface = argv[1];
  const std::string mode = argv[2];

  auto blender = BlenderDevice::register_device(
      "blender", BlenderDevice::kDefaultNodeId, 1000ms, 500ms, iface);
  std::printf("Registered '%s' (node 0x%02X) on %s. Waiting for STM32 heartbeat...\n",
              blender->name().c_str(), BlenderDevice::kDefaultNodeId, iface.c_str());

  if (!wait_for_heartbeat(*blender, 3000ms)) {
    std::printf("No heartbeat from node 0x25 within 3 s.\n"
                "  - fake: is ./fake_stm32_blender %s running?\n"
                "  - real: is the STM32 powered, flashed, and on the bus? (candump %s)\n",
                iface.c_str(), iface.c_str());
    return 1;
  }
  std::printf("Heartbeat received. STM32 state=%s\n", state_name(blender->motor_state()));

  if (mode == "run" && argc >= 5) {
    const float speed = std::strtof(argv[3], nullptr);
    if (speed < 0.0f || speed > 1.0f) {
      std::fprintf(stderr, "speed must be between 0 and 1\n");
      return 2;
    }
    return run_mode(*blender, speed, std::strtod(argv[4], nullptr));
  }
  if (mode == "selftest") {
    return selftest_mode(*blender);
  }
  std::fprintf(stderr, "unknown mode '%s'\n", mode.c_str());
  return 2;
}
