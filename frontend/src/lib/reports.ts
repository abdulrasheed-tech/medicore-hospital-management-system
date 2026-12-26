import { api, ApiError } from '@/lib/api'
import { formatPKR } from '@/lib/billing'

export { formatPKR }

/**
 * API client for dashboard & reports (Spec 009, M10-T04).
 *
 * The backend registry is authoritative: the report list is
 * role-filtered server-side, sections absent from the dashboard
 * response are never rendered, and money figures exist only in the
 * `financial` block (Billing/Admin, DR-02). Money stays decimal
 * strings end to end; this client formats for display only and
 * never sums money client-side — totals always come from the API.
 * Patient identifiers never exceed name + MRN (DR-06).
 */

export type PeriodRange = 'today' | '7d' | '30d' | 'custom'

export interface PeriodParams {
  range: PeriodRange
  date_from?: string
  date_to?: string
}

export interface ResolvedPeriod {
  range: string
  date_from: string
  date_to: string
  timezone: string
}

export interface StatusCount {
  status: string
  count: number
  total?: string
  balance?: string
}

export interface MethodTotal {
  method: string
  count: number
  total: string
}

export interface FinancialSummary {
  currency: string
  period: ResolvedPeriod
  collections_cash: string
  collections_online: string
  collections_total: string
  collections_by_method: MethodTotal[]
  refunds_total: string
  refunds_count: number
  online_failed_in_period: number
  online_pending_now: number
  outstanding_now: string
  invoices_by_status_now: StatusCount[]
  as_of: string
}

export interface DashboardSection {
  count?: number
  by_status?: StatusCount[]
  outstanding?: string
  currency?: string
  report?: string
  filters?: Record<string, string>
  [key: string]: unknown
}

export interface Dashboard {
  role: string | null
  generated_at: string
  period: ResolvedPeriod
  sections: Record<string, DashboardSection | FinancialSummary>
}

export interface ReportDef {
  slug: string
  title: string
  description: string
  filters: string[]
  status_options: string[]
  method_options: string[]
  route_options: string[]
  exportable: boolean
  aggregate_only: boolean
}

export interface ReportTotals {
  count: number
  by_status?: StatusCount[]
  by_department?: {
    department: number
    department_name: string
    count: number
  }[]
  by_method?: MethodTotal[]
  by_route?: { route: string; total: string }[]
  issued_in_period?: number
  outstanding?: string
  total?: string
  currency?: string
}

export type ReportRow = Record<string, string | number | null>

export interface ReportDetail {
  report: string
  period: ResolvedPeriod
  filters_applied: Record<string, string | null>
  aggregate_only: boolean
  totals: ReportTotals
  count: number
  next: string | null
  previous: string | null
  results: ReportRow[]
}

export interface ReportFilters extends PeriodParams {
  status?: string
  department?: string
  method?: string
  route?: string
  page?: number
}

/** Roles with at least one report (plan.md registry): everyone
 * except Pharmacist. The API enforces the same list server-side;
 * this only gates the nav entry and page shell. */
const REPORT_ROLES = new Set([
  'admin',
  'receptionist',
  'doctor',
  'nurse',
  'lab_technician',
  'billing',
])

export function canViewReports(
  role: string | null | undefined,
): boolean {
  return typeof role === 'string' && REPORT_ROLES.has(role.toLowerCase())
}

