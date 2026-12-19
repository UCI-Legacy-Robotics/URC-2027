import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { DetailSection, HeaderField } from '@renderer/components/ui/DetailSection'
import { ProgressBar } from '@renderer/components/ui/ProgressBar'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { Uptime } from '@renderer/components/ui/Uptime'
import { UsageBar } from '@renderer/components/ui/UsageBar'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { PiName, PiSample, PiStats, PiThrottleFlags } from '@renderer/data/telemetryTypes'
import { formatAge } from '@renderer/lib/format'
import type { PiData } from './PiStats'
import { clockTone, isStale, piTitles, tempTone } from './format'

const charts: ChartSpec<PiSample>[] = [
  {
    title: 'SoC temp',
    unit: '°C',
    digits: 1,
    minSpan: 0.5,
    lines: [{ label: 'SoC', value: (s) => s.stats.cpuTempC, color: 'caution' }]
  },
  {
    title: 'Clock',
    unit: 'MHz',
    digits: 0,
    minSpan: 100,
    lines: [{ label: 'ARM', value: (s) => s.stats.cpuFreqMHz, color: 'fg-strong' }]
  },
  {
    title: 'CPU load',
    unit: '%',
    digits: 0,
    minSpan: 5,
    range: () => [0, 100],
    lines: [{ label: 'mean', value: (s) => s.stats.cpuPercent, color: 'ok' }]
  }
]

/** The graphs show all the history the store keeps. */
const windowSeconds = historyMs / 1000

function sampleTime(sample: PiSample): number {
  return sample.receivedAt / 1000
}

const flagRows: { flag: keyof PiThrottleFlags; label: string; tone: 'fault' | 'caution' }[] = [
  { flag: 'underVoltage', label: 'Under-voltage', tone: 'fault' },
  { flag: 'freqCapped', label: 'Freq capped', tone: 'caution' },
  { flag: 'throttled', label: 'Throttled', tone: 'caution' },
  { flag: 'softTempLimit', label: 'Soft temp limit', tone: 'caution' }
]

/** Each throttle condition, now and since boot. Set now is colored; set earlier is bright. */
function ThrottleTable({ stats }: { stats: PiStats }): React.JSX.Element {
  const throttle = stats.throttle
  if (!throttle) {
    return <p className="font-mono text-xs text-fg-muted">unknown: vcgencmd not read</p>
  }
  return (
    <div className="grid grid-cols-[1fr_auto_auto] gap-x-6 gap-y-1 text-xs">
      <span />
      <span className="tracking-wider text-fg-muted uppercase">Now</span>
      <span className="tracking-wider text-fg-muted uppercase">Since boot</span>
      {flagRows.map(({ flag, label, tone }) => (
        <div key={flag} className="contents">
          <span className="text-fg">{label}</span>
          <span
            className={cn(
              'font-mono',
              throttle.now[flag]
                ? tone === 'fault'
                  ? 'text-fault'
                  : 'text-caution'
                : 'text-fg-muted'
            )}
          >
            {throttle.now[flag] ? 'yes' : 'no'}
          </span>
          <span
            className={cn(
              'font-mono',
              throttle.sinceBoot[flag] ? 'text-fg-strong' : 'text-fg-muted'
            )}
          >
            {throttle.sinceBoot[flag] ? 'yes' : 'no'}
          </span>
        </div>
      ))}
    </div>
  )
}

/** One Pi's detail modal: every value plus the last minute as graphs. */
export function PiDetails({
  pi,
  data
}: {
  pi: PiName
  data: PiData | undefined
}): React.JSX.Element {
  const stats = data?.stats
  const stale = isStale(data)
  return (
    <DialogContent className="max-w-4xl">
      <div className="flex h-8 items-center gap-4 border-b border-border pr-12 pl-3">
        <DialogTitle>{piTitles[pi]}</DialogTitle>
        <DialogDescription asChild>
          <div className="flex min-w-0 items-baseline gap-4">
            {stats ? (
              <HeaderField label="Uptime">
                {stats.uptimeS === null ? (
                  '—'
                ) : (
                  <Uptime key={stats.uptimeS} seconds={stats.uptimeS} running={!stale} />
                )}
              </HeaderField>
            ) : (
              'No data from this Pi yet'
            )}
          </div>
        </DialogDescription>
        {stale && data?.ageMs !== undefined && (
          <StatusPill tone="caution" className="ml-auto">
            Stale {formatAge(data.ageMs)}
          </StatusPill>
        )}
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        {stats && (
          <div className={cn('grid grid-cols-2 gap-x-6 gap-y-4', stale && 'opacity-50')}>
            <DetailSection title="Load">
              <div className="flex items-start gap-4">
                <RingGauge label="CPU" percent={stats.cpuPercent} />
                <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
                  {stats.cpuCorePercent.map((percent, core) => (
                    <div key={core} className="flex items-center gap-1.5 font-mono text-xs">
                      <span className="w-3 text-fg-muted">{core}</span>
                      <span className="w-9 text-right text-fg">
                        {percent === null ? '—' : `${percent} %`}
                      </span>
                      <ProgressBar percent={percent} className="flex-1" />
                    </div>
                  ))}
                </div>
              </div>
            </DetailSection>

            <DetailSection title="Temperature and clock">
              <div className="grid grid-cols-3 items-center gap-2">
                <DataField
                  label="SoC"
                  value={stats.cpuTempC?.toFixed(1)}
                  unit="°C"
                  tone={tempTone(stats.cpuTempC)}
                />
                <DataField
                  label="Clock"
                  value={stats.cpuFreqMHz}
                  unit="MHz"
                  tone={clockTone(stats)}
                />
                <DataField label="Core" value={stats.coreVolts?.toFixed(3)} unit="V" />
              </div>
            </DetailSection>

            <DetailSection title="Power and throttling">
              <ThrottleTable stats={stats} />
            </DetailSection>

            <DetailSection title="Memory and storage">
              <UsageBar label="RAM" usedMiB={stats.ramUsedMiB} totalMiB={stats.ramTotalMiB} />
              <UsageBar label="Swap" usedMiB={stats.swapUsedMiB} totalMiB={stats.swapTotalMiB} />
              <UsageBar label="Disk" usedMiB={stats.diskUsedMiB} totalMiB={stats.diskTotalMiB} />
            </DetailSection>
          </div>
        )}

        <DetailSection title="Last minute">
          <div className="grid grid-cols-2 gap-2">
            {charts.map((spec) => (
              <TimeSeriesChart
                key={spec.title}
                spec={spec}
                samples={data?.history ?? []}
                time={sampleTime}
                windowSeconds={windowSeconds}
                syncKey={`pi-stats-${pi}`}
                className="aspect-video border border-border bg-panel"
              />
            ))}
          </div>
        </DetailSection>
      </div>
    </DialogContent>
  )
}
