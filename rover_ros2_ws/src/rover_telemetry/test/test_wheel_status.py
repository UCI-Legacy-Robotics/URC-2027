import math

from rover_interfaces.msg import RoboclawMotorError, RoboclawMotorStatus

from rover_telemetry import rover_dialect
from rover_telemetry.wheel_status import wheel_status_fields


def _round_trip(fields):
    """Encode WHEEL_STATUS with the generated dialect and decode it again."""
    mav = rover_dialect.MAVLink(None)
    frame = mav.wheel_status_encode(**fields).pack(mav)
    return rover_dialect.MAVLink(None).decode(bytearray(frame))


def _status(velocity=1.0, position=12.3456, errors=()):
    msg = RoboclawMotorStatus()
    msg.control_mode = 'VELOCITY'
    msg.motor_state = 'ENABLED'
    msg.can_state = 'NORMAL'
    msg.position = position
    msg.velocity = velocity
    msg.current = 3.14
    msg.temperature = 34.5
    msg.errors = [RoboclawMotorError(is_error=name.endswith('_ERROR'), name=name)
                  for name in errors]
    return msg


def test_wheel_status_round_trip():
    wheels = [_status(velocity=0.5)] + [_status() for _ in range(5)]
    wheels[3] = _status(velocity=-0.25, errors=('ESTOP_ERROR', 'OVER_CURRENT_WARN'))
    wheels[3].motor_state = 'ESTOP'

    sent = _round_trip(wheel_status_fields(wheels))

    assert sent.get_type() == 'WHEEL_STATUS'
    assert sent.position == [12346] * 6
    assert sent.velocity[0] == 500
    assert sent.velocity[3] == -250
    assert sent.current == [314] * 6
    assert sent.temperature == [3450] * 6
    assert sent.error_flags == [0, 0, 0, 0b1_0000_0001, 0, 0]
    assert sent.motor_state[3] == rover_dialect.ROVER_MOTOR_STATE_ESTOP
    assert sent.motor_state[0] == rover_dialect.ROVER_MOTOR_STATE_ENABLED
    assert sent.control_mode == [rover_dialect.ROVER_MOTOR_CONTROL_MODE_VELOCITY] * 6
    assert sent.can_state == [rover_dialect.ROVER_CAN_STATE_NORMAL] * 6


def test_missing_wheel_is_invalid():
    fields = wheel_status_fields([None] + [_status() for _ in range(5)])

    assert fields['position'][0] == 0x7FFFFFFF
    assert fields['velocity'][0] == 0x7FFF
    assert fields['current'][0] == 0x7FFF
    assert fields['temperature'][0] == 0x7FFF
    assert fields['error_flags'][0] == 0xFFFF
    assert fields['motor_state'][0] == 0xFF
    assert fields['control_mode'][0] == 0xFF
    assert fields['can_state'][0] == 0xFF
    assert fields['motor_state'][1] == rover_dialect.ROVER_MOTOR_STATE_ENABLED


def test_unknown_names_are_invalid():
    msg = _status()
    msg.motor_state = 'UNKNOWN'
    msg.temperature = math.nan

    fields = wheel_status_fields([msg] * 6)

    assert fields['motor_state'][0] == 0xFF
    assert fields['temperature'][0] == 0x7FFF
