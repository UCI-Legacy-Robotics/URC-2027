import type { ReactNode } from 'react'

/** Small uppercase header for a widget or section, with optional `actions` on the right. */
export function SectionHeader({
  title,
  actions
}: {
  title: string
  actions?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-h-8 items-center gap-2 border-b border-border px-2">
      <h2 className="truncate text-xs tracking-wider text-fg-muted uppercase">{title}</h2>
      {actions && (
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">{actions}</div>
      )}
    </div>
  )
}
