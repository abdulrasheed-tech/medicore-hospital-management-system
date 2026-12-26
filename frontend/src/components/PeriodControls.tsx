import {
  periodError,
  type PeriodParams,
  type PeriodRange,
} from '@/lib/reports'
import { inputClassName } from '@/pages/setup/common'

/**
 * Period preset control (Spec 009 DR-08): Today / Last 7 days /
 * Last 30 days / Custom whole Asia/Karachi days. The resolved
 * period is echoed by the API; this control only sends params.
 * An unusable custom range (missing dates, end before start) is
 * flagged inline and the pages make no request for it.
 */
export default function PeriodControls({
  value,
  onChange,
  idPrefix,
}: {
  value: PeriodParams
  onChange: (next: PeriodParams) => void
  idPrefix: string
}) {
  const error = periodError(value)
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${idPrefix}-range`} className="text-sm font-medium">
            Period
          </label>
          <select
            id={`${idPrefix}-range`}
            className={`${inputClassName} min-h-11`}
            value={value.range}
            onChange={(event) =>
              onChange({ ...value, range: event.target.value as PeriodRange })
            }
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="custom">Custom</option>
          </select>
        </div>
        {value.range === 'custom' && (
          <>
            <div className="flex flex-col gap-1">
              <label
                htmlFor={`${idPrefix}-from`}
                className="text-sm font-medium"
              >
                From
              </label>
              <input
                id={`${idPrefix}-from`}
                type="date"
                className={`${inputClassName} min-h-11`}
                value={value.date_from ?? ''}
                onChange={(event) =>
                  onChange({ ...value, date_from: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${idPrefix}-to`} className="text-sm font-medium">
                To
              </label>
              <input
                id={`${idPrefix}-to`}
                type="date"
                className={`${inputClassName} min-h-11`}
                value={value.date_to ?? ''}
                onChange={(event) =>
                  onChange({ ...value, date_to: event.target.value })
                }
              />
            </div>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
