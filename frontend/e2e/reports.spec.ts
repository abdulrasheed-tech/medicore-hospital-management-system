/**
 * Dashboard & reports E2E journeys (M10-T05, Spec 009):
 *
 * (1) Receptionist: dashboard "Today's appointments" and
 *     "Duplicate reviews pending" each rise by exactly one after
 *     booking today's appointment and leaving a duplicate
 *     registration unresolved -> the card's View report link opens
 *     the appointments report for today -> Totals count, by-status
 *     bars, pagination record count and visible rows reconcile,
 *     the new patient row is found -> Export CSV download is
 *     received with the expected filename, BOM, preamble, header,
 *     one data row per counted record and the new patient in it.
 *     The duplicate is then resolved as "same person" so the
 *     shared pending queue returns to its starting count.
 * (2) Billing: a counter payment (PKR 500) and a sandbox online
 *     payment (PKR 1,000) on one PKR 1,500 invoice move the
 *     financial dashboard's counter / online / total by exactly
 *     those amounts (total = counter + online); the financial
 *     report (today) shows the same figures and the payments
 *     report's by-route totals match them, with both payments
 *     listed against the invoice. Doctor then sees no money
 *     figure on the dashboard or reports, no financial/payments/
 *     invoices/refunds report in the picker, and a graceful
 *     denied state on a financial deep link.
 *
 * The dev database is shared and persistent across specs, so no
 * assertion assumes global totals: every figure is captured
 * before the journey's own records exist and asserted as an
 * exact delta, and rows are located by this run's unique suffix
 * / MRN / invoice number. Helpers mirror billing.spec.ts and
 * online-payments.spec.ts; setup is through the UI except linking
 * the seeded Doctor user to the new staff profile (API, as in
 * those specs). Records carry a per-run suffix and every date is
 * derived from the Asia/Karachi clock at run time.
 *
 * Run only this file from frontend/:
 *   npx playwright test e2e/reports.spec.ts
 */

import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'

const ADMIN_USERNAME = process.env.E2E_ADMIN_USERNAME ?? 'e2e-admin'
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'E2EAdminPass123'
const DOCTOR_USERNAME = process.env.E2E_DOCTOR_USERNAME ?? 'e2e-doctor'
const DOCTOR_PASSWORD = process.env.E2E_DOCTOR_PASSWORD ?? 'E2EDoctorPass123'
const BILLING_USERNAME = process.env.E2E_BILLING_USERNAME ?? 'e2e-billing'
const BILLING_PASSWORD = process.env.E2E_BILLING_PASSWORD ?? 'E2EBillingPass123'
const RECEPTIONIST_USERNAME =
  process.env.E2E_RECEPTIONIST_USERNAME ?? 'e2e-receptionist'
const RECEPTIONIST_PASSWORD =
  process.env.E2E_RECEPTIONIST_PASSWORD ?? 'E2EReceptionistPass123'

async function signIn(page: Page, username: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Username or email').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('heading', { name: `Welcome, ${username}` }),
  ).toBeVisible()
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(
    page.getByRole('heading', { name: 'Sign in to MediCore' }),
  ).toBeVisible()
}

/** Next :00/:30 slot on the Asia/Karachi clock (M4-T06 lesson). */
function nextSlot(): { date: string; time: string } {
  const karachi = new Date(Date.now() + 5 * 60 * 60 * 1000)
  karachi.setUTCSeconds(0, 0)
  if (karachi.getUTCMinutes() < 30) {
    karachi.setUTCMinutes(30)
  } else {
    karachi.setUTCMinutes(0)
    karachi.setUTCHours(karachi.getUTCHours() + 1)
  }
  const date = [
    karachi.getUTCFullYear(),
    String(karachi.getUTCMonth() + 1).padStart(2, '0'),
    String(karachi.getUTCDate()).padStart(2, '0'),
  ].join('-')
  const time = [
    String(karachi.getUTCHours()).padStart(2, '0'),
    String(karachi.getUTCMinutes()).padStart(2, '0'),
  ].join(':')
  return { date, time }
}

/** Today on the Asia/Karachi clock, YYYY-MM-DD. */
function karachiToday(): string {
  const karachi = new Date(Date.now() + 5 * 60 * 60 * 1000)
  return [
    karachi.getUTCFullYear(),
    String(karachi.getUTCMonth() + 1).padStart(2, '0'),
    String(karachi.getUTCDate()).padStart(2, '0'),
  ].join('-')
}

