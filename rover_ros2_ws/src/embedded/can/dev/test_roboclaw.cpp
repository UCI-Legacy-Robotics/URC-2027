#include "embedded/devices/YellowJacketDevice.hpp"

#include <array>
#include <chrono>
#include <cstdint>
#include <iostream>
#include <memory>
#include <string>
#include <thread>

// This program tests a roboclaw device controlling 2 motors for duty and velocity control

using namespace std::chrono_literals;

int main(int argc, char** argv) {
  const std::string interface_name = (argc > 1) ? argv[1] : "can0"; // Defaults to can0, set to vcan0 if sim testing

  auto yj1 = YellowJacketDevice::register_device(
      "wheel_motor", /*node_id=*/8, /*rx_timeout=*/0ms, /*control_timeout=*/0ms, 188.61, 28, interface_name);
  auto yj2 = YellowJacketDevice::register_device(
      "wheel_motor2", /*node_id=*/9, /*rx_timeout=*/0ms, /*control_timeout=*/0ms, 188.61, 28, interface_name);


  std::cout << "Registered '" << yj1->name() << "' on " << interface_name << "\n";
  std::cout << "Registered '" << yj2->name() << "' on " << interface_name << "\n";


  for (int step = 0; step < 1000; ++step) {
    if (step < 333) {
      // First 3.3s: SLOW SPEED
      yj1->set_vel(0.25);  
      yj2->set_vel(0.25);     
    } else if (step < 666) {
      // Next 3.3s: MID SPEED
      yj1->set_duty(20000);    
      yj2->set_duty(20000);
    } else {
      // Last 3.3s: MAX SPEED
      yj1->set_vel(1.5);
      yj2->set_vel(1.5);
    }

    if (step % 20 == 0) {
      std::cout << "Step " << step
                << " | Pos: " << yj1->get_pos()
                << " | Vel: " << yj1->get_vel()
                << " | Current: " << yj1->get_current()
                << " | Temp: " << yj1->get_temp()
                << " | Motor State: " << static_cast<int>(yj1->get_motor_state())
                << " | Control Mode: " << static_cast<int>(yj1->get_motor_control_mode())
                << " | Healthy: " << (yj1->is_healthy() ? "YES" : "NO") << "\n";
    }

    std::this_thread::sleep_for(10ms);
  }

  yj1->set_vel(0);
  yj2->set_vel(0);

  std::this_thread::sleep_for(50ms); // Wait for the last command to be sent before shutting down
  std::cout << "Shutdown complete.\n";
  return 0;
}