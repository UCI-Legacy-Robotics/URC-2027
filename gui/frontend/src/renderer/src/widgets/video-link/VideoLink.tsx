import type { WidgetProps } from '@renderer/app/registry'
import { DataField } from '@renderer/components/DataField'
import { marginTone } from '@renderer/components/level'
import { RingGauge } from '@renderer/components/RingGauge'
import { SectionHeader } from '@renderer/components/SectionHeader'
import { StatusPill } from '@renderer/components/StatusPill'
import { Dialog, DialogTrigger } from '@renderer/components/ui/dialog'
import type { VideoLinkData } from './data'
import { formatRate, stateLabel, stateTone, usagePercent, worstMargin } from './format'
import { VideoLinkDetails } from './VideoLinkDetails'

/**
 * The 5 GHz video link at a glance, from the base radio: how much of the link video uses,
 * signal, fade margin, throughput and capacity toward the base. DETAILS opens both ends
 * with graphs of the last minute. Read-only: sends no commands.
 */
export function VideoLinkPanel({ data }: WidgetProps<VideoLinkData>): React.JSX.Element {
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
        {status?.detail && <p className="truncate text-xs text-fg-muted">{status.detail}</p>}
      </div>
    </section>
  )
}
