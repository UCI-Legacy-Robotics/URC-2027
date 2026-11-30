#include <rclcpp/rclcpp.hpp>
#include <sensor_msgs/msg/image.hpp>
#include <cv_bridge/cv_bridge.hpp>
#include <cv_interfaces/msg/keypoints.hpp>
#include <cv_interfaces/msg/gesture_prediction.hpp>
#include <cv_interfaces/msg/gesture_event.hpp>
#include <opencv2/opencv.hpp>

#include <algorithm>
#include <memory>
#include <string>

//demo only, not part of the pipeline
//takes the annotated image from pose_node, writes the current gesture + confidence above the
//person and republishes it on a new topic for rqt_image_view, prints topic rates + events

class GestureVizNode : public rclcpp::Node {
public:
    GestureVizNode() : Node("gesture_viz_node") {
        const auto prediction_topic = declare_parameter("prediction_topic", std::string("/cv/gesture/smoothed"));
        keypoint_threshold_ = declare_parameter("keypoint_threshold", 0.5);

        const auto qos = rclcpp::SensorDataQoS();
        viz_publisher_ = create_publisher<sensor_msgs::msg::Image>("/cv/gesture/annotated", 10);
        image_subscriber_ = create_subscription<sensor_msgs::msg::Image>(
            "/cv/pose/annotated", qos,
            [this](sensor_msgs::msg::Image::ConstSharedPtr msg) { image_callback(*msg); });
        keypoints_subscriber_ = create_subscription<cv_interfaces::msg::Keypoints>(
            "/cv/pose/keypoints", qos,
            [this](cv_interfaces::msg::Keypoints::ConstSharedPtr msg) { keypoints_ = msg; keypoints_count_++; });
        prediction_subscriber_ = create_subscription<cv_interfaces::msg::GesturePrediction>(
            prediction_topic, 10,
            [this](cv_interfaces::msg::GesturePrediction::ConstSharedPtr msg) {
                prediction_ = msg;
                prediction_time_ = now();
                prediction_count_++;
            });
        event_subscriber_ = create_subscription<cv_interfaces::msg::GestureEvent>(
            "/cv/gesture/events", 10,
            [this](cv_interfaces::msg::GestureEvent::ConstSharedPtr msg) {
                RCLCPP_INFO(get_logger(), ">>> EVENT %s  conf %.2f  held %.2fs",
                            msg->gesture.c_str(), msg->confidence, msg->held_sec);
            });

        //topic flow once a second
        status_timer_ = create_wall_timer(std::chrono::seconds(1), [this]() { print_status(); });

        RCLCPP_INFO(get_logger(), "gesture viz: /cv/pose/annotated + %s -> /cv/gesture/annotated", prediction_topic.c_str());
    }

private:
    static constexpr double STALE_SEC = 1.0;  // don't draw a prediction older than this

    bool prediction_fresh() {
        return prediction_ && (now() - prediction_time_).seconds() < STALE_SEC;
    }

    void image_callback(const sensor_msgs::msg::Image &msg) {
        image_count_++;
        cv_bridge::CvImagePtr cv_image;
        try {
            cv_image = cv_bridge::toCvCopy(msg, "bgr8");
        } catch (const std::exception &e) {
            RCLCPP_ERROR(get_logger(), "cv_bridge error: %s", e.what());
            return;
        }
        cv::Mat &frame = cv_image->image;

        //label goes above the person, box taken from the visible keypoints
        if (keypoints_ && keypoints_->detected && prediction_fresh() && prediction_->person_detected) {
            float min_x = frame.cols, min_y = frame.rows;
            bool any = false;
            for (size_t k = 0; k < keypoints_->x.size(); k++) {
                if (keypoints_->confidence[k] < keypoint_threshold_) continue;
                min_x = std::min(min_x, keypoints_->x[k]);
                min_y = std::min(min_y, keypoints_->y[k]);
                any = true;
            }
            if (any) draw_label(frame, cv::Point(min_x, min_y - 25),
                                cv::format("%s %.2f", prediction_->top_class.c_str(), prediction_->top_confidence));
        }

        viz_publisher_->publish(*cv_image->toImageMsg());
    }

    static void draw_label(cv::Mat &frame, cv::Point at, const std::string &text) {
        const int font = cv::FONT_HERSHEY_SIMPLEX;
        const double scale = 0.9;
        const int thickness = 2;
        int baseline = 0;
        const cv::Size size = cv::getTextSize(text, font, scale, thickness, &baseline);
        //keep the label on screen
        at.x = std::clamp(at.x, 0, std::max(0, frame.cols - size.width - 8));
        at.y = std::clamp(at.y, size.height + 8, frame.rows - baseline - 4);
        cv::rectangle(frame, at + cv::Point(-4, -size.height - 6), at + cv::Point(size.width + 4, baseline + 2),
                      cv::Scalar(0, 0, 0), cv::FILLED);
        cv::putText(frame, text, at, font, scale, cv::Scalar(255, 255, 255), thickness);
    }

    void print_status() {
        const std::string top = prediction_fresh()
            ? cv::format("%s %.2f", prediction_->top_class.c_str(), prediction_->top_confidence)
            : "-";
        RCLCPP_INFO(get_logger(), "image %d Hz | keypoints %d Hz | prediction %d Hz | top: %s",
                    image_count_, keypoints_count_, prediction_count_, top.c_str());
        image_count_ = keypoints_count_ = prediction_count_ = 0;
    }

    double keypoint_threshold_;

    cv_interfaces::msg::Keypoints::ConstSharedPtr keypoints_;
    cv_interfaces::msg::GesturePrediction::ConstSharedPtr prediction_;
    rclcpp::Time prediction_time_;
    int image_count_ = 0, keypoints_count_ = 0, prediction_count_ = 0;

    rclcpp::Subscription<sensor_msgs::msg::Image>::SharedPtr image_subscriber_;
    rclcpp::Subscription<cv_interfaces::msg::Keypoints>::SharedPtr keypoints_subscriber_;
    rclcpp::Subscription<cv_interfaces::msg::GesturePrediction>::SharedPtr prediction_subscriber_;
    rclcpp::Subscription<cv_interfaces::msg::GestureEvent>::SharedPtr event_subscriber_;
    rclcpp::Publisher<sensor_msgs::msg::Image>::SharedPtr viz_publisher_;
    rclcpp::TimerBase::SharedPtr status_timer_;
};

int main(int argc, char **argv) {
    rclcpp::init(argc, argv);
    try {
        rclcpp::spin(std::make_shared<GestureVizNode>());
    } catch (const std::exception &e) {
        RCLCPP_ERROR(rclcpp::get_logger("gesture_viz_node"), "Fatal error: %s", e.what());
    }
    rclcpp::shutdown();
    return 0;
}
