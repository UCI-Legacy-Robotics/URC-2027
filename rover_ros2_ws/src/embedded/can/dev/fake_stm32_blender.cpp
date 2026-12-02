// Fake STM32 blender node for testing BlenderDevice WITHOUT any hardware.
//
// It opens a SocketCAN interface (normally vcan0), and runs the *real* firmware logic
// (firmware/blender.c -- the exact file that gets flashed to the STM32) in a loop:
//   - every received frame  -> blender_handle_frame()          (like the CAN RX interrupt)
//   - every 10 ms           -> blender_control_update()        (like the control task)
//   - every 100 ms          -> send the 0x001 heartbeat        (like the heartbeat task)
// Instead of driving a timer pin it prints what the PWM output would be.
//
//   ./fake_stm32_blender vcan0 [node_id_hex]

extern "C" {
#include "blender.h"
}

#include <cerrno>
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>

#include <linux/can.h>
#include <linux/can/raw.h>
#include <net/if.h>
#include <poll.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <unistd.h>

namespace {
// Same numbers the real STM32 uses: 72 MHz timer clock / 2880 ticks = 25 kHz PWM
constexpr uint32_t kPwmPeriodTicks = 2880;

uint32_t now_ms() {
  using namespace std::chrono;
  return static_cast<uint32_t>(
      duration_cast<milliseconds>(steady_clock::now().time_since_epoch()).count());
}

const char* state_name(uint8_t s) {
  switch (s) {
    case BLENDER_STATE_DISABLED: return "DISABLED";
    case BLENDER_STATE_ENABLED: return "ENABLED";
    case BLENDER_STATE_ESTOP: return "ESTOP";
    default: return "?";
  }
}
}  // namespace

int main(int argc, char** argv) {
  const std::string iface = (argc > 1) ? argv[1] : "vcan0";
  const uint8_t node_id =
      (argc > 2) ? static_cast<uint8_t>(std::strtoul(argv[2], nullptr, 16)) : BLENDER_DEFAULT_NODE_ID;

  const int fd = ::socket(PF_CAN, SOCK_RAW, CAN_RAW);
  if (fd < 0) { std::perror("socket"); return 1; }

  struct ifreq ifr {};
  std::strncpy(ifr.ifr_name, iface.c_str(), IFNAMSIZ - 1);
  if (::ioctl(fd, SIOCGIFINDEX, &ifr) < 0) { std::perror("interface lookup"); return 1; }

  struct sockaddr_can addr {};
  addr.can_family = AF_CAN;
  addr.can_ifindex = ifr.ifr_ifindex;
  if (::bind(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) < 0) {
    std::perror("bind");
    return 1;
  }

  blender_t b;
  blender_init(&b, node_id, now_ms());
  std::printf("[fake STM32] blender node 0x%02X listening on %s\n", node_id, iface.c_str());

  struct pollfd pfd {};
  pfd.fd = fd;
  pfd.events = POLLIN;

  uint32_t last_ctrl = now_ms();
  uint32_t last_print = 0;
  uint32_t last_ticks = 0xFFFFFFFFu;
  uint8_t last_state = 0xFF;

  for (;;) {
    // 1) RX: drain everything that arrived (wait at most 2 ms)
    if (::poll(&pfd, 1, 2) > 0 && (pfd.revents & POLLIN)) {
      struct can_frame raw {};
      while (::recv(fd, &raw, sizeof(raw), MSG_DONTWAIT) == static_cast<ssize_t>(sizeof(raw))) {
        if (raw.can_id & (CAN_EFF_FLAG | CAN_RTR_FLAG)) continue;  // standard data frames only
        blender_handle_frame(&b, static_cast<uint16_t>(raw.can_id & CAN_SFF_MASK), raw.data,
                             raw.can_dlc, now_ms());
      }
    }

    const uint32_t t = now_ms();

    // 2) Control update every 10 ms (watchdog + ramp)
    if (static_cast<uint32_t>(t - last_ctrl) >= 10) {
      last_ctrl = t;
      blender_control_update(&b, t);

      const uint32_t ticks = blender_pwm_low_ticks(&b, kPwmPeriodTicks);
      if (b.state != last_state ||
          (ticks != last_ticks && static_cast<uint32_t>(t - last_print) >= 200)) {
        std::printf("[fake STM32] state=%-8s target=%5.1f%%  PWM: LOW %4u/%u ticks (%5.1f%% speed)  errors=0x%X\n",
                    state_name(b.state), b.target_pm / 10.0, ticks, kPwmPeriodTicks,
                    b.output_pm / 10.0, b.errors);
        std::fflush(stdout);
        last_ticks = ticks;
        last_state = b.state;
        last_print = t;
      }
    }

    // 3) Heartbeat every 100 ms
    if (blender_heartbeat_due(&b, t)) {
      struct can_frame hb {};
      hb.can_id = blender_make_id(node_id, BLENDER_CMD_HEARTBEAT);
      hb.can_dlc = blender_build_heartbeat(&b, hb.data);
      if (::write(fd, &hb, sizeof(hb)) != static_cast<ssize_t>(sizeof(hb))) {
        std::perror("heartbeat write");
      }
    }
  }
}
