"""Scale a rover_interfaces/PiStats into the fields of MAVLink PI_STATS."""

from rover_interfaces.msg import PiStats

from rover_telemetry.scaling import (
    UINT16_MAX, UINT32_MAX, cdeg, core_loads, mib, percent, scaled)

CORES = 4


def pi_stats_fields(msg: PiStats, pi_id: int) -> dict:
    return {
        'pi_id': pi_id,
        'cpu_load': percent(msg.cpu_percent),
        'cpu_core_load': core_loads(msg.cpu_core_percent, CORES),
        'cpu_freq': scaled(msg.cpu_freq_mhz, 1, 0, UINT16_MAX),
        'ram_used': mib(msg.ram_used_bytes, UINT16_MAX),
        'ram_total': mib(msg.ram_total_bytes, UINT16_MAX),
        'swap_used': mib(msg.swap_used_bytes, UINT16_MAX),
        'swap_total': mib(msg.swap_total_bytes, UINT16_MAX),
        'cpu_temp': cdeg(msg.cpu_temp_c),
        'core_voltage': scaled(msg.core_volts, 1000, 0, UINT16_MAX),
        # PiStats.THROTTLED_UNKNOWN is UINT32_MAX, the field's invalid value.
        'throttled': msg.throttled,
        'disk_used': mib(msg.disk_used_bytes, UINT32_MAX),
        'disk_total': mib(msg.disk_total_bytes, UINT32_MAX),
        'uptime': scaled(msg.uptime_s, 1, 0, UINT32_MAX),
    }
