import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { ArcGauge } from '@renderer/components/ui/ArcGauge'
import { Banner } from '@renderer/components/ui/Banner'
import { StatusPill, type StatusTone } from '@renderer/components/ui/StatusPill'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { Wheel, WheelName, WheelSample } from '@renderer/data/telemetryTypes'
import { formatAge } from '@renderer/lib/format'
import {
  canStateLabels,
  canStateTones,
  controlModeLabels,
  fullScale,
  motorStateLabels,
  motorStateTones,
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

/** Gauges are green unless the controller flags the value; the gray neutral ring reads as off. */
function gaugeTone(tone: StatusTone | undefined): StatusTone {
  return tone === undefined || tone === 'neutral' ? 'ok' : tone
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
            <Banner tone="fault" title={errors.length === 1 ? 'Error' : 'Errors'}>
              {errors.map((error) => errorLabels[error]).join(', ')}
            </Banner>
          )}
          {warnings.length > 0 && (
            <Banner tone="caution" title={warnings.length === 1 ? 'Warning' : 'Warnings'}>
              {warnings.map((warning) => warningLabels[warning]).join(', ')}
            </Banner>
          )}
          {!reporting && (
            <p className="text-xs text-fg-muted">
              {wheel
                ? 'The rover has had no status from this controller for 0.5 s.'
                : 'No status from the rover yet.'}
            </p>
          )}
          <div className="flex items-start gap-6">
            <div className="grid flex-1 grid-cols-4 gap-2">
              <ArcGauge
                label="Speed"
                value={wheel && groundSpeed(wheel)}
                max={fullScale.speedMS}
                unit="m/s"
                digits={2}
                centered
              />
              <ArcGauge
                label="Wheel"
                value={wheel?.velocityRadS}
                max={fullScale.wheelRadS}
                unit="rad/s"
                digits={1}
                centered
              />
              <ArcGauge
                label="Current"
                value={wheel?.currentA}
                max={fullScale.currentA}
                unit="A"
                digits={1}
                tone={gaugeTone(wheel && currentTone(wheel))}
              />
              <ArcGauge
                label="Temp"
                value={wheel?.tempC}
                max={fullScale.tempC}
                unit="°C"
                tone={gaugeTone(wheel && tempTone(wheel))}
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <DataField
                label="State"
                value={
                  wheel?.motorState && (
                    <StatusPill tone={motorStateTones[wheel.motorState]}>
                      {motorStateLabels[wheel.motorState]}
                    </StatusPill>
                  )
                }
              />
              <DataField
                label="Mode"
                value={
                  wheel?.controlMode && (
                    <StatusPill>{controlModeLabels[wheel.controlMode]}</StatusPill>
                  )
                }
              />
              <DataField
                label="CAN"
                value={
                  wheel?.canState && (
                    <StatusPill tone={canStateTones[wheel.canState]}>
                      {canStateLabels[wheel.canState]}
                    </StatusPill>
                  )
                }
              />
            </div>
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
