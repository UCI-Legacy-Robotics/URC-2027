"""Read a Raspberry Pi 4's stats from /proc, /sys and vcgencmd into a PiStats message."""

import math
import os
import shutil
import subprocess

from rover_interfaces.msg import PiStats

NAN = math.nan
VCGENCMD_TIMEOUT_S = 1.0
_READ_ERRORS = (OSError, ValueError, IndexError, KeyError, subprocess.SubprocessError)


def _cpu_times(proc):
    """Return {'cpu': (idle, total), 'cpu0': ..., ...} from /proc/stat."""
    times = {}
    with open(os.path.join(proc, 'stat')) as f:
        for line in f:
            if not line.startswith('cpu'):
                break
            name, *fields = line.split()
            # user nice system idle iowait irq softirq steal; guest time is already in user.
            values = [int(v) for v in fields[:8]]
            times[name] = (values[3] + values[4], sum(values))
    return times


def _load_percent(prev, now):
    d_total = now[1] - prev[1]
    if d_total <= 0:
        return NAN
    return 100.0 * (1.0 - (now[0] - prev[0]) / d_total)


def _memory_bytes(proc):
    """Return (ram_used, ram_total, swap_used, swap_total) from /proc/meminfo."""
    kib = {}
    with open(os.path.join(proc, 'meminfo')) as f:
        for line in f:
            key, value = line.split(':', 1)
            kib[key] = int(value.split()[0])
    return (
        (kib['MemTotal'] - kib['MemAvailable']) * 1024, kib['MemTotal'] * 1024,
        (kib['SwapTotal'] - kib['SwapFree']) * 1024, kib['SwapTotal'] * 1024)


def _read_number(path):
    with open(path) as f:
        return float(f.read().split()[0])


class PiStatsReader:
    """Reads one PiStats sample per call. CPU load is the average since the previous call."""

    def __init__(self, proc='/proc', sys='/sys', disk_path='/', vcgencmd='vcgencmd'):
        self.proc = proc
        self.sys = sys
        self.disk_path = disk_path
        self.vcgencmd = vcgencmd
        try:
            self.prev_cpu = _cpu_times(proc)
        except _READ_ERRORS:
            self.prev_cpu = {}

    def fill(self, msg: PiStats) -> list[str]:
        """Fill msg, leaving header and host to the caller. Return what couldn't be read."""
        failed = []

        def read(name, read_fn, fallback):
            try:
                return read_fn()
            except _READ_ERRORS as e:
                failed.append(f'{name} ({e})')
                return fallback

        cpu = read('/proc/stat', lambda: _cpu_times(self.proc), {})
        cores = sorted((n for n in cpu if n != 'cpu'), key=lambda n: int(n[3:]))
        msg.cpu_core_percent = [
            _load_percent(self.prev_cpu[n], cpu[n]) if n in self.prev_cpu else NAN for n in cores]
        msg.cpu_percent = (
            _load_percent(self.prev_cpu['cpu'], cpu['cpu'])
            if 'cpu' in cpu and 'cpu' in self.prev_cpu else NAN)
        if cpu:
            self.prev_cpu = cpu

        msg.cpu_freq_mhz = read(
            'cpu clock',
            lambda: _read_number(os.path.join(
                self.sys, 'devices/system/cpu/cpu0/cpufreq/scaling_cur_freq')) / 1000.0,
            NAN)

        mem = read('/proc/meminfo', lambda: _memory_bytes(self.proc), None)
        if mem:
            (msg.ram_used_bytes, msg.ram_total_bytes,
             msg.swap_used_bytes, msg.swap_total_bytes) = mem

        msg.cpu_temp_c = read(
            'SoC temperature',
            lambda: _read_number(os.path.join(self.sys, 'class/thermal/thermal_zone0/temp'))
            / 1000.0,
            NAN)

        # Prints e.g. "throttled=0x50005".
        msg.throttled = read(
            'vcgencmd get_throttled',
            lambda: int(self._vcgencmd('get_throttled').split('=', 1)[1], 16),
            PiStats.THROTTLED_UNKNOWN)
        # Prints e.g. "volt=0.8600V".
        msg.core_volts = read(
            'vcgencmd measure_volts',
            lambda: float(self._vcgencmd('measure_volts', 'core').split('=', 1)[1].rstrip('V')),
            NAN)

        disk = read('disk usage', lambda: shutil.disk_usage(self.disk_path), None)
        if disk:
            msg.disk_used_bytes = disk.used
            msg.disk_total_bytes = disk.total

        msg.uptime_s = read('/proc/uptime', lambda: _read_number(
            os.path.join(self.proc, 'uptime')), NAN)
        return failed

    def _vcgencmd(self, *args):
        return subprocess.run(
            [self.vcgencmd, *args], capture_output=True, text=True, check=True,
            timeout=VCGENCMD_TIMEOUT_S).stdout.strip()
