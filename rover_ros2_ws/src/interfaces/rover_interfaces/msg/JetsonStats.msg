# Jetson load, memory, temperatures and power, from jtop. Published by jetson_stats.
# Any float that jtop doesn't report is NaN.

std_msgs/Header header

float32 cpu_percent              # mean over online cores
float32[] cpu_core_percent       # one per core; NaN for an offline core
float32 gpu_percent

uint64 ram_used_bytes
uint64 ram_total_bytes
uint64 swap_used_bytes
uint64 swap_total_bytes

float32 cpu_temp_c
float32 gpu_temp_c
float32 tj_temp_c                # hottest junction; thermal throttling acts on this

float32 power_w                  # total module input
float32 fan_percent

uint64 disk_used_bytes           # root filesystem
uint64 disk_total_bytes

string nvpmodel                  # power mode name, e.g. MAXN_SUPER
bool jetson_clocks
float64 uptime_s
