"""Scale the six drive wheels' rover_interfaces/RoboclawMotorStatus into MAVLink WHEEL_STATUS."""

from rover_interfaces.msg import RoboclawMotorStatus

from rover_telemetry import rover_dialect
from rover_telemetry.scaling import INT16_MAX, INT32_MAX, UINT8_MAX, UINT16_MAX, cdeg, scaled

WHEEL_JOINTS = (
    'left_front_wheel_joint',
    'right_front_wheel_joint',
    'left_middle_wheel_joint',
    'right_middle_wheel_joint',
    'left_back_wheel_joint',
    'right_back_wheel_joint',
)
"""WHEEL_STATUS array order. Each motor publishes on /drive/<joint>/status."""

MOTOR_STATES = {
    'DISABLED': rover_dialect.ROVER_MOTOR_STATE_DISABLED,
    'ENABLED': rover_dialect.ROVER_MOTOR_STATE_ENABLED,
    'ESTOP': rover_dialect.ROVER_MOTOR_STATE_ESTOP,
    'FAULT': rover_dialect.ROVER_MOTOR_STATE_FAULT,
}
CONTROL_MODES = {
    'NO_CONTROL': rover_dialect.ROVER_MOTOR_CONTROL_MODE_NO_CONTROL,
    'DUTY_CYCLE': rover_dialect.ROVER_MOTOR_CONTROL_MODE_DUTY_CYCLE,
    'CURRENT_LOOP': rover_dialect.ROVER_MOTOR_CONTROL_MODE_CURRENT_LOOP,
    'VELOCITY': rover_dialect.ROVER_MOTOR_CONTROL_MODE_VELOCITY,
    'POSITION': rover_dialect.ROVER_MOTOR_CONTROL_MODE_POSITION,
}
CAN_STATES = {
    'NORMAL': rover_dialect.ROVER_CAN_STATE_NORMAL,
    'SOFT_BLOCK': rover_dialect.ROVER_CAN_STATE_SOFT_BLOCK,
    'HARD_BLOCK': rover_dialect.ROVER_CAN_STATE_HARD_BLOCK,
}
ERROR_BITS = {
    name: bit for bit, name in enumerate((
        'ESTOP_ERROR', 'OVER_TEMP_ERROR', 'LOGIC_BATT_HIGH_ERROR', 'LOGIC_BATT_LOW_ERROR',
        'MOTOR_ERROR', 'MOTOR_SPEED_ERROR', 'MOTOR_POSITION_ERROR', 'MOTOR_CURRENT_ERROR',
        'OVER_CURRENT_WARN', 'MAIN_BATT_HIGH_WARN', 'MAIN_BATT_LOW_WARN', 'TEMP_WARN',
        'IDLE_WARN', 'RESET_WARN', 'OVER_REGEN_WARN'))
}
"""RoboclawMotorComponent's error names; bit n is RoboclawMotorDevice::ErrorFlag n + 1."""

INVALID = {
    'position': INT32_MAX,
    'velocity': INT16_MAX,
    'current': INT16_MAX,
    'temperature': INT16_MAX,
    'error_flags': UINT16_MAX,
    'motor_state': UINT8_MAX,
    'control_mode': UINT8_MAX,
    'can_state': UINT8_MAX,
}


def _wheel(msg: RoboclawMotorStatus) -> dict:
    """One wheel's WHEEL_STATUS values, in the status's own units (rev, rev/s, A, degC)."""
    flags = 0
    for error in msg.errors:
        if error.name in ERROR_BITS:
            flags |= 1 << ERROR_BITS[error.name]
    return {
        'position': scaled(msg.position, 1000, -INT32_MAX - 1, INT32_MAX),
        'velocity': scaled(msg.velocity, 1000, -INT16_MAX - 1, INT16_MAX),
        'current': scaled(msg.current, 100, -INT16_MAX - 1, INT16_MAX),
        'temperature': cdeg(msg.temperature),
        'error_flags': flags,
        'motor_state': MOTOR_STATES.get(msg.motor_state, UINT8_MAX),
        'control_mode': CONTROL_MODES.get(msg.control_mode, UINT8_MAX),
        'can_state': CAN_STATES.get(msg.can_state, UINT8_MAX),
    }


def wheel_status_fields(wheels: list[RoboclawMotorStatus | None]) -> dict:
    """WHEEL_STATUS fields from each wheel's latest status in WHEEL_JOINTS order, None for a
    wheel with no recent status."""
    values = [_wheel(msg) if msg is not None else INVALID for msg in wheels]
    return {field: [wheel[field] for wheel in values] for field in INVALID}
