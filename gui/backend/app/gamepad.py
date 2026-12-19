import logging
import select
import threading
from typing import Any

import evdev
from evdev import ecodes

log = logging.getLogger(__name__)

# Codes as the Linux xpad driver reports an Xbox controller on USB or the Xbox Wireless
# Adapter. Over Bluetooth the controller uses another layout, which isn't supported.
STICKS = {
    ecodes.ABS_X: ("leftX", False),
    ecodes.ABS_Y: ("leftY", True),
    ecodes.ABS_RX: ("rightX", False),
    ecodes.ABS_RY: ("rightY", True),
}
"""Stick axis code to (name, whether to flip it so that up is positive)."""

TRIGGERS = {ecodes.ABS_Z: "leftTrigger", ecodes.ABS_RZ: "rightTrigger"}

BUTTONS = {
    # xpad reports X and Y as BTN_X and BTN_Y, which share codes with BTN_NORTH and
    # BTN_WEST, so name them by the letter rather than by position.
    ecodes.BTN_A: "a",
    ecodes.BTN_B: "b",
    ecodes.BTN_X: "x",
    ecodes.BTN_Y: "y",
    ecodes.BTN_TL: "lb",
    ecodes.BTN_TR: "rb",
    ecodes.BTN_SELECT: "view",
    ecodes.BTN_START: "menu",
    ecodes.BTN_MODE: "xbox",
    ecodes.BTN_THUMBL: "leftStick",
    ecodes.BTN_THUMBR: "rightStick",
}

DPAD = {
    ecodes.ABS_HAT0X: ("dpadLeft", "dpadRight"),
    ecodes.ABS_HAT0Y: ("dpadUp", "dpadDown"),
}
"""Hat axis code to the buttons for its -1 and +1 ends."""


def _apply_deadzone(value: float, deadzone: float) -> float:
    """Zero inside the deadzone, rescaled so the output still reaches ±1 at full tilt."""
    if abs(value) <= deadzone:
        return 0.0
    return (abs(value) - deadzone) / (1 - deadzone) * (1 if value > 0 else -1)


class GamepadState:
    """The latest input from one controller: sticks in [-1, 1] with up and right
    positive and the deadzone applied, triggers in [0, 1], and every button pressed or
    not. Raw values are scaled by each axis's own range from the device."""

    def __init__(self, absinfo: dict[int, evdev.AbsInfo], deadzone: float) -> None:
        self._absinfo = absinfo
        self._deadzone = deadzone
        self.axes: dict[str, float] = {name: 0.0 for name, _ in STICKS.values()}
        self.axes.update({name: 0.0 for name in TRIGGERS.values()})
        self.buttons: dict[str, bool] = dict.fromkeys(BUTTONS.values(), False)
        for ends in DPAD.values():
            self.buttons.update(dict.fromkeys(ends, False))
        for code, info in absinfo.items():
            self._set_abs(code, info.value)

    def update(self, event: evdev.InputEvent) -> None:
        if event.type == ecodes.EV_KEY and event.code in BUTTONS:
            self.buttons[BUTTONS[event.code]] = event.value != 0
        elif event.type == ecodes.EV_ABS:
            self._set_abs(event.code, event.value)

    def _set_abs(self, code: int, value: int) -> None:
        if code in DPAD:
            negative, positive = DPAD[code]
            self.buttons[negative] = value < 0
            self.buttons[positive] = value > 0
            return
        info = self._absinfo.get(code)
        if info is None or info.max <= info.min:
            return
        if code in STICKS:
            name, flip = STICKS[code]
            center = (info.max + info.min) / 2
            scaled = max(-1.0, min(1.0, (value - center) / ((info.max - info.min) / 2)))
            self.axes[name] = _apply_deadzone(
                -scaled if flip else scaled, self._deadzone
            )
        elif code in TRIGGERS:
            scaled = (value - info.min) / (info.max - info.min)
            self.axes[TRIGGERS[code]] = max(0.0, min(1.0, scaled))


def is_gamepad(device: evdev.InputDevice) -> bool:
    caps = device.capabilities()
    return ecodes.BTN_SOUTH in caps.get(ecodes.EV_KEY, []) and ecodes.ABS_X in [
        code for code, _ in caps.get(ecodes.EV_ABS, [])
    ]


