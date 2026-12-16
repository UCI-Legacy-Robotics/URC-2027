from builtin_interfaces.msg import Time

from rover_telemetry import rover_dialect
from rover_telemetry.manual_control import joy_from_manual_control


def _decoded(**fields):
    """MANUAL_CONTROL from the base station, encoded and decoded with the dialect."""
    mav = rover_dialect.MAVLink(None, srcSystem=255, srcComponent=190)
    frame = mav.manual_control_encode(target=1, **fields).pack(mav)
    return rover_dialect.MAVLink(None).decode(bytearray(frame))


def test_axes_match_game_controller_node():
    msg = _decoded(x=1000, y=500, z=-250, r=1000, buttons=0,
                   enabled_extensions=0b1100, aux1=1000, aux2=0)
    joy = joy_from_manual_control(msg, Time(sec=5))

    # Left stick up and half right; right stick a quarter down and fully right.
    assert joy.axes.tolist() == [-0.5, 1.0, -1.0, -0.25, -1.0, 0.0]
    assert joy.header.stamp.sec == 5
    assert joy.header.frame_id == 'joy'


def test_triggers_are_zero_without_their_extension_bits():
    msg = _decoded(x=0, y=0, z=0, r=0, buttons=0, aux1=1000, aux2=1000)
    assert joy_from_manual_control(msg, Time()).axes.tolist()[4:] == [0.0, 0.0]


def test_buttons_in_sdl_order():
    # A (bit 0), RB (bit 10) and D-pad right (bit 14).
    msg = _decoded(x=0, y=0, z=0, r=0, buttons=1 | 1 << 10 | 1 << 14)
    buttons = joy_from_manual_control(msg, Time()).buttons.tolist()

    assert len(buttons) == 21
    assert [i for i, b in enumerate(buttons) if b] == [0, 10, 14]
