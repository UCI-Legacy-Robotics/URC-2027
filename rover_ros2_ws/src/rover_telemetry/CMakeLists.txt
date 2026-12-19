cmake_minimum_required(VERSION 3.8)
project(rover_telemetry)

find_package(ament_cmake REQUIRED)
find_package(ament_cmake_python REQUIRED)
find_package(Python3 REQUIRED COMPONENTS Interpreter)

ament_python_install_package(${PROJECT_NAME})

# The dialect is shared with gui/backend, which generates from the same file.
set(DIALECT_DIR "${CMAKE_CURRENT_SOURCE_DIR}/../../../mavlink")
set(DIALECT_PY "${CMAKE_CURRENT_BINARY_DIR}/rover_dialect.py")
add_custom_command(
  OUTPUT "${DIALECT_PY}"
  COMMAND "${Python3_EXECUTABLE}" -m pymavlink.tools.mavgen
    --lang=Python3 --wire-protocol=2.0 --output=${DIALECT_PY} "${DIALECT_DIR}/rover.xml"
  DEPENDS "${DIALECT_DIR}/rover.xml" "${DIALECT_DIR}/common.xml"
    "${DIALECT_DIR}/standard.xml" "${DIALECT_DIR}/minimal.xml"
  COMMENT "Generating rover_dialect.py from mavlink/rover.xml")
add_custom_target(rover_dialect ALL DEPENDS "${DIALECT_PY}")
install(FILES "${DIALECT_PY}" DESTINATION "${PYTHON_INSTALL_DIR}/${PROJECT_NAME}")

install(PROGRAMS scripts/rover_telemetry DESTINATION lib/${PROJECT_NAME})

if(BUILD_TESTING)
  find_package(ament_cmake_pytest REQUIRED)
  ament_add_pytest_test(test_stats_fields test/test_stats_fields.py)
  ament_add_pytest_test(test_manual_control test/test_manual_control.py)
  ament_add_pytest_test(test_wheel_status test/test_wheel_status.py)
endif()

ament_package()
