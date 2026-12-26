import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import DashboardPage from '@/pages/DashboardPage'
import { getDashboard, type Dashboard } from '@/lib/reports'
import type { SessionUser } from '@/context/AuthContext'

vi.mock('@/lib/reports', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/reports')>()
  return { ...original, getDashboard: vi.fn() }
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

const period = {
  range: 'today',
  date_from: '2026-12-26',
  date_to: '2026-12-26',
  timezone: 'Asia/Karachi',
}
const financial = {
  currency: 'PKR',
  period,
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
const dash = (sections: Dashboard['sections']): Dashboard => ({
  role: 'doctor',
  generated_at: '2026-12-26T10:30:00+05:00',
  period,
  sections,
})

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.useRealTimers())

describe('DashboardPage', () => {
  it('doctor sees own sections and no money card', async () => {
    currentUser = user('doctor')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({
        my_appointments_today_by_status: {
          count: 3,
          by_status: [
            { status: 'Scheduled', count: 2 },
            { status: 'Arrived', count: 1 },
          ],
          report: 'appointments',
          filters: { range: 'today' },
        },
        my_draft_encounters_now: { count: 1, report: 'encounters' },
      }),
    )
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('My appointments today')).toBeInTheDocument()
    expect(screen.getByText('Scheduled')).toBeInTheDocument()
    expect(screen.queryByText('Financial summary')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/PKR|Collections/)
    expect(screen.getByRole('link', { name: 'Reports' })).toBeInTheDocument()
  })

  it('billing sees financial card with counter/online split', async () => {
    currentUser = user('billing')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({
        unpaid_or_partial_now: {
          count: 4,
          outstanding: '45200.00',
          currency: 'PKR',
          report: 'invoices',
        },
        financial,
      }),
    )
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Financial summary')).toBeInTheDocument()
    expect(screen.getByText(/Collections — counter \(manual\)/)).toBeInTheDocument()
    expect(screen.getByText('PKR 12,500.00')).toBeInTheDocument()
    expect(screen.getByText('PKR 15,900.00')).toBeInTheDocument()
    expect(screen.getByText(/not deducted from collections/)).toBeInTheDocument()
  })

  it('pharmacist gets explicit empty state and no Reports link', async () => {
    currentUser = user('pharmacist')
    vi.mocked(getDashboard).mockResolvedValue(dash({}))
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    expect(
      await screen.findByText(/No dashboard figures are available/),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument()
  })

  it('receptionist sections render with report links', async () => {
    currentUser = user('receptionist')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({
        check_ins_today: { count: 5, report: 'appointments' },
        duplicate_reviews_pending_now: { count: 2 },
      }),
    )
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Check-ins today')).toBeInTheDocument()
    expect(screen.getByText('Duplicate reviews pending')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute(
      'href',
      '/reports?report=appointments',
    )
  })

  it('empty counts show explicit empty text', async () => {
    currentUser = user('nurse')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({
        appointments_today_by_status: {
          count: 0,
          by_status: [{ status: 'Scheduled', count: 0 }],
          report: 'appointments',
        },
      }),
    )
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('No appointments today.')).toBeInTheDocument()
  })

  it('preset change re-queries with exact params', async () => {
    currentUser = user('doctor')
    vi.mocked(getDashboard).mockResolvedValue(dash({}))
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    await screen.findByText(/No dashboard figures/)
    await userEvent.selectOptions(screen.getByLabelText('Period'), '7d')
    expect(getDashboard).toHaveBeenLastCalledWith({ range: '7d' })
  })

  it('refresh re-queries and no timer auto-refetches', async () => {
    vi.useFakeTimers()
    currentUser = user('doctor')
    vi.mocked(getDashboard).mockResolvedValue(dash({}))
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    await act(async () => {})
    expect(getDashboard).toHaveBeenCalledTimes(1)
    await act(async () => {
      vi.advanceTimersByTime(10 * 60 * 1000)
    })
    expect(getDashboard).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(getDashboard).toHaveBeenCalledTimes(2)
  })

  it('error state offers retry', async () => {
    currentUser = user('doctor')
    vi.mocked(getDashboard)
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue(dash({}))
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the dashboard.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText(/No dashboard figures/)).toBeInTheDocument()
  })

  it('no CNIC/phone/DOB text rendered from fixtures', async () => {
    currentUser = user('admin')
    vi.mocked(getDashboard).mockResolvedValue(
      dash({
        registrations_in_period: { count: 2, report: 'registrations' },
        financial,
      }),
    )
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    )
    await screen.findByText('Patient registrations')
    expect(document.body.textContent).not.toMatch(
      /national_id|CNIC|date of birth/i,
    )
  })
})
