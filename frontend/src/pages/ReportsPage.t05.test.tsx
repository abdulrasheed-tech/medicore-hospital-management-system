import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ReportsPage from '@/pages/ReportsPage'
import DashboardPage from '@/pages/DashboardPage'
import StatusBars from '@/components/StatusBars'
import {
  exportReportCsv,
  getDashboard,
  getFinancial,
  getReport,
  listReports,
  type Dashboard,
  type ReportDef,
  type ReportDetail,
} from '@/lib/reports'
import { listAllDepartments } from '@/lib/organization'
import { ApiError } from '@/lib/api'
import type { SessionUser } from '@/context/AuthContext'

/**
 * M10-T05 frontend gap probes (page level), Spec 009:
 * - DR-08/FR-010: custom range end < start and missing dates show a
 *   client message, make no API call, and clear the stale report
 *   (spec: "no partial report is shown"); a server 400 still
 *   surfaces verbatim and also clears stale rows.
 * - FR-014/DR-09: long unbroken names wrap; empty bars render
 *   nothing (all-zero bars already covered in StatusBars.test.tsx).
 * - Snapshot ("now"/as-of) vs period vs today labels stay distinct.
 * - Deep links: denied financial slug for a Doctor and an unknown
 *   slug are graceful with no data call; a custom-range deep link
 *   preselects its dates.
 * - DR-02: no financial section on the dashboard means no money
 *   text, even if stray money fields ride along in a mock.
 * Already covered: financial deep link denied (ReportsPage.test),
 * export cap error verbatim, doctor dashboard without money card.
 */

vi.mock('@/lib/reports', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/reports')>()
  return {
    ...original,
    listReports: vi.fn(),
    getReport: vi.fn(),
    getFinancial: vi.fn(),
    getDashboard: vi.fn(),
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
    first_name: 'Test',
    last_name: '',
    role,
    must_change_password: false,
  }) as SessionUser

const def = (o: Partial<ReportDef> = {}): ReportDef => ({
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
const dashPeriod = {
  range: '7d',
  date_from: '2026-12-20',
  date_to: '2026-12-26',
  timezone: 'Asia/Karachi',
}
const dash = (sections: Dashboard['sections']): Dashboard => ({
  role: 'doctor',
  generated_at: '2026-12-26T10:30:00+05:00',
  period: dashPeriod,
  sections,
})
const financial = {
  currency: 'PKR',
  period: dashPeriod,
  collections_cash: '12500.00',
  collections_online: '3400.00',
  collections_total: '15900.00',
  collections_by_method: [],
  refunds_total: '0.00',
  refunds_count: 0,
  online_failed_in_period: 1,
  online_pending_now: 2,
  outstanding_now: '45200.00',
  invoices_by_status_now: [],
  as_of: '2026-12-26T10:30:00+05:00',
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listAllDepartments).mockResolvedValue([
    { id: 3, name: 'OPD' } as never,
  ])
})

function renderReports(path = '/reports') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ReportsPage />
    </MemoryRouter>,
  )
}
function renderDashboard() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  )
}

