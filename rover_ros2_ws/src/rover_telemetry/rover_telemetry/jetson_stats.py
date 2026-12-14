"""Scale a rover_interfaces/JetsonStats into the fields of MAVLink JETSON_STATS."""

import math

from rover_interfaces.msg import JetsonStats

UINT8_MAX = 0xFF
UINT16_MAX = 0xFFFF
INT16_MAX = 0x7FFF
MIB = 1 << 20
CORES = 8
NVPMODEL_LEN = 16


def _scaled(value, scale, lo, invalid):
    """Round value * scale into [lo, invalid - 1]; NaN becomes invalid."""
    if math.isnan(value):
        return invalid
    return max(lo, min(invalid - 1, round(value * scale)))


def _percent(value):
    return _scaled(value, 1, 0, UINT8_MAX)


def _cdeg(value):
    return _scaled(value, 100, -INT16_MAX - 1, INT16_MAX)


def _mib(num_bytes, limit):
    return min(limit, num_bytes // MIB)


def jetson_stats_fields(msg: JetsonStats) -> dict:
    cores = [_percent(p) for p in msg.cpu_core_percent[:CORES]]
    cores += [UINT8_MAX] * (CORES - len(cores))
    return {
        'cpu_load': _percent(msg.cpu_percent),
        'cpu_core_load': cores,
        'gpu_load': _percent(msg.gpu_percent),
        'ram_used': _mib(msg.ram_used_bytes, UINT16_MAX),
        'ram_total': _mib(msg.ram_total_bytes, UINT16_MAX),
        'swap_used': _mib(msg.swap_used_bytes, UINT16_MAX),
        'swap_total': _mib(msg.swap_total_bytes, UINT16_MAX),
        'cpu_temp': _cdeg(msg.cpu_temp_c),
        'gpu_temp': _cdeg(msg.gpu_temp_c),
        'tj_temp': _cdeg(msg.tj_temp_c),
        'power': _scaled(msg.power_w, 1000, 0, UINT16_MAX),
        'fan': _percent(msg.fan_percent),
        'disk_used': _mib(msg.disk_used_bytes, 0xFFFFFFFF),
        'disk_total': _mib(msg.disk_total_bytes, 0xFFFFFFFF),
        'nvpmodel': msg.nvpmodel.encode()[:NVPMODEL_LEN],
        'jetson_clocks': int(msg.jetson_clocks),
        'uptime': min(0xFFFFFFFF, int(msg.uptime_s)),
    }
