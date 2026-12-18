import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { StatusTone } from './StatusPill'

const toneClass: Record<StatusTone, string> = {
  ok: 'border-ok bg-ok/10 text-ok',
  primary: 'border-primary bg-primary/10 text-primary',
  caution: 'border-caution bg-caution/10 text-caution',
  fault: 'border-fault bg-fault/10 text-fault',
  neutral: 'border-border bg-panel-raised text-fg'
}

/**
 * A full-width tinted strip that calls out a condition, e.g. a fault or warning in a detail
 * modal: an uppercase `title` and the details after it. Announced to screen readers when it
 * appears.
 */
export function Banner({
  tone = 'neutral',
  title,
  className,
  children
}: {
  tone?: StatusTone
  title: string
  className?: string
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-baseline gap-x-3 gap-y-1 border px-2 py-1.5 text-xs',
        toneClass[tone],
        className
      )}
    >
      <span className="tracking-wider uppercase">{title}</span>
      {children && <span className="font-mono">{children}</span>}
    </div>
  )
}
