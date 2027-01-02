import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Layout from '@/components/Layout'
import type { SessionUser } from '@/context/AuthContext'

// The auth context hits /api/auth/session/ on mount; the layout smoke
// test only needs the shell to render, so the session call is stubbed.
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

const receptionistUser: SessionUser = {
  id: 1,
  username: 'receptionist1',
  first_name: 'Receptionist',
  last_name: '',
  role: 'receptionist',
  must_change_password: false,
}

function renderLayout() {
  return render(
    <MemoryRouter>
      <Layout />
    </MemoryRouter>,
  )
}

describe('Layout', () => {
  it('renders the header, navigation and page shell', () => {
    currentUser = null
    renderLayout()
    expect(screen.getByRole('link', { name: 'MediCore' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Dashboard' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows the Patients link to roles with patient search (Spec 001)', () => {
    currentUser = receptionistUser
    renderLayout()
    expect(screen.getByRole('link', { name: 'Patients' })).toHaveAttribute(
      'href',
      '/patients',
    )
  })

  it('hides the Patients link from roles without patient search in v1', () => {
    currentUser = { ...receptionistUser, id: 3, username: 'nurse1', role: 'nurse' }
    renderLayout()
    expect(
      screen.queryByRole('link', { name: 'Patients' }),
    ).not.toBeInTheDocument()
  })
  it('shows the Prescriptions link to Doctors only (Spec 006, P-09, P-12)', () => {
    currentUser = {
      ...receptionistUser,
      id: 2,
      username: 'doctor1',
      role: 'doctor',
    }
    renderLayout()
    expect(screen.getByRole('link', { name: 'Prescriptions' })).toHaveAttribute(
      'href',
      '/prescriptions',
    )
  })

  it.each(['billing', 'admin'])(
    'shows the Invoices link to %s (Spec 008)',
    (role) => {
      currentUser = { ...receptionistUser, id: 7, username: `${role}1`, role }
      renderLayout()
      expect(screen.getByRole('link', { name: 'Invoices' })).toHaveAttribute(
        'href',
        '/invoices',
      )
    },
  )

  it.each(['doctor', 'receptionist', 'nurse', 'lab_technician', 'pharmacist'])(
    'hides the Invoices link from %s',
    (role) => {
      currentUser = { ...receptionistUser, id: 9, username: `${role}1`, role }
      renderLayout()
      expect(
        screen.queryByRole('link', { name: 'Invoices' }),
      ).not.toBeInTheDocument()
    },
  )

  it.each(['admin', 'receptionist', 'nurse', 'lab_technician', 'pharmacist', 'billing'])(
    'hides the Prescriptions link from %s',
    (role) => {
      currentUser = { ...receptionistUser, id: 9, username: `${role}1`, role }
      renderLayout()
      expect(
        screen.queryByRole('link', { name: 'Prescriptions' }),
      ).not.toBeInTheDocument()
    },
  )

})
