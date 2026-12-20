import { DataField } from '@renderer/components/ui/DataField'
import { marginTone } from '@renderer/lib/level'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { Dialog, DialogTrigger } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type { VideoRadioSample, VideoRadioStatus } from '@renderer/data/telemetryTypes'
import { formatRate, stateLabel, stateTone, usagePercent, worstMargin } from './format'
import { VideoLinkDetails } from './VideoLinkDetails'

export interface VideoLinkData {
  /** Missing until the backend sends the first. */
  status?: VideoRadioStatus
  /** The last minute of statuses, oldest first. */
  history: VideoRadioSample[]
}

/**
 * The 5 GHz video link at a glance, from the base radio: how much of the link video uses,
 * signal, fade margin, throughput and capacity toward the base. DETAILS opens both ends
 * with graphs of the last minute. Read-only: sends no commands.
 */
export function VideoLinkPanel({ data }: { data: VideoLinkData | undefined }): React.JSX.Element {
  const status = data?.status
  const link = status?.link ?? undefined
  const video = link?.roverToBase
  const margin = worstMargin(link?.base.marginDb, link?.rover.marginDb)

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="5 GHz link"
          actions={
            <>
              {status && status.state !== 'ok' && (
                <StatusPill tone={stateTone[status.state]}>{stateLabel[status.state]}</StatusPill>
              )}
              <DialogTrigger className="px-1 text-xs tracking-wider text-fg-muted uppercase hover:text-fg-strong focus-visible:text-primary focus-visible:outline-none">
                Details
              </DialogTrigger>
            </>
          }
        />
        <VideoLinkDetails data={data} />
      </Dialog>

      <div className="flex flex-col gap-3 p-2">
        <div className="grid grid-cols-4 items-center gap-2">
          <RingGauge label="In use" percent={usagePercent(video)} />
          <DataField label="Signal" value={link?.base.signalDbm} unit="dBm" />
          <DataField label="Margin" value={margin} unit="dB" tone={marginTone(margin)} />
          <DataField label="Video" value={video?.throughputMbps?.toFixed(1)} unit="Mb/s" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <DataField label="Capacity" value={video?.capacityMbps?.toFixed(0)} unit="Mb/s" />
          <DataField label="Rate" value={formatRate(video)} />
        </div>
        {status?.detail && (
          <StatusNote tone={stateTone[status.state]} className="truncate">
            {status.detail}
          </StatusNote>
        )}
      </div>
    </section>
  )
}

/** `VideoLinkPanel` fed from the telemetry store. */
export function VideoLink(): React.JSX.Element {
  const { videoRadio, videoRadioHistory } = useTelemetry()
  return <VideoLinkPanel data={{ status: videoRadio, history: videoRadioHistory }} />
}
