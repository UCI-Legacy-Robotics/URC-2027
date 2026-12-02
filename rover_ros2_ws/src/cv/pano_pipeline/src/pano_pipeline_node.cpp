#include <filesystem>
#include <string>
#include "rclcpp/rclcpp.hpp"
#include "pano_interfaces/srv/rotate_deg.hpp"
#include "pano_interfaces/srv/save_frame.hpp"
#include "pano_interfaces/srv/stitch_folder.hpp"

namespace fs = std::filesystem;

// change to use real drivetrain node
static constexpr const char* DRIVE_SERVICE = "/drive/rotate";   // stub

class PanoPipelineNode : public rclcpp::Node {
public:
  PanoPipelineNode() : rclcpp::Node("pano_pipeline_node") {
    output_dir_  = declare_parameter<std::string>("output_dir", "/media/sdcard/pano_frames");
    step_deg_    = declare_parameter<float>("step_degrees", 45.0f);
    num_shots_   = static_cast<int>(std::round(360.0f / step_deg_));

    drive_client_  = create_client<pano_interfaces::srv::RotateDeg>(DRIVE_SERVICE);
    capture_client_ = create_client<pano_interfaces::srv::SaveFrame>("/camera_capture_node/save_frame");
    stitch_client_  = create_client<pano_interfaces::srv::StitchFolder>("/pano_stitch_node/stitch");

    RCLCPP_INFO(get_logger(),
        "pano_pipeline ready — output_dir: %s, step: %.0f deg, shots: %d",
        output_dir_.c_str(), step_deg_, num_shots_);

    // Run once on startup for testing; in production this would be triggered by the state machine
    run_pipeline();
  }

private:
  void run_pipeline() {
    // Guard: SD card present
    if (!fs::exists(output_dir_)) {
      fs::create_directories(output_dir_);
    }

    // Wait for all services
    for (auto* c : {
        (rclcpp::ClientBase*)drive_client_.get(),
        (rclcpp::ClientBase*)capture_client_.get(),
        (rclcpp::ClientBase*)stitch_client_.get()}) {
      if (!c->wait_for_service(std::chrono::seconds(5))) {
        RCLCPP_ERROR(get_logger(), "Service not available: %s", c->get_service_name());
        return;
      }
    }

    float current_angle = 0.0f;

    for (int i = 0; i < num_shots_; ++i) {
      // 1. Capture frame at current angle
      RCLCPP_INFO(get_logger(), "Capturing frame at %.1f deg", current_angle);
      auto cap_req = std::make_shared<pano_interfaces::srv::SaveFrame::Request>();
      cap_req->angle = current_angle;
      auto cap_future = capture_client_->async_send_request(cap_req);
      if (rclcpp::spin_until_future_complete(get_node_base_interface(), cap_future)
          != rclcpp::FutureReturnCode::SUCCESS) {
        RCLCPP_ERROR(get_logger(), "save_frame call failed at %.1f deg", current_angle);
        return;
      }
      auto cap_res = cap_future.get();
      if (!cap_res->success) {
        RCLCPP_ERROR(get_logger(), "save_frame error: %s", cap_res->message.c_str());
        return;
      }
      RCLCPP_INFO(get_logger(), "Saved: %s", cap_res->filepath.c_str());

      // 2. Rotate (skip after last shot)
      if (i < num_shots_ - 1) {
        RCLCPP_INFO(get_logger(), "Rotating %.1f deg", step_deg_);
        auto rot_req = std::make_shared<pano_interfaces::srv::RotateDeg::Request>();
        rot_req->degrees = step_deg_;
        auto rot_future = drive_client_->async_send_request(rot_req);
        if (rclcpp::spin_until_future_complete(get_node_base_interface(), rot_future)
            != rclcpp::FutureReturnCode::SUCCESS) {
          RCLCPP_ERROR(get_logger(), "rotate call failed");
          return;
        }
        if (!rot_future.get()->success) {
          RCLCPP_ERROR(get_logger(), "rotate error: %s", rot_future.get()->message.c_str());
          return;
        }
        current_angle += step_deg_;
      }
    }

    // 3. Stitch
    RCLCPP_INFO(get_logger(), "All frames captured. Stitching from %s", output_dir_.c_str());
    auto stitch_req = std::make_shared<pano_interfaces::srv::StitchFolder::Request>();
    stitch_req->folder_path = output_dir_;
    auto stitch_future = stitch_client_->async_send_request(stitch_req);
    if (rclcpp::spin_until_future_complete(get_node_base_interface(), stitch_future)
        != rclcpp::FutureReturnCode::SUCCESS) {
      RCLCPP_ERROR(get_logger(), "stitch call failed");
      return;
    }
    auto stitch_res = stitch_future.get();
    if (!stitch_res->success) {
      RCLCPP_ERROR(get_logger(), "stitch error: %s", stitch_res->message.c_str());
      return;
    }
    RCLCPP_INFO(get_logger(), "Pipeline complete: %s", stitch_res->message.c_str());
  }

  std::string output_dir_;
  float step_deg_;
  int num_shots_;

  rclcpp::Client<pano_interfaces::srv::RotateDeg>::SharedPtr drive_client_;
  rclcpp::Client<pano_interfaces::srv::SaveFrame>::SharedPtr capture_client_;
  rclcpp::Client<pano_interfaces::srv::StitchFolder>::SharedPtr stitch_client_;
};

int main(int argc, char** argv) {
  rclcpp::init(argc, argv);
  rclcpp::spin(std::make_shared<PanoPipelineNode>());
  rclcpp::shutdown();
}