describe('ReportsPage M10-T05 probes', () => {
  it('custom end < start: client message, no API call, stale report cleared, then recovers', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderReports()
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
    expect(getReport).toHaveBeenCalledTimes(1)

    await userEvent.selectOptions(screen.getByLabelText('Period'), 'custom')
    expect(
      await screen.findByText(/both a start date and an end date/),
    ).toBeInTheDocument()
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Ahmed Raza')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('From'), {
      target: { value: '2026-12-10' },
    })
    expect(getReport).toHaveBeenCalledTimes(1)

    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: '2026-12-01' },
    })
    expect(
      await screen.findByText(/End date must be on or after the start date/),
    ).toBeInTheDocument()
    expect(getReport).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Totals')).not.toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('To'), {
      target: { value: '2026-12-20' },
    })
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
    expect(getReport).toHaveBeenLastCalledWith(
      'appointments',
      expect.objectContaining({
        range: 'custom',
        date_from: '2026-12-10',
        date_to: '2026-12-20',
      }),
    )
  })

  it('server 400 surfaces verbatim and clears the stale report; retry recovers', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    vi.mocked(getReport)
      .mockResolvedValueOnce(detail())
      .mockRejectedValueOnce(
        new ApiError(400, 'date_to: End date must be on or after start date.'),
      )
      .mockResolvedValue(detail())
    renderReports()
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Arrived')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'date_to: End date must be on or after start date.',
    )
    expect(screen.queryByText('Ahmed Raza')).not.toBeInTheDocument()
    expect(screen.queryByText('Totals')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
  })

  it('long unbroken patient/provider names wrap inside the scrolling table', async () => {
    const longPatient = 'MuhammadAbdulRasheedTalalBinMuhammadRafiqueChaudhry'
    const longProvider = 'DrAlexandrinaFeatherstonehaughWorthingtonSmythe'
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    vi.mocked(getReport).mockResolvedValue(
      detail({
        results: [
          {
            scheduled_start: '2026-12-26T09:00:00+05:00',
            patient_name: longPatient,
            patient_mrn: 'MC-2026-000001',
            provider_name: longProvider,
            department_name: 'OPD',
            visit_type_name: 'Consultation',
            status: 'Scheduled',
          },
        ],
      }),
    )
    renderReports()
    const patientCell = await screen.findByText(longPatient)
    expect(patientCell.className).toContain('break-words')
    expect(patientCell.className).toContain('[overflow-wrap:anywhere]')
    expect(screen.getByText(longProvider).className).toContain('break-words')
    expect(patientCell.closest('table')?.parentElement?.className).toContain(
      'overflow-x-auto',
    )
  })

  it('deep link to unknown slug is graceful and the picker recovers', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderReports('/reports?report=does-not-exist')
    expect(
      await screen.findByText(/not available for your role/),
    ).toBeInTheDocument()
    expect(getReport).not.toHaveBeenCalled()
    expect(getFinancial).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: 'Export CSV' }),
    ).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Report'), 'appointments')
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
  })

  it('deep link to financial slug for a doctor shows no money and no export', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    renderReports('/reports?report=financial&range=today')
    expect(
      await screen.findByText(/not available for your role/),
    ).toBeInTheDocument()
    expect(getReport).not.toHaveBeenCalled()
    expect(getFinancial).not.toHaveBeenCalled()
    expect(
      screen.queryByRole('button', { name: 'Export CSV' }),
    ).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/PKR|Collections/)
  })

  it('custom-range deep link preselects both dates', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    vi.mocked(getReport).mockResolvedValue(detail())
    renderReports(
      '/reports?report=appointments&range=custom&date_from=2026-12-01&date_to=2026-12-10',
    )
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01')
    expect(screen.getByLabelText('To')).toHaveValue('2026-12-10')
    expect(getReport).toHaveBeenCalledWith(
      'appointments',
      expect.objectContaining({
        range: 'custom',
        date_from: '2026-12-01',
        date_to: '2026-12-10',
      }),
    )
  })

  it('export denied error surfaces verbatim and keeps the report', async () => {
    currentUser = user('doctor')
    vi.mocked(listReports).mockResolvedValue([def()])
    vi.mocked(getReport).mockResolvedValue(detail())
    vi.mocked(exportReportCsv).mockRejectedValue(
      new ApiError(403, 'You do not have permission to perform this action.'),
    )
    renderReports()
    expect(await screen.findByText('Ahmed Raza')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to perform this action.',
    )
    expect(screen.getByText('Ahmed Raza')).toBeInTheDocument()
  })
})

