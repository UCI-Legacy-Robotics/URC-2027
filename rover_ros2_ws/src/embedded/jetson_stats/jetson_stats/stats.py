"""Convert a jtop sample to a JetsonStats message."""

import math
import shutil

from rover_interfaces.msg import JetsonStats

NAN = math.nan


def _temp(temperature, name):
    for key, sensor in temperature.items():
        if key.lower() == name and sensor.get('online', True):
            return float(sensor['temp'])
    return NAN


def _core_percent(core):
    if not core.get('online', False) or 'idle' not in core:
        return NAN
    return 100.0 - core['idle']


def fill(msg: JetsonStats, jetson, disk_path='/') -> JetsonStats:
    """Fill msg from a running jtop instance. Leaves msg.header to the caller."""
    cpu = jetson.cpu
    msg.cpu_core_percent = [_core_percent(core) for core in cpu.get('cpu', [])]
    online = [p for p in msg.cpu_core_percent if not math.isnan(p)]
    msg.cpu_percent = sum(online) / len(online) if online else NAN

    gpus = list(jetson.gpu.values())
    msg.gpu_percent = float(gpus[0]['status']['load']) if gpus else NAN

    # jtop reports memory in KiB.
    ram = jetson.memory.get('RAM', {})
    swap = jetson.memory.get('SWAP', {})
    msg.ram_used_bytes = int(ram.get('used', 0) * 1024)
    msg.ram_total_bytes = int(ram.get('tot', 0) * 1024)
    msg.swap_used_bytes = int(swap.get('used', 0) * 1024)
    msg.swap_total_bytes = int(swap.get('tot', 0) * 1024)

    msg.cpu_temp_c = _temp(jetson.temperature, 'cpu')
    msg.gpu_temp_c = _temp(jetson.temperature, 'gpu')
    msg.tj_temp_c = _temp(jetson.temperature, 'tj')

    # jtop reports power in mW.
    total = jetson.power.get('tot', {})
    msg.power_w = total['power'] / 1000.0 if 'power' in total else NAN

    fans = [fan for fan in jetson.fan.values() if fan.get('speed')]
    msg.fan_percent = float(fans[0]['speed'][0]) if fans else NAN

    disk = shutil.disk_usage(disk_path)
    msg.disk_used_bytes = disk.used
    msg.disk_total_bytes = disk.total

    stats = jetson.stats
    msg.nvpmodel = str(stats.get('nvp model', ''))
    msg.jetson_clocks = stats.get('jetson_clocks') == 'ON'
    msg.uptime_s = jetson.uptime.total_seconds()
    return msg
