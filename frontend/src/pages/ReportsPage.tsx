import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { ApiError } from '@/lib/api'
import { formatBillingDateTime } from '@/lib/billing'
import { listAllDepartments, type Department } from '@/lib/organization'
import { Button } from '@/components/ui/button'
import PeriodControls from '@/components/PeriodControls'
import StatusBars from '@/components/StatusBars'
import FinancialCard from '@/components/FinancialCard'
import { inputClassName } from '@/pages/setup/common'
import {
  REPORT_COLUMNS,
  canViewReports,
  exportReportCsv,
  formatPKR,
  getFinancial,
  getReport,
  isAdminRole,
  listReports,
  periodError,
  periodLabel,
  routeLabel,
  type FinancialSummary,
  type PeriodParams,
  type ReportDef,
  type ReportDetail,
  type ReportFilters,
} from '@/lib/reports'

/**
 * Reports page (Spec 009, M10-T04). Picker and filter controls are
 * rendered from the server-declared report definitions, so a role
 * only ever sees reports it may run; totals, bars and rows come
 * from the same API response. Export downloads the audit-logged
 * CSV for the current filters (DR-04/DR-05).
 */

function cellText(
  slug: string,
  key: string,
  value: string | number | null,
): string {
  if (value === null || value === undefined || value === '') return '—'
  const column = REPORT_COLUMNS[slug]?.find((c) => c.key === key)
  if (column?.money) return formatPKR(String(value))
  if (column?.datetime) return formatBillingDateTime(String(value))
  if (key === 'route') return routeLabel(String(value))
  return String(value)
}

