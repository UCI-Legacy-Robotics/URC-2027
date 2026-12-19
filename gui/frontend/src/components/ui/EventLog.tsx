import { cn } from 'cn'
import { formatClock } from '@renderer/lib/format'
import type { StatusTone } from './StatusPill'

const textClass: Record<StatusTone, string> = {
  ok: 'text-ok',
  primary: 'text-primary',
  caution: 'text-caution',
  fault: 'text-fault',
  neutral: 'text-fg'
}

const barClass: Record<StatusTone, string> = {
  ok: 'border-l-ok',
  primary: 'border-l-primary',
  caution: 'border-l-caution',
  fault: 'border-l-fault',
  neutral: 'border-l-fg-muted'
}

/** One condition in an `EventLog`. Times are `Date.now()` ms. */
export interface EventLogEntry {
  key: string
  text: string
  tone: StatusTone
  at: number
  /** When the condition ended; missing while it's still on. */
  clearedAt?: number
}

/**
 * A scrolling console of conditions that came and went, e.g. a controller's faults: one line per
 * occurrence with the time it started, in its tone with a tone bar while it's on, and dimmed with
 * the time it cleared once it's over. Shows `entries` in the order given and fills its parent's
 * height, scrolling past it.
 */
export function EventLog({
  title,
  entries,
  empty = 'Nothing logged',
  className
}: {
  title: string
  entries: EventLogEntry[]
  empty?: string
  className?: string
}): React.JSX.Element {
  return (
    <div className={cn('flex min-h-0 flex-col border border-border bg-bg', className)}>
      <div className="border-b border-border px-2 py-1 text-xs tracking-wider text-fg-muted uppercase">
        {title}
      </div>
      <ol role="log" className="min-h-0 flex-1 overflow-y-auto font-mono text-xs">
        {entries.length === 0 && <li className="px-2 py-1.5 text-fg-muted">{empty}</li>}
        {entries.map((entry) => {
          const cleared = entry.clearedAt !== undefined
          return (
            <li
              key={entry.key}
              className={cn(
                'flex flex-col gap-0.5 border-b border-l-2 border-border px-2 py-1',
                cleared ? 'opacity-50' : barClass[entry.tone]
              )}
            >
              <div className="flex gap-2">
                <span className="text-fg-muted">{formatClock(entry.at)}</span>
                <span className={textClass[entry.tone]}>{entry.text}</span>
              </div>
              {entry.clearedAt !== undefined && (
                <span className="text-fg-muted">cleared {formatClock(entry.clearedAt)}</span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
