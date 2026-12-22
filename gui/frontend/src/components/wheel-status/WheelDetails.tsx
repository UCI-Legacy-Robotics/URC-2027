import { DataField } from '@renderer/components/ui/DataField'
import { ArcGauge } from '@renderer/components/ui/ArcGauge'
import { DetailHeader } from '@renderer/components/ui/DetailHeader'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { EventLog, type EventLogEntry } from '@renderer/components/ui/EventLog'
import { StatusPill, type StatusTone } from '@renderer/components/ui/StatusPill'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { Wheel, WheelName, WheelSample } from '@renderer/data/telemetryTypes'
import type { WheelLogEntry } from '@renderer/data/wheelLog'
import type { Freshness } from '@renderer/lib/freshness'
import {
  canStateLabels,
  canStateMeanings,
  canStateTones,
  controlModeLabels,
  fullScale,
  motorStateLabels,
  motorStateTones,
  currentTone,
  errorLabels,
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
          value: (s) => wheel(s)?.speedMS ?? null,
          color: 'fg-strong'
        }
      ]
    },
    {
      title: 'Wheel',
      unit: 'rev/s',
      digits: 2,
      minSpan: 0.3,
      lines: [{ label: 'wheel', value: (s) => wheel(s)?.velocityRevS ?? null, color: 'ok' }]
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

/** This wheel's entries in `log`, newest first. */
function logEntries(name: WheelName, log: WheelLogEntry[]): EventLogEntry[] {
  return log
    .filter((entry) => entry.wheel === name)
    .reverse()
    .map((entry) => ({
      key: `${entry.flag}-${entry.setAt}`,
      ...(entry.kind === 'error'
        ? { text: errorLabels[entry.flag], tone: 'fault' as const }
        : { text: warningLabels[entry.flag], tone: 'caution' as const }),
      at: entry.setAt,
      clearedAt: entry.clearedAt
    }))
}

/** Gauges are green unless the controller flags the value; the gray neutral ring reads as off. */
function gaugeTone(tone: StatusTone | undefined): StatusTone {
  return tone === undefined || tone === 'neutral' ? 'ok' : tone
}

/**
 * One wheel's detail modal: every value its controller reports and graphs of them, beside a log
 * of the errors and warnings it has set this session.
 */
export function WheelDetails({
  name,
  wheel,
  freshness,
  ageMs,
  history,
  log
}: {
  name: WheelName
  wheel: Wheel | undefined
  freshness: Freshness
  ageMs: number | undefined
  history: WheelSample[]
  log: WheelLogEntry[]
}): React.JSX.Element {
  const pill = wheelPill(wheel)
  const reporting = wheel?.reporting === true
  return (
    <DialogContent className="max-w-4xl">
      <DetailHeader
        title={`${wheelLabels[name].long} wheel`}
        actions={
          freshness === 'live' ? (
            <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
          ) : (
            <FreshnessPill freshness={freshness} ageMs={ageMs} />
          )
        }
      >
        {wheel && (
          <span className="sr-only">
            Motor controller status of the {wheelLabels[name].long.toLowerCase()} wheel
          </span>
        )}
      </DetailHeader>

      <div className="flex min-h-0 gap-3 overflow-y-auto p-3">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <StaleDim stale={freshness === 'stale'} className="flex flex-col gap-4">
            {wheel && !reporting && (
              <StatusNote tone="caution">
                The rover has had no status from this controller for 0.5 s.
              </StatusNote>
            )}
            <div className="flex items-start gap-6">
              <div className="grid flex-1 grid-cols-4 gap-2">
                <ArcGauge
                  label="Speed"
                  value={wheel?.speedMS}
                  max={fullScale.speedMS}
                  unit="m/s"
                  digits={2}
                  centered
                />
                <ArcGauge
                  label="Wheel"
                  value={wheel?.velocityRevS}
                  max={fullScale.wheelRevS}
                  unit="rev/s"
                  digits={2}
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
            {wheel?.canState && canStateMeanings[wheel.canState] && (
              <StatusNote tone={canStateTones[wheel.canState]}>
                CAN {canStateLabels[wheel.canState].toLowerCase()}:{' '}
                {canStateMeanings[wheel.canState]}
              </StatusNote>
            )}
          </StaleDim>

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
        {/* Out of the flow, so the log scrolls within the height of the gauges and graphs. */}
        <div className="relative w-56 shrink-0">
          <EventLog
            title="Errors and warnings"
            entries={logEntries(name, log)}
            empty="None this session"
            className="absolute inset-0"
          />
        </div>
      </div>
    </DialogContent>
  )
}
