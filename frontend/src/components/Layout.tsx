import { Link, Outlet, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { canSearchPatients } from '@/lib/patients'
import { canViewAppointments } from '@/lib/appointments'
import { canViewEncounters } from '@/lib/encounters'
import { canViewLabRequests } from '@/lib/laboratory'
import { canViewPrescriptions } from '@/lib/prescriptions'
import { canViewBilling } from '@/lib/billing'
import { canViewReports } from '@/lib/reports'
import { Button } from '@/components/ui/button'

/** Shared page shell: header with navigation, then the page content. */
export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex min-h-14 max-w-6xl flex-wrap items-center justify-between gap-x-2 px-4 py-1">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            MediCore
          </Link>
          <nav aria-label="Main" className="flex max-w-full items-center gap-1 overflow-x-auto">
            {user && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/">Dashboard</Link>
              </Button>
            )}
            {user && canSearchPatients(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/patients">Patients</Link>
              </Button>
            )}
            {user && canViewAppointments(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/appointments">Appointments</Link>
              </Button>
            )}
            {user && canViewEncounters(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/encounters">Encounters</Link>
              </Button>
            )}
            {user && canViewLabRequests(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/lab">Laboratory</Link>
              </Button>
            )}
            {user && canViewPrescriptions(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/prescriptions">Prescriptions</Link>
              </Button>
            )}
            {user && canViewBilling(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/invoices">Invoices</Link>
              </Button>
            )}
            {user && canViewBilling(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/online-payments">Online payments</Link>
              </Button>
            )}
            {user && canViewReports(user.role) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/reports">Reports</Link>
              </Button>
            )}
            {user && (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/setup/departments">Hospital setup</Link>
              </Button>
            )}
            {user ? (
              <>
                <span className="hidden px-2 text-sm text-muted-foreground sm:inline">
                  {user.username} · {user.role}
                </span>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/change-password">Change password</Link>
                </Button>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  <LogOut aria-hidden />
                  Sign out
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login">Sign in</Link>
              </Button>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
