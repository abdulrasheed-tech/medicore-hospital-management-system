/**
 * CSS status bars (Spec 009 DR-09 / FR-014): no chart library.
 * Every bar carries its label and count as text — status is never
 * conveyed by colour or bar length alone. Width is % of the max
 * count; an all-zero breakdown renders empty tracks, never NaN.
 */
export interface StatusBarItem {
  label: string
  count: number
  /** Optional right-hand detail, e.g. a formatted money total. */
  detail?: string
}

export default function StatusBars({ items }: { items: StatusBarItem[] }) {
  const max = items.reduce((highest, item) => Math.max(highest, item.count), 0)
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">
              {item.label}
            </span>
            <span className="shrink-0 font-medium tabular-nums">
              {item.count}
              {item.detail ? (
                <span className="ml-2 font-normal text-muted-foreground">
                  {item.detail}
                </span>
              ) : null}
            </span>
          </div>
          <div
            aria-hidden
            className="mt-1 h-2 overflow-hidden rounded-sm bg-muted"
          >
            <div
              className="h-full bg-primary"
              style={{
                width: max > 0 ? `${(item.count / max) * 100}%` : '0%',
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
