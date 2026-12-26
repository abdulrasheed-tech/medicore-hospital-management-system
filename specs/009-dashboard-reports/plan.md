# Implementation Plan: Dashboard and Reports (009) — Module M10

**Branch**: `m10-t02-plan` (plan/tasks) | **Date**: 2026-12-25 |
**Spec**: [spec.md](./spec.md) (APPROVED 2026-12-25, DR-01–DR-09)

**Status**: Converged with the approved spec and the built M1–M9 codebase
in M10-T02. This plan replaces the 2026-11-22 draft (which predated M8
Billing and M9 Online Payments, proposed a `ReportExport` model, and left
the report list and export format open — all closed by DR-01–DR-09).
Implementation tasks are in [tasks.md](./tasks.md): T03 backend, T04
frontend, T05 tests/E2E, T06 review + tag `M10-v1.0.0` — all complete
2026-12-26; judgement calls below confirmed in the T06 review
(department filter takes the integer Department PK, the table having
no UUID; lab-completed/online-failed `updated_at` proxies and
prescriptions `created_at` basis stand as documented limitations).

Baselines at M10-T02 (main `78d6378`, PR #55 merged, post-merge main CI
green, fork synced): backend 582 passed, frontend 437 passed + build
clean, E2E 13 passed. Later tasks must not regress these suites.

## Summary

Role-specific dashboards and operational reports computed at request
time from the source records of M1–M9 — never from a separate totals
store — so every total reconciles exactly with the records it summarises
(spec FR-004, SC-002). One report registry in the existing flat
`backend/reporting/` app defines each report once (roles, scope, date
field, status enum, row allow-list, totals, export columns); the
dashboard, the report list/detail endpoints, and the CSV export all run
through the same permission-checked, scope-filtered queryset builder, so
a figure cannot leak through one surface and be denied on another.

Money figures are Billing/Admin only (DR-02). The cash/online split is
pinned against the built records in "Money bucketing" below — the single
most important correctness decision in this plan, because the built
`Payment.method` enum cannot distinguish a counter Easypaisa payment from
a gateway Easypaisa payment.

## Technical Context

**Language/Version**: Python 3.12, TypeScript 5.x, Node 20 LTS (ADR-001
ACCEPTED)

**Primary Dependencies**: Django 5.x + DRF, React + Vite, Tailwind +
shadcn/ui (all existing). **No new dependency** — CSV via the Python
standard library, CSS bars hand-built (DR-09), no chart library.

**Storage**: PostgreSQL in production, SQLite dev/E2E (existing). This
feature adds **no model and no migration**: the export audit trace reuses
the shared `audit.AuditEvent` (see "Export audit design"), and totals are
aggregate queries over source tables (FR-004).

**Testing**: pytest + DRF test client (backend), Vitest + React Testing
Library (frontend), Playwright (E2E). Reconciliation, per-role
permission, and export-identifier tests are the core of the suite
(spec SC-001–SC-006).

**Performance**: NFR-05 provisional target (common operations within 2s,
small demo dataset). Every figure is a `COUNT`/`SUM` aggregate with
filters, grouped where a breakdown is shown; no full record sets are
loaded into application memory (FR-012). Existing indexes cover the hot
paths (`Appointment(department, scheduled_start)`,
`Appointment(status)`, `Invoice(status, created_at)`,
`Payment(method, date)`, `OnlinePayment(status, created_at)`,
`Patient(created_at)`); no index migration is planned for demo scale —
T03 adds one only with a measured query-plan reason, recorded as a
judgement call.

**Constraints**: Synthetic data only; backend validation authoritative;
deny-by-default RBAC re-checked per query (FR-008); no CNIC/B-Form,
phone, or date of birth in any dashboard figure, report row, or export
(DR-06); no clinical content beyond the viewing role's authorisation
(FR-007); fresh-on-load + manual refresh only, no timer (DR-07);
Asia/Karachi day boundaries (DR-08; `TIME_ZONE=Asia/Karachi`,
`USE_TZ=True` already set).

## Constitution Check