describe('DashboardPage M10-T05 probes', () => {
  it('custom with missing dates: client message, no API call, stale figures cleared', async () => {
    currentUser = user('doctor')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({ my_draft_encounters_now: { count: 1, report: 'encounters' } }),
    )
    renderDashboard()
    expect(await screen.findByText('My draft encounters')).toBeInTheDocument()
    expect(getDashboard).toHaveBeenCalledTimes(1)

    await userEvent.selectOptions(screen.getByLabelText('Period'), 'custom')
    expect(
      await screen.findByText(/both a start date and an end date/),
    ).toBeInTheDocument()
    expect(getDashboard).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('My draft encounters')).not.toBeInTheDocument()
  })

  it('snapshot, today and period sections carry distinct basis labels', async () => {
    currentUser = user('admin')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({
        lab_pending_now: { count: 3, report: 'lab' },
        appointments_today_by_status: {
          count: 5,
          by_status: [{ status: 'Scheduled', count: 5 }],
          report: 'appointments',
        },
        encounters_in_period_by_status: {
          count: 4,
          by_status: [{ status: 'Finalized', count: 4 }],
          report: 'encounters',
        },
        mystery_queue_now: { count: 1 },
      }),
    )
    renderDashboard()
    const snapshot = await screen.findByRole('region', {
      name: 'Lab requests pending',
    })
    expect(within(snapshot).getByText('Now')).toBeInTheDocument()
    const today = screen.getByRole('region', { name: "Today's appointments" })
    expect(within(today).getByText('Today')).toBeInTheDocument()
    const periodSection = screen.getByRole('region', { name: 'Encounters' })
    expect(
      within(periodSection).getByText('2026-12-20 to 2026-12-26'),
    ).toBeInTheDocument()
    // An unrecognised *_now section is still a snapshot, never period.
    const unknown = screen.getByRole('region', { name: 'mystery_queue_now' })
    expect(within(unknown).getByText('Now')).toBeInTheDocument()
  })

  it('financial card labels period figures vs now/as-of snapshots', async () => {
    currentUser = user('billing')
    vi.mocked(getDashboard).mockResolvedValue(dash({ financial }))
    renderDashboard()
    const card = await screen.findByRole('region', {
      name: 'Financial summary',
    })
    expect(within(card).getByText('2026-12-20 to 2026-12-26')).toBeInTheDocument()
    expect(
      within(card).getByText('Online payments failed in period'),
    ).toBeInTheDocument()
    expect(
      within(card).getByText('Online payments awaiting payment now'),
    ).toBeInTheDocument()
    expect(within(card).getByText('Outstanding now')).toBeInTheDocument()
    expect(
      within(card).getByText(/current snapshot as of 2026-12-26T10:30:00\+05:00/),
    ).toBeInTheDocument()
  })

  it('absent financial section renders no money even with stray fields', async () => {
    currentUser = user('doctor')
    const stray = dash({
      my_appointments_today_by_status: {
        count: 2,
        by_status: [{ status: 'Scheduled', count: 2, balance: '888.00' }],
        outstanding: '999.00',
        currency: 'PKR',
        collections_cash: '777.00',
        collections_total: '999.00',
        report: 'appointments',
      } as never,
    })
    ;(stray as unknown as Record<string, unknown>).collections_total = '999.00'
    vi.mocked(getDashboard).mockResolvedValue(stray)
    renderDashboard()
    expect(await screen.findByText('My appointments today')).toBeInTheDocument()
    expect(screen.queryByText('Financial summary')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/PKR|Collections|Outstanding/)
  })
})

describe('StatusBars M10-T05 probes', () => {
  it('empty bars array renders an empty list, never NaN', () => {
    const { container } = render(<StatusBars items={[]} />)
    expect(container.querySelector('ul')).not.toBeNull()
    expect(container.querySelectorAll('li')).toHaveLength(0)
    expect(container.innerHTML).not.toContain('NaN')
  })

  it('long bar label wraps and the count stays intact', () => {
    const longLabel = 'DepartmentOfCardiothoracicAndVascularSurgeryOutpatients'
    render(<StatusBars items={[{ label: longLabel, count: 42 }]} />)
    const label = screen.getByText(longLabel)
    expect(label.className).toContain('break-words')
    expect(label.className).toContain('[overflow-wrap:anywhere]')
    expect(screen.getByText('42')).toBeInTheDocument()
  })
})
