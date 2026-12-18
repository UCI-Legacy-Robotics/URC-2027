import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { Wheel, WheelName, WheelSample } from '@renderer/data/telemetryTypes'
import { formatAge } from '@renderer/lib/format'
import {
  canStateLabels,
  controlModeLabels,
  currentTone,
  errorLabels,
  groundSpeed,
  tempTone,
  warningLabels,
  wheelLabels,
  wheelPill
} from './format'

/** The graphs show all the history the store keeps. */
const windowSeconds = historyMs / 1000

function sampleTime(sample: WheelSample): number {
  return sample.receivedAt / 1000
}

function charts(name: WheelName): ChartSpec<WheelSample>[] {
  const wheel = (sample: WheelSample): Wheel | undefined =>
    sample.status.wheels.find((w) => w.wheel === name)
  return [
    {
      title: 'Speed',
      unit: 'm/s',
      digits: 2,
      minSpan: 0.2,
      lines: [
        {
          label: 'ground',
          value: (s) => {
            const w = wheel(s)
            return w ? groundSpeed(w) : null
          },
          color: 'fg-strong'
        }
      ]
    },
    {
      title: 'Wheel',
      unit: 'rad/s',
      digits: 2,
      minSpan: 2,
      lines: [{ label: 'wheel', value: (s) => wheel(s)?.velocityRadS ?? null, color: 'ok' }]
    },
    {
      title: 'Current',
      unit: 'A',
      digits: 1,
      minSpan: 1,
      zeroBased: true,
      lines: [{ label: 'motor', value: (s) => wheel(s)?.currentA ?? null, color: 'primary' }]
    },
    {
      title: 'Temp',
      unit: '°C',
      digits: 1,
      minSpan: 2,
      lines: [{ label: 'controller', value: (s) => wheel(s)?.tempC ?? null, color: 'caution' }]
    }
  ]
}

/** Built once per wheel: the charts rebuild whenever their spec changes identity. */
const wheelCharts = Object.fromEntries(
  (Object.keys(wheelLabels) as WheelName[]).map((name) => [name, charts(name)])
) as Record<WheelName, ChartSpec<WheelSample>[]>

/** A full-width strip listing the flags that are set. */
function FlagBanner({
  title,
  flags,
  tone
}: {
  title: string
  flags: string[]
  tone: 'fault' | 'caution'
}): React.JSX.Element {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-baseline gap-x-3 gap-y-1 border px-2 py-1.5 text-xs',
        tone === 'fault'
          ? 'border-fault bg-fault/10 text-fault'
          : 'border-caution bg-caution/10 text-caution'
      )}
    >
      <span className="tracking-wider uppercase">{title}</span>
      <span className="font-mono">{flags.join(', ')}</span>
    </div>
  )
}

/** One wheel's detail modal: every value its controller reports, its flags and graphs. */
export function WheelDetails({
  name,
  wheel,
  stale,
  ageMs,
  history
}: {
  name: WheelName
  wheel: Wheel | undefined
  stale: boolean
  ageMs: number | undefined
  history: WheelSample[]
}): React.JSX.Element {
  const pill = wheelPill(wheel)
  const reporting = wheel?.reporting === true
  const errors = wheel?.errors ?? []
  const warnings = wheel?.warnings ?? []
  return (
    <DialogContent className="max-w-4xl">
      <div className="flex h-8 items-center gap-4 border-b border-border pr-12 pl-3">
        <DialogTitle>{wheelLabels[name].long} wheel</DialogTitle>
        <DialogDescription className="sr-only">
          Motor controller status of the {wheelLabels[name].long.toLowerCase()} wheel
        </DialogDescription>
        <div className="ml-auto flex items-center gap-1.5">
          {stale && ageMs !== undefined ? (
            <StatusPill tone="caution">Stale {formatAge(ageMs)}</StatusPill>
          ) : (
            <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        <div className={cn('flex flex-col gap-4', stale && 'opacity-50')}>
          {errors.length > 0 && (
            <FlagBanner
              title={errors.length === 1 ? 'Error' : 'Errors'}
              flags={errors.map((error) => errorLabels[error])}
              tone="fault"
            />
          )}
          {warnings.length > 0 && (
            <FlagBanner
              title={warnings.length === 1 ? 'Warning' : 'Warnings'}
              flags={warnings.map((warning) => warningLabels[warning])}
              tone="caution"
            />
          )}
          {!reporting && (
            <p className="text-xs text-fg-muted">
              {wheel
                ? 'The rover has had no status from this controller for 0.5 s.'
                : 'No status from the rover yet.'}
            </p>
          )}
          <div className="grid grid-cols-7 gap-2">
            <DataField label="Speed" value={wheel && groundSpeed(wheel)?.toFixed(2)} unit="m/s" />
            <DataField label="Wheel" value={wheel?.velocityRadS?.toFixed(2)} unit="rad/s" />
            <DataField
              label="Current"
              value={wheel?.currentA?.toFixed(2)}
              unit="A"
              tone={wheel ? currentTone(wheel) : 'neutral'}
            />
            <DataField
              label="Temp"
              value={wheel?.tempC?.toFixed(1)}
              unit="°C"
              tone={wheel ? tempTone(wheel) : 'neutral'}
            />
            <DataField label="State" value={wheel?.motorState?.toUpperCase()} />
            <DataField
              label="Mode"
              value={wheel?.controlMode && controlModeLabels[wheel.controlMode]}
            />
            <DataField
              label="CAN"
              value={wheel?.canState && canStateLabels[wheel.canState]}
              tone={
                wheel?.canState === 'hardBlock'
                  ? 'fault'
                  : wheel?.canState === 'softBlock'
                    ? 'caution'
                    : 'neutral'
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {wheelCharts[name].map((spec) => (
            <TimeSeriesChart
              key={spec.title}
              spec={spec}
              samples={history}
              time={sampleTime}
              windowSeconds={windowSeconds}
              syncKey={`wheel-${name}`}
              className="aspect-video border border-border bg-panel"
            />
          ))}
        </div>
      </div>
    </DialogContent>
  )
}
