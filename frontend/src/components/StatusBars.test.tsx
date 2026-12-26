import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import StatusBars from '@/components/StatusBars'

describe('StatusBars', () => {
  it('renders label and count text for every bar', () => {
    render(
      <StatusBars
        items={[
          { label: 'Scheduled', count: 7 },
          { label: 'Arrived', count: 3 },
        ]}
      />,
    )
    expect(screen.getByText('Scheduled')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(screen.getByText('Arrived')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('width is percent of max', () => {
    const { container } = render(
      <StatusBars
        items={[
          { label: 'A', count: 10 },
          { label: 'B', count: 5 },
        ]}
      />,
    )
    const bars = container.querySelectorAll<HTMLElement>('[style]')
    expect(bars[0].style.width).toBe('100%')
    expect(bars[1].style.width).toBe('50%')
  })

  it('all-zero counts render 0% widths, never NaN', () => {
    const { container } = render(
      <StatusBars
        items={[
          { label: 'Draft', count: 0 },
          { label: 'Finalized', count: 0 },
        ]}
      />,
    )
    const bars = container.querySelectorAll<HTMLElement>('[style]')
    expect(bars[0].style.width).toBe('0%')
    expect(container.innerHTML).not.toContain('NaN')
  })

  it('detail text renders beside count', () => {
    render(
      <StatusBars
        items={[{ label: 'Unpaid', count: 4, detail: 'balance PKR 100.00' }]}
      />,
    )
    expect(screen.getByText(/balance PKR 100\.00/)).toBeInTheDocument()
  })
})
