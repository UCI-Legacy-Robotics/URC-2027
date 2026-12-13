#include "embedded/devices/RoboclawMotorDevice.hpp"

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

  auto rc1 = RoboclawMotorDevice::register_device(
      "wheel_motor", /*node_id=*/8, /*rx_timeout=*/0ms, /*control_timeout=*/0ms, 188.61, 28, interface_name);
  auto rc2 = RoboclawMotorDevice::register_device(
      "wheel_motor2", /*node_id=*/9, /*rx_timeout=*/0ms, /*control_timeout=*/0ms, 188.61, 28, interface_name);


  std::cout << "Registered '" << rc1->name() << "' on " << interface_name << "\n";
  std::cout << "Registered '" << rc2->name() << "' on " << interface_name << "\n";


  for (int step = 0; step < 1000; ++step) {
    if (step < 333) {
      // First 3.3s: SLOW SPEED
      rc1->set_vel(0.25);  
      rc2->set_vel(0.25);     
    } else if (step < 666) {
      // Next 3.3s: MID SPEED
      rc1->set_vel(0.5);    
      rc2->set_vel(0.5);
    } else {
      // Last 3.3s: FAST SPEED
      rc1->set_duty(20000);
      rc2->set_duty(20000);
    }

    if (step % 20 == 0) {
      std::cout << "Step " << step
                << " | Pos: " << rc1->get_pos()
                << " | Vel: " << rc1->get_vel()
                << " | Current: " << rc1->get_current()
                << " | Temp: " << rc1->get_temp()
                << " | Motor State: " << static_cast<int>(rc1->get_motor_state())
                << " | Control Mode: " << static_cast<int>(rc1->get_motor_control_mode())
                << " | Healthy: " << (rc1->is_healthy() ? "YES" : "NO") << "\n";
    }

    std::this_thread::sleep_for(10ms);
  }

  rc1->set_duty(0);
  rc2->set_duty(0);
  
  // Test to see of error flag of motor idle is reported
  std::this_thread::sleep_for(5000ms);

  for (const auto& error : rc1->get_errors()) {
    std::cout << "Error: " << (error.isError ? "YES" : "NO") << " | Flag: " << static_cast<int>(error.errorFlag) << "\n";
  }

  std::this_thread::sleep_for(50ms); // Wait for the last command to be sent before shutting down
  std::cout << "Shutdown complete.\n";
  return 0;
}