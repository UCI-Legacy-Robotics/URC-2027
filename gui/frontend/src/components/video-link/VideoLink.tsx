import { DataField } from '@renderer/components/ui/DataField'
import { DetailsTrigger } from '@renderer/components/ui/DetailsTrigger'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { marginTone, worstMargin } from '@renderer/lib/level'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { Dialog } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type {
  VideoLinkStats,
  VideoRadioSample,
  VideoRadioStatus
} from '@renderer/data/telemetryTypes'
import { ageSince } from '@renderer/lib/freshness'
import { formatMcs, shownLink, stateLabel, stateTone, usagePercent } from './format'
import { VideoLinkDetails } from './VideoLinkDetails'

export interface VideoLinkData {
  /** Missing until the backend sends the first. */
  status?: VideoRadioStatus
  /** The last minute of statuses, oldest first. */
  history: VideoRadioSample[]
  /** The newest link values in `history` and their age, ms, shown dimmed while the link is lost. */
  lastLink?: { link: VideoLinkStats; ageMs: number }
}

/**
 * The 5 GHz video link at a glance, from the base radio: how much of the link video uses,
 * signal, fade margin, throughput and capacity toward the base. DETAILS opens both ends
 * with graphs of the last minute. Read-only: sends no commands.
 */
export function VideoLinkPanel({ data }: { data: VideoLinkData | undefined }): React.JSX.Element {
  const status = data?.status
  const { freshness, link, ageMs } = shownLink(data)
  const video = link?.roverToBase
  const margin = worstMargin(link?.base.marginDb, link?.rover.marginDb)

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="5 GHz link"
          actions={
            <>
              <FreshnessPill freshness={freshness} ageMs={ageMs} />
              {freshness === 'live' && status && status.state !== 'ok' && (
                <StatusPill tone={stateTone[status.state]}>{stateLabel[status.state]}</StatusPill>
              )}
              <DetailsTrigger />
            </>
          }
        />
        <VideoLinkDetails data={data} />
      </Dialog>

      <StaleDim
        stale={freshness === 'stale' || freshness === 'lost'}
        className="flex flex-col gap-3 p-2"
      >
        <div className="grid grid-cols-4 items-center gap-2">
          <RingGauge label="In use" percent={usagePercent(video)} />
          <DataField label="Signal" value={link?.base.signalDbm} unit="dBm" />
          <DataField label="Margin" value={margin} unit="dB" tone={marginTone(margin)} />
          <DataField label="Video" value={video?.throughputMbps?.toFixed(1)} unit="Mb/s" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <DataField label="Capacity" value={video?.capacityMbps?.toFixed(0)} unit="Mb/s" />
          <DataField label="Rate" value={formatMcs(video)} />
        </div>
        {status?.detail && (
          <StatusNote tone={stateTone[status.state]} className="truncate">
            {status.detail}
          </StatusNote>
        )}
      </StaleDim>
    </section>
  )
}

/** `VideoLinkPanel` fed from the telemetry store. */
export function VideoLink(): React.JSX.Element {
  const { videoRadio, videoRadioHistory, updatedAt } = useTelemetry()
  const last = videoRadioHistory.findLast((sample) => sample.status.link)
  const lastLink = last?.status.link
    ? { link: last.status.link, ageMs: ageSince(last.receivedAt, updatedAt) ?? 0 }
    : undefined
  return <VideoLinkPanel data={{ status: videoRadio, history: videoRadioHistory, lastLink }} />
}