class Gamepad:
    """Reads the Xbox controller on its own thread and keeps its latest input.

    Uses `device` (an evdev path such as `/dev/input/by-id/...-event-joystick`) if set,
    otherwise the first controller found. If the controller is unplugged, `snapshot()`
    reports it disconnected and the reader looks for it again every `retry_s`.

    The left trigger is the deadman switch: it's held while pressed at least
    `deadman_threshold` (0 to 1) of the way.
    """

    def __init__(
        self,
        device: str | None,
        deadzone: float,
        deadman_threshold: float,
        retry_s: float = 1.0,
    ) -> None:
        self._device_path = device
        self._deadzone = deadzone
        self._deadman_threshold = deadman_threshold
        self._retry_s = retry_s
        self._lock = threading.Lock()
        self._state: GamepadState | None = None
        self._name: str | None = None
        self._stopping = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        self._thread = threading.Thread(target=self._run, name="gamepad", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stopping.set()
        if self._thread:
            self._thread.join(timeout=2.0)

    def snapshot(self) -> dict[str, Any]:
        """Whether a controller is connected, its name, whether the deadman switch is
        held, and its axes and buttons."""
        with self._lock:
            if self._state is None:
                return {
                    "connected": False,
                    "name": None,
                    "deadman": False,
                    "axes": None,
                    "buttons": None,
                }
            return {
                "connected": True,
                "name": self._name,
                "deadman": self._state.axes["leftTrigger"] >= self._deadman_threshold,
                "axes": {name: round(v, 3) for name, v in self._state.axes.items()},
                "buttons": dict(self._state.buttons),
            }

    def _find(self) -> evdev.InputDevice | None:
        if self._device_path:
            return evdev.InputDevice(self._device_path)
        for path in evdev.list_devices():
            try:
                device = evdev.InputDevice(path)
            except OSError:
                continue
            if is_gamepad(device):
                return device
            device.close()
        return None

    def _run(self) -> None:
        waiting_logged = False
        while not self._stopping.is_set():
            try:
                device = self._find()
            except OSError as err:
                device = None
                if not waiting_logged:
                    log.warning("gamepad %s: %s", self._device_path, err)
            if device is None:
                if not waiting_logged:
                    log.info(
                        "no gamepad found; looking again every %.0f s", self._retry_s
                    )
                    waiting_logged = True
                self._stopping.wait(self._retry_s)
                continue
            waiting_logged = False
            self._read(device)

    def _read(self, device: evdev.InputDevice) -> None:
        absinfo = {
            code: info
            for code, info in device.capabilities().get(ecodes.EV_ABS, [])
            if code in STICKS or code in TRIGGERS or code in DPAD
        }
        with self._lock:
            self._state = GamepadState(absinfo, self._deadzone)
            self._name = device.name
        log.info("gamepad connected: %s (%s)", device.name, device.path)
        try:
            while not self._stopping.is_set():
                ready, _, _ = select.select([device.fd], [], [], 0.5)
                if not ready:
                    continue
                events = list(device.read())
                with self._lock:
                    assert self._state is not None
                    for event in events:
                        self._state.update(event)
        except OSError as err:
            log.warning("gamepad disconnected: %s", err)
        finally:
            with self._lock:
                self._state = None
                self._name = None
            device.close()


MANUAL_CONTROL_BUTTONS = [
    "a",
    "b",
    "x",
    "y",
    "view",
    "xbox",
    "menu",
    "leftStick",
    "rightStick",
    "lb",
    "rb",
    "dpadUp",
    "dpadDown",
    "dpadLeft",
    "dpadRight",
]
"""Button for each bit of MANUAL_CONTROL's `buttons`, lowest first. The order is SDL's
game controller buttons, which ROS `joy`'s game_controller_node also uses."""

AUX1_AUX2 = 0b1100
"""`enabled_extensions` bits marking `aux1` and `aux2`, which carry the triggers."""


def _scaled(value: float) -> int:
    return round(value * 1000)


def manual_control_fields(snapshot: dict[str, Any]) -> dict[str, int] | None:
    """`Gamepad.snapshot()` as MANUAL_CONTROL fields (without `target`), or None when no
    controller is connected. Axes are scaled to ±1000 and keep the snapshot's signs (up
    and right positive): x left stick Y, y left stick X, z right stick Y, r right stick
    X, aux1 and aux2 the left and right triggers (0 to 1000).

    While the deadman switch isn't held, every axis is sent as 0 so the rover gets an
    explicit stop; buttons are still sent."""
    if not snapshot["connected"]:
        return None
    buttons = snapshot["buttons"]
    axes = (
        snapshot["axes"]
        if snapshot["deadman"]
        else dict.fromkeys(snapshot["axes"], 0.0)
    )
    return {
        "x": _scaled(axes["leftY"]),
        "y": _scaled(axes["leftX"]),
        "z": _scaled(axes["rightY"]),
        "r": _scaled(axes["rightX"]),
        "buttons": sum(
            1 << bit for bit, name in enumerate(MANUAL_CONTROL_BUTTONS) if buttons[name]
        ),
        "enabled_extensions": AUX1_AUX2,
        "aux1": _scaled(axes["leftTrigger"]),
        "aux2": _scaled(axes["rightTrigger"]),
    }
