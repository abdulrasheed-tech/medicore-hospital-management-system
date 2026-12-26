import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ReportsPage from '@/pages/ReportsPage'
import {
  exportReportCsv,
  getFinancial,
  getReport,
  listReports,
  type ReportDef,
  type ReportDetail,
} from '@/lib/reports'
import { listAllDepartments } from '@/lib/organization'
import { ApiError } from '@/lib/api'
import type { SessionUser } from '@/context/AuthContext'

vi.mock('@/lib/reports', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/reports')>()
  return {
    ...original,
    listReports: vi.fn(),
    getReport: vi.fn(),
    getFinancial: vi.fn(),
    exportReportCsv: vi.fn(),
  }
})
vi.mock('@/lib/organization', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('@/lib/organization')>()
  return { ...original, listAllDepartments: vi.fn() }
})
let currentUser: SessionUser | null = null
vi.mock('@/context/AuthContext', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/context/AuthContext')>()
  return {
    ...original,
    useAuth: () => ({
      user: currentUser,
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      changePassword: vi.fn(),
    }),
  }
})
const user = (role: string): SessionUser =>
  ({
    id: 1,
    username: 'u',
    first_name: '',
    last_name: '',
    role,
    must_change_password: false,
  }) as SessionUser

const def = (o: Partial<ReportDef>): ReportDef => ({
  slug: 'appointments',
  title: 'Appointments',
  description: 'Appointments in the selected period, by status.',
  filters: ['range', 'status', 'department'],
  status_options: ['Scheduled', 'Arrived', 'Completed'],
  method_options: [],
  route_options: [],
  exportable: true,
  aggregate_only: false,
  ...o,
})
const period = {
  range: '30d',
  date_from: '2026-11-27',
  date_to: '2026-12-26',
  timezone: 'Asia/Karachi',
}
const detail = (o: Partial<ReportDetail> = {}): ReportDetail => ({
  report: 'appointments',
  period,
  filters_applied: {},
  aggregate_only: false,
  totals: {
    count: 2,
    by_status: [
      { status: 'Scheduled', count: 1 },
      { status: 'Arrived', count: 1 },
      { status: 'Completed', count: 0 },
    ],
  },
  count: 2,
  next: null,
  previous: null,
  results: [
    {
      scheduled_start: '2026-12-26T09:00:00+05:00',
      patient_name: 'Ahmed Raza',
      patient_mrn: 'MC-2026-000001',
      provider_name: 'Dr Sara',
      department_name: 'OPD',
      visit_type_name: 'Consultation',
      status: 'Scheduled',
    },
  ],
  ...o,
})

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listAllDepartments).mockResolvedValue([
    { id: 3, name: 'OPD' } as never,
  ])
})

function renderPage(path = '/reports') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ReportsPage />
    </MemoryRouter>,
  )
}

