/** A titled group of values in a widget's detail modal. */
export function DetailSection({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs tracking-wider text-fg-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

/** A label and value in a detail modal's header row, e.g. `UPTIME 1h 05m 39s`. */
export function HeaderField({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="tracking-wider uppercase">{label}</span>
      <span className="font-mono text-fg-strong">{children}</span>
    </span>
  )
}