| Principle | Check for this feature |
|---|---|
| I. Requirements-first | Spec 009 APPROVED 2026-12-25 (DR-01–DR-09); this plan + tasks precede all coding. PASS. |
| II. Modular architecture | `reporting` stays thin and read-only: registry + query services over source apps' models; owns no business data, duplicates no business rule. PASS. |
| III. Security/privacy by design | Auth required (401); registry deny-by-default (403 generic, no leak); scope applied inside the queryset; serializer/export allow-lists enforce DR-06; exports audit-logged, never stored. PASS by design. |
| IV. Data integrity | No stored totals; one shared filtered queryset feeds rows, totals, and export. Money bucketing pinned below. PASS by design. |
| V. Test-first | Reconciliation matrix, 7-role permission matrix, export-content inspection specified in tasks.md before implementation. PASS by design. |
| VI. Consistent/accessible UX | Existing shell/shadcn patterns, labelled filters, explicit empty states, status never by colour alone, CSS bars carry text labels + counts (FR-014). `DESIGN.md` + antislop loaded in T04 (repo AGENTS.md). PASS by design. |
| VII. Documentation/traceability | Spec → this plan → tasks.md → tests; api-contract §13, architecture, and modules-and-schedule converged in T02 and again at T06. PASS. |
| VIII. Scope discipline | DR-01 report list only. No analytics/forecasting, no PDF/print (M11, DR-04), no chart library (DR-09), no portal/notifications, no new roles (DR-03). PASS. |

## Project Structure

### Documentation (this feature)

```text
specs/009-dashboard-reports/
├── spec.md    # APPROVED 2026-12-25 (DR-01–DR-09)
├── plan.md    # This file (M10-T02)
└── tasks.md   # M10-T02 output: T03 backend, T04 frontend, T05 tests, T06 review+tag
```

### Source Code (existing flat layout — no `apps/` nesting)

```text
backend/reporting/            # App shell already exists + in INSTALLED_APPS
├── apps.py                   # Exists (ReportingConfig)
├── models.py                 # Stays empty of models (no migration); docstring updated in T03
├── registry.py               # NEW T03: report definitions (roles, scope, fields, totals)
├── services.py               # NEW T03: period resolution, queryset builders, aggregates, CSV build
├── serializers.py            # NEW T03: per-report row allow-lists (DR-06)
├── permissions.py            # NEW T03: registry-driven deny-by-default check
├── views.py                  # NEW T03: dashboard, report list/detail, export
├── urls.py                   # NEW T03: included under /api/ in medicore/urls.py
└── tests/                    # NEW T03/T05

frontend/src/
├── lib/reports.ts            # NEW T04: typed client (decimal-string money, no float sums)
├── pages/DashboardPage.tsx   # REPLACED T04: role dashboard (today a placeholder shell)
├── pages/ReportsPage.tsx     # NEW T04: report picker + filters + rows/totals + export
└── components/StatusBars.tsx # NEW T04: CSS bars with text labels (DR-09), if not page-local
```

**Structure Decision**: Mirror the M8/M9 flat-app pattern
(`backend/billing/`, `backend/payments/`). Cross-app reads go through
source models only — never another app's views/serializers (architecture
dependency rules). `reporting` writes nothing except `AuditEvent` rows
through `audit.services.record_event`, exactly like every other app.

## Report registry (DR-01/DR-02 made concrete)

Each report is defined once. "Date basis" is the field the DR-08 period
filters on. Row fields are the complete allow-list — anything not listed
is never serialised on screen or in CSV. Patient identifiers never exceed
`patient_name` + `patient_mrn`, and only on patient-level reports for
authorised roles (DR-06); aggregates carry none.