export default function ReportsPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [defs, setDefs] = useState<ReportDef[] | null>(null)
  const [slug, setSlug] = useState<string>(searchParams.get('report') ?? '')
  const [period, setPeriod] = useState<PeriodParams>(() => {
    const range = searchParams.get('range')
    if (range === 'custom') {
      return {
        range,
        date_from: searchParams.get('date_from') ?? undefined,
        date_to: searchParams.get('date_to') ?? undefined,
      }
    }
    return {
      range:
        range === 'today' || range === '7d' || range === '30d'
          ? range
          : '30d',
    }
  })
  const [status, setStatus] = useState(searchParams.get('status') ?? '')
  const [department, setDepartment] = useState('')
  const [departments, setDepartments] = useState<Department[]>([])
  const [method, setMethod] = useState('')
  const [route, setRoute] = useState('')
  const [page, setPage] = useState(1)
  const [detail, setDetail] = useState<ReportDetail | null>(null)
  const [financial, setFinancial] = useState<FinancialSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const allowed = canViewReports(user?.role)
  const def = defs?.find((d) => d.slug === slug)
  const deniedSlug = defs !== null && slug !== '' && !def

  useEffect(() => {
    if (!allowed) return
    let cancelled = false
    listReports()
      .then((results) => {
        if (cancelled) return
        setDefs(results)
        setSlug((current) =>
          current && results.some((d) => d.slug === current)
            ? current
            : current || (results[0]?.slug ?? ''),
        )
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.detail : 'Could not load reports.',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [allowed])

  const showDepartment =
    !!def?.filters.includes('department') && isAdminRole(user?.role)

  useEffect(() => {
    if (!showDepartment) return
    let cancelled = false
    listAllDepartments({ is_active: true })
      .then((results) => {
        if (!cancelled) setDepartments(results)
      })
      .catch(() => {
        // Department picker is optional; the report still runs
        // unfiltered and the backend validates any value sent.
      })
    return () => {
      cancelled = true
    }
  }, [showDepartment])

  const filters: ReportFilters = {
    ...period,
    status: def?.filters.includes('status') && status ? status : undefined,
    department: showDepartment && department ? department : undefined,
    method: def?.filters.includes('method') && method ? method : undefined,
    route: def?.filters.includes('route') && route ? route : undefined,
    page,
  }

  const load = useCallback(async () => {
    if (!def) return
    if (periodError(period)) {
      // Inline message comes from PeriodControls; never keep a
      // stale report on screen for an unusable period.
      setDetail(null)
      setFinancial(null)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      if (def.slug === 'financial') {
        setFinancial(await getFinancial(period))
        setDetail(null)
      } else {
        setDetail(await getReport(def.slug, filters))
        setFinancial(null)
      }
    } catch (err) {
      // No partial/stale report beside a server error (FR-010).
      setDetail(null)
      setFinancial(null)
      setError(
        err instanceof ApiError ? err.detail : 'Could not load this report.',
      )
    } finally {
      setLoading(false)
    }
    // filters is rebuilt each render; its fields are the deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def?.slug, period, status, department, method, route, page, showDepartment])

  useEffect(() => {
    void load()
  }, [load])

  function selectReport(next: string) {
    setSlug(next)
    setStatus('')
    setDepartment('')
    setMethod('')
    setRoute('')
    setPage(1)
    setExportError(null)
  }

  async function handleExport() {
    if (!def) return
    setExporting(true)
    setExportError(null)
    try {
      await exportReportCsv(def.slug, filters)
    } catch (err) {
      setExportError(
        err instanceof ApiError ? err.detail : 'Export failed.',
      )
    } finally {
      setExporting(false)
    }
  }

  if (!allowed) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="mt-2 max-w-prose text-sm text-muted-foreground">
          No reports are available for your role.
        </p>
      </div>
    )
  }

  const totals = detail?.totals
  const columns = def ? (REPORT_COLUMNS[def.slug] ?? []) : []

  return (
    <div>
      <h1 className="text-2xl font-semibold">Reports</h1>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">
        Totals are computed from hospital records for the selected period.
        Exports are CSV files generated on request and recorded in the audit
        log.
      </p>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="report-picker" className="text-sm font-medium">
            Report
          </label>
          <select
            id="report-picker"
            className={`${inputClassName} min-h-11`}
            value={def?.slug ?? ''}
            onChange={(event) => selectReport(event.target.value)}
          >
            {(defs ?? []).map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title}
              </option>
            ))}
          </select>
        </div>
        <PeriodControls
          value={period}
          onChange={(next) => {
            setPeriod(next)
            setPage(1)
          }}
          idPrefix="reports"
        />
        {def?.filters.includes('status') && (
          <div className="flex flex-col gap-1">
            <label htmlFor="report-status" className="text-sm font-medium">
              Status
            </label>
            <select
              id="report-status"
              className={`${inputClassName} min-h-11`}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All statuses</option>
              {def.status_options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        )}
        {showDepartment && (
          <div className="flex flex-col gap-1">
            <label htmlFor="report-department" className="text-sm font-medium">
              Department
            </label>
            <select
              id="report-department"
              className={`${inputClassName} min-h-11`}
              value={department}
              onChange={(event) => {
                setDepartment(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {def?.filters.includes('method') && (
          <div className="flex flex-col gap-1">
            <label htmlFor="report-method" className="text-sm font-medium">
              Method
            </label>
            <select
              id="report-method"
              className={`${inputClassName} min-h-11`}
              value={method}
              onChange={(event) => {
                setMethod(event.target.value)
                setPage(1)
              }}
            >
              <option value="">All methods</option>
              {def.method_options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        )}
        {def?.filters.includes('route') && (
          <div className="flex flex-col gap-1">
            <label htmlFor="report-route" className="text-sm font-medium">
              Route
            </label>
            <select
              id="report-route"
              className={`${inputClassName} min-h-11`}
              value={route}
              onChange={(event) => {
                setRoute(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Counter and online</option>
              {def.route_options.map((option) => (
                <option key={option} value={option}>
                  {routeLabel(option)}
                </option>
              ))}
            </select>
          </div>
        )}
        {def && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={exporting || periodError(period) !== null}
            onClick={() => void handleExport()}
          >
            Export CSV
          </Button>
        )}
      </div>

      {def && (
        <p className="mt-3 text-sm text-muted-foreground">{def.description}</p>
      )}
      {def?.slug === 'encounters' && showDepartment && (
        <p className="mt-1 text-sm text-muted-foreground">
          Walk-in encounters have no department and are excluded when a
          department is selected.
        </p>
      )}

      {deniedSlug && (
        <p className="mt-6 max-w-prose text-sm text-muted-foreground" role="alert">
          That report is not available for your role. Choose a report above.
        </p>
      )}
      {defs === null && !error && (
        <p className="mt-6 text-sm text-muted-foreground">Loading reports…</p>
      )}
      {loading && (
        <p className="mt-6 text-sm text-muted-foreground">Loading report…</p>
      )}
      {error && (
        <div className="mt-6 rounded-md border p-4" role="alert">
          <p className="text-sm">{error}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 min-h-11"
            onClick={() => void load()}
          >
            Retry
          </Button>
        </div>
      )}
      {exportError && (
        <p className="mt-4 text-sm" role="alert">
          {exportError}
        </p>
      )}

      {financial && def?.slug === 'financial' && (
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <FinancialCard financial={financial} />
          <section
            aria-label="Collections by method"
            className="rounded-md border p-4"
          >
            <h2 className="text-sm font-semibold">Collections by method</h2>
            <div className="mt-3">
              <StatusBars
                items={financial.collections_by_method.map((row) => ({
                  label: row.method,
                  count: row.count,
                  detail: formatPKR(row.total),
                }))}
              />
            </div>
            <h2 className="mt-5 text-sm font-semibold">
              Invoices by status (now)
            </h2>
            <div className="mt-3">
              <StatusBars
                items={financial.invoices_by_status_now.map((row) => ({
                  label: row.status,
                  count: row.count,
                  detail:
                    row.balance !== undefined
                      ? `balance ${formatPKR(row.balance)}`
                      : undefined,
                }))}
              />
            </div>
          </section>
        </div>
      )}

      {detail && totals && def && def.slug !== 'financial' && (
        <div className="mt-6">
          <section aria-label="Totals" className="rounded-md border p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold">Totals</h2>
              <span className="text-xs text-muted-foreground">
                {periodLabel(detail.period)} ({detail.period.timezone})
              </span>
            </div>
            <p className="mt-2 text-3xl font-semibold tabular-nums">
              {totals.count}
            </p>
            {totals.total !== undefined && (
              <p className="mt-1 text-sm">
                Total{' '}
                <span className="font-medium tabular-nums">
                  {formatPKR(totals.total)}
                </span>
              </p>
            )}
            {totals.outstanding !== undefined && (
              <p className="mt-1 text-sm">
                Outstanding in this selection{' '}
                <span className="font-medium tabular-nums">
                  {formatPKR(totals.outstanding)}
                </span>
              </p>
            )}
            {totals.issued_in_period !== undefined && (
              <p className="mt-1 text-sm">
                Issued in period{' '}
                <span className="font-medium tabular-nums">
                  {totals.issued_in_period}
                </span>
              </p>
            )}
            {totals.by_route && (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {totals.by_route.map((row) => (
                  <li
                    key={row.route}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span>{routeLabel(row.route)}</span>
                    <span className="font-medium tabular-nums">
                      {formatPKR(row.total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {totals.by_status && totals.by_status.length > 0 && (
              <div className="mt-4">
                <StatusBars
                  items={totals.by_status.map((row) => ({
                    label: row.status,
                    count: row.count,
                    detail:
                      row.balance !== undefined
                        ? `balance ${formatPKR(row.balance)}`
                        : undefined,
                  }))}
                />
              </div>
            )}
            {totals.by_method && totals.by_method.length > 0 && (
              <div className="mt-4">
                <StatusBars
                  items={totals.by_method.map((row) => ({
                    label: row.method,
                    count: row.count,
                    detail: formatPKR(row.total),
                  }))}
                />
              </div>
            )}
            {totals.by_department && totals.by_department.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold">By department</h3>
                <div className="mt-2">
                  <StatusBars
                    items={totals.by_department.map((row) => ({
                      label: row.department_name,
                      count: row.count,
                    }))}
                  />
                </div>
              </div>
            )}
          </section>

          {detail.aggregate_only ? (
            <p className="mt-4 max-w-prose text-sm text-muted-foreground">
              This report is aggregate-only for your role: totals are shown
              without individual records.
            </p>
          ) : detail.results.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No records match the selected filters.
            </p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto rounded-md border">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead>
                    <tr className="border-b">
                      {columns.map((column) => (
                        <th
                          key={column.key}
                          scope="col"
                          className="break-words px-3 py-2 font-semibold [overflow-wrap:anywhere]"
                        >
                          {column.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.results.map((row, index) => (
                      <tr key={index} className="border-b last:border-0">
                        {columns.map((column) => (
                          <td
                            key={column.key}
                            className="break-words px-3 py-2 [overflow-wrap:anywhere]"
                          >
                            {cellText(def.slug, column.key, row[column.key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex items-center gap-3 text-sm">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={!detail.previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span>
                  Page {page} · {detail.count} records
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={!detail.next}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
