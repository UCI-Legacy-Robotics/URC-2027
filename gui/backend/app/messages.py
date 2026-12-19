"""Converts rover MAVLink messages into the JSON the frontend reads, in display units.

Scaled integers become plain units (cdegC to °C, mW to W) and a field's MAVLink
`invalid` value becomes None.
"""

import math
from collections.abc import Callable
from typing import Any

from app.generated import rover as dialect

UINT8_MAX = 0xFF
UINT16_MAX = 0xFFFF
INT16_MAX = 0x7FFF
INT32_MAX = 0x7FFFFFFF
UINT32_MAX = 0xFFFFFFFF

PI_NAMES = {dialect.ROVER_PI_TELEM: "telem", dialect.ROVER_PI_CAN: "can"}

WHEELS = (
    "leftFront",
    "rightFront",
    "leftMiddle",
    "rightMiddle",
    "leftBack",
    "rightBack",
)
"""WHEEL_STATUS array order."""

WHEEL_RADIUS_M = 0.115
"""Provisional, from `wheel_radius` in
rover_ros2_ws/src/drive/ros2_control_drive/config/rover_controllers.yaml."""

MOTOR_STATES = {
    dialect.ROVER_MOTOR_STATE_DISABLED: "disabled",
    dialect.ROVER_MOTOR_STATE_ENABLED: "enabled",
    dialect.ROVER_MOTOR_STATE_ESTOP: "estop",
    dialect.ROVER_MOTOR_STATE_FAULT: "fault",
}
CONTROL_MODES = {
    dialect.ROVER_MOTOR_CONTROL_MODE_NO_CONTROL: "none",
    dialect.ROVER_MOTOR_CONTROL_MODE_DUTY_CYCLE: "dutyCycle",
    dialect.ROVER_MOTOR_CONTROL_MODE_CURRENT_LOOP: "current",
    dialect.ROVER_MOTOR_CONTROL_MODE_VELOCITY: "velocity",
    dialect.ROVER_MOTOR_CONTROL_MODE_POSITION: "position",
}
CAN_STATES = {
    dialect.ROVER_CAN_STATE_NORMAL: "normal",
    dialect.ROVER_CAN_STATE_SOFT_BLOCK: "softBlock",
    dialect.ROVER_CAN_STATE_HARD_BLOCK: "hardBlock",
}
MOTOR_ERRORS = (
    "estop",
    "overTemp",
    "logicBattHigh",
    "logicBattLow",
    "motor",
    "motorSpeed",
    "motorPosition",
    "motorCurrent",
)
"""Roboclaw error bits 0-7 of WHEEL_STATUS `error_flags`, in bit order."""
MOTOR_WARNINGS = (
    "overCurrent",
    "mainBattHigh",
    "mainBattLow",
    "temp",
    "idle",
    "reset",
    "overRegen",
)
"""Roboclaw warning bits 8-14, in bit order."""

THROTTLE_FLAGS = ("underVoltage", "freqCapped", "throttled", "softTempLimit")
"""vcgencmd get_throttled bits 0-3 (now) and 16-19 (since boot), in bit order."""


def _valid(value: int, invalid: int) -> int | None:
    return None if value == invalid else value


def _scaled(value: int, invalid: int, scale: float) -> float | None:
    return None if value == invalid else round(value * scale, 3)


def jetson_stats(f: dict[str, Any]) -> dict[str, Any]:
    return {
        "cpuPercent": _valid(f["cpu_load"], UINT8_MAX),
        "cpuCorePercent": [_valid(p, UINT8_MAX) for p in f["cpu_core_load"]],
        "gpuPercent": _valid(f["gpu_load"], UINT8_MAX),
        "ramUsedMiB": f["ram_used"],
        "ramTotalMiB": f["ram_total"],
        "swapUsedMiB": f["swap_used"],
        "swapTotalMiB": f["swap_total"],
        "cpuTempC": _scaled(f["cpu_temp"], INT16_MAX, 0.01),
        "gpuTempC": _scaled(f["gpu_temp"], INT16_MAX, 0.01),
        "tjTempC": _scaled(f["tj_temp"], INT16_MAX, 0.01),
        "powerW": _scaled(f["power"], UINT16_MAX, 0.001),
        "fanPercent": _valid(f["fan"], UINT8_MAX),
        "diskUsedMiB": f["disk_used"],
        "diskTotalMiB": f["disk_total"],
        "nvpmodel": f["nvpmodel"],
        "jetsonClocks": bool(f["jetson_clocks"]),
        "uptimeS": f["uptime"],
    }


