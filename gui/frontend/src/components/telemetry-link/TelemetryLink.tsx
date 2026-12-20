import { DataField } from '@renderer/components/ui/DataField'
import { DetailsTrigger } from '@renderer/components/ui/DetailsTrigger'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { formatAge } from '@renderer/lib/format'
import { marginTone, worstMargin } from '@renderer/lib/level'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { Dialog } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type { LinkSample, TelemetryLinkStatus } from '@renderer/data/telemetryTypes'
import { formatRate, freshRadio, linkFreshness, lossTone, radioStatusNote } from './format'
import { LinkDetails } from './LinkDetails'

export interface TelemetryLinkData {
  /** Missing until the backend sends the first. */
  status?: TelemetryLinkStatus
  /** The last minute of statuses, oldest first, about one per second. */
  history: LinkSample[]
}

/**
 * The 900 MHz telemetry link at a glance: signal, fade margin, packet loss, the radio's
 * transmit buffer and the data rate. DETAILS opens both ends of the link with graphs of
 * the last minute. Read-only: sends no commands.
 */
export function TelemetryLinkPanel({
  data
}: {
  data: TelemetryLinkData | undefined
}): React.JSX.Element {
  const status = data?.status
  const radio = freshRadio(status)
  const margin = worstMargin(radio?.local.marginDb, radio?.remote.marginDb)
  const freshness = linkFreshness(status)
  const radioNote = radioStatusNote(status)

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="900 MHz link"
          actions={
            <>
              <FreshnessPill freshness={freshness} ageMs={status?.lastSeenMs ?? undefined} />
              {freshness === 'live' && radioNote && (
                <StatusPill tone="caution">No status</StatusPill>
              )}
              <DetailsTrigger />
            </>
          }
        />
        <LinkDetails data={data} />
      </Dialog>

      <StaleDim stale={freshness === 'lost'} className="flex flex-col gap-3 p-2">
        <div className="grid grid-cols-4 items-center gap-2">
          <RingGauge
            label="Loss"
            percent={status?.lossPercent}
            tone={lossTone(status?.lossPercent)}
          />
          <RingGauge label="TX buf" percent={radio?.txBufferPercent} />
          <DataField label="RSSI" value={radio?.local.rssiDbm?.toFixed(0)} unit="dBm" />
          <DataField
            label="Margin"
            value={margin?.toFixed(0)}
            unit="dB"
            tone={marginTone(margin)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <DataField
            label="Rate"
            value={
              status?.bytesPerSecond === null || status?.bytesPerSecond === undefined
                ? null
                : formatRate(status.bytesPerSecond)
            }
          />
          <DataField
            label="Last packet"
            value={
              status?.lastSeenMs === null || status?.lastSeenMs === undefined
                ? null
                : formatAge(status.lastSeenMs)
            }
          />
        </div>
        {radioNote && <StatusNote tone="caution">{radioNote}</StatusNote>}
      </StaleDim>
    </section>
  )
}

/** `TelemetryLinkPanel` fed from the telemetry store. */
export function TelemetryLink(): React.JSX.Element {
  const { link, linkHistory } = useTelemetry()
  return <TelemetryLinkPanel data={{ status: link, history: linkHistory }} />
}