| Slug | Roles (deny all others) | Scope | Date basis | Status filter (exact enum) | Department filter | Row allow-list | Totals (same queryset) |
|---|---|---|---|---|---|---|---|
| `appointments` | Admin, Receptionist, Doctor, Nurse | Admin/Receptionist: all. Doctor: `provider.user = caller` (no linked profile → empty). Nurse: `department = caller.staff_profile.department` (existing Spec 004 access; no profile → empty) | `scheduled_start` | Scheduled / Arrived / Completed / Cancelled / No-show | Admin only | scheduled_start, patient_name, patient_mrn, provider_name, department_name, visit_type_name, status | count; count by status; count by department (Admin only) |
| `registrations` | Admin, Receptionist | All | `Patient.created_at` | Active / Inactive / Merged / Archived | No | created_at, patient_name, patient_mrn, status | count; count by status |
| `encounters` | Admin, Doctor | Admin: aggregate only (no rows, no identifiers, no reason/notes/diagnosis — FR-007). Doctor: own `clinician = caller` rows | `encounter_datetime` | Draft / Finalized | Admin only, via `appointment.department` (walk-ins have no department and are excluded when the filter is set — documented in UI) | Doctor only: encounter_datetime, patient_name, patient_mrn, status. Admin: none | count; count by status |
| `lab` | Admin, Lab Technician, Doctor | Admin/Lab: all. Doctor: own `requester = caller` | `LabRequest.created_at` | Requested / Collected / Received / In-progress / Completed / Cancelled | No | created_at, patient_name, patient_mrn, test_name, status | count; count by status |
| `prescriptions` | Admin, Doctor | Admin: aggregate only (no medication, no identifiers). Doctor: own `prescriber = caller` rows | `finalised_at` for Finalized; report date basis is `created_at` so Draft/Cancelled are not invisible — totals by status make the basis explicit (judgement call, T06 confirms) | Draft / Finalized / Cancelled | No | Doctor only, on screen: created_at, finalised_at, patient_name, patient_mrn, medication_name, status. **Export excludes medication_name** (FR-005: no clinical content in exports) | count; count by status; issued = Finalized with `finalised_at` in period (separate figure, see dashboard) |
| `invoices` | Billing, Admin | All | `Invoice.created_at` | Unpaid / Partially paid / Paid / Voided / Refunded | No | created_at, invoice_number, patient_name, patient_mrn, status, total, balance | count; count + sum(total) + sum(balance) by status; outstanding = sum(balance) where status in (Unpaid, Partially paid) **within the filtered set** |
| `payments` | Billing, Admin | All | `Payment.date` (DateField, Asia/Karachi) | Route filter instead of status: `route=cash\|online` (see bucketing) + `method` filter (Cash / Card / Bank Transfer / Easypaisa / JazzCash) | No | date, receipt_reference, invoice_number, patient_name, patient_mrn, method, route, amount | count; sum(amount) total; sum by route (cash/online); sum by method |
| `refunds` | Billing, Admin | All | `Refund.date` (DateField) | `method` filter (same enum) | No | date, invoice_number, patient_name, patient_mrn, method, amount. **Never** `reference` or `reason` | count; sum(amount); sum by method |
| `financial` | Billing, Admin | Aggregate only, no rows, no identifiers | Period applies to collections/refunds/failed (below); outstanding + invoices-by-status + pending are current snapshots, labelled `as_of` | — | No | None (aggregate CSV: metric, value rows) | See "Financial summary" below |

Notes on scope honesty:

- **Pharmacist has no report and no dashboard counts.** Prescriptions are
  Doctor-only in v1 (Spec 006 P-06, no dispensing), and no other module
  grants Pharmacist access. DR-01's "counts within their existing access
  only" therefore resolves to an explicit empty dashboard state, not an
  invented figure. The reports list endpoint returns an empty list and
  the frontend shows no Reports nav entry.
- **Nurse scope** reuses the built Spec 004 rule (linked staff profile's
  department, read-only). This is inherited access, not a new reporting
  scope: DR-03 still holds — no Department Manager role, department is
  an Admin *filter*, and no other role's scope is department-derived. A
  Nurse passing `?department=` is rejected like any non-Admin.
- **Admin clinical boundary**: Admin gets encounter/prescription/lab
  *counts* and lab rows (test name + status, no result values), never
  notes, diagnoses, reasons, result values, or medication names
  (FR-007, Master Plan §5).

## Dashboard composition (DR-01)

`GET /api/reports/dashboard/` accepts the same period parameters as
reports (default `range=today`). Queue figures marked "now" are current
snapshots regardless of period; period figures use the resolved period.
Only authorised sections are present in the response — a denied section
is **absent**, never zero/null, so the frontend cannot render a money
card for a Doctor by accident and tests can assert absence.

| Role | Sections |
|---|---|
| Admin | `appointments_today_by_status` (today, always — DR-01 wording), `registrations_in_period`, `encounters_in_period_by_status`, `lab_pending_now` (Requested/Collected/Received/In-progress), `lab_completed_in_period` (see judgement call below), `prescriptions_issued_in_period` (Finalized, `finalised_at` in period), `invoices_by_status_now`, `financial` (full DR-02 block below) |
| Receptionist | `appointments_today_by_status`, `check_ins_today` (Arrived + Completed today, i.e. `arrived_at` in today), `duplicate_reviews_pending_now` (`DuplicateCandidate.decision = pending`) |
| Doctor | `my_appointments_today_by_status` (own provider scope), `my_encounters_in_period_by_status` (own clinician), `my_draft_encounters_now`, `my_lab_pending_now` (own requester, open statuses) |
| Nurse | `appointments_today_by_status` within existing department scope; explicit empty state if no linked profile/department |
| Lab Technician | `lab_queue_now_by_status` (open statuses, all), `lab_completed_in_period` |
| Pharmacist | No sections; `sections: {}` + empty-state copy from the frontend |
| Billing | `invoices_by_status_now`, `unpaid_or_partial_now` (count + outstanding), `financial` (full DR-02 block) |

