import type { ReactNode } from 'react'
import { DialogDescription, DialogTitle } from './dialog'

/**
 * The top row of a widget's detail modal: the title, then `HeaderField`s (or `No data yet`
 * while there are none), then `actions` such as a status or `FreshnessPill` on the right,
 * clear of the close button. Put it first inside `DialogContent`.
 */
export function DetailHeader({
  title,
  children,
  actions
}: {
  title: string
  /** `HeaderField`s about the whole modal, e.g. uptime; missing until there's data. */
  children?: ReactNode
  actions?: ReactNode
}): React.JSX.Element {
  const empty = children === undefined || children === null || children === false
  return (
    <div className="flex h-8 shrink-0 items-center gap-4 border-b border-border pr-12 pl-3">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription asChild>
        <div className="flex min-w-0 items-baseline gap-4">{empty ? 'No data yet' : children}</div>
      </DialogDescription>
      {actions && <div className="ml-auto flex items-center gap-1.5">{actions}</div>}
    </div>
  )
}