describe('ReportsPage', () => {
  it('pharmacist makes zero report API calls', () => {
    currentUser = user('pharmacist')
    renderPage()
    expect(screen.getByText(/No reports are available/)).toBeInTheDocument()
    expect(listReports).not.toHaveBeenCalled()
    expect(getReport).not.toHaveBeenCalled()
  })

  it('doctor picker has no department control and rows render', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderPage()
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
    expect(screen.getByText('MC-2026-000001')).toBeInTheDocument()
    expect(screen.queryByLabelText('Department')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toBeInTheDocument()
    expect(listAllDepartments).not.toHaveBeenCalled()
  })

  it('admin gets department control populated from API', async () => {
    currentUser = user('admin')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderPage()
    expect(await screen.findByLabelText('Department')).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'OPD' })).toBeInTheDocument()
  })

  it('status filter re-queries with exact params', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderPage()
    await screen.findByText('Ahmed Raza')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Arrived')
    expect(getReport).toHaveBeenLastCalledWith(
      'appointments',
      expect.objectContaining({ status: 'Arrived', range: '30d', page: 1 }),
    )
  })

  it('totals and bars show labels and counts incl zero', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderPage()
    await screen.findByText('Ahmed Raza')
    expect(screen.getByText('Totals')).toBeInTheDocument()
    expect(screen.getAllByText('Completed').length).toBeGreaterThan(0)
  })

  it('no-match state keeps filters visible', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(
      detail({ count: 0, results: [], totals: { count: 0, by_status: [] } }),
    )
    renderPage()
    expect(
      await screen.findByText('No records match the selected filters.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Status')).toBeInTheDocument()
  })

  it('aggregate-only renders totals copy, no table', async () => {
    currentUser = user('admin')
    vi.mocked(listReports).mockResolvedValue([
      def({
        slug: 'encounters',
        title: 'Encounters',
        aggregate_only: true,
        status_options: ['Draft', 'Finalized'],
      }),
    ])
    vi.mocked(getReport).mockResolvedValue(
      detail({
        report: 'encounters',
        aggregate_only: true,
        results: [],
        totals: {
          count: 5,
          by_status: [
            { status: 'Draft', count: 2 },
            { status: 'Finalized', count: 3 },
          ],
        },
        count: 5,
      }),
    )
    renderPage()
    expect(await screen.findByText(/aggregate-only for your role/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('pagination next re-queries page 2', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(
      detail({ next: 'http://x?page=2', count: 40 }),
    )
    renderPage()
    await screen.findByText('Ahmed Raza')
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(getReport).toHaveBeenLastCalledWith(
      'appointments',
      expect.objectContaining({ page: 2 }),
    )
  })

  it('export success calls client with current filters', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(detail())
    vi.mocked(exportReportCsv).mockResolvedValue(undefined)
    renderPage()
    await screen.findByText('Ahmed Raza')
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(exportReportCsv).toHaveBeenCalledWith(
      'appointments',
      expect.objectContaining({ range: '30d' }),
    )
  })

  it('export cap error surfaced verbatim', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport).mockResolvedValue(detail())
    vi.mocked(exportReportCsv).mockRejectedValue(
      new ApiError(400, 'Export exceeds 10,000 rows; narrow the date range.'),
    )
    renderPage()
    await screen.findByText('Ahmed Raza')
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(
      await screen.findByText(
        'Export exceeds 10,000 rows; narrow the date range.',
      ),
    ).toBeInTheDocument()
  })

  it('deep link preselects report and range', async () => {
    currentUser = user('receptionist')
    vi.mocked(listReports).mockResolvedValue([
      def({}),
      def({ slug: 'registrations', title: 'Patient registrations' }),
    ])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderPage('/reports?report=registrations&range=today')
    await screen.findByText('Ahmed Raza')
    expect(getReport).toHaveBeenCalledWith(
      'registrations',
      expect.objectContaining({ range: 'today' }),
    )
  })

  it('deep link to denied slug is graceful, no detail call', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    renderPage('/reports?report=financial')
    expect(
      await screen.findByText(/not available for your role/),
    ).toBeInTheDocument()
    expect(getReport).not.toHaveBeenCalled()
    expect(getFinancial).not.toHaveBeenCalled()
  })

  it('financial report renders money card and method bars', async () => {
    currentUser = user('billing')
    vi.mocked(listReports).mockResolvedValue([
      def({
        slug: 'financial',
        title: 'Financial summary',
        filters: ['range'],
        status_options: [],
        aggregate_only: true,
      }),
    ])
    vi.mocked(getFinancial).mockResolvedValue({
      currency: 'PKR',
      period,
      collections_cash: '0.10',
      collections_online: '0.20',
      collections_total: '0.30',
      collections_by_method: [
        { method: 'Cash', count: 1, total: '0.10' },
        { method: 'Easypaisa', count: 1, total: '0.20' },
      ],
      refunds_total: '0.00',
      refunds_count: 0,
      online_failed_in_period: 0,
      online_pending_now: 0,
      outstanding_now: '0.00',
      invoices_by_status_now: [{ status: 'Paid', count: 2, balance: '0.00' }],
      as_of: '2026-12-26T10:30:00+05:00',
    })
    renderPage()
    expect(await screen.findByText('Collections total')).toBeInTheDocument()
    // API total displayed, never client-summed floats.
    expect(screen.getByText('PKR 0.30')).toBeInTheDocument()
    expect(screen.getByText('Collections by method')).toBeInTheDocument()
  })

  it('payments route/method controls render from declared filters', async () => {
    currentUser = user('billing')
    vi.mocked(listReports).mockResolvedValue([
      def({
        slug: 'payments',
        title: 'Payments',
        filters: ['range', 'method', 'route'],
        status_options: [],
        method_options: ['Cash', 'Easypaisa'],
        route_options: ['cash', 'online'],
      }),
    ])
    vi.mocked(getReport).mockResolvedValue(
      detail({
        report: 'payments',
        totals: {
          count: 1,
          total: '100.00',
          by_route: [
            { route: 'cash', total: '100.00' },
            { route: 'online', total: '0.00' },
          ],
          by_method: [{ method: 'Cash', count: 1, total: '100.00' }],
        },
        results: [
          {
            date: '2026-12-26',
            receipt_reference: 'RCPT-2026-000001',
            invoice_number: 'INV-2026-000001',
            patient_name: 'Ahmed Raza',
            patient_mrn: 'MC-2026-000001',
            method: 'Cash',
            route: 'cash',
            amount: '100.00',
          },
        ],
        count: 1,
      }),
    )
    renderPage()
    expect(await screen.findByLabelText('Method')).toBeInTheDocument()
    expect(screen.getByLabelText('Route')).toBeInTheDocument()
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
    expect(screen.getAllByText('Counter (manual)').length).toBeGreaterThan(0)
  })

  it('error state with retry', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def({})])
    vi.mocked(getReport)
      .mockRejectedValueOnce(new ApiError(400, 'status: invalid'))
      .mockResolvedValue(detail())
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('status: invalid')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
  })
})
