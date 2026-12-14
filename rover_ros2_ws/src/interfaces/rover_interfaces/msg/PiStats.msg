# Raspberry Pi 4 load, memory, temperature and throttling. Published by pi_stats.
# Any float that couldn't be read is NaN.

std_msgs/Header header

string host                      # which Pi, e.g. radio_pi, can_pi

float32 cpu_percent              # mean over cores
float32[] cpu_core_percent       # one per core
float32 cpu_freq_mhz             # current ARM clock; drops when the Pi throttles

uint64 ram_used_bytes
uint64 ram_total_bytes
uint64 swap_used_bytes
uint64 swap_total_bytes

float32 cpu_temp_c               # SoC, the Pi 4's only sensor
float32 core_volts
uint32 throttled                 # raw vcgencmd get_throttled bitmask; THROTTLED_UNKNOWN if unread

uint64 disk_used_bytes           # root filesystem
uint64 disk_total_bytes
float64 uptime_s

uint32 THROTTLED_UNKNOWN = 4294967295
