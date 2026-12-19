#pragma once

#include <atomic>
#include <memory>
#include <thread>

#include "controller_manager/controller_manager.hpp"
#include "rclcpp/rclcpp.hpp"

class ControllerManagerComponent : public rclcpp::Node
{
public:
  explicit ControllerManagerComponent(const rclcpp::NodeOptions & options);
  ~ControllerManagerComponent() override;

private:
  std::shared_ptr<rclcpp::Executor> executor_;
  std::shared_ptr<controller_manager::ControllerManager> cm_;
  std::atomic<bool> running_{true};
  std::thread cm_thread_;
  std::thread exec_thread_;
};