Queue items: each dashboard section carries counts only, plus a
`report` slug + filter hint the frontend turns into a link to
`/reports?report=…`. The dashboard does not embed patient rows — the
report endpoint is the one place rows are serialised, which keeps the
DR-06 allow-list single-sourced. (Spec US1 "work queue" is satisfied by
count + one-click filtered report; T06 confirms this reading.)

Judgement call — `lab_completed_in_period`: `LabRequest` has no
`completed_at` field. The figure is `status = Completed AND
updated_at in period`. A later result correction touches `updated_at`
and can move a completion between periods; this is documented here and
in the UI label ("completed in period"), and T06 either confirms it or
adds a `completed_at` field as a reviewed change. The `lab` report
itself filters on `created_at`, so report totals always reconcile
exactly regardless of this dashboard proxy.

## Money bucketing (pinned — DR-02, spec US3 scenario 3)

Built facts, verified in code at M10-T02:

- `billing.Payment.method` enum: `Cash`, `Card`, `Bank Transfer`,
  `Easypaisa`, `JazzCash` (`PaymentMethod`). Manual counter payments
  (Spec 008) use all five values, recorded by a Billing/Admin user
  (`recorded_by = user`).
- Gateway reconciliation (Spec 010) creates the billing `Payment` with
  `method = OnlinePayment.gateway` — one of `Easypaisa`, `JazzCash`,
  `Bank Transfer`, `Card` (never `Cash`) — `recorded_by = None`, and
  links it from `OnlinePayment.payment` (OneToOne, `related_name=
  "online_payment"`).

Therefore **method alone cannot bucket a payment** (a counter Easypaisa
payment and a gateway Easypaisa payment are identical by method), and
**`recorded_by IS NULL` must not be the test either**: the FK is
`SET_NULL`, so deleting a staff user would silently re-bucket their
manual payments as online.

Pinned rule, used by the `payments` report, the financial summary, and
every reconciliation test:

- **Online**: a `billing.Payment` for which an `OnlinePayment` row
  exists with `payment_id = Payment.id`
  (`Exists(OnlinePayment.objects.filter(payment=OuterRef("pk")))`),
  regardless of method or `recorded_by`.
- **Cash (counter/manual)**: every other `Payment` — i.e. all Spec 008
  counter payments, including counter Card/Easypaisa/JazzCash/Bank
  Transfer. The API field is `collections_cash` per DR-02 wording; the
  UI label is "Counter (manual)" with the definition shown, so nobody
  reads it as physical-cash-only. A by-method breakdown is provided
  alongside for the physical-cash figure (`method = Cash`).
- `collections_total = collections_cash + collections_online` exactly
  (Decimal, 2dp); a reconciliation test asserts the identity over mixed
  fixtures including counter-Easypaisa vs gateway-Easypaisa.
- **Refunds** are their own figure, never netted into collections
  (FR-006): `refunds_total = Sum(Refund.amount)` for `Refund.date` in
  period. No cash/online refund split in v1 — `Refund` has no link to
  `OnlinePayment`, and inferring route from invoice state would be
  guesswork; the by-method breakdown is available in the `refunds`
  report.
- **Failed/pending** never count as collections (no `Payment` exists for
  them, so this holds by construction): `online_failed_in_period` =
  `OnlinePayment.status = Failed AND updated_at in period` (no
  `failed_at` field exists; same documented proxy as lab completion —
  final-state guard from M9-T06 means a Failed row is not overwritten
  by later callbacks); `online_pending_now` = `status = Initiated AND
  expires_at > now` (snapshot; reporting never mutates lazy-expiry
  state — an Initiated row past expiry is neither pending nor failed
  here, and the label says "awaiting payment now").
