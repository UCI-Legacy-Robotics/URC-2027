"""Turn the base station's MAVLink MANUAL_CONTROL into a sensor_msgs/Joy."""

from sensor_msgs.msg import Joy

AXES = 6
"""SDL game controller axes: left X, left Y, right X, right Y, left trigger, right trigger."""
BUTTONS = 21
"""SDL2's SDL_CONTROLLER_BUTTON_MAX. MANUAL_CONTROL's `buttons` carries the first 16."""
AUX1_AUX2 = 0b1100
"""`enabled_extensions` bits marking `aux1` and `aux2` (the triggers) as valid."""


def joy_from_manual_control(msg, stamp) -> Joy:
    """A Joy laid out like joy's game_controller_node, so nodes written against a local
    controller work unchanged.

    The base sends axes with up and right positive and triggers from 0 to 1000.
    game_controller_node negates every SDL axis, so its sticks are up and left positive
    and its triggers go from 0 at rest to -1 fully pressed.
    """
    triggers = msg.enabled_extensions & AUX1_AUX2 == AUX1_AUX2
    joy = Joy()
    joy.header.stamp = stamp
    joy.header.frame_id = 'joy'
    joy.axes = [
        -msg.y / 1000.0,
        msg.x / 1000.0,
        -msg.r / 1000.0,
        msg.z / 1000.0,
        -msg.aux1 / 1000.0 if triggers else 0.0,
        -msg.aux2 / 1000.0 if triggers else 0.0,
    ]
    joy.buttons = [msg.buttons >> bit & 1 for bit in range(16)] + [0] * (BUTTONS - 16)
    return joy
