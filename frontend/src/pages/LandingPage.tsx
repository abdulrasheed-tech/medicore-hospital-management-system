import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FlaskConical,
  Pill,
  Receipt,
  ShieldCheck,
  Stethoscope,
  UserPlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'

const journey = [
  { icon: UserPlus, label: 'Register patient', detail: 'One record, one MRN' },
  { icon: CalendarCheck, label: 'Book appointment', detail: 'Department and doctor slots' },
  { icon: Stethoscope, label: 'Record encounter', detail: 'Visit notes in context' },
  { icon: FlaskConical, label: 'Order lab tests', detail: 'Results back on the record' },
  { icon: Pill, label: 'Prescribe', detail: 'Medicines tied to the visit' },
  { icon: Receipt, label: 'Bill and report', detail: 'Invoices, payments, reports' },
]

const modules = [
  ['Patients', 'Registration, search and patient profiles with visit history.'],
  ['Appointments', 'Scheduling by department and doctor, with status tracking.'],
  ['Encounters', 'Clinical visit records that keep notes, orders and outcomes together.'],
  ['Laboratory', 'Test requests, result entry and correction history.'],
  ['Prescriptions', 'Medicine, dose, route and duration recorded per encounter.'],
  ['Billing', 'Invoices, counter payments, refunds and printable receipts.'],
  ['Online payments', 'Sandbox gateway flow with signed callbacks and audit trail.'],
  ['Reports', 'Role-scoped operational and financial reports, exportable as CSV.'],
  ['Hospital setup', 'Departments, services and staff accounts managed by administrators.'],
]

const roles = [
  'Administrator',
  'Doctor',
  'Nurse',
  'Receptionist',
  'Lab Technician',
  'Pharmacist',
  'Billing Officer',
]

/** Public landing page shown at / to signed-out visitors. Signed-in
 * users still land on their dashboard (see RootPage in App.tsx). */
export default function LandingPage() {
  return (
    <div className="pb-10">
      <section className="py-10 sm:py-16">
        <p className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">
          Hospital management system · Final-year project
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          One record from registration to billing.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          MediCore follows a patient through the whole visit — registration,
          appointment, encounter, lab tests, prescription, invoice and
          payment — so staff stop re-typing the same details at every desk.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button size="lg" asChild>
            <Link to="/login">
              Sign in to MediCore
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <a href="#modules">See the modules</a>
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          This live demo runs on synthetic data only. No real patient records
          are stored here.
        </p>
      </section>

      <section aria-labelledby="journey-heading" className="border-t py-10">
        <h2 id="journey-heading" className="text-2xl font-semibold tracking-tight">
          How a visit moves through MediCore
        </h2>
        <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {journey.map((step, index) => (
            <li key={step.label} className="rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between">
                <step.icon aria-hidden className="size-6" />
                <span className="font-mono text-xs text-muted-foreground">
                  {String(index + 1).padStart(2, '0')}
                </span>
              </div>
              <h3 className="mt-4 font-semibold">{step.label}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{step.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="modules" aria-labelledby="modules-heading" className="border-t py-10">
        <h2 id="modules-heading" className="text-2xl font-semibold tracking-tight">
          Modules
        </h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Built module by module (M1–M11), each with its own specification,
          tests and release tag.
        </p>
        <div className="mt-6 grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {modules.map(([name, detail]) => (
            <article key={name} className="bg-card p-5">
              <h3 className="font-semibold">{name}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {detail}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="roles-heading" className="border-t py-10">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 id="roles-heading" className="text-2xl font-semibold tracking-tight">
              Seven roles, each sees only its work
            </h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">
              Access is role-based end to end. Money figures stay with Billing
              and Admin, lab results with the lab, and every account is
              created by an administrator — there is no public sign-up.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {roles.map((role) => (
                <li
                  key={role}
                  className="rounded-md border px-3 py-1.5 text-sm font-medium"
                >
                  {role}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3">
            <div className="flex gap-4 rounded-xl border bg-card p-5">
              <ShieldCheck aria-hidden className="mt-0.5 size-6 shrink-0" />
              <div>
                <h3 className="font-semibold">Guarded by design</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Session sign-in with lockout after repeated failures,
                  encrypted national ID storage, and audit-logged report
                  exports.
                </p>
              </div>
            </div>
            <div className="flex gap-4 rounded-xl border bg-card p-5">
              <CreditCard aria-hidden className="mt-0.5 size-6 shrink-0" />
              <div>
                <h3 className="font-semibold">Honest limits</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Online payments run against a sandbox gateway, reports
                  export as CSV, and the demo data is synthetic. MediCore is
                  a final-year project, not a certified medical product.
                </p>
              </div>
            </div>
            <div className="flex gap-4 rounded-xl border bg-card p-5">
              <BarChart3 aria-hidden className="mt-0.5 size-6 shrink-0" />
              <div>
                <h3 className="font-semibold">Checked before release</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Backend, frontend and end-to-end test suites run in CI on
                  every merge, with a verification pass before the v1.0.0
                  release.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl bg-primary px-6 py-10 text-primary-foreground sm:px-10">
        <ClipboardList aria-hidden className="size-8" />
        <h2 className="mt-4 text-2xl font-semibold tracking-tight">
          Staff sign-in
        </h2>
        <p className="mt-2 max-w-xl opacity-80">
          Accounts are created by an administrator. Sign in with the username
          you were given to open your role dashboard.
        </p>
        <Button size="lg" variant="secondary" className="mt-6" asChild>
          <Link to="/login">
            Go to sign in
            <ArrowRight aria-hidden />
          </Link>
        </Button>
      </section>

      <footer className="flex flex-wrap justify-between gap-2 pt-8 text-sm text-muted-foreground">
        <p>MediCore v1.0.0 — final-year project by Abdul Rasheed Talal.</p>
        <p>Demo data is synthetic.</p>
      </footer>
    </div>
  )
}
