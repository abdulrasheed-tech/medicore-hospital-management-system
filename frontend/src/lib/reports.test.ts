import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  canViewReports,
  exportReportCsv,
  filenameFromDisposition,
  formatPKR,
  getDashboard,
  getReport,
  listReports,
  periodLabel,
  routeLabel,
} from '@/lib/reports'

const fetchMock = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
    headers: { get: () => null },
    blob: async () => new Blob(['x']),
  }
}

describe('canViewReports', () => {
  it.each(['admin', 'receptionist', 'doctor', 'nurse', 'lab_technician', 'billing'])(
    '%s may view reports',
    (role) => expect(canViewReports(role)).toBe(true),
  )
  it('pharmacist and unknown roles may not', () => {
    expect(canViewReports('pharmacist')).toBe(false)
    expect(canViewReports('Pharmacist')).toBe(false)
    expect(canViewReports(null)).toBe(false)
    expect(canViewReports(undefined)).toBe(false)
  })
})

describe('report client queries', () => {
  it('dashboard sends preset range only', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ sections: {} }))
    await getDashboard({ range: '7d', date_from: '2026-01-01' })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/reports/dashboard/?range=7d')
  })
  it('dashboard custom sends both dates', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ sections: {} }))
    await getDashboard({
      range: 'custom',
      date_from: '2026-12-01',
      date_to: '2026-12-10',
    })
    expect(fetchMock.mock.calls[0][0]).toContain('range=custom')
    expect(fetchMock.mock.calls[0][0]).toContain('date_from=2026-12-01')
    expect(fetchMock.mock.calls[0][0]).toContain('date_to=2026-12-10')
  })
  it('list unwraps results', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ results: [{ slug: 'lab' }] }))
    await expect(listReports()).resolves.toEqual([{ slug: 'lab' }])
    expect(fetchMock.mock.calls[0][0]).toBe('/api/reports/')
  })
  it('detail sends declared filters and page, omits empties', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ results: [] }))
    await getReport('payments', {
      range: '30d',
      method: 'Easypaisa',
      route: 'online',
      status: '',
      page: 2,
    })
    const url = fetchMock.mock.calls[0][0] as string
    expect(url).toContain('/api/reports/payments/?')
    expect(url).toContain('method=Easypaisa')
    expect(url).toContain('route=online')
    expect(url).toContain('page=2')
    expect(url).not.toContain('status=')
  })
})

describe('exportReportCsv', () => {
  it('downloads with the server filename', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      headers: {
        get: () =>
          'attachment; filename="medicore-lab-2026-12-01-to-2026-12-26.csv"',
      },
      blob: async () => new Blob(['a,b']),
      json: async () => ({}),
    })
    const createObjectURL = vi.fn(() => 'blob:x')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    await exportReportCsv('lab', { range: '30d', status: 'Completed' })
    expect(fetchMock.mock.calls[0][0]).toContain('/api/reports/lab/export/?')
    expect(fetchMock.mock.calls[0][0]).toContain('status=Completed')
    expect(click).toHaveBeenCalled()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:x')
    click.mockRestore()
  })
  it('surfaces the row-cap error verbatim', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { detail: 'Export exceeds 10,000 rows; narrow the date range.' },
        false,
        400,
      ),
    )
    await expect(exportReportCsv('lab', { range: '30d' })).rejects.toThrow(
      'Export exceeds 10,000 rows; narrow the date range.',
    )
  })
  it('surfaces denied export detail', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { detail: 'You do not have permission to perform this action.' },
        false,
        403,
      ),
    )
    await expect(
      exportReportCsv('financial', { range: '30d' }),
    ).rejects.toThrow('You do not have permission')
  })
})

describe('formatting helpers', () => {
  it('filename from disposition, fallback otherwise', () => {
    expect(filenameFromDisposition('attachment; filename="a.csv"', 'b.csv')).toBe('a.csv')
    expect(filenameFromDisposition(null, 'b.csv')).toBe('b.csv')
  })
  it('route labels name counter/manual honestly', () => {
    expect(routeLabel('cash')).toBe('Counter (manual)')
    expect(routeLabel('online')).toBe('Online')
  })
  it('period label single day and range', () => {
    const base = { range: 'today', timezone: 'Asia/Karachi' }
    expect(periodLabel({ ...base, date_from: '2026-12-26', date_to: '2026-12-26' })).toBe('2026-12-26')
    expect(periodLabel({ ...base, date_from: '2026-12-01', date_to: '2026-12-26' })).toBe('2026-12-01 to 2026-12-26')
  })
  it('money formats from decimal strings without float drift', () => {
    expect(formatPKR('0.30')).toBe('PKR 0.30')
    expect(formatPKR('1234567.89')).toBe('PKR 1,234,567.89')
  })
})
