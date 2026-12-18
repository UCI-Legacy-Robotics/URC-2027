"""Scale ROS floats and byte counts into the integer fields of rover MAVLink messages."""

import math

UINT8_MAX = 0xFF
UINT16_MAX = 0xFFFF
INT16_MAX = 0x7FFF
INT32_MAX = 0x7FFFFFFF
UINT32_MAX = 0xFFFFFFFF
MIB = 1 << 20


def scaled(value, scale, lo, invalid):
    """Round value * scale into [lo, invalid - 1]; NaN becomes invalid."""
    if math.isnan(value):
        return invalid
    return max(lo, min(invalid - 1, round(value * scale)))


def percent(value):
    return scaled(value, 1, 0, UINT8_MAX)


def cdeg(value):
    return scaled(value, 100, -INT16_MAX - 1, INT16_MAX)


def mib(num_bytes, limit):
    return min(limit, num_bytes // MIB)


def core_loads(core_percents, count):
    """Exactly count per-core percents, padded with UINT8_MAX for absent cores."""
    cores = [percent(p) for p in core_percents[:count]]
    return cores + [UINT8_MAX] * (count - len(cores))
