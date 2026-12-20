import { DetailHeader } from '@renderer/components/ui/DetailHeader'
import { DetailSection, HeaderField } from '@renderer/components/ui/DetailSection'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { StatusNote } from '@renderer/components/ui/StatusNote'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { DialogContent } from '@renderer/components/ui/dialog'
import type { GamepadData } from './Gamepad'
import { buttonGroups, gamepadFreshness, gamepadState } from './format'
import { AxisBar, Stick } from './Inputs'

/** The gamepad detail modal: both sticks, a bar for every axis, and every button by group. */
export function GamepadDetails({ data }: { data: GamepadData | undefined }): React.JSX.Element {
  const state = gamepadState(data)
  const freshness = gamepadFreshness(data)
  const status = data?.status?.connected ? data.status : undefined
  const live = freshness === 'live' && (status?.deadman ?? false)
  const axes = status?.axes
  return (
    <DialogContent className="max-w-3xl">
      <DetailHeader
        title="Gamepad"
        actions={
          freshness === 'live' && state ? (
            <StatusPill tone={state.tone}>{state.label}</StatusPill>
          ) : (
            <FreshnessPill freshness={freshness} ageMs={data?.ageMs} />
          )
        }
      >
        {status ? (
          <HeaderField label="Controller">{status.name ?? '—'}</HeaderField>
        ) : (
          data?.status && <StatusNote tone="fault">No controller on the base laptop</StatusNote>
        )}
      </DetailHeader>

      <StaleDim
        stale={freshness === 'stale'}
        className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3"
      >
        <div className="grid grid-cols-3 gap-6">
          <DetailSection title="Left stick">
            <Stick x={axes?.leftX} y={axes?.leftY} live={live} />
            <AxisBar label="X" value={axes?.leftX} live={live} stick />
            <AxisBar label="Y" value={axes?.leftY} live={live} stick />
          </DetailSection>
          <DetailSection title="Right stick">
            <Stick x={axes?.rightX} y={axes?.rightY} live={live} />
            <AxisBar label="X" value={axes?.rightX} live={live} stick />
            <AxisBar label="Y" value={axes?.rightY} live={live} stick />
          </DetailSection>
          <DetailSection title="Triggers">
            <AxisBar label="LT" value={axes?.leftTrigger} live={live} />
            <AxisBar label="RT" value={axes?.rightTrigger} live={live} />
            <p className="text-xs text-fg-muted">
              LT is the deadman switch: while it&apos;s released, the rover gets every stick and
              trigger as 0.
            </p>
          </DetailSection>
        </div>

        <DetailSection title="Buttons">
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            {buttonGroups.map((group) => (
              <div key={group.title} className="flex flex-col gap-1.5">
                <span className="text-xs tracking-wider text-fg-muted uppercase">
                  {group.title}
                </span>
                <div className="flex gap-1.5">
                  {group.buttons.map(([key, label]) => (
                    <StatusPill key={key} tone={status?.buttons[key] ? 'primary' : 'neutral'}>
                      {label}
                    </StatusPill>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </DetailSection>
      </StaleDim>
    </DialogContent>
  )
}
