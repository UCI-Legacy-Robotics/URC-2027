import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { DetailSection } from '@renderer/components/ui/DetailSection'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import type { Wheel, WheelName } from '@renderer/data/telemetryTypes'
import { formatAge } from '@renderer/lib/format'
import {
  canStateLabels,
  controlModeLabels,
  currentTone,
  errorLabels,
  groundSpeed,
  tempTone,
  warningLabels,
  wheelLabels,
  wheelPill
} from './format'

function FlagList({
  flags,
  tone
}: {
  flags: string[] | undefined
  tone: 'fault' | 'caution'
}): React.JSX.Element {
  if (!flags) return <p className="font-mono text-xs text-fg-muted">—</p>
  if (flags.length === 0) return <p className="font-mono text-xs text-fg-muted">none</p>
  return (
    <ul className="flex flex-wrap gap-1.5">
      {flags.map((flag) => (
        <li key={flag}>
          <StatusPill tone={tone}>{flag}</StatusPill>
        </li>
      ))}
    </ul>
  )
}

/** One wheel's detail modal: every value its controller reports. */
export function WheelDetails({
  name,
  wheel,
  stale,
  ageMs
}: {
  name: WheelName
  wheel: Wheel | undefined
  stale: boolean
  ageMs: number | undefined
}): React.JSX.Element {
  const pill = wheelPill(wheel)
  const reporting = wheel?.reporting === true
  return (
    <DialogContent className="max-w-md">
      <div className="flex h-8 items-center gap-4 border-b border-border pr-12 pl-3">
        <DialogTitle>{wheelLabels[name].long} wheel</DialogTitle>
        <DialogDescription className="sr-only">
          Motor controller status of the {wheelLabels[name].long.toLowerCase()} wheel
        </DialogDescription>
        <div className="ml-auto flex items-center gap-1.5">
          {stale && ageMs !== undefined ? (
            <StatusPill tone="caution">Stale {formatAge(ageMs)}</StatusPill>
          ) : (
            <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
          )}
        </div>
      </div>

      <div className={cn('flex flex-col gap-4 p-3', stale && 'opacity-50')}>
        {!reporting && (
          <p className="text-xs text-fg-muted">
            {wheel
              ? 'The rover has had no status from this controller for 0.5 s.'
              : 'No status from the rover yet.'}
          </p>
        )}
        <DetailSection title="Motion">
          <div className="grid grid-cols-4 gap-2">
            <DataField label="Speed" value={wheel && groundSpeed(wheel)?.toFixed(2)} unit="m/s" />
            <DataField label="Wheel" value={wheel?.velocityRadS?.toFixed(2)} unit="rad/s" />
            <DataField
              label="Current"
              value={wheel?.currentA?.toFixed(2)}
              unit="A"
              tone={wheel ? currentTone(wheel) : 'neutral'}
            />
            <DataField
              label="Temp"
              value={wheel?.tempC?.toFixed(1)}
              unit="°C"
              tone={wheel ? tempTone(wheel) : 'neutral'}
            />
          </div>
        </DetailSection>
        <DetailSection title="Controller">
          <div className="grid grid-cols-3 gap-2">
            <DataField label="State" value={wheel?.motorState?.toUpperCase()} />
            <DataField
              label="Mode"
              value={wheel?.controlMode && controlModeLabels[wheel.controlMode]}
            />
            <DataField
              label="CAN"
              value={wheel?.canState && canStateLabels[wheel.canState]}
              tone={
                wheel?.canState === 'hardBlock'
                  ? 'fault'
                  : wheel?.canState === 'softBlock'
                    ? 'caution'
                    : 'neutral'
              }
            />
          </div>
        </DetailSection>
        <DetailSection title="Errors">
          <FlagList flags={wheel?.errors?.map((error) => errorLabels[error])} tone="fault" />
        </DetailSection>
        <DetailSection title="Warnings">
          <FlagList
            flags={wheel?.warnings?.map((warning) => warningLabels[warning])}
            tone="caution"
          />
        </DetailSection>
      </div>
    </DialogContent>
  )
}