- **Outstanding** = `Sum(Invoice.balance)` where status in (Unpaid,
  Partially paid), current snapshot, all-time (not period-filtered);
  `invoices_by_status_now` likewise. Both carry `as_of` in the response
  so they are never mistaken for period figures. The `invoices` report's
  outstanding total is the same sum over its filtered set — the two
  reconcile when the report is unfiltered.

## Financial summary block (Billing/Admin only, DR-02)

```json
{
  "currency": "PKR",
  "period": {"range": "7d", "date_from": "2026-12-19", "date_to": "2026-12-25", "timezone": "Asia/Karachi"},
  "collections_cash": "12500.00",
  "collections_online": "3400.00",
  "collections_total": "15900.00",
  "collections_by_method": [{"method": "Cash", "count": 9, "total": "9000.00"}],
  "refunds_total": "0.00",
  "refunds_count": 0,
  "online_failed_in_period": 1,
  "online_pending_now": 2,
  "outstanding_now": "45200.00",
  "invoices_by_status_now": [{"status": "Unpaid", "count": 4, "total": "30000.00", "balance": "30000.00"}],
  "as_of": "2026-12-25T10:30:00+05:00"
}
```

Money is always a decimal string, never a float; counts are integers.
No fee, settlement, or netting field exists anywhere (OP-01/OP-02
inheritance).

## Period resolution (DR-08)

One function, `resolve_period(params) -> (date_from, date_to, range)`,
used by dashboard, reports, financial, and export:

- `range=today|7d|30d|custom` (default `today` for dashboard, `30d` for
  reports/financial — judgement call, T06 confirms; the resolved period
  is always echoed in the response so the UI never guesses).
- Presets are whole Asia/Karachi days ending today: today =
  [today, today], 7d = [today−6, today], 30d = [today−29, today].
- Custom requires both `date_from` and `date_to` (ISO dates, inclusive
  whole days); `date_from > date_to` → 400 field error; span capped at
  366 days → 400 beyond that (export/abuse guard, FR-010).
- Datetime date-basis fields filter as
  `field >= from 00:00 Asia/Karachi AND field < (to+1 day) 00:00
  Asia/Karachi` (converted to UTC by Django); DateField bases
  (`Payment.date`, `Refund.date`) filter `date__range=(from, to)`.
  Boundary tests pin 23:59:59 PKT in / 00:00:00 next-day out, and the
  UTC equivalent (18:59:59Z / 19:00:00Z).

## API contract (converged here; mirrored in docs/api-contract.md §13)

All endpoints session-authenticated; unauthenticated → 401; known
report + wrong role → generic 403 with no data and no hint of contents;
unknown slug → 404; validation → 400 with field-level errors. No
`POST`/`PUT`/`PATCH`/`DELETE` anywhere in reporting (405) — export is a
`GET` download so it behaves like the report it mirrors and needs no
CSRF token; it is still role-checked and audit-logged server-side.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/reports/dashboard/` | Any authenticated role | `?range=&date_from=&date_to=` | `200 {role, generated_at, period, sections}` — only authorised sections present |
| `GET /api/reports/` | Any authenticated role | — | `200 {results: [{slug, title, description, filters: [...], exportable: true}]}` — only reports the caller's role may run (Pharmacist: empty) |
| `GET /api/reports/{slug}/` | Registry roles for that slug | `?range=&date_from=&date_to=&status=&department=&method=&route=&page=&page_size=` | `200 {report, period, filters_applied, totals, count, next, previous, results: [rows]}` — totals from the same filtered queryset as rows; Admin aggregate-only reports return `results: []` with totals |
| `GET /api/reports/financial/` | Billing, Admin | `?range=&date_from=&date_to=` | `200` financial block above |
| `GET /api/reports/{slug}/export/` | Registry roles for that slug | Same filter params (pagination ignored) | `200 text/csv` attachment, audit-logged, never stored (below). `financial` slug exports the aggregate block as metric/value rows |

Filter validation rules (backend authoritative, FR-010):

- `status` must be in the report's exact enum, else 400 — reporting
  deliberately does **not** follow the billing precedent of ignoring
  unrecognised filters; a silently ignored status filter produces a
  wrong total that looks right.
- `department` (UUID) is accepted only for Admin on `appointments` /
  `encounters`; supplied by anyone else, or on any other report → 400.
  Unknown department id → 400.
- `method` / `route` accepted only on `payments` / `refunds`
  (`route` payments only), exact enum values, else 400.
- Pagination is the project `MediCorePagination` (default 20, max 100);
  ordering is deterministic per report (`-date_basis, -id` unless the
  registry states otherwise).

Example report response (abbreviated):

```json
{
  "report": "appointments",
  "period": {"range": "today", "date_from": "2026-12-25", "date_to": "2026-12-25", "timezone": "Asia/Karachi"},
  "filters_applied": {"status": null, "department": null},
  "totals": {"count": 12, "by_status": [{"status": "Scheduled", "count": 7}, {"status": "Arrived", "count": 3}]},
  "count": 12, "next": null, "previous": null,
  "results": [{"scheduled_start": "2026-12-25T09:00:00+05:00", "patient_name": "…", "patient_mrn": "MC-2026-000001", "provider_name": "…", "department_name": "…", "visit_type_name": "…", "status": "Scheduled"}]
}
```

By-status/by-method breakdowns include every enum value with zero counts
where the enum is closed, so CSS bars and reconciliation have a stable
shape.

## CSV export design (DR-04/DR-05/DR-06)

- Generated server-side from the **same** registry queryset builder as
  the on-screen report, with the same filters and scope; the export
  endpoint re-checks role independently (it never trusts that the user
  saw the page). Export columns are the row allow-list minus
  export-excluded fields (prescriptions medication); aggregate reports
  (`financial`, Admin encounters/prescriptions) export metric/value or
  status/count rows with **no patient identifiers at all**.
- **Cap**: at most 10,000 rows. The count is computed first; over cap →
  400 "narrow the date range" — never silent truncation. Within cap the
  CSV is built in memory (bounded, demo scale), audit-logged, then
  returned. No file is written to disk or object storage at any point
  (DR-05); a test asserts no new file appears under `MEDIA_ROOT`/cwd.
- **Labelling**: two preamble lines prefixed `#` (report title,
  generated-at Asia/Karachi, period, filters), then the header row.
  Filename `medicore-{slug}-{date_from}-to-{date_to}.csv`.
