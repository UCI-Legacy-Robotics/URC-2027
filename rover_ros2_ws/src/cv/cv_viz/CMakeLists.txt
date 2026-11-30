cmake_minimum_required(VERSION 3.8)

project(cv_viz)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(ament_cmake REQUIRED)
find_package(rclcpp REQUIRED)
find_package(sensor_msgs REQUIRED)
find_package(cv_bridge REQUIRED)
find_package(OpenCV REQUIRED)
find_package(cv_interfaces REQUIRED)

add_executable(
    gesture_viz_node
    src/gesture_viz_node.cpp
)

ament_target_dependencies(
    gesture_viz_node
    rclcpp
    sensor_msgs
    cv_bridge
    cv_interfaces
)

target_include_directories(
    gesture_viz_node PRIVATE
    ${OpenCV_INCLUDE_DIRS}
)

target_link_libraries(
    gesture_viz_node
    ${OpenCV_LIBS}
)

install(
    TARGETS gesture_viz_node
    DESTINATION lib/${PROJECT_NAME}
)

ament_package()
