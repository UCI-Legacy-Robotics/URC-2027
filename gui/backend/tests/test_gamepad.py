import pytest

pytest.importorskip("evdev")

from evdev import AbsInfo, InputEvent, ecodes

from app.gamepad import GamepadState


def _stick(value: int = 0) -> AbsInfo:
    return AbsInfo(value=value, min=-32768, max=32767, fuzz=16, flat=128, resolution=0)


def _trigger(value: int = 0) -> AbsInfo:
    return AbsInfo(value=value, min=0, max=1023, fuzz=0, flat=0, resolution=0)


def _hat() -> AbsInfo:
    return AbsInfo(value=0, min=-1, max=1, fuzz=0, flat=0, resolution=0)


# The axes xpad reports for a wired Xbox controller.
XPAD_ABSINFO = {
    ecodes.ABS_X: _stick(),
    ecodes.ABS_Y: _stick(),
    ecodes.ABS_RX: _stick(),
    ecodes.ABS_RY: _stick(),
    ecodes.ABS_Z: _trigger(),
    ecodes.ABS_RZ: _trigger(),
    ecodes.ABS_HAT0X: _hat(),
    ecodes.ABS_HAT0Y: _hat(),
}


def _abs(code: int, value: int) -> InputEvent:
    return InputEvent(0, 0, ecodes.EV_ABS, code, value)


def _key(code: int, pressed: bool) -> InputEvent:
    return InputEvent(0, 0, ecodes.EV_KEY, code, int(pressed))


def test_starts_centered_and_released() -> None:
    state = GamepadState(XPAD_ABSINFO, deadzone=0.1)
    assert set(state.axes.values()) == {0.0}
    assert not any(state.buttons.values())
    assert len(state.buttons) == 15


def test_sticks_are_up_and_right_positive() -> None:
    state = GamepadState(XPAD_ABSINFO, deadzone=0.1)
    # evdev reports stick Y down-positive.
    state.update(_abs(ecodes.ABS_Y, -32768))
    state.update(_abs(ecodes.ABS_RX, 32767))
    assert state.axes["leftY"] == pytest.approx(1.0)
    assert state.axes["rightX"] == pytest.approx(1.0)


def test_deadzone_zeroes_small_tilts_and_rescales_the_rest() -> None:
    state = GamepadState(XPAD_ABSINFO, deadzone=0.1)
    state.update(_abs(ecodes.ABS_X, 3000))
    assert state.axes["leftX"] == 0.0
    # Halfway between the deadzone's edge and full tilt.
    state.update(_abs(ecodes.ABS_X, round(0.55 * 32767.5 - 0.5)))
    assert state.axes["leftX"] == pytest.approx(0.5, abs=1e-3)


def test_triggers_scale_to_zero_one() -> None:
    state = GamepadState(XPAD_ABSINFO, deadzone=0.1)
    state.update(_abs(ecodes.ABS_RZ, 1023))
    state.update(_abs(ecodes.ABS_Z, 0))
    assert state.axes["rightTrigger"] == pytest.approx(1.0)
    assert state.axes["leftTrigger"] == 0.0


def test_buttons_and_dpad() -> None:
    state = GamepadState(XPAD_ABSINFO, deadzone=0.1)
    state.update(_key(ecodes.BTN_A, True))
    state.update(_key(ecodes.BTN_TL, True))
    state.update(_abs(ecodes.ABS_HAT0Y, -1))
    assert state.buttons["a"] and state.buttons["lb"] and state.buttons["dpadUp"]
    assert not state.buttons["dpadDown"]
    state.update(_key(ecodes.BTN_A, False))
    state.update(_abs(ecodes.ABS_HAT0Y, 0))
    assert not state.buttons["a"] and not state.buttons["dpadUp"]


def test_initial_values_come_from_the_device() -> None:
    absinfo = {**XPAD_ABSINFO, ecodes.ABS_Z: _trigger(1023)}
    state = GamepadState(absinfo, deadzone=0.1)
    assert state.axes["leftTrigger"] == pytest.approx(1.0)


def test_ignores_unmapped_codes() -> None:
    state = GamepadState(XPAD_ABSINFO, deadzone=0.1)
    state.update(_key(ecodes.KEY_A, True))
    state.update(_abs(ecodes.ABS_MISC, 5))
    assert not any(state.buttons.values())
