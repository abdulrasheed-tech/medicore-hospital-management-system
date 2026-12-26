import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import PeriodControls from '@/components/PeriodControls'
import StatusBars from '@/components/StatusBars'
import FinancialCard from '@/components/FinancialCard'
import {
  canViewReports,
  formatPKR,
  getDashboard,
  periodError,
  periodLabel,
  type Dashboard,
  type DashboardSection,
  type FinancialSummary,
  type PeriodParams,
} from '@/lib/reports'

/**
 * Role dashboard (Spec 009, M10-T04). One card per section present
 * in the API response — an absent section renders nothing, so a
 * money card can only appear when the backend sent `financial`
 * (Billing/Admin, DR-02). Counts link to the matching filtered
 * report; no patient rows are embedded. Fresh on load + manual
 * Refresh, no timer (DR-07).
 */

interface SectionMeta {
  title: string
  basis: 'now' | 'period' | 'today'
  emptyText: string
}

const SECTION_META: Record<string, SectionMeta> = {
  appointments_today_by_status: { title: "Today's appointments", basis: 'today', emptyText: 'No appointments today.' },
  my_appointments_today_by_status: { title: 'My appointments today', basis: 'today', emptyText: 'No appointments today.' },
  registrations_in_period: { title: 'Patient registrations', basis: 'period', emptyText: 'No registrations in this period.' },
  encounters_in_period_by_status: { title: 'Encounters', basis: 'period', emptyText: 'No encounters in this period.' },
  my_encounters_in_period_by_status: { title: 'My encounters', basis: 'period', emptyText: 'No encounters in this period.' },
  lab_pending_now: { title: 'Lab requests pending', basis: 'now', emptyText: 'No lab requests pending.' },
  lab_queue_now_by_status: { title: 'Lab queue', basis: 'now', emptyText: 'Lab queue is empty.' },
  lab_completed_in_period: { title: 'Lab requests completed', basis: 'period', emptyText: 'No lab requests completed in this period.' },
  prescriptions_issued_in_period: { title: 'Prescriptions issued', basis: 'period', emptyText: 'No prescriptions issued in this period.' },
  invoices_by_status_now: { title: 'Invoices by status', basis: 'now', emptyText: 'No invoices yet.' },
  unpaid_or_partial_now: { title: 'Unpaid or partially paid invoices', basis: 'now', emptyText: 'No unpaid invoices.' },
  check_ins_today: { title: 'Check-ins today', basis: 'today', emptyText: 'No check-ins yet today.' },
  duplicate_reviews_pending_now: { title: 'Duplicate reviews pending', basis: 'now', emptyText: 'No duplicate reviews pending.' },
  my_draft_encounters_now: { title: 'My draft encounters', basis: 'now', emptyText: 'No draft encounters.' },
  my_lab_pending_now: { title: 'My lab requests pending', basis: 'now', emptyText: 'No lab requests pending.' },
}

function reportLink(section: DashboardSection): string | null {
  if (!section.report) return null
  const search = new URLSearchParams({ report: section.report })
  for (const [key, value] of Object.entries(section.filters ?? {})) {
    search.set(key, value)
  }
  return `/reports?${search.toString()}`
}

