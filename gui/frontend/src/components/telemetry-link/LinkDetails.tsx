import { DataField } from '@renderer/components/ui/DataField'
import { formatAge } from '@renderer/lib/format'
import { marginTone } from '@renderer/lib/level'
import { DetailHeader } from '@renderer/components/ui/DetailHeader'
import { DetailSection, HeaderField } from '@renderer/components/ui/DetailSection'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { LinkSample, RadioEnd } from '@renderer/data/telemetryTypes'
import type { TelemetryLinkData } from './TelemetryLink'
import { formatRate, freshRadio, linkFreshness, lossTone, radioStatusNote } from './format'

const charts: ChartSpec<LinkSample>[] = [
  {
    title: 'Signal',
    unit: 'dBm',
    minSpan: 2,
    lines: [
      { label: 'base', value: (s) => s.status.radio?.local.rssiDbm ?? null, color: 'fg-strong' },
      { label: 'rover', value: (s) => s.status.radio?.remote.rssiDbm ?? null, color: 'primary' }
    ]
  },
  {
    title: 'Fade margin',
    unit: 'dB',
    minSpan: 2,
    lines: [
      { label: 'base', value: (s) => s.status.radio?.local.marginDb ?? null, color: 'fg-strong' },
      { label: 'rover', value: (s) => s.status.radio?.remote.marginDb ?? null, color: 'primary' }
    ]
  },
  {
    title: 'Packet loss',
    unit: '%',
    digits: 1,
    zeroBased: true,
    minSpan: 1,
    lines: [{ label: 'loss', value: (s) => s.status.lossPercent, color: 'fault' }]
  },
  {
    title: 'TX buffer',
    unit: '%',
    zeroBased: true,
    minSpan: 5,
    lines: [
      { label: 'buffer', value: (s) => s.status.radio?.txBufferPercent ?? null, color: 'caution' }
    ]
  }
]

/** The graphs show all the history the store keeps. */
const windowSeconds = historyMs / 1000

function sampleTime(sample: LinkSample): number {
  return sample.receivedAt / 1000
}

function End({ end }: { end: RadioEnd | undefined }): React.JSX.Element {
  return (
    <div className="grid grid-cols-3 gap-2">
      <DataField label="RSSI" value={end?.rssiDbm?.toFixed(0)} unit="dBm" />
      <DataField label="Noise" value={end?.noiseDbm?.toFixed(0)} unit="dBm" />
      <DataField
        label="Margin"
        value={end?.marginDb?.toFixed(0)}
        unit="dB"
        tone={marginTone(end?.marginDb)}
      />
    </div>
  )
}

/** The telemetry link detail modal: both ends of the radio link plus graphs of the last minute. */
export function LinkDetails({ data }: { data: TelemetryLinkData | undefined }): React.JSX.Element {
  const status = data?.status
  const radio = freshRadio(status)
  const radioNote = radioStatusNote(status)
  const freshness = linkFreshness(status)
  return (
    <DialogContent className="max-w-4xl">
      <DetailHeader
        title="900 MHz link"
        actions={
          <>
            <FreshnessPill freshness={freshness} ageMs={status?.lastSeenMs ?? undefined} />
            {freshness === 'live' && radioNote && <StatusPill tone="caution">No status</StatusPill>}
          </>
        }
      >
        {status && (
          <>
            <HeaderField label="Last packet">
              {status.lastSeenMs === null ? 'never' : formatAge(status.lastSeenMs)}
            </HeaderField>
            <HeaderField label="Messages">
              {status.messagesPerSecond === null ? '—' : `${status.messagesPerSecond}/s`}
            </HeaderField>
            <HeaderField label="Rate">
              {status.bytesPerSecond === null ? '—' : formatRate(status.bytesPerSecond)}
            </HeaderField>
          </>
        )}
      </DetailHeader>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        <StaleDim stale={freshness === 'lost'} className="grid grid-cols-2 gap-x-6 gap-y-4">
          <DetailSection title="Base radio hears">
            <End end={radio?.local} />
          </DetailSection>
          <DetailSection title="Rover radio hears">
            <End end={radio?.remote} />
          </DetailSection>
          <DetailSection title="Packets">
            <div className="grid grid-cols-3 items-center gap-2">
              <RingGauge
                label="Loss"
                percent={status?.lossPercent}
                tone={lossTone(status?.lossPercent)}
              />
              <DataField label="RX errors" value={radio?.rxErrors} />
              <DataField label="Corrected" value={radio?.corrected} />
            </div>
          </DetailSection>
          <DetailSection title="Base radio">
            <div className="grid grid-cols-3 items-center gap-2">
              <RingGauge label="TX buf" percent={radio?.txBufferPercent} />
              <DataField
                label="Status age"
                value={status?.radio ? formatAge(status.radio.ageMs) : null}
              />
            </div>
          </DetailSection>
        </StaleDim>
        {radioNote && <StatusNote tone="caution">{radioNote}</StatusNote>}

        <DetailSection title="Last minute">
          <div className="grid grid-cols-2 gap-2">
            {charts.map((spec) => (
              <TimeSeriesChart
                key={spec.title}
                spec={spec}
                samples={data?.history ?? []}
                time={sampleTime}
                windowSeconds={windowSeconds}
                syncKey="telemetry-link"
                className="aspect-video border border-border bg-panel"
              />
            ))}
          </div>
        </DetailSection>
      </div>
    </DialogContent>
  )
}
