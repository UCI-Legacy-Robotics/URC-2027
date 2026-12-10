"""Converts rover MAVLink messages into the JSON the frontend reads, in display units.

Scaled integers become plain units (cdegC to °C, mW to W) and a field's MAVLink
`invalid` value becomes None.
"""

from collections.abc import Callable
from typing import Any

UINT8_MAX = 0xFF
UINT16_MAX = 0xFFFF
INT16_MAX = 0x7FFF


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


CONVERTERS: dict[str, tuple[str, Callable[[dict[str, Any]], dict[str, Any]]]] = {
    "JETSON_STATS": ("jetsonStats", jetson_stats),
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