- **Encoding/safety**: UTF-8 with BOM (Excel), `csv` module quoting, and
  spreadsheet formula-injection guard — any cell starting with `=`, `+`,
  `-`, `@`, tab, or CR is prefixed with a single quote. Patient names are
  user-entered text and must not become formulas.
- **Content inspection tests** read the actual response bytes: no
  `national_id`/CNIC value, phone, or DOB anywhere; identifiers ⊆
  {name, MRN}; aggregate exports identifier-free; denied role gets 403
  and no bytes.

## Export audit design (FR-009, DR-05)

No new model. Each export writes one `audit.AuditEvent` via
`record_event` — the spec's `ReportExport` entity is this audit record:

- `action = "report.export"`, `target_type = "Report"`,
  `target_id = slug`, `actor = caller`, `outcome = success|failure`.
- `metadata = {range, date_from, date_to, status, department, method,
  route, row_count, format: "csv"}` — filter values only, never patient
  identifiers, never row contents.
- Denied export attempts (wrong role on a known slug) are audited with
  `outcome = failure` and metadata `{slug}` only, then 403. Unknown
  slugs are plain 404s (no audit noise from URL guessing).
- Sensitive-report **views** are audited too (FR-009): `financial`,
  `payments`, `invoices`, `refunds` detail GETs write
  `action = "report.view"` with the same metadata shape. Dashboard and
  operational report views are not audited (noise; no money/identifier
  concentration beyond the role's normal module access). Judgement call,
  T06 confirms.
- The audit row is written before the response is returned; if CSV
  building fails, a failure-outcome event is written and a generic 500
  body (no stack trace, FR-010) is returned. There is no stored file to
  reconcile against — the audit record is the only trace (DR-05).

## Frontend design (T04)

- `lib/reports.ts`: typed client mirroring the contract; money stays
  decimal strings end-to-end, formatted for display only (billing.ts
  precedent — no float arithmetic, no client-side summing of money;
  totals always come from the API).
- `DashboardPage.tsx` replaces the placeholder: period preset control
  (Today / 7 days / 30 days / Custom), manual **Refresh** button, no
  timer (DR-07); one card per section present in the response; count
  cards link to the matching filtered report; money cards render only
  when `financial` is present (Billing/Admin); explicit empty states
  ("No appointments today", Pharmacist no-sections state); loading and
  error states with retry.
- `ReportsPage.tsx` at `/reports` (optional `?report={slug}` deep link
  from dashboard cards): report picker populated from `GET
  /api/reports/` (role-filtered server-side), filter controls rendered
  from the report's declared filters (preset/custom dates, status
  select with exact enum labels, department select Admin-only,
  method/route where applicable), totals summary, `StatusBars` CSS bars
  (label + count text always visible, width % of max, never colour
  alone — FR-014), paginated table of allow-listed columns, **Export
  CSV** button that downloads via authenticated fetch (filename from
  `Content-Disposition`), surfaces the 10,000-row cap error verbatim.