def _throttle(bits: int) -> dict[str, dict[str, bool]] | None:
    if bits == UINT32_MAX:
        return None
    return {
        when: {
            flag: bool(bits >> (shift + i) & 1) for i, flag in enumerate(THROTTLE_FLAGS)
        }
        for when, shift in (("now", 0), ("sinceBoot", 16))
    }


def pi_stats(f: dict[str, Any]) -> dict[str, Any]:
    return {
        "pi": PI_NAMES.get(f["pi_id"]),
        "cpuPercent": _valid(f["cpu_load"], UINT8_MAX),
        "cpuCorePercent": [_valid(p, UINT8_MAX) for p in f["cpu_core_load"]],
        "cpuFreqMHz": _valid(f["cpu_freq"], UINT16_MAX),
        "ramUsedMiB": f["ram_used"],
        "ramTotalMiB": f["ram_total"],
        "swapUsedMiB": f["swap_used"],
        "swapTotalMiB": f["swap_total"],
        "cpuTempC": _scaled(f["cpu_temp"], INT16_MAX, 0.01),
        "coreVolts": _scaled(f["core_voltage"], UINT16_MAX, 0.001),
        "throttle": _throttle(f["throttled"]),
        "diskUsedMiB": f["disk_used"],
        "diskTotalMiB": f["disk_total"],
        "uptimeS": _valid(f["uptime"], UINT32_MAX),
    }


def _bits(flags: int, names: tuple[str, ...], shift: int) -> list[str]:
    return [name for i, name in enumerate(names) if flags >> (shift + i) & 1]


def _wheel(f: dict[str, Any], i: int) -> dict[str, Any]:
    state = f["motor_state"][i]
    flags = f["error_flags"][i]
    velocity = _scaled(f["velocity"][i], INT16_MAX, 0.001)
    # Ground speed the wheel would drive at without slip.
    speed = (
        None if velocity is None else round(velocity * 2 * math.pi * WHEEL_RADIUS_M, 3)
    )
    return {
        "wheel": WHEELS[i],
        # The rover sends every field invalid for a wheel it hasn't heard from recently.
        "reporting": state != UINT8_MAX,
        "positionRev": _scaled(f["position"][i], INT32_MAX, 0.001),
        "velocityRevS": velocity,
        "speedMS": speed,
        "currentA": _scaled(f["current"][i], INT16_MAX, 0.01),
        "tempC": _scaled(f["temperature"][i], INT16_MAX, 0.01),
        "motorState": MOTOR_STATES.get(state),
        "controlMode": CONTROL_MODES.get(f["control_mode"][i]),
        "canState": CAN_STATES.get(f["can_state"][i]),
        "errors": None if flags == UINT16_MAX else _bits(flags, MOTOR_ERRORS, 0),
        "warnings": None if flags == UINT16_MAX else _bits(flags, MOTOR_WARNINGS, 8),
    }


def wheel_status(f: dict[str, Any]) -> dict[str, Any]:
    return {"wheels": [_wheel(f, i) for i in range(len(WHEELS))]}


CONVERTERS: dict[str, tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = {
    "JETSON_STATS": ("jetsonStats", jetson_stats),
    "PI_STATS": ("piStats", pi_stats),
    "WHEEL_STATUS": ("wheelStatus", wheel_status),
}
"""MAVLink message type to its WebSocket `type` and converter. Messages not listed
here aren't sent to the frontend."""


def to_frontend(
    msg_type: str, fields: dict[str, Any]
) -> tuple[str, dict[str, Any]] | None:
    """The WebSocket `type` and `data` for a rover message, or None if not sent."""
    entry = CONVERTERS.get(msg_type)
    if entry is None:
        return None
    name, convert = entry
    return name, convert(fields)
