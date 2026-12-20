import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { StatusTone } from './StatusPill'

const toneClass: Record<StatusTone, string> = {
  ok: 'text-ok',
  primary: 'text-primary',
  caution: 'text-caution',
  fault: 'text-fault',
  neutral: 'text-fg-muted'
}

/**
 * A line of small text saying what's wrong or why a value is missing, in the tone of the problem:
 * `fault` red for errors, `caution` amber for warnings, `neutral` gray for hints.
 */
export function StatusNote({
  tone = 'neutral',
  className,
  children
}: {
  tone?: StatusTone
  className?: string
  children: ReactNode
}): React.JSX.Element {
  return <p className={cn('text-xs', toneClass[tone], className)}>{children}</p>
}
