import type { ReactNode } from 'react'
import { cn } from 'cn'
import { formatAge } from '@renderer/lib/format'

/** Semantic color of a pill. See docs/content/base-station/design.mdx for what each means. */
export type StatusTone = 'ok' | 'primary' | 'caution' | 'fault' | 'neutral'

const toneClass: Record<StatusTone, string> = {
  ok: 'text-ok',
  primary: 'text-primary',
  caution: 'text-caution',
  fault: 'text-fault',
  neutral: 'text-fg-muted'
}

/**
 * Small outlined status label, e.g. `ONLINE`, `AUTONOMOUS`. With `ageMs`, it also says how long
 * the condition has lasted or how old the data is, e.g. `LOST 14s`, `STALE 3m`. Placeholder until
 * task A2.
 */
export function StatusPill({
  tone = 'neutral',
  ageMs,
  className,
  children
}: {
  tone?: StatusTone
  /** Shown after the label in the shared age format (`4.2s`, `42s`, `3m`, `1h 05m`), ms. */
  ageMs?: number
  className?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-xs tracking-wider whitespace-nowrap uppercase',
        toneClass[tone],
        className
      )}
    >
      {children}
      {ageMs !== undefined && <span className="opacity-70">{formatAge(ageMs)}</span>}
    </span>
  )
}
