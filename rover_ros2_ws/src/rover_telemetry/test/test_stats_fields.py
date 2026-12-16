import math

from rover_interfaces.msg import JetsonStats, PiStats

from rover_telemetry import rover_dialect
from rover_telemetry.jetson_stats import jetson_stats_fields
from rover_telemetry.pi_stats import pi_stats_fields

MIB = 1 << 20


def _round_trip(encode, fields):
    """Encode fields with the generated dialect and decode them again."""
    mav = rover_dialect.MAVLink(None)
    frame = encode(mav, **fields).pack(mav)
    return rover_dialect.MAVLink(None).decode(bytearray(frame))


def _pi_stats():
    msg = PiStats()
    msg.cpu_percent = 25.4
    msg.cpu_core_percent = [50.0, 0.0, 3.0, 48.6]
    msg.cpu_freq_mhz = 1500.0
    msg.ram_used_bytes = 729 * MIB
    msg.ram_total_bytes = 7802 * MIB
    msg.cpu_temp_c = 44.3
    msg.core_volts = 0.914
    msg.throttled = 0x50005
    msg.disk_used_bytes = 6013 * MIB
    msg.disk_total_bytes = 59362 * MIB
    msg.uptime_s = 2888.47
    return msg


def test_pi_stats_round_trip():
    sent = _round_trip(lambda mav, **f: mav.pi_stats_encode(**f),
                       pi_stats_fields(_pi_stats(), rover_dialect.ROVER_PI_CAN))

    assert sent.get_type() == 'PI_STATS'
    assert sent.pi_id == rover_dialect.ROVER_PI_CAN
    assert sent.cpu_load == 25
    assert sent.cpu_core_load == [50, 0, 3, 49]
    assert sent.cpu_freq == 1500
    assert (sent.ram_used, sent.ram_total) == (729, 7802)
    assert sent.cpu_temp == 4430
    assert sent.core_voltage == 914
    assert sent.throttled == 0x50005
    assert (sent.disk_used, sent.disk_total) == (6013, 59362)
    assert sent.uptime == 2888


def test_pi_stats_unread_values_are_invalid():
    msg = PiStats()
    msg.cpu_percent = math.nan
    msg.cpu_core_percent = [math.nan, 10.0]
    msg.cpu_freq_mhz = math.nan
    msg.cpu_temp_c = math.nan
    msg.core_volts = math.nan
    msg.throttled = PiStats.THROTTLED_UNKNOWN
    msg.uptime_s = math.nan

    fields = pi_stats_fields(msg, rover_dialect.ROVER_PI_TELEM)

    assert fields['cpu_load'] == 0xFF
    assert fields['cpu_core_load'] == [0xFF, 10, 0xFF, 0xFF]
    assert fields['cpu_freq'] == 0xFFFF
    assert fields['cpu_temp'] == 0x7FFF
    assert fields['core_voltage'] == 0xFFFF
    assert fields['throttled'] == 0xFFFFFFFF
    assert fields['uptime'] == 0xFFFFFFFF


def test_jetson_stats_round_trip():
    msg = JetsonStats()
    msg.cpu_percent = 12.0
    msg.cpu_core_percent = [10.0, 14.0, math.nan]
    msg.gpu_percent = 30.0
    msg.ram_used_bytes = 3000 * MIB
    msg.ram_total_bytes = 7620 * MIB
    msg.cpu_temp_c = 55.5
    msg.gpu_temp_c = 54.0
    msg.tj_temp_c = 57.25
    msg.power_w = 9.876
    msg.fan_percent = math.nan
    msg.disk_used_bytes = 40000 * MIB
    msg.disk_total_bytes = 230000 * MIB
    msg.nvpmodel = 'MAXN_SUPER'
    msg.jetson_clocks = True
    msg.uptime_s = 1234.9

    sent = _round_trip(lambda mav, **f: mav.jetson_stats_encode(**f), jetson_stats_fields(msg))

    assert sent.cpu_core_load == [10, 14, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]
    assert sent.gpu_load == 30
    assert sent.tj_temp == 5725
    assert sent.power == 9876
    assert sent.fan == 0xFF
    assert sent.nvpmodel == 'MAXN_SUPER'
    assert sent.jetson_clocks == 1
    assert sent.uptime == 1234
