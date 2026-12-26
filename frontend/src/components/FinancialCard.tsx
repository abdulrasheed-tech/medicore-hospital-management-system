import { Link } from 'react-router-dom'
import {
  formatPKR,
  periodLabel,
  type FinancialSummary,
} from '@/lib/reports'

/**
 * DR-02 financial block. Rendered only when the API sent a
 * `financial` section (Billing/Admin). Counter (manual) vs online
 * definition is in the copy; refunds separate, never netted.
 */
export default function FinancialCard({
  financial,
}: {
  financial: FinancialSummary
}) {
  const rows: [string, string, boolean?][] = [
    ['Collections — counter (manual)', formatPKR(financial.collections_cash)],
    ['Collections — online', formatPKR(financial.collections_online)],
    ['Collections total', formatPKR(financial.collections_total), true],
    [
      `Refunds (${financial.refunds_count})`,
      formatPKR(financial.refunds_total),
    ],
    [
      'Online payments failed in period',
      String(financial.online_failed_in_period),
    ],
    [
      'Online payments awaiting payment now',
      String(financial.online_pending_now),
    ],
    ['Outstanding now', formatPKR(financial.outstanding_now)],
  ]
  return (
    <section aria-label="Financial summary" className="rounded-md border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">Financial summary</h2>
        <span className="text-xs text-muted-foreground">
          {periodLabel(financial.period)}
        </span>
      </div>
      <dl className="mt-3 flex flex-col gap-2 text-sm">
        {rows.map(([label, value, strong]) => (
          <div
            key={label}
            className={`flex items-baseline justify-between gap-3 ${
              strong ? 'border-t pt-2' : ''
            }`}
          >
            <dt className={strong ? 'font-semibold' : undefined}>{label}</dt>
            <dd
              className={`tabular-nums ${strong ? 'font-semibold' : 'font-medium'}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Counter (manual) is every payment recorded at the counter, by any
        method; online is payments completed through a gateway. Refunds are
        shown separately and are not deducted from collections. Outstanding
        is a current snapshot as of {financial.as_of}.
      </p>
      <p className="mt-3 text-sm">
        <Link
          to="/reports?report=financial"
          className="text-primary underline underline-offset-4"
        >
          View report
        </Link>
      </p>
    </section>
  )
}
