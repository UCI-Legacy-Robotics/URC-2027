#include <rclcpp/rclcpp.hpp>
#include <sensor_msgs/msg/image.hpp>
#include <cv_bridge/cv_bridge.hpp>

#include <opencv2/opencv.hpp>

#include <chrono>
#include <functional>
#include <memory>
#include <stdexcept>
#include <string>

using namespace std::chrono_literals;

class WebcamNode : public rclcpp::Node
{
public:

    WebcamNode()
        : Node("webcam_node")
    {
        //declare ros parameters
        this->declare_parameter<int>("camera_index", 0);
        this->declare_parameter<int>("width", 640);
        this->declare_parameter<int>("height", 480);
        this->declare_parameter<int>("fps", 30);
        //ZED over USB sends both eyes side by side: none | left | right | both
        this->declare_parameter<std::string>("stereo", "none");

        camera_index_ = this->get_parameter("camera_index").as_int();

        width_ = this->get_parameter("width").as_int();

        height_ = this->get_parameter("height").as_int();

        fps_ = this->get_parameter("fps").as_int();

        stereo_ = this->get_parameter("stereo").as_string();

        if (fps_ <= 0) {
            throw std::runtime_error("fps must be positive");
        }

        if (stereo_ != "none" && stereo_ != "left" && stereo_ != "right" && stereo_ != "both") {
            throw std::runtime_error("stereo must be none, left, right or both");
        }

        //create ros image publisher
        image_publisher_ = this->create_publisher<sensor_msgs::msg::Image>("/camera/image_raw", rclcpp::SensorDataQoS());

        //right eye only published in "both" mode, left eye still goes on /camera/image_raw
        if (stereo_ == "both")
        {
            right_publisher_ = this->create_publisher<sensor_msgs::msg::Image>("/camera/right/image_raw", rclcpp::SensorDataQoS());
        }

        //open webcam, at startup a bad camera is fatal
        open_camera();

        //create timer for frame capture
        const auto period = std::chrono::duration<double>(1.0 / fps_);

        timer_ = this->create_wall_timer(period, std::bind(&WebcamNode::capture_frame, this));

        RCLCPP_INFO(
            this->get_logger(),
            "Webcam initialized successfully (%dx%d, stereo: %s)",
            static_cast<int>(camera_.get(cv::CAP_PROP_FRAME_WIDTH)),
            static_cast<int>(camera_.get(cv::CAP_PROP_FRAME_HEIGHT)),
            stereo_.c_str()
        );
    }

    ~WebcamNode()
    {
        camera_.release();
    }

private:

    //open + configure the camera, throws if it can't give video
    void open_camera()
    {
        camera_.release();

        //V4L2 directly, GStreamer backend kept dying on the ZED over USB
        camera_.open(camera_index_, cv::CAP_V4L2);

        if (!camera_.isOpened())
        {
            throw std::runtime_error(
                "Failed to open webcam"
            );
        }

        //configure capture resolution and fps
        camera_.set(cv::CAP_PROP_FRAME_WIDTH, width_);
        camera_.set(cv::CAP_PROP_FRAME_HEIGHT, height_);
        camera_.set(cv::CAP_PROP_FPS, fps_);

        //camera falls back to its own mode if it doesn't support the requested one (ZED only has fixed modes)
        const int actual_width = static_cast<int>(camera_.get(cv::CAP_PROP_FRAME_WIDTH));
        const int actual_height = static_cast<int>(camera_.get(cv::CAP_PROP_FRAME_HEIGHT));

        if (actual_width <= 0 || actual_height <= 0)
        {
            throw std::runtime_error(
                "Camera opened but gives no video, does it support " + std::to_string(width_) + "x" + std::to_string(height_) + "?"
            );
        }

        if (actual_width != width_ || actual_height != height_)
        {
            RCLCPP_WARN(
                this->get_logger(),
                "Requested %dx%d but camera gave %dx%d",
                width_, height_, actual_width, actual_height
            );
        }
    }

    void capture_frame()
    {
        cv::Mat frame;

        //capture frame from webcam
        if (!camera_.read(frame) || frame.empty())
        {
            failed_frames_++;

            RCLCPP_WARN_THROTTLE(
                this->get_logger(), *this->get_clock(), 1000,
                "Failed to capture frame (%d in a row)", failed_frames_
            );

            //stream died (e.g. USB reset), reopen after ~1s of failures instead of failing forever
            if (failed_frames_ >= fps_)
            {
                RCLCPP_WARN(this->get_logger(), "Camera stopped sending frames, reopening");
                failed_frames_ = 0;

                try
                {
                    open_camera();
                    RCLCPP_INFO(this->get_logger(), "Camera reopened");
                }
                catch (const std::exception &e)
                {
                    RCLCPP_WARN(this->get_logger(), "Reopen failed: %s, will retry", e.what());
                }
            }

            return;
        }

        failed_frames_ = 0;

        //ros message header
        std_msgs::msg::Header header;

        header.stamp = this->get_clock()->now();
        header.frame_id = "camera_link";

        //ZED over USB gives both eyes side by side, keep the one we want
        if (stereo_ != "none")
        {
            const int half = frame.cols / 2;
            cv::Mat left = frame(cv::Rect(0, 0, half, frame.rows));
            cv::Mat right = frame(cv::Rect(half, 0, half, frame.rows));

            if (stereo_ == "both")
            {
                right_publisher_->publish(*cv_bridge::CvImage(header, "bgr8", right).toImageMsg());
            }

            frame = (stereo_ == "right") ? right : left;
        }

        //convert opencv image into ros image msg
         auto image_msg = cv_bridge::CvImage(
            header,
            "bgr8",
            frame
        ).toImageMsg();

        //publish frame
        image_publisher_->publish(*image_msg);
    }

    cv::VideoCapture camera_;

    int camera_index_;
    int width_;
    int height_;
    int fps_;
    std::string stereo_;

    int failed_frames_ = 0;

    rclcpp::Publisher<sensor_msgs::msg::Image>::SharedPtr
        image_publisher_;

    rclcpp::Publisher<sensor_msgs::msg::Image>::SharedPtr
        right_publisher_;

    rclcpp::TimerBase::SharedPtr timer_;
};

int main(int argc, char **argv) {
    rclcpp::init(argc, argv);

    try {
        auto node = std::make_shared<WebcamNode>();
        rclcpp::spin(node);
    }
    
    catch (const std::exception &e) {
        RCLCPP_ERROR(
            rclcpp::get_logger("webcam_node"),
            "Camera node error: %s",
            e.what()
        );
    }

    rclcpp::shutdown();

    return 0;
}