function SectionCard({
  name,
  section,
  period,
}: {
  name: string
  section: DashboardSection
  period: Dashboard['period']
}) {
  const meta = SECTION_META[name] ?? {
    title: name,
    // An unrecognised section still labels its basis honestly:
    // *_now is a snapshot and *_today is today, never the period.
    basis: name.endsWith('_now')
      ? ('now' as const)
      : name.includes('_today')
        ? ('today' as const)
        : ('period' as const),
    emptyText: 'Nothing to show.',
  }
  const basisLabel =
    meta.basis === 'now'
      ? 'Now'
      : meta.basis === 'today'
        ? 'Today'
        : periodLabel(period)
  const link = reportLink(section)
  const isEmpty =
    (section.count === undefined || section.count === 0) &&
    (!section.by_status || section.by_status.every((row) => row.count === 0))
  return (
    <section aria-label={meta.title} className="rounded-md border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 break-words text-sm font-semibold [overflow-wrap:anywhere]">
          {meta.title}
        </h2>
        <span className="shrink-0 text-xs text-muted-foreground">
          {basisLabel}
        </span>
      </div>
      {section.count !== undefined && (
        <p className="mt-2 text-3xl font-semibold tabular-nums">
          {section.count}
        </p>
      )}
      {/* Money renders only on the sections that own it (DR-02):
          a stray outstanding/balance field elsewhere shows nothing. */}
      {name === 'unpaid_or_partial_now' &&
        section.outstanding !== undefined && (
          <p className="mt-1 text-sm">
            Outstanding{' '}
            <span className="font-medium tabular-nums">
              {formatPKR(section.outstanding)}
            </span>
          </p>
        )}
      {section.by_status && section.by_status.length > 0 && (
        <div className="mt-3">
          <StatusBars
            items={section.by_status.map((row) => ({
              label: row.status,
              count: row.count,
              detail:
                name === 'invoices_by_status_now' &&
                row.balance !== undefined
                  ? `balance ${formatPKR(row.balance)}`
                  : undefined,
            }))}
          />
        </div>
      )}
      {isEmpty && (
        <p className="mt-2 text-sm text-muted-foreground">{meta.emptyText}</p>
      )}
      {link && (
        <p className="mt-3 text-sm">
          <Link to={link} className="text-primary underline underline-offset-4">
            View report
          </Link>
        </p>
      )}
    </section>
  )
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth()
  const [period, setPeriod] = useState<PeriodParams>({ range: 'today' })
  const [data, setData] = useState<Dashboard | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (params: PeriodParams) => {
    if (periodError(params)) {
      // Inline message comes from PeriodControls; do not keep
      // figures for a different period on screen.
      setData(null)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      setData(await getDashboard(params))
    } catch (err) {
      setData(null)
      setError(
        err instanceof ApiError ? err.detail : 'Could not load the dashboard.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (user) void load({ range: 'today' })
  }, [user, load])

  function handlePeriodChange(next: PeriodParams) {
    setPeriod(next)
    void load(next)
  }

  if (authLoading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }

  if (!user) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Welcome to MediCore</h1>
        <p className="mt-2 max-w-prose text-sm text-muted-foreground">
          Sign in to access MediCore. Staff accounts are created by an
          administrator.
        </p>
        <p className="mt-4 text-sm">
          <Link to="/login" className="text-primary underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    )
  }

  const sections = data?.sections ?? {}
  const financial = sections['financial'] as FinancialSummary | undefined
  const sectionNames = Object.keys(sections).filter(
    (name) => name !== 'financial',
  )

  return (
    <div>
      <h1 className="text-2xl font-semibold">
        Welcome, {user.first_name || user.username}
      </h1>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        Signed in as {user.role}. Figures are computed from hospital records
        when this page loads; use Refresh for the latest.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <PeriodControls
          value={period}
          onChange={handlePeriodChange}
          idPrefix="dashboard"
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={loading}
          onClick={() => void load(period)}
        >
          Refresh
        </Button>
        {canViewReports(user.role) && (
          <Button variant="ghost" className="min-h-11" asChild>
            <Link to="/reports">Reports</Link>
          </Button>
        )}
      </div>

      {loading && !data && (
        <p className="mt-6 text-sm text-muted-foreground">Loading dashboard…</p>
      )}
      {error && (
        <div className="mt-6 rounded-md border p-4" role="alert">
          <p className="text-sm">{error}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 min-h-11"
            onClick={() => void load(period)}
          >
            Retry
          </Button>
        </div>
      )}

      {data && sectionNames.length === 0 && !financial && (
        <p className="mt-6 max-w-prose text-sm text-muted-foreground">
          No dashboard figures are available for your role yet. Your module
          pages remain available from the navigation above.
        </p>
      )}

      {data && (sectionNames.length > 0 || financial) && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {sectionNames.map((name) => (
            <SectionCard
              key={name}
              name={name}
              section={sections[name] as DashboardSection}
              period={data.period}
            />
          ))}
          {financial && <FinancialCard financial={financial} />}
        </div>
      )}

      {data && (
        <p className="mt-4 text-xs text-muted-foreground">
          Generated {data.generated_at} · Period {periodLabel(data.period)} (
          {data.period.timezone})
        </p>
      )}
    </div>
  )
}