/** Runtime-derived date of birth, 30 years before today. */
function dateOfBirth(): string {
  const dob = new Date(Date.now() + 5 * 60 * 60 * 1000)
  dob.setUTCFullYear(dob.getUTCFullYear() - 30)
  return dob.toISOString().slice(0, 10)
}

async function setupDepartmentStaffVisitType(page: Page, suffix: string) {
  const deptName = `A E2E Outpatient ${suffix}`
  const deptCode = `E2E${suffix}`
  const staffName = `A E2E Dr ${suffix}`
  const visitTypeName = `A E2E First Visit ${suffix}`

  await page.goto('/setup/departments')
  await page.getByRole('button', { name: 'New department' }).click()
  await page.getByLabel('Name').fill(deptName)
  await page.getByLabel('Code').fill(deptCode)
  await page.getByLabel('Description').fill('E2E test department')
  await page.getByRole('button', { name: 'Create department' }).click()
  await expect(page.getByRole('status')).toHaveText('Department created.')

  await page.goto('/setup/staff')
  await page.getByRole('button', { name: 'New staff member' }).click()
  await page.getByLabel('Full name').fill(staffName)
  await page.getByLabel('Job title').fill('Consultant Physician')
  await page
    .getByLabel('Department')
    .selectOption({ label: `${deptName} (${deptCode})` })
  await page.getByLabel('System role').selectOption('doctor')
  await page.getByRole('button', { name: 'Create staff member' }).click()
  await expect(page.getByRole('status')).toHaveText('Staff profile created.')

  await page.goto('/setup/services')
  await page.getByRole('button', { name: 'Visit types' }).click()
  await page.getByRole('button', { name: 'New visit type' }).click()
  await page.getByLabel('Name').fill(visitTypeName)
  await page.getByRole('button', { name: 'Create visit type' }).click()
  await expect(page.getByRole('status')).toHaveText('Visit type created.')

  return { staffName, visitTypeName }
}

/** Admin sets the catalog price (B-12): category, then priced service. */
async function setupPricedService(page: Page, suffix: string) {
  const categoryName = `A E2E Billing ${suffix}`
  const serviceName = `E2E Consultation ${suffix}`
  const serviceCode = `E2EB${suffix}`

  await page.goto('/setup/services')
  await page.getByRole('button', { name: 'Categories' }).click()
  await page.getByRole('button', { name: 'New category' }).click()
  await page.getByLabel('Name').fill(categoryName)
  await page.getByRole('button', { name: 'Create category' }).click()
  await expect(page.getByRole('status')).toHaveText('Category created.')

  await page.getByRole('button', { name: 'Services' }).click()
  await page.getByRole('button', { name: 'New service' }).click()
  await page.getByLabel('Name').fill(serviceName)
  await page.getByLabel('Code').fill(serviceCode)
  await page.getByLabel('Price (PKR)').fill('1500.00')
  await page.getByLabel('Category').selectOption({ label: categoryName })
  await page.getByRole('button', { name: 'Create service' }).click()
  await expect(page.getByRole('status')).toHaveText('Service created.')
  await expect(page.getByRole('cell', { name: serviceName })).toBeVisible()
  await expect(page.getByText('PKR 1,500.00').first()).toBeVisible()

  return { serviceName, serviceCode }
}

/** Link the seeded Doctor user to the new staff profile via API. */
async function linkDoctorToStaff(page: Page, staffName: string) {
  const cookies = await page.context().cookies()
  const csrf = cookies.find((c) => c.name === 'csrftoken')?.value
  expect(csrf).toBeTruthy()
  const headers = { 'Content-Type': 'application/json', 'X-CSRFToken': csrf! }
  const users = await page.request.get('/api/users/?page_size=100', { headers })
  expect(users.ok()).toBeTruthy()
  const doctor = (await users.json()).results.find(
    (u: { username: string }) => u.username === DOCTOR_USERNAME,
  )
  expect(doctor).toBeTruthy()
  const staff = await page.request.get(
    `/api/staff/?search=${encodeURIComponent(staffName)}`,
    { headers },
  )
  expect(staff.ok()).toBeTruthy()
  const staffJson = await staff.json()
  expect(staffJson.results).toHaveLength(1)
  const newProfileId = staffJson.results[0].id
  const doctorDetail = await page.request.get(`/api/users/${doctor.id}/`, {
    headers,
  })
  expect(doctorDetail.ok()).toBeTruthy()
  const oldProfile = (await doctorDetail.json()).staff_profile
  if (oldProfile && oldProfile.id !== newProfileId) {
    const unlinked = await page.request.patch(`/api/staff/${oldProfile.id}/`, {
      headers,
      data: { user: null },
    })
    expect(unlinked.ok()).toBeTruthy()
  }
  const linked = await page.request.patch(`/api/staff/${newProfileId}/`, {
    headers,
    data: { user: String(doctor.id) },
  })
  expect(linked.ok()).toBeTruthy()
}

