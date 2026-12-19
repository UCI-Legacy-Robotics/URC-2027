"""Scale a rover_interfaces/JetsonStats into the fields of MAVLink JETSON_STATS."""

from rover_interfaces.msg import JetsonStats

from rover_telemetry.scaling import (
    UINT16_MAX, UINT32_MAX, cdeg, core_loads, mib, percent, scaled)

CORES = 8
NVPMODEL_LEN = 16


def jetson_stats_fields(msg: JetsonStats) -> dict:
    return {
        'cpu_load': percent(msg.cpu_percent),
        'cpu_core_load': core_loads(msg.cpu_core_percent, CORES),
        'gpu_load': percent(msg.gpu_percent),
        'ram_used': mib(msg.ram_used_bytes, UINT16_MAX),
        'ram_total': mib(msg.ram_total_bytes, UINT16_MAX),
        'swap_used': mib(msg.swap_used_bytes, UINT16_MAX),
        'swap_total': mib(msg.swap_total_bytes, UINT16_MAX),
        'cpu_temp': cdeg(msg.cpu_temp_c),
        'gpu_temp': cdeg(msg.gpu_temp_c),
        'tj_temp': cdeg(msg.tj_temp_c),
        'power': scaled(msg.power_w, 1000, 0, UINT16_MAX),
        'fan': percent(msg.fan_percent),
        'disk_used': mib(msg.disk_used_bytes, UINT32_MAX),
        'disk_total': mib(msg.disk_total_bytes, UINT32_MAX),
        'nvpmodel': msg.nvpmodel.encode()[:NVPMODEL_LEN],
        'jetson_clocks': int(msg.jetson_clocks),
        'uptime': min(UINT32_MAX, int(msg.uptime_s)),
    }
