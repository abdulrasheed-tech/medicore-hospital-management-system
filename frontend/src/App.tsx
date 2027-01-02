import type { ReactElement } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import Layout from '@/components/Layout'
import DashboardPage from '@/pages/DashboardPage'
import LandingPage from '@/pages/LandingPage'
import LoginPage from '@/pages/LoginPage'
import ChangePasswordPage from '@/pages/ChangePasswordPage'
import DepartmentsPage from '@/pages/setup/DepartmentsPage'
import StaffPage from '@/pages/setup/StaffPage'
import ServicesPage from '@/pages/setup/ServicesPage'
import PatientsPage from '@/pages/PatientsPage'
import PatientProfilePage from '@/pages/PatientProfilePage'
import AppointmentsPage from '@/pages/AppointmentsPage'
import AppointmentDetailPage from '@/pages/AppointmentDetailPage'
import EncountersPage from '@/pages/EncountersPage'
import EncounterDetailPage from '@/pages/EncounterDetailPage'
import LabRequestsPage from '@/pages/LabRequestsPage'
import LabRequestDetailPage from '@/pages/LabRequestDetailPage'
import PrescriptionsPage from '@/pages/PrescriptionsPage'
import PrescriptionDetailPage from '@/pages/PrescriptionDetailPage'
import InvoicesPage from '@/pages/InvoicesPage'
import InvoiceDetailPage from '@/pages/InvoiceDetailPage'
import OnlinePaymentsPage from '@/pages/OnlinePaymentsPage'
import ReportsPage from '@/pages/ReportsPage'

function Loading() {
  return <p className="text-sm text-muted-foreground">Loading…</p>
}

/** Signed-in users only. A user forced to change their password (D-14)
 * is sent to the change-password screen instead of any other page. */
function RequireAuth() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (user.must_change_password) {
    return <Navigate to="/change-password" replace />
  }
  return <Outlet />
}

/** Signed-in users only, including those forced to change their password. */
function RequireSignedIn() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  return <Outlet />
}

/** Visitors only: a signed-in user is sent to the dashboard (or to the
 * change-password screen when a change is forced). */
function PublicOnly({ children }: { children: ReactElement }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (user) {
    return (
      <Navigate to={user.must_change_password ? '/change-password' : '/'} replace />
    )
  }
  return children
}

/** Root: signed-out visitors get the public landing page, signed-in
 * staff get their dashboard. */
function RootPage() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <LandingPage />
  if (user.must_change_password) {
    return <Navigate to="/change-password" replace />
  }
  return <DashboardPage />
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route
            path="login"
            element={
              <PublicOnly>
                <LoginPage />
              </PublicOnly>
            }
          />
          <Route element={<RequireSignedIn />}>
            <Route path="change-password" element={<ChangePasswordPage />} />
          </Route>
          <Route index element={<RootPage />} />
          <Route element={<RequireAuth />}>
            <Route path="patients" element={<PatientsPage />} />
            <Route path="patients/:id" element={<PatientProfilePage />} />
            <Route path="appointments" element={<AppointmentsPage />} />
            <Route path="appointments/:id" element={<AppointmentDetailPage />} />
            <Route path="encounters" element={<EncountersPage />} />
            <Route path="encounters/:id" element={<EncounterDetailPage />} />
            <Route path="lab" element={<LabRequestsPage />} />
            <Route path="lab/:id" element={<LabRequestDetailPage />} />
            <Route path="prescriptions" element={<PrescriptionsPage />} />
            <Route
              path="prescriptions/:id"
              element={<PrescriptionDetailPage />}
            />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="invoices/:id" element={<InvoiceDetailPage />} />
            <Route path="online-payments" element={<OnlinePaymentsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="setup/departments" element={<DepartmentsPage />} />
            <Route path="setup/staff" element={<StaffPage />} />
            <Route path="setup/services" element={<ServicesPage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  )
}
