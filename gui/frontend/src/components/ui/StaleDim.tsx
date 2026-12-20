import type { ReactNode } from 'react'
import { cn } from 'cn'

/** Holds a widget's values and dims them while they're `stale`, so old data doesn't look live. */
export function StaleDim({
  stale,
  className,
  children
}: {
  stale: boolean
  className?: string
  children: ReactNode
}): React.JSX.Element {
  return <div className={cn(className, stale && 'opacity-50')}>{children}</div>
}
