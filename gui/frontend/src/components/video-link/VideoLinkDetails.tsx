import { DataField } from '@renderer/components/ui/DataField'
import { marginTone } from '@renderer/lib/level'
import { DetailHeader } from '@renderer/components/ui/DetailHeader'
import { DetailSection, HeaderField } from '@renderer/components/ui/DetailSection'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { Uptime } from '@renderer/components/ui/Uptime'
import { DialogContent } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type {
  VideoLinkDirection,
  VideoRadioEnd,
  VideoRadioSample
} from '@renderer/data/telemetryTypes'
import type { VideoLinkData } from './VideoLink'
import { formatMcs, shownLink, stateLabel, stateTone, usagePercent } from './format'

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
      <DataField label="Rate" value={formatMcs(direction)} />
      <DataField label="Score" value={direction?.linkScore} />
    </div>
  )
}

/** The 5 GHz link detail modal: both ends and both directions plus graphs of the last minute. */
export function VideoLinkDetails({ data }: { data: VideoLinkData | undefined }): React.JSX.Element {
  const status = data?.status
  const { freshness, link, ageMs } = shownLink(data)
  return (
    <DialogContent className="max-w-5xl">
      <DetailHeader
        title="5 GHz link"
        actions={
          <>
            <FreshnessPill freshness={freshness} ageMs={ageMs} />
            {freshness === 'live' && status && status.state !== 'ok' && (
              <StatusPill tone={stateTone[status.state]}>{stateLabel[status.state]}</StatusPill>
            )}
          </>
        }
      >
        {link ? (
          <>
            <HeaderField label="Channel">{link.frequencyMhz ?? '—'} MHz</HeaderField>
            <HeaderField label="Width">{link.channelWidthMhz ?? '—'} MHz</HeaderField>
            <HeaderField label="Linked">
              {link.linkUptimeS === null ? (
                '—'
              ) : (
                <Uptime
                  key={link.linkUptimeS}
                  seconds={link.linkUptimeS}
                  running={freshness === 'live'}
                />
              )}
            </HeaderField>
          </>
        ) : (
          status?.detail && (
            <StatusNote tone={stateTone[status.state]} className="truncate">
              {status.detail}
            </StatusNote>
          )
        )}
      </DetailHeader>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        <StaleDim
          stale={freshness === 'stale' || freshness === 'lost'}
          className="grid grid-cols-2 gap-x-6 gap-y-4"
        >
          <DetailSection title="Base radio hears">
            <End end={link?.base} />
          </DetailSection>
          <DetailSection title="Rover radio hears">
            <End end={link?.rover} />
          </DetailSection>
          <DetailSection title="Rover to base (video)">
            <Direction direction={link?.roverToBase} />
          </DetailSection>
          <DetailSection title="Base to rover">
            <Direction direction={link?.baseToRover} />
          </DetailSection>
          <DetailSection title={link?.roverRadio.model ?? 'Rover radio'}>
            <div className="grid grid-cols-5 items-center gap-2">
              <RingGauge label="CPU" percent={link?.roverRadio.cpuPercent} />
              <DataField label="Temp" value={link?.roverRadio.temperatureC} unit="°C" />
              <DataField
                label="Uptime"
                value={
                  link?.roverRadio.uptimeS == null ? null : (
                    <Uptime
                      key={link.roverRadio.uptimeS}
                      seconds={link.roverRadio.uptimeS}
                      running={freshness === 'live'}
                    />
                  )
                }
                className="col-span-2"
              />
            </div>
          </DetailSection>
        </StaleDim>

        <DetailSection title="Last minute">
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
        </DetailSection>
      </div>
    </DialogContent>
  )
}
