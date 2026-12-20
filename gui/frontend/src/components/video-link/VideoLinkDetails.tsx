import { DataField } from '@renderer/components/ui/DataField'
import { formatUptime } from '@renderer/lib/format'
import { marginTone } from '@renderer/lib/level'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type {
  VideoLinkDirection,
  VideoRadioEnd,
  VideoRadioSample
} from '@renderer/data/telemetryTypes'
import type { VideoLinkData } from './VideoLink'
import { formatRate, stateLabel, stateTone, usagePercent } from './format'

const charts: ChartSpec<VideoRadioSample>[] = [
  {
    title: 'Signal',
    unit: 'dBm',
    minSpan: 2,
    lines: [
      { label: 'base', value: (s) => s.status.link?.base.signalDbm ?? null, color: 'fg-strong' },
      { label: 'rover', value: (s) => s.status.link?.rover.signalDbm ?? null, color: 'primary' }
    ]
  },
  {
    title: 'Fade margin',
    unit: 'dB',
    minSpan: 2,
    lines: [
      { label: 'base', value: (s) => s.status.link?.base.marginDb ?? null, color: 'fg-strong' },
      { label: 'rover', value: (s) => s.status.link?.rover.marginDb ?? null, color: 'primary' }
    ]
  },
  {
    title: 'Rover to base',
    unit: 'Mb/s',
    digits: 1,
    zeroBased: true,
    minSpan: 1,
    lines: [
      {
        label: 'video',
        value: (s) => s.status.link?.roverToBase.throughputMbps ?? null,
        color: 'ok'
      },
      {
        label: 'capacity',
        value: (s) => s.status.link?.roverToBase.capacityMbps ?? null,
        color: 'fg-strong'
      }
    ]
  }
]

/** The graphs show all the history the store keeps. */
const windowSeconds = historyMs / 1000

function sampleTime(sample: VideoRadioSample): number {
  return sample.receivedAt / 1000
}

function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs tracking-wider text-fg-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

function HeaderField({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="tracking-wider uppercase">{label}</span>
      <span className="font-mono text-fg-strong">{children}</span>
    </span>
  )
}

function End({ end }: { end: VideoRadioEnd | undefined }): React.JSX.Element {
  return (
    <div className="grid grid-cols-5 gap-2">
      <DataField label="Signal" value={end?.signalDbm} unit="dBm" />
      <DataField label="Noise" value={end?.noiseDbm} unit="dBm" />
      <DataField label="Margin" value={end?.marginDb} unit="dB" tone={marginTone(end?.marginDb)} />
      <DataField label="CINR" value={end?.cinrDb} unit="dB" />
      <DataField label="TX power" value={end?.txPowerDbm} unit="dBm" />
    </div>
  )
}

function Direction({
  direction
}: {
  direction: VideoLinkDirection | undefined
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-5 items-center gap-2">
      <RingGauge label="In use" percent={usagePercent(direction)} />
      <DataField label="Data" value={direction?.throughputMbps?.toFixed(1)} unit="Mb/s" />
      <DataField label="Capacity" value={direction?.capacityMbps?.toFixed(0)} unit="Mb/s" />
      <DataField label="Rate" value={formatRate(direction)} />
      <DataField label="Score" value={direction?.linkScore} />
    </div>
  )
}

/** The 5 GHz link detail modal: both ends and both directions plus graphs of the last minute. */
export function VideoLinkDetails({ data }: { data: VideoLinkData | undefined }): React.JSX.Element {
  const status = data?.status
  const link = status?.link ?? undefined
  return (
    <DialogContent className="max-w-5xl">
      <div className="flex h-8 items-center gap-4 border-b border-border pr-12 pl-3">
        <DialogTitle>5 GHz link</DialogTitle>
        <DialogDescription asChild>
          <div className="flex min-w-0 items-baseline gap-4">
            {link ? (
              <>
                <HeaderField label="Channel">{link.frequencyMhz ?? '—'} MHz</HeaderField>
                <HeaderField label="Width">{link.channelWidthMhz ?? '—'} MHz</HeaderField>
                <HeaderField label="Linked">
                  {link.linkUptimeS === null ? '—' : formatUptime(link.linkUptimeS)}
                </HeaderField>
              </>
            ) : status?.detail ? (
              <StatusNote tone={stateTone[status.state]} className="truncate">
                {status.detail}
              </StatusNote>
            ) : (
              'No data from the base radio'
            )}
          </div>
        </DialogDescription>
        {status && (
          <StatusPill tone={stateTone[status.state]} className="ml-auto">
            {stateLabel[status.state]}
          </StatusPill>
        )}
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        <div className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Section title="Base radio hears">
            <End end={link?.base} />
          </Section>
          <Section title="Rover radio hears">
            <End end={link?.rover} />
          </Section>
          <Section title="Rover to base (video)">
            <Direction direction={link?.roverToBase} />
          </Section>
          <Section title="Base to rover">
            <Direction direction={link?.baseToRover} />
          </Section>
          <Section title={link?.roverRadio.model ?? 'Rover radio'}>
            <div className="grid grid-cols-5 items-center gap-2">
              <RingGauge label="CPU" percent={link?.roverRadio.cpuPercent} />
              <DataField label="Temp" value={link?.roverRadio.temperatureC} unit="°C" />
              <DataField
                label="Up"
                value={
                  link?.roverRadio.uptimeS == null ? null : formatUptime(link.roverRadio.uptimeS)
                }
                className="col-span-2"
              />
            </div>
          </Section>
        </div>

        <section className="flex flex-col gap-2">
          <h3 className="text-xs tracking-wider text-fg-muted uppercase">Last minute</h3>
          <div className="grid grid-cols-2 gap-2">
            {charts.map((spec) => (
              <TimeSeriesChart
                key={spec.title}
                spec={spec}
                samples={data?.history ?? []}
                time={sampleTime}
                windowSeconds={windowSeconds}
                syncKey="video-link"
                className="aspect-video border border-border bg-panel"
              />
            ))}
          </div>
        </section>
      </div>
    </DialogContent>
  )
}