interface PatientDetails {
  fullName: string
  dob: string
  phone: string
  nationalId: string
}

function patientDetails(suffix: string): PatientDetails {
  return {
    fullName: `E2E Patient ${suffix}`,
    dob: dateOfBirth(),
    phone: `+92300${suffix}`,
    nationalId: `35202-1${suffix}-1`,
  }
}

async function fillRegistrationForm(page: Page, details: PatientDetails) {
  await page.goto('/patients')
  await expect(page.getByRole('heading', { name: 'Patients' })).toBeVisible()
  await page.getByRole('button', { name: 'Register new patient' }).click()
  await page.getByLabel('Full name').fill(details.fullName)
  await page.getByLabel('Date of birth').fill(details.dob)
  await page.getByLabel('Gender').selectOption('Male')
  await page.getByLabel('Phone', { exact: true }).fill(details.phone)
  await page.getByLabel('CNIC / B-Form number').fill(details.nationalId)
  await page.getByLabel('Blood group').selectOption('O+')
  await page.getByRole('button', { name: 'Register patient' }).click()
}

async function registerPatient(page: Page, details: PatientDetails) {
  await fillRegistrationForm(page, details)
  const result = page.getByRole('region', { name: 'Registration result' })
  await expect(result).toContainText('Patient registered.')
  const mrnMatch = ((await result.textContent()) ?? '').match(/MC-\d{4}-\d{6}/)
  expect(mrnMatch).not.toBeNull()
  return { fullName: details.fullName, mrn: mrnMatch![0] }
}

/**
 * Re-registering the identical patient (same name + DOB + CNIC) is
 * refused with the possible-duplicate dialog and leaves one
 * Pending DuplicateCandidate — exactly what the Receptionist
 * dashboard counts. Returns the dialog so the caller can cancel
 * (leave pending) or resolve it.
 */