- Nav: Dashboard is the existing home route for every role; Reports nav
  entry only for roles with at least one report (all except
  Pharmacist). Denied/absent sections make zero API calls beyond the
  dashboard/list calls themselves.
- Accessibility/responsive: labelled controls, 44px targets, visible
  focus, tables scroll horizontally on mobile without page overflow,
  Signal Ink tokens via existing theme; `DESIGN.md` + antislop skills
  loaded before UI work (repo AGENTS.md). Mobile-viewport check before
  reporting done (M9-T04 precedent).

## Test strategy

Written test-first per task (tasks.md carries the per-task lists).
Targets are floors, not quotas — counts reported against the
582 / 437 / 13 baselines at each merge.

- **Reconciliation (SC-002)**: for every report, a filter matrix
  (preset × status × department/route where applicable) asserting
  reported totals == direct ORM count/sum over source tables with the
  same filters; cash/online identity incl. counter-vs-gateway
  same-method fixtures; outstanding identity; dashboard figures ==
  report figures for the same period/scope.
- **Permissions (SC-001/SC-005)**: 7-role × every endpoint matrix —
  allowed roles get data, denied roles generic 403 with no section/row
  leakage, unauthenticated 401; Doctor own-scope isolation (another
  doctor's appointments/encounters/lab/prescriptions invisible in rows
  *and* totals); Nurse department scope + no-profile empty; Pharmacist
  empty dashboard/list; money keys absent (not zero) for the five
  non-money roles on dashboard, reports, and exports.
- **Identifiers (SC-004)**: response/CSV byte inspection — no CNIC
  value, phone, DOB, `national_id` key; name+MRN ceiling; aggregate
  exports identifier-free; prescriptions export has no medication.
- **Period boundaries (SC-003)**: Asia/Karachi midnight edges for
  datetime and DateField bases, preset resolution with frozen clock,
  custom inclusive ends, invalid range/span/status/department → 400.
- **Export (SC-006)**: CSV shape, preamble, BOM, formula-injection
  guard, cap refusal, audit event contents, denied-attempt audit, no
  stored file.
- **Frontend**: section rendering per role fixture, absent-money-card,
  filter application re-querying with exact params, CSS bars labels,
  export download + cap error, empty/error/loading states, denied-role
  nav absence, no auto-refresh timer (fake timers assert no refetch).
- **E2E (T05, +2 journeys → 15)**: Receptionist dashboard → appointments
  report today → totals match rows → CSV export downloads; Billing
  financial view shows cash/online split after a counter payment + a
  sandbox online payment, Doctor sees no money anywhere.

## Risks

- **Bucketing by method** (the obvious implementation) silently merges
  counter and gateway Easypaisa/JazzCash/Card/Bank Transfer. Mitigation:
  pinned `Exists(OnlinePayment)` rule above + same-method reconciliation
  fixtures + `recorded_by` explicitly rejected as the test (SET_NULL).
- **Scope leakage via totals**: rows scoped but totals hospital-wide (or
  vice versa). Mitigation: one queryset builder; totals computed from
  it; Doctor/Nurse isolation tests assert totals, not just rows.
- **Identifier leakage via export**: files leave the system. Mitigation:
  single allow-list source for screen + CSV, byte-inspection tests,
  formula-injection guard, cap, audit.
- **Proxy dates** (`lab_completed_in_period`, `online_failed_in_period`
  via `updated_at`): documented judgement calls; labels say "in period"
  with the basis in this plan; T06 confirms or adds real timestamp
  fields as a reviewed schema change.
- **Admin aggregate-only reports** returning `results: []` could read as
  a bug. Mitigation: registry flag `aggregate_only` echoed in the
  response; frontend renders totals + explanatory copy, no empty table.
- **Performance**: dashboard runs ~8 aggregates for Admin. Mitigation:
  grouped aggregates, existing indexes, NFR-05 demo scale; no caching
  layer (would break FR-004 freshness).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | — | — |
