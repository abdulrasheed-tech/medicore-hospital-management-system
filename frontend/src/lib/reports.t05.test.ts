import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  exportReportCsv,
  filenameFromDisposition,
  periodError,
} from '@/lib/reports'

/**
 * M10-T05 frontend gap probes (lib level), Spec 009:
 * - DR-08/FR-010 custom period: missing dates and end < start are
 *   caught client-side with a plain message (server stays
 *   authoritative for span/other validation).
 * - DR-04/DR-05 export: filename handling for quoted, unquoted,
 *   RFC 5987 (filename*) and missing Content-Disposition values;
 *   export errors surface verbatim (detail, field errors, and a
 *   status fallback for non-JSON bodies).
 * Already covered in reports.test.ts: quoted filename, null header
 * fallback, row-cap and denied detail errors.
 */

const fetchMock = vi.fn()

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('periodError (custom range client validation)', () => {
  it('presets never error, even with stray dates', () => {
    expect(periodError({ range: 'today' })).toBeNull()
    expect(
      periodError({ range: '7d', date_from: '2026-12-10', date_to: '2026-12-01' }),
    ).toBeNull()
  })

  it('custom with both dates missing asks for both', () => {
    expect(periodError({ range: 'custom' })).toMatch(/both a start date and an end date/)
  })

  it('custom with only one date asks for both', () => {
    expect(periodError({ range: 'custom', date_from: '2026-12-01' })).toMatch(
      /both a start date and an end date/,
    )
    expect(periodError({ range: 'custom', date_to: '2026-12-01' })).toMatch(
      /both a start date and an end date/,
    )
    expect(
      periodError({ range: 'custom', date_from: '', date_to: '2026-12-01' }),
    ).toMatch(/both a start date and an end date/)
  })

  it('custom end before start is invalid; equal dates are valid', () => {
    expect(
      periodError({ range: 'custom', date_from: '2026-12-10', date_to: '2026-12-01' }),
    ).toMatch(/on or after the start date/)
    expect(
      periodError({ range: 'custom', date_from: '2026-12-10', date_to: '2026-12-10' }),
    ).toBeNull()
    expect(
      periodError({ range: 'custom', date_from: '2026-12-01', date_to: '2026-12-10' }),
    ).toBeNull()
  })
})

describe('filenameFromDisposition variants', () => {
  it('quoted filename may contain a semicolon', () => {
    expect(
      filenameFromDisposition('attachment; filename="medicore;lab.csv"', 'b.csv'),
    ).toBe('medicore;lab.csv')
  })

  it('unquoted filename is trimmed and stops at the next parameter', () => {
    expect(
      filenameFromDisposition(
        'attachment; filename= medicore-lab.csv ; size=123',
        'b.csv',
      ),
    ).toBe('medicore-lab.csv')
  })

  it('RFC 5987 filename* is percent-decoded and wins over filename', () => {
    expect(
      filenameFromDisposition(
        "attachment; filename=\"medicore-lab-ascii.csv\"; filename*=UTF-8''medicore-lab-%E2%80%93final.csv",
        'b.csv',
      ),
    ).toBe('medicore-lab-–final.csv')
  })

  it('RFC 5987 with a language tag decodes', () => {
    expect(
      filenameFromDisposition(
        "attachment; filename*=UTF-8'en'medicore%20lab.csv",
        'b.csv',
      ),
    ).toBe('medicore lab.csv')
  })

  it('empty or absent filename falls back', () => {
    expect(filenameFromDisposition('attachment; filename=""', 'b.csv')).toBe('b.csv')
    expect(filenameFromDisposition('attachment; filename=;', 'b.csv')).toBe('b.csv')
    expect(filenameFromDisposition('attachment', 'b.csv')).toBe('b.csv')
    expect(filenameFromDisposition('', 'b.csv')).toBe('b.csv')
  })

  it('path components are stripped from the download name', () => {
    expect(
      filenameFromDisposition('attachment; filename="../../medicore-lab.csv"', 'b.csv'),
    ).toBe('medicore-lab.csv')
    expect(
      filenameFromDisposition(
        String.raw`attachment; filename="C:\fakepath\medicore-lab.csv"`,
        'b.csv',
      ),
    ).toBe('medicore-lab.csv')
  })
})

describe('exportReportCsv error and guard probes', () => {
  it('invalid custom range is refused client-side without a request', async () => {
    await expect(
      exportReportCsv('lab', {
        range: 'custom',
        date_from: '2026-12-10',
        date_to: '2026-12-01',
      }),
    ).rejects.toThrow(/on or after the start date/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('custom range with missing dates is refused client-side', async () => {
    await expect(exportReportCsv('lab', { range: 'custom' })).rejects.toThrow(
      /both a start date and an end date/,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('server field errors surface verbatim', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        date_to: ['End date must be on or after start date.'],
      }),
      headers: { get: () => null },
      blob: async () => new Blob(['x']),
    })
    await expect(
      exportReportCsv('lab', {
        range: 'custom',
        date_from: '2025-01-01',
        date_to: '2026-12-01',
      }),
    ).rejects.toThrow('date_to: End date must be on or after start date.')
  })

  it('non-JSON error body falls back to the status message', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('not json')
      },
      headers: { get: () => null },
      blob: async () => new Blob(['x']),
    })
    await expect(exportReportCsv('lab', { range: '30d' })).rejects.toThrow(
      'Request failed (502)',
    )
  })
})
