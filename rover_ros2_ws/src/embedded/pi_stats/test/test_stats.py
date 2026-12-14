import math

from rover_interfaces.msg import PiStats

from pi_stats.stats import PiStatsReader

STAT_BEFORE = """\
cpu  100 0 100 800 0 0 0 0 0 0
cpu0 25 0 25 200 0 0 0 0 0 0
cpu1 25 0 25 200 0 0 0 0 0 0
intr 12345
"""
# cpu0 busy 50 of 100 jiffies, cpu1 idle the whole time.
STAT_AFTER = """\
cpu  150 0 100 950 0 0 0 0 0 0
cpu0 75 0 25 250 0 0 0 0 0 0
cpu1 25 0 25 300 0 0 0 0 0 0
intr 12345
"""
MEMINFO = """\
MemTotal:        3884096 kB
MemFree:          100000 kB
MemAvailable:    2884096 kB
SwapTotal:       1048576 kB
SwapFree:         524288 kB
"""


def _fake_pi(tmp_path, vcgencmd_script):
    proc = tmp_path / 'proc'
    sys = tmp_path / 'sys'
    proc.mkdir()
    (proc / 'stat').write_text(STAT_BEFORE)
    (proc / 'meminfo').write_text(MEMINFO)
    (proc / 'uptime').write_text('12345.67 40000.00\n')
    freq = sys / 'devices/system/cpu/cpu0/cpufreq'
    freq.mkdir(parents=True)
    (freq / 'scaling_cur_freq').write_text('1500000\n')
    zone = sys / 'class/thermal/thermal_zone0'
    zone.mkdir(parents=True)
    (zone / 'temp').write_text('48650\n')
    vcgencmd = tmp_path / 'vcgencmd'
    vcgencmd.write_text('#!/bin/sh\n' + vcgencmd_script)
    vcgencmd.chmod(0o755)
    return PiStatsReader(proc=str(proc), sys=str(sys), disk_path=str(tmp_path),
                         vcgencmd=str(vcgencmd)), proc


VCGENCMD_OK = """\
case "$1" in
  get_throttled) echo throttled=0x50005 ;;
  measure_volts) echo volt=0.8600V ;;
esac
"""


def test_reads_every_stat(tmp_path):
    reader, proc = _fake_pi(tmp_path, VCGENCMD_OK)
    (proc / 'stat').write_text(STAT_AFTER)
    msg = PiStats()

    assert reader.fill(msg) == []

    assert list(msg.cpu_core_percent) == [50.0, 0.0]
    assert msg.cpu_percent == 25.0
    assert msg.cpu_freq_mhz == 1500.0
    assert msg.ram_total_bytes == 3884096 * 1024
    assert msg.ram_used_bytes == 1000000 * 1024
    assert msg.swap_total_bytes == 1048576 * 1024
    assert msg.swap_used_bytes == 524288 * 1024
    assert math.isclose(msg.cpu_temp_c, 48.65, rel_tol=1e-6)
    assert msg.throttled == 0x50005
    assert math.isclose(msg.core_volts, 0.86, rel_tol=1e-6)
    assert msg.disk_total_bytes > 0
    assert math.isclose(msg.uptime_s, 12345.67)


def test_no_load_without_a_previous_sample(tmp_path):
    reader, proc = _fake_pi(tmp_path, VCGENCMD_OK)
    reader.prev_cpu = {}
    msg = PiStats()

    reader.fill(msg)

    assert math.isnan(msg.cpu_percent)
    assert all(math.isnan(p) for p in msg.cpu_core_percent)


def test_failed_reads_are_reported_and_marked_invalid(tmp_path):
    reader, proc = _fake_pi(tmp_path, 'exit 1\n')
    (proc / 'meminfo').write_text('MemTotal: 100 kB\n')
    msg = PiStats()

    failed = reader.fill(msg)

    assert len(failed) == 3
    assert msg.throttled == PiStats.THROTTLED_UNKNOWN
    assert math.isnan(msg.core_volts)
    assert msg.ram_total_bytes == 0


def test_missing_vcgencmd_is_reported(tmp_path):
    reader, _ = _fake_pi(tmp_path, VCGENCMD_OK)
    reader.vcgencmd = str(tmp_path / 'missing')
    msg = PiStats()

    failed = reader.fill(msg)

    assert [f.split(' (')[0] for f in failed] == [
        'vcgencmd get_throttled', 'vcgencmd measure_volts']
