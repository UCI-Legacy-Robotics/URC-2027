import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StatusPill, type StatusTone } from '@renderer/components/ui/StatusPill'
import { Dialog, DialogTrigger } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type { WheelLogEntry } from '@renderer/data/wheelLog'
import type { LinkState, Wheel, WheelName, WheelSample } from '@renderer/data/telemetryTypes'
import { formatAge } from '@renderer/lib/format'
import { isStale } from '@renderer/lib/stale'
import { currentTone, tempTone, wheelLabels, wheelPill } from './format'
import { WheelDetails } from './WheelDetails'

/** The six drive wheels. */
export interface WheelStatusData {
  /** The latest of each wheel, in `WHEEL_STATUS` order. Missing until the first arrives. */
  wheels?: Wheel[]
  /** Age of `wheels`, ms. 5 Hz while drive is running; nothing arrives while it isn't. */
  ageMs?: number
  /** Health of the telemetry link the status comes over; it's stale unless `ok`. */
  link?: LinkState
  /** The last minute of status, oldest first, at 5 Hz while drive is running. */
  history: WheelSample[]
  /** Every error and warning the wheels have set this session, oldest first. */
  log: WheelLogEntry[]
}

/** Top-down, front at the top: each row is the left wheel then the right. */
const rows: [WheelName, WheelName][] = [
  ['leftFront', 'rightFront'],
  ['leftMiddle', 'rightMiddle'],
  ['leftBack', 'rightBack']
]

const borderTone: Record<StatusTone, string> = {
  ok: 'border-border',
  primary: 'border-primary',
  caution: 'border-caution',
  fault: 'border-fault',
  neutral: 'border-border'
}

function WheelTile({
  name,
  wheel,
  stale,
  ageMs,
  history,
  log
}: {
  name: WheelName
  wheel: Wheel | undefined
  stale: boolean
  ageMs: number | undefined
  history: WheelSample[]
  log: WheelLogEntry[]
}): React.JSX.Element {
  const pill = wheelPill(wheel)
  return (
    <Dialog>
      <DialogTrigger
        className={cn(
          'flex min-w-0 flex-col gap-1.5 border bg-bg p-1.5 text-left outline-none hover:bg-panel-raised focus-visible:border-primary',
          borderTone[stale ? 'neutral' : pill.tone]
        )}
      >
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs text-fg-strong">{wheelLabels[name].short}</span>
          <StatusPill tone={stale ? 'neutral' : pill.tone} className="ml-auto px-1">
            {pill.label}
          </StatusPill>
        </div>
        <div className={cn('flex flex-col gap-1.5', stale && 'opacity-50')}>
          <DataField label="Speed" value={wheel?.speedMS?.toFixed(2)} unit="m/s" />
          <div className="grid grid-cols-2 gap-1.5">
            <DataField
              label="Cur"
              value={wheel?.currentA?.toFixed(1)}
              unit="A"
              tone={wheel ? currentTone(wheel) : 'neutral'}
            />
            <DataField
              label="Temp"
              value={wheel?.tempC?.toFixed(0)}
              unit="°C"
              tone={wheel ? tempTone(wheel) : 'neutral'}
            />
          </div>
        </div>
      </DialogTrigger>
      <WheelDetails
        name={name}
        wheel={wheel}
        stale={stale}
        ageMs={ageMs}
        history={history}
        log={log}
      />
    </Dialog>
  )
}

/**
 * The six drive wheels laid out as on the rover, front at the top: each wheel's state pill,
 * ground speed, motor current and controller temperature. Clicking a wheel opens its control
 * mode, CAN state and flags. Read-only: sends no commands.
 */
export function WheelStatusPanel({
  data
}: {
  data: WheelStatusData | undefined
}): React.JSX.Element {
  const stale = isStale(data?.ageMs, data?.link)
  const byName = new Map(data?.wheels?.map((wheel) => [wheel.wheel, wheel]))
  return (
    <section>
      <SectionHeader
        title="Wheels"
        actions={
          <>
            {!data?.wheels && <StatusPill>No data</StatusPill>}
            {stale && data?.ageMs !== undefined && (
              <StatusPill tone="caution">Stale {formatAge(data.ageMs)}</StatusPill>
            )}
          </>
        }
      />
      <div className="grid grid-cols-[1fr_auto_1fr] gap-2 p-2">
        {rows.map(([left, right], i) => (
          <div key={left} className="contents">
            <WheelTile
              name={left}
              wheel={byName.get(left)}
              stale={stale}
              ageMs={data?.ageMs}
              history={data?.history ?? []}
              log={data?.log ?? []}
            />
            {i === 0 && (
              <div className="row-span-3 flex w-6 flex-col items-center justify-between border border-border py-1 text-xs tracking-wider text-fg-muted uppercase">
                <span className="[writing-mode:vertical-rl]">Front</span>
                <span className="[writing-mode:vertical-rl]">Back</span>
              </div>
            )}
            <WheelTile
              name={right}
              wheel={byName.get(right)}
              stale={stale}
              ageMs={data?.ageMs}
              history={data?.history ?? []}
              log={data?.log ?? []}
            />
          </div>
        ))}
      </div>
    </section>
  )
}

function useWheelStatusData(): WheelStatusData {
  const { wheelStatus, wheelHistory, wheelLog, link, updatedAt } = useTelemetry()
  return {
    wheels: wheelStatus?.data.wheels,
    ageMs: wheelStatus ? Math.max(0, updatedAt - wheelStatus.receivedAt) : undefined,
    link: link?.state,
    history: wheelHistory,
    log: wheelLog
  }
}

/** `WheelStatusPanel` fed from the telemetry store. */
export function WheelStatus(): React.JSX.Element {
  return <WheelStatusPanel data={useWheelStatusData()} />
}