export function isAdminRole(role: string | null | undefined): boolean {
  return typeof role === 'string' && role.toLowerCase() === 'admin'
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

/**
 * Client-side custom-period validation (DR-08/FR-010). The backend
 * stays authoritative (span cap, field errors); this only catches
 * the two cases the user can fix inline — missing dates and an end
 * before the start — so no request is made and no stale figures
 * are shown for an unusable period. ISO dates compare correctly
 * as strings.
 */
export function periodError(params: PeriodParams): string | null {
  if (params.range !== 'custom') return null
  if (!params.date_from || !params.date_to) {
    return 'Choose both a start date and an end date for a custom period.'
  }
  if (params.date_to < params.date_from) {
    return 'End date must be on or after the start date.'
  }
  return null
}

function periodQuery(params: PeriodParams): Record<string, string | undefined> {
  return {
    range: params.range,
    date_from: params.range === 'custom' ? params.date_from : undefined,
    date_to: params.range === 'custom' ? params.date_to : undefined,
  }
}

export function getDashboard(params: PeriodParams): Promise<Dashboard> {
  return api<Dashboard>(`/api/reports/dashboard/${query(periodQuery(params))}`)
}

export async function listReports(): Promise<ReportDef[]> {
  const data = await api<{ results: ReportDef[] }>('/api/reports/')
  return data.results
}

export function getReport(
  slug: string,
  filters: ReportFilters,
): Promise<ReportDetail> {
  return api<ReportDetail>(
    `/api/reports/${slug}/${query({
      ...periodQuery(filters),
      status: filters.status,
      department: filters.department,
      method: filters.method,
      route: filters.route,
      page: filters.page,
    })}`,
  )
}

export function getFinancial(params: PeriodParams): Promise<FinancialSummary> {
  return api<FinancialSummary>(
    `/api/reports/financial/${query(periodQuery(params))}`,
  )
}

const API_BASE = import.meta.env.VITE_API_URL ?? ''

export function filenameFromDisposition(
  header: string | null,
  fallback: string,
): string {
  if (!header) return fallback
  // RFC 5987 filename* (charset'lang'percent-encoded) wins over the
  // plain filename when a server or proxy sends both.
  const star = header.match(/filename\*\s*=\s*[^';]*'[^';]*'([^;]+)/i)
  const quoted = header.match(/filename\s*=\s*"((?:\\.|[^"\\])*)"/i)
  const unquoted = header.match(/filename\s*=\s*([^;]+)/i)
  let name: string | undefined
  if (star) {
    try {
      name = decodeURIComponent(star[1].trim())
    } catch {
      name = star[1].trim()
    }
  } else if (quoted) {
    name = quoted[1].replace(/\\(["\\])/g, '$1')
  } else if (unquoted) {
    name = unquoted[1].trim().replace(/^"|"$/g, '')
  }
  // Never let a header value carry path components into the
  // download name.
  name = name?.split(/[\\/]/).pop()?.trim()
  return name ? name : fallback
}

/** Download the CSV export for the current filters. The export is
 * audit-logged server-side and never stored (DR-05); errors (the
 * 10,000-row cap, denied role) surface verbatim. */
export async function exportReportCsv(
  slug: string,
  filters: ReportFilters,
): Promise<void> {
  const invalid = periodError(filters)
  if (invalid) throw new ApiError(400, invalid)
  const path = `/api/reports/${slug}/export/${query({
    ...periodQuery(filters),
    status: filters.status,
    department: filters.department,
    method: filters.method,
    route: filters.route,
  })}`
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
  })
  if (!response.ok) {
    let detail = `Request failed (${response.status})`
    try {
      const payload = (await response.json()) as Record<string, unknown>
      if (typeof payload.detail === 'string') {
        detail = payload.detail
      } else {
        const messages = Object.entries(payload).flatMap(([key, value]) =>
          Array.isArray(value)
            ? value.map((message) => `${key}: ${String(message)}`)
            : [`${key}: ${String(value)}`],
        )
        if (messages.length > 0) detail = messages.join(' ')
      }
    } catch {
      // Non-JSON error body: keep the status-based message.
    }
    throw new ApiError(response.status, detail)
  }
  const blob = await response.blob()
  const filename = filenameFromDisposition(
    response.headers.get('Content-Disposition'),
    `medicore-${slug}.csv`,
  )
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Allow-listed table columns per report — exactly the API row
 * fields (registry row_fields), in display order. */
export const REPORT_COLUMNS: Record<
  string,
  { key: string; label: string; money?: boolean; datetime?: boolean }[]
> = {
  appointments: [
    { key: 'scheduled_start', label: 'Scheduled', datetime: true },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'provider_name', label: 'Provider' },
    { key: 'department_name', label: 'Department' },
    { key: 'visit_type_name', label: 'Visit type' },
    { key: 'status', label: 'Status' },
  ],
  registrations: [
    { key: 'created_at', label: 'Registered', datetime: true },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'status', label: 'Status' },
  ],
  encounters: [
    { key: 'encounter_datetime', label: 'Encounter', datetime: true },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'status', label: 'Status' },
  ],
  lab: [
    { key: 'created_at', label: 'Requested', datetime: true },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'test_name', label: 'Test' },
    { key: 'status', label: 'Status' },
  ],
  prescriptions: [
    { key: 'created_at', label: 'Created', datetime: true },
    { key: 'finalised_at', label: 'Finalised', datetime: true },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'medication_name', label: 'Medication' },
    { key: 'status', label: 'Status' },
  ],
  invoices: [
    { key: 'created_at', label: 'Created', datetime: true },
    { key: 'invoice_number', label: 'Invoice' },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'status', label: 'Status' },
    { key: 'total', label: 'Total', money: true },
    { key: 'balance', label: 'Balance', money: true },
  ],
  payments: [
    { key: 'date', label: 'Date' },
    { key: 'receipt_reference', label: 'Receipt' },
    { key: 'invoice_number', label: 'Invoice' },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'method', label: 'Method' },
    { key: 'route', label: 'Route' },
    { key: 'amount', label: 'Amount', money: true },
  ],
  refunds: [
    { key: 'date', label: 'Date' },
    { key: 'invoice_number', label: 'Invoice' },
    { key: 'patient_name', label: 'Patient' },
    { key: 'patient_mrn', label: 'MRN' },
    { key: 'method', label: 'Method' },
    { key: 'amount', label: 'Amount', money: true },
  ],
}

export function routeLabel(route: string): string {
  if (route === 'cash') return 'Counter (manual)'
  if (route === 'online') return 'Online'
  return route
}

export function periodLabel(period: ResolvedPeriod): string {
  if (period.date_from === period.date_to) return period.date_from
  return `${period.date_from} to ${period.date_to}`
}