async function attemptDuplicateRegistration(
  page: Page,
  details: PatientDetails,
): Promise<Locator> {
  await fillRegistrationForm(page, details)
  const dialog = page.getByRole('dialog', { name: 'Possible duplicate patient' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(details.fullName)
  return dialog
}

async function bookAppointment(
  page: Page,
  patient: { fullName: string; mrn: string },
  staffName: string,
  visitTypeName: string,
) {
  const slot = nextSlot()
  await page.goto('/appointments')
  await expect(
    page.getByRole('heading', { name: 'Appointments' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Book appointment' }).click()
  const form = page.getByRole('form', { name: 'Book an appointment' })
  await form.getByLabel('Search patient by MRN or name').fill(patient.mrn)
  await form.getByRole('button', { name: 'Find patient' }).click()
  await form
    .getByRole('button', { name: `${patient.fullName} (${patient.mrn})` })
    .click()
  await expect(form.getByText(`Selected: ${patient.fullName}`)).toBeVisible()
  const providerSelect = form.getByLabel('Provider')
  let providerValue: string | null = null
  await expect
    .poll(async () => {
      providerValue = await providerSelect.evaluate((sel, name) => {
        const options = Array.from((sel as HTMLSelectElement).options)
        const match = options.find((o) => o.textContent?.includes(name))
        return match ? match.value : null
      }, staffName)
      return providerValue
    })
    .not.toBeNull()
  await providerSelect.selectOption(providerValue!)
  await form.getByLabel('Visit type').selectOption({ label: visitTypeName })
  await form.getByLabel('Date').fill(slot.date)
  await form.getByLabel('Time').selectOption(slot.time)
  await form.getByRole('button', { name: 'Book appointment' }).click()
  await expect(
    page.getByRole('region', { name: 'Booking result' }),
  ).toContainText('Appointment booked.')
  return slot
}

async function bookAndCheckIn(
  page: Page,
  patient: { fullName: string; mrn: string },
  staffName: string,
  visitTypeName: string,
) {
  const slot = await bookAppointment(page, patient, staffName, visitTypeName)
  await page.goto('/appointments')
  await page.getByLabel('Date').fill(slot.date)
  await page.getByRole('link', { name: patient.mrn }).click()
  await expect(
    page.getByRole('heading', { name: patient.fullName }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Check in' }).click()
  await expect(page.getByText('Patient checked in.')).toBeVisible()
  await page.reload()
  await expect(page.getByText(/Status Arrived/)).toBeVisible()
}

/** Billing creates an invoice from the encounter; returns its number. */
async function createInvoiceFromEncounter(
  page: Page,
  mrn: string,
  serviceCode: string,
  serviceName: string,
): Promise<string> {
  await page.goto('/invoices')
  await expect(page.getByRole('heading', { name: 'Invoices' })).toBeVisible()
  await page.getByLabel(/Patient MRN/).fill(mrn)
  await page.getByRole('button', { name: 'Look up patient' }).click()
  await expect(page.getByText(/Patient:/)).toBeVisible()
  await page.getByLabel(/Encounter —/).first().check()
  await page
    .getByLabel('Service')
    .selectOption({ label: `${serviceCode} — ${serviceName} — PKR 1,500.00` })
  await page.getByRole('button', { name: 'Add line' }).click()
  await page.getByRole('button', { name: 'Create invoice' }).click()
  const created = page.getByRole('region', { name: 'Invoice created' })
  await expect(created).toContainText('Invoice created.')
  const numberMatch = ((await created.textContent()) ?? '').match(
    /INV-\d{4}-\d{6}/,
  )
  expect(numberMatch).not.toBeNull()
  await created.getByRole('link', { name: 'Open invoice' }).click()
  await expect(
    page.getByRole('heading', { name: numberMatch![0] }),
  ).toBeVisible()
  return numberMatch![0]
}

/**
 * Headline count of a dashboard/report card: the first <p> in the
 * labelled section is the big count (DashboardPage SectionCard,
 * ReportsPage Totals). Waits for the section, which only renders
 * once its API data has loaded.
 */
async function cardCount(page: Page, title: string): Promise<number> {
  const region = page.getByRole('region', { name: title })
  await expect(region).toBeVisible()
  const text = await region.locator('p').first().innerText()
  const count = Number.parseInt(text.trim(), 10)
  expect(Number.isNaN(count)).toBeFalsy()
  return count
}

/** "PKR 1,500.00" -> 150000 paisa, integer arithmetic only. */
function parsePaisa(text: string): number {
  const match = text.replace(/,/g, '').match(/(\d+)\.(\d{2})/)
  expect(match, `money figure in "${text}"`).not.toBeNull()
  return Number(match![1]) * 100 + Number(match![2])
}

interface FinancialFigures {
  counter: number
  online: number
  total: number
}

/** Counter / online / total (paisa) from the FinancialCard <dl>. */
async function financialFigures(page: Page): Promise<FinancialFigures> {
  const region = page.getByRole('region', { name: 'Financial summary' })
  await expect(region).toBeVisible()
  const entries = await region.evaluate((el) =>
    Array.from(el.querySelectorAll('dt')).map((dt) => [
      dt.textContent?.trim() ?? '',
      dt.nextElementSibling?.textContent?.trim() ?? '',
    ]),
  )
  const byLabel = new Map(entries)
  return {
    counter: parsePaisa(byLabel.get('Collections — counter (manual)') ?? ''),
    online: parsePaisa(byLabel.get('Collections — online') ?? ''),
    total: parsePaisa(byLabel.get('Collections total') ?? ''),
  }
}

test('receptionist dashboard counts today\'s appointment and pending duplicate, report totals reconcile, CSV downloads', async ({
  page,
}) => {
  test.setTimeout(240 * 1000)
  // A "today" appointment cannot be booked once the next slot
  // rolls past Karachi midnight (23:30-23:59 PKT); the booking
  // API refuses past slots, so there is nothing to assert then.
  test.skip(
    nextSlot().date !== karachiToday(),
    'Next appointment slot falls tomorrow (Karachi midnight window)',
  )
  const suffix = Date.now().toString().slice(-6)
  const details = patientDetails(suffix)

  // Admin sets up provider + visit type (setup, not the journey).
  await signIn(page, ADMIN_USERNAME, ADMIN_PASSWORD)
  const { staffName, visitTypeName } = await setupDepartmentStaffVisitType(
    page,
    suffix,
  )
  await signOut(page)

  // Receptionist dashboard, before this run's records exist:
  // capture both figures so the assertions are exact deltas on
  // the shared database, never assumed global totals.
  await signIn(page, RECEPTIONIST_USERNAME, RECEPTIONIST_PASSWORD)
  const appointmentsBefore = await cardCount(page, "Today's appointments")
  const duplicatesBefore = await cardCount(page, 'Duplicate reviews pending')
  await expect(
    page.getByRole('region', { name: 'Financial summary' }),
  ).toHaveCount(0)

  // Register the patient, book today's appointment, then leave a
  // duplicate registration unresolved (cancel the dialog).
  const patient = await registerPatient(page, details)
  const slot = await bookAppointment(page, patient, staffName, visitTypeName)
  expect(slot.date).toBe(karachiToday())
  const dialog = await attemptDuplicateRegistration(page, details)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()

  // Dashboard now shows exactly one more of each.
  await page.goto('/')
  await expect
    .poll(() => cardCount(page, "Today's appointments"))
    .toBe(appointmentsBefore + 1)
  await expect
    .poll(() => cardCount(page, 'Duplicate reviews pending'))
    .toBe(duplicatesBefore + 1)

  // The card's link opens the appointments report for today.
  await page
    .getByRole('region', { name: "Today's appointments" })
    .getByRole('link', { name: 'View report' })
    .click()
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
  await expect(page.getByLabel('Report')).toHaveValue('appointments')
  await expect(page.getByLabel('Period')).toHaveValue('today')

  // Totals reconcile: headline count == pagination record count
  // == sum of the by-status bars == dashboard figure; the visible
  // page holds a full page of rows (or all of them).
  const totals = await cardCount(page, 'Totals')
  expect(totals).toBe(appointmentsBefore + 1)
  await expect(page.getByText(`Page 1 · ${totals} records`)).toBeVisible()
  const statusBarCounts = await page
    .getByRole('region', { name: 'Totals' })
    .locator('li')
    .evaluateAll((items) =>
      items.map((li) => {
        const lines = (li as HTMLElement).innerText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
        return Number.parseInt(lines[lines.length - 1], 10)
      }),
    )
  expect(statusBarCounts.length).toBeGreaterThan(0)
  expect(statusBarCounts.reduce((sum, n) => sum + n, 0)).toBe(totals)
  await expect(page.locator('tbody tr')).toHaveCount(Math.min(20, totals))

  // This run's patient row is in the report (page through if the
  // shared database has more than a page of appointments today).
  const ownRow = page.locator('tbody tr', { hasText: patient.mrn })
  const pages = Math.ceil(totals / 20)
  for (let current = 1; current <= pages; current++) {
    if ((await ownRow.count()) > 0) break
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(
      page.getByText(`Page ${current + 1} · ${totals} records`),
    ).toBeVisible()
  }
  await expect(ownRow).toHaveCount(1)
  await expect(ownRow).toContainText(patient.fullName)
  await expect(ownRow).toContainText(staffName)

  // Export CSV: the download is received, named for the slug and
  // period, and its contents reconcile with the on-screen totals.
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe(
    `medicore-appointments-${slot.date}-to-${slot.date}.csv`,
  )
  const downloadPath = await download.path()
  expect(downloadPath).toBeTruthy()
  const csv = await readFile(downloadPath!, 'utf8')
  expect(csv.startsWith('\uFEFF')).toBeTruthy()
  expect(csv).toContain('# MediCore report: Appointments')
  expect(csv).toContain(`period: ${slot.date} to ${slot.date} (today)`)
  const csvLines = csv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
  const header = csvLines.find((line) => !line.startsWith('#'))
  expect(header).toBe(
    'scheduled_start,patient_name,patient_mrn,provider_name,' +
      'department_name,visit_type_name,status',
  )
  // One data row per counted record (each carries an MRN), and
  // this run's patient is among them.
  expect(csv.match(/MC-\d{4}-\d{6}/g) ?? []).toHaveLength(totals)
  expect(csv).toContain(patient.fullName)
  expect(csv).toContain(patient.mrn)

  // Clean up the pending duplicate: re-attempting reuses the same
  // pending candidate; resolving it as the same person returns
  // the dashboard queue to its starting count.
  const resolveDialog = await attemptDuplicateRegistration(page, details)
  await resolveDialog
    .getByLabel('Reason for your decision')
    .fill('E2E duplicate of the patient just registered')
  await resolveDialog
    .getByRole('button', { name: 'This is this patient' })
    .click()
  await expect(
    page.getByRole('heading', { name: patient.fullName }),
  ).toBeVisible()
  await page.goto('/')
  await expect
    .poll(() => cardCount(page, 'Duplicate reviews pending'))
    .toBe(duplicatesBefore)
})

test('billing counter + online payments reconcile in financial dashboard/report; doctor sees no money', async ({
  page,
}) => {
  test.setTimeout(240 * 1000)
  const suffix = Date.now().toString().slice(-6)
  const details = patientDetails(suffix)

  // Setup through the UI, mirroring online-payments.spec.ts:
  // Admin catalog/provider, patient checked in, Doctor finalises
  // the encounter Billing will invoice.
  await signIn(page, ADMIN_USERNAME, ADMIN_PASSWORD)
  const { staffName, visitTypeName } = await setupDepartmentStaffVisitType(
    page,
    suffix,
  )
  const { serviceName, serviceCode } = await setupPricedService(page, suffix)
  await linkDoctorToStaff(page, staffName)
  const patient = await registerPatient(page, details)
  await bookAndCheckIn(page, patient, staffName, visitTypeName)
  await signOut(page)

  await signIn(page, DOCTOR_USERNAME, DOCTOR_PASSWORD)
  await page.goto('/appointments')
  await page.getByRole('link', { name: patient.mrn }).click()
  const startForm = page.getByRole('form', { name: 'Start encounter' })
  await startForm.getByLabel('Reason for visit').fill('Fever')
  await startForm.getByRole('button', { name: 'Start encounter' }).click()
  const started = page.getByRole('region', { name: 'Encounter started' })
  await started.getByRole('link', { name: 'Open encounter' }).click()
  await page.getByLabel('Clinical notes').fill('Notes.')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Changes saved.')).toBeVisible()
  await page.getByLabel('Add a diagnosis').fill('Viral fever')
  await page.getByRole('button', { name: 'Add diagnosis' }).click()
  await page.getByRole('button', { name: 'Finalize encounter' }).click()
  await expect(page.getByText('Encounter finalised.')).toBeVisible()
  await signOut(page)

  // Billing dashboard (today) before any payment: baseline for
  // exact-delta assertions on the shared database.
  await signIn(page, BILLING_USERNAME, BILLING_PASSWORD)
  const before = await financialFigures(page)
  expect(before.counter + before.online).toBe(before.total)

  const invoiceNumber = await createInvoiceFromEncounter(
    page,
    patient.mrn,
    serviceCode,
    serviceName,
  )
  await expect(page.getByText('Unpaid').first()).toBeVisible()

  // Counter (manual) payment: PKR 500 of the PKR 1,500 invoice.
  const payForm = page.getByRole('form', { name: 'Record a payment' })
  await payForm.getByLabel(/Amount \(PKR\)/).fill('500.00')
  await payForm.getByLabel('Method').selectOption('Cash')
  await payForm.getByRole('button', { name: 'Record payment' }).click()
  await expect(page.getByRole('status')).toContainText(
    /Payment recorded — receipt RCPT-\d{4}-\d{6}\. Balance PKR 1,000\.00 \(Partially paid\)/,
  )

  // Sandbox online payment for the remaining PKR 1,000.
  const onlineForm = page.getByRole('form', {
    name: 'Initiate online payment',
  })
  await expect(onlineForm.getByLabel('Online amount (PKR)')).toHaveValue(
    '1000.00',
  )
  await onlineForm.getByLabel('Gateway').selectOption('Easypaisa')
  await onlineForm.getByRole('button', { name: 'Create payment link' }).click()
  await expect(page.getByText(/Active payment link/)).toBeVisible()
  await page.getByRole('button', { name: 'Sandbox: simulate success' }).click()
  await expect(page.getByText(/Receipt RCPT-\d{4}-\d{6}/)).toBeVisible()
  await expect(page.getByText('Paid').first()).toBeVisible()

  // Financial dashboard: counter +500, online +1,000, total
  // +1,500, and the split still sums to the total.
  const expected: FinancialFigures = {
    counter: before.counter + 500_00,
    online: before.online + 1000_00,
    total: before.total + 1500_00,
  }
  await page.goto('/')
  await expect.poll(() => financialFigures(page)).toEqual(expected)
  expect(expected.counter + expected.online).toBe(expected.total)

  // Financial report for today shows the identical figures.
  await page.goto('/reports?report=financial')
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
  await expect(page.getByLabel('Report')).toHaveValue('financial')
  await page.getByLabel('Period').selectOption('today')
  await expect.poll(() => financialFigures(page)).toEqual(expected)

  // Payments report (today): by-route totals match the financial
  // split, and both of this invoice's payments are listed with
  // their route and amount.
  await page.getByLabel('Report').selectOption('payments')
  await expect(page.getByLabel('Period')).toHaveValue('today')
  const totalsRegion = page.getByRole('region', { name: 'Totals' })
  await expect(totalsRegion).toBeVisible()
  await expect
    .poll(async () => {
      const items = await totalsRegion
        .locator('li')
        .evaluateAll((lis) =>
          lis.map((li) => (li as HTMLElement).innerText.replace(/\s+/g, ' ')),
        )
      const counter = items.find((text) => text.startsWith('Counter (manual)'))
      const online = items.find((text) => text.startsWith('Online'))
      return {
        counter: counter ? parsePaisa(counter) : null,
        online: online ? parsePaisa(online) : null,
      }
    })
    .toEqual({ counter: expected.counter, online: expected.online })

  const ownPayments = page.locator('tbody tr', { hasText: invoiceNumber })
  await expect(ownPayments).toHaveCount(2)
  const ownPaymentTexts = await ownPayments.evaluateAll((rows) =>
    rows.map((row) => (row as HTMLElement).innerText.replace(/\s+/g, ' ')),
  )
  expect(
    ownPaymentTexts.some(
      (text) => text.includes('Counter (manual)') && text.includes('PKR 500.00'),
    ),
  ).toBeTruthy()
  expect(
    ownPaymentTexts.some(
      (text) => text.includes('Online') && text.includes('PKR 1,000.00'),
    ),
  ).toBeTruthy()
  await signOut(page)

  // Doctor: no money figure anywhere on the dashboard...
  await signIn(page, DOCTOR_USERNAME, DOCTOR_PASSWORD)
  await expect(
    page.getByRole('region', { name: 'My appointments today' }),
  ).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Financial summary' }),
  ).toHaveCount(0)
  await expect(page.getByText(/PKR/)).toHaveCount(0)
  await expect(page.getByText(/Collections/)).toHaveCount(0)

  // ...no financial (or other money) report in the picker, and
  // no money figure in the report the picker does offer...
  await page.goto('/reports')
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
  const picker = page.getByLabel('Report')
  await expect(picker).toBeVisible()
  // The picker renders before its options load; Totals appearing
  // proves the role-filtered report list has arrived.
  await expect(page.getByRole('region', { name: 'Totals' })).toBeVisible()
  const optionTitles = await picker
    .locator('option')
    .evaluateAll((options) =>
      options.map((option) => option.textContent?.trim() ?? ''),
    )
  expect(optionTitles.length).toBeGreaterThan(0)
  for (const moneyReport of [
    'Financial summary',
    'Payments',
    'Invoices',
    'Refunds',
  ]) {
    expect(optionTitles).not.toContain(moneyReport)
  }
  await expect(page.getByText(/PKR/)).toHaveCount(0)

  // ...and a financial deep link is a graceful denied state.
  await page.goto('/reports?report=financial')
  await expect(
    page.getByText('That report is not available for your role.'),
  ).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Financial summary' }),
  ).toHaveCount(0)
  await expect(page.getByText(/PKR/)).toHaveCount(0)
})
