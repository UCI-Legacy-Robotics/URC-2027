import { DialogTrigger } from './dialog'

/** The `DETAILS` link in a widget's header that opens its detail modal. Put it inside the `Dialog`. */
export function DetailsTrigger(): React.JSX.Element {
  return (
    <DialogTrigger className="px-1 text-xs tracking-wider text-fg-muted uppercase hover:text-fg-strong focus-visible:text-primary focus-visible:outline-none">
      Details
    </DialogTrigger>
  )
}
