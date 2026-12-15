#include "embedded/components/ControllerManagerComponent.hpp"

#include <chrono>
#include <cstring>
#include <string>
#include <thread>

#include "rclcpp_components/register_node_macro.hpp"
#include "realtime_tools/realtime_helpers.hpp"

ControllerManagerComponent::ControllerManagerComponent(
  const rclcpp::NodeOptions & options)
  // Give the outer holder node an isolated name so /drive/controller_manager isn't duplicated
  : Node("_cm_component_holder", rclcpp::NodeOptions().use_global_arguments(false))
{
    std::string controllers_yaml;
    for (const auto & param : options.parameter_overrides())
    {
      if (param.get_name() == "controllers_yaml" &&
        param.get_type() == rclcpp::ParameterType::PARAMETER_STRING)
      {
        controllers_yaml = param.as_string();
      }
    }
    
    // Forward all ComposableNode parameters, namespace, and remappings to ControllerManager
    rclcpp::NodeOptions cm_options = options;
    cm_options.allow_undeclared_parameters(true);
    cm_options.automatically_declare_parameters_from_overrides(true);

    if (!controllers_yaml.empty())
    {
      std::vector<std::string> cm_args = cm_options.arguments();
      if (cm_args.empty())
      {
        cm_args.push_back("--ros-args");
      }
      cm_args.push_back("--params-file");
      cm_args.push_back(controllers_yaml);
      cm_options.arguments(cm_args);
    }

    executor_ = std::make_shared<rclcpp::executors::MultiThreadedExecutor>();
    cm_ = std::make_shared<controller_manager::ControllerManager>(
      executor_, "controller_manager", "", cm_options);

    const int thread_priority = cm_->get_parameter("thread_priority").as_int();
    RCLCPP_INFO(cm_->get_logger(), "update rate is %d Hz", cm_->get_update_rate());
    RCLCPP_INFO(
      cm_->get_logger(), "Spawning %s RT thread with scheduler priority: %d",
      cm_->get_name(), thread_priority);

    cm_thread_ = std::thread(
      [this, thread_priority]()
      {
        // Configure SCHED_FIFO directly (works on both PREEMPT_RT and standard Linux kernels)
        if (!realtime_tools::configure_sched_fifo(thread_priority))
        {
          RCLCPP_WARN(
            cm_->get_logger(),
            "Could not enable FIFO RT scheduling policy: error <%i> (%s).",
            errno, std::strerror(errno));
        }
        else
        {
          RCLCPP_INFO(
            cm_->get_logger(),
            "Successful set up FIFO RT scheduling policy with priority %i.",
            thread_priority);
        }

        rclcpp::Time previous_time = cm_->get_clock()->now();
        std::chrono::steady_clock::time_point next_iteration_time =
          std::chrono::steady_clock::now();
        rclcpp::Duration measured_period(0, 0);

        while (rclcpp::ok() && running_.load(std::memory_order_relaxed))
        {
          const auto current_time = cm_->get_clock()->now();
          measured_period = current_time - previous_time;
          previous_time = current_time;

          cm_->read(cm_->get_clock()->now(), measured_period);
          cm_->update(cm_->get_clock()->now(), measured_period);
          cm_->write(cm_->get_clock()->now(), measured_period);

          next_iteration_time +=
            std::chrono::nanoseconds(1000000000 / cm_->get_update_rate());
          std::this_thread::sleep_until(next_iteration_time);
        }
      });

  executor_->add_node(cm_);
  exec_thread_ = std::thread([this]() { executor_->spin(); });
}

ControllerManagerComponent::~ControllerManagerComponent()
{
  running_.store(false, std::memory_order_relaxed);
  if (cm_thread_.joinable())
  {
    cm_thread_.join();
  }
  if (executor_)
  {
    executor_->cancel();
  }
  if (exec_thread_.joinable())
  {
    exec_thread_.join();
  }
}

RCLCPP_COMPONENTS_REGISTER_NODE(ControllerManagerComponent)