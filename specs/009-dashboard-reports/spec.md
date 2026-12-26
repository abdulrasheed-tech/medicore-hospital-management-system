# Feature Specification: Dashboard and Reports

**Feature Branch**: `m10-t01-spec` (spec update; implementation branches
to follow per task)

**Created**: 2026-11-22

**Updated**: 2026-12-25 (M10-T01 spec update)

**Status**: APPROVED 2026-12-25, IMPLEMENTED — M10 complete 2026-12-26 (T03–T06, PRs #57–#60; backend 699, frontend 510, E2E 15; tagged M10-v1.0.0 on the T06 merge commit). Owner approved decisions DR-01–DR-09
as proposed, resolving OQ-009-1–OQ-009-8 (recorded in Decisions below).
**Committed module M10.** Dashboard and operational reports were a P1
Candidate in the Master Plan (§4.2, §6 M10); M1–M9 are now built and
tagged (M8 Billing and M9 Online Payments complete, M9-v1.0.0
2026-12-24), so every source module this spec summarises exists. This
spec was the implementation instruction for M10 (Master Plan §4.4
Scope Control Rule): plan and tasks first (M10-T02), then T03 backend,
T04 frontend, T05 tests/E2E, T06 review/converge — all merged.

The 2026-11-22 draft predated M8 Billing and M9 Online Payments: it
called billing "M09", conditioned financial metrics on billing being
included, and left the Department Manager / Auditor roles and staff
department assignment open. This update removes that staleness — billing
is M8, online payments are M9, the built role set is exactly the 7 roles
of Spec 002, and staff users have no department field.

**Input**: Master Plan v1.0 (22 November 2026, draft planning baseline),
§4.2 P1 Candidate, §5 role access boundaries, §6 M10, §8 FR-018 / FR-019 /
FR-020 / FR-024, §9 NFR-01–07 and §9.1, §10.4 `reporting` app boundary,
§16, §17 Phase 7; MediCore Constitution v1.0.0, Principles I, III, IV,
V, VI, VII, VIII; Spec 001 Patient Registration (privacy baseline);
Spec 002 Auth & RBAC (the 7 roles); Spec 008 Billing (invoices,
counter payments, refunds — M8, complete); Spec 010 Online Payments
(gateway payments, failed/pending states — M9, complete).

## Overview

### Problem

Every role in the hospital needs a different answer to "what needs my
attention today?" — a receptionist needs today's appointments, a doctor
needs their own work queue, billing needs unpaid invoices, an admin
needs hospital-wide totals. If each role instead opens raw lists and
counts by hand, work is missed and the numbers different people quote
will not agree. The dashboard and reports feature gives each role one
view built only from records they are authorised to see, with filters
(date, department, status) that apply consistently, totals that reconcile
exactly with the source records they summarise, and exports that are
protected and carry no unnecessary patient identifiers.

This spec is deliberately narrow: role-specific dashboards, filtered
operational reports, and protected CSV exports — all computed from
existing source records, with no separate reporting store and no
advanced analytics. It does not include a patient portal, notifications,
or any analytics beyond the basic summaries listed here.

### Scope

**In scope**

- Role-specific dashboards per DR-01: counts, work queues, appointment
  summaries, pending tasks, and financial metrics for Billing/Admin
  only (DR-02) (FR-018, Master Plan §6 M10)
- Operational reports with date-range presets (Today / Last 7 days /
  Last 30 days / custom, Asia/Karachi boundaries — DR-08), department,
  and status filters (FR-019, M10)
- Reconciliation: every report total is computed from the source records
  it summarises, so totals agree with the underlying lists (M10)
- Protected exports: CSV only (DR-04), download-only and never stored
  (DR-05), role-checked, audit-logged, with no unnecessary patient
  identifiers (DR-06) (M10)
- Simple CSS bars for visual comparison; no chart library (DR-09)

**Out of scope**

- Advanced analytics, trend forecasting, or clinical decision support
  (Master Plan §4.2 P2 "analytics" — defer unless mandated)
- A separate reporting database, data warehouse, or cached totals store
  — totals are computed from source records at query time (see FR-004)
- Patient portal or notifications (Master Plan §4.2 P2, M13)
- Any new data collection: dashboards and reports only summarise records
  other features already create
- Real-time push/live updates and auto-refresh timers (DR-07)
- Printable/PDF report views (deferred to M11 polish if wanted, DR-04)
- New roles: no Department Manager or Auditor login role in v1 (DR-03;
  Spec 002 already decided these are Admin views, not roles)
- Cross-hospital or multi-organisation reporting (single hospital,
  Master Plan §2.4)

## User Scenarios & Testing *(mandatory)*

### User Story 1 — See my role dashboard on sign-in (Priority: P1)

After signing in, each user lands on a dashboard that shows only their
own work: counts, their work queue, today's appointment summary, and
pending tasks. A doctor sees their own patients and appointments, not
the hospital's finances; billing sees outstanding balances, not clinical
notes.

**Why this priority**: The dashboard is the front door of the system for
every role. If it shows the wrong person's work — or work the role is not
allowed to see — it is both useless and a privacy failure. This is Master
Plan §6 M10 and §8 FR-018.

**Independent Test**: Signed in as each of the 7 roles in turn with
synthetic data, the user sees their own counts and queues, and sees
nothing belonging to another role's authorised scope. No report or
export feature needs to exist for this to be demonstrated.

**Acceptance Scenarios**:

1. **Given** a signed-in Admin,
   **When** they open the dashboard,
   **Then** they see the hospital-wide overview (DR-01): today's
   appointments by status, registrations in period, encounters in
   period, lab pending/completed, prescriptions issued, invoices by
   status, collections, and outstanding balance — but no clinical
   content unless explicitly required (Master Plan §5: Admin has no
   automatic entitlement to read all clinical content).
2. **Given** a signed-in Receptionist,
   **When** they open the dashboard,
   **Then** they see today's appointments and check-ins and the count
   of duplicate reviews pending — and no financial totals and no
   clinical notes.
3. **Given** a signed-in Doctor,
   **When** they open the dashboard,
   **Then** they see their own appointments for today, their own
   encounters (including drafts awaiting finalisation), and their own
   pending tasks — and no other doctor's queue and no hospital-wide
   financial figures.
4. **Given** a signed-in Billing user,
   **When** they open the dashboard,
   **Then** they see unpaid/partially-paid invoice counts and the
   financial figures of DR-02 — and no clinical notes and no patient
   CNIC / B-Form number.
5. **Given** a signed-in Lab Technician, Nurse, or Pharmacist,
   **When** they open the dashboard,
   **Then** they see only the queue counts within their existing access
   (Lab: pending requests; Nurse/Pharmacist: counts within their
   existing access only, DR-01) — this spec grants them no wider view
   and no patient search (Spec 001).
6. **Given** a signed-in user,
   **When** they open the dashboard with no data for their scope,
   **Then** they see an explicit empty state (e.g. "No appointments
   today"), not a blank or ambiguous screen.
7. **Given** a dashboard that has been open while records change,
   **When** the user presses the manual refresh button (or reloads),
   **Then** figures are recomputed fresh from source records; the page
   never auto-refreshes on a timer (DR-07).

### User Story 2 — Filter an operational report (Priority: P1)

An authorised user opens an operational report (e.g. appointments,
registrations, invoices), applies a date-range preset or custom range
plus department and status filters where the report has them, and sees
a list and totals that match the filters exactly.

**Why this priority**: A report whose filters do not change its totals
is worse than no report — it produces numbers people act on that are
wrong. Filters are FR-019 and M10.

**Independent Test**: With synthetic records across dates, departments,
and statuses, applying each filter changes the list and the totals to
exactly the matching records, and clearing the filters restores the full
set.

**Acceptance Scenarios**:

1. **Given** an authorised user viewing the appointments report,
   **When** they choose the Today preset (or Last 7 days / Last 30
   days / a custom range),
   **Then** the list and the count show only appointments in that
   period (Asia/Karachi day boundaries, DR-08), and the count equals
   the number of rows shown.
2. **Given** a signed-in Admin viewing a report with a department
   filter,
   **When** they filter by department,
   **Then** only records belonging to that department are listed and
   counted. Department is an Admin filter, not a per-staff scope:
   staff users have no department assignment (DR-03, OQ-009-8 closed).
3. **Given** an authorised user viewing a report,
   **When** they filter by status (e.g. invoices: Unpaid),
   **Then** only records in that status are listed and counted.
4. **Given** filters that match no records,
   **When** the report runs,
   **Then** an explicit "no records match" state is shown with the
   filters still visible, not an empty or ambiguous screen.
5. **Given** a report list,
   **When** the user pages through it,
   **Then** results are paginated and sorted deterministically (Master
   Plan FR-024).
6. **Given** a report with comparable counts (e.g. appointments by
   status),
   **When** it is displayed,
   **Then** simple CSS bars may show relative size; counts and totals
   remain the product and no chart library is loaded (DR-09).

### User Story 3 — Reconcile a report total with its source records (Priority: P1)

Any total shown on a dashboard or report can be traced back to the
records it summarises, and the numbers agree exactly.

**Why this priority**: M10 requires report totals to reconcile with
source records. A total that cannot be explained from the underlying
records is not a report, it is a guess — and for financial totals it is
a data-integrity failure (Constitution Principle IV).

**Independent Test**: For each report total in test data, the total
computed by the report equals the total computed by directly counting or
summing the underlying source records with the same filters.

**Acceptance Scenarios**:

1. **Given** a dashboard showing "appointments today: N",
   **When** the underlying appointment list for today is counted,
   **Then** the count is exactly N.
2. **Given** a financial summary showing outstanding balance B (Billing /
   Admin only, DR-02),
   **When** the balances of the listed Unpaid and Partially paid
   invoices are summed,
   **Then** the sum is exactly B.
3. **Given** collections in a period split cash vs online (DR-02),
   **When** the underlying payments in the period are summed by route —
   manual counter payments (Spec 008, the "cash" side) vs gateway-reconciled online
   payments (Spec 010) —
   **Then** each split figure equals its source sum and the two splits
   add up to total collections. (The exact bucketing of a payment record
   by route is pinned down in the M10-T02 plan against the built
   `Payment` records; the reconciliation rule holds either way.)
4. **Given** a report total,
   **When** a user opens the underlying list with the same filters,
   **Then** the list and the total agree — the total is derived from
   those records, not from a separate stored figure.

### User Story 4 — Export a report as CSV (Priority: P2)

An authorised user exports a report as CSV (e.g. for a supervisor
review). The export is role-checked and audit-logged, download-only and
never stored on the server (DR-05), and it contains no unnecessary
patient identifiers — patient name and MRN only where the report is
patient-level and the role is authorised (DR-06), and never a CNIC /
B-Form number, phone number, or date of birth.

**Why this priority**: Exports are where access control most easily
leaks: a file leaves the system and cannot be taken back. M10 requires
exports to be protected and free of unnecessary patient identifiers, and
the constitution requires data minimisation (Principle III, §2.4).

**Independent Test**: Exporting each report as each role produces a CSV
only for authorised roles, an audit event is recorded, no file is stored
server-side, and no export contains a CNIC / B-Form number, phone, date
of birth, or any identifier beyond name + MRN.

**Acceptance Scenarios**:

1. **Given** a signed-in Receptionist,
   **When** they export the appointments report,
   **Then** a CSV download succeeds, contains only the fields their
   role may see, and an audit event records who exported what, when,
   and with which filters.
2. **Given** a signed-in Billing user,
   **When** they export a financial summary,
   **Then** the CSV contains invoice numbers, amounts, and balances —
   and no clinical notes and no CNIC / B-Form number.
3. **Given** any export,
   **When** its contents are inspected,
   **Then** no CNIC / B-Form number, phone number, or date of birth
   appears anywhere in it, in any report, for any role (DR-06).
4. **Given** a signed-in Doctor,
   **When** they try to export the hospital-wide financial summary,
   **Then** the export is denied by the backend — the role is not
   authorised for that report.
5. **Given** an aggregate report (counts/totals by department or day),
   **When** it is exported,
   **Then** it contains no patient identifiers at all — aggregates do not
   need them.
6. **Given** a completed export,
   **When** the server is inspected afterwards,
   **Then** no exported file is stored anywhere; the audit record
   (who/what/when/filters/row count) is the only trace (DR-05).

### Edge Cases

- What happens when a date filter spans a day boundary? Dates are
  interpreted in Asia/Karachi: "Today" means the Asia/Karachi calendar
  day, Last 7 / Last 30 days are whole Asia/Karachi days ending today,
  and a custom range includes whole Asia/Karachi days (DR-08).
- What happens when two roles look at the "same" number (e.g. Admin and
  Billing both see outstanding balance)? They see the same number: both
  views compute it from the same source records with the same definition.
- What happens when a report is exported and then the underlying records
  change? The CSV is a snapshot of the moment it was generated; it is
  labelled with the generation time and filters, and it is not updated
  or stored (DR-05).
- What happens for staff with no department? There is no staff
  department assignment in the built system (DR-03): department is only
  a filter on records that carry one (appointments/encounters), offered
  to Admin; no user's scope is derived from a department.
- What happens when a Nurse, Lab Technician, or Pharmacist opens the
  dashboard? They see only the queues their own feature specs grant them
  (DR-01) — this spec does not grant them patient search or any wider
  view (Spec 001: no patient search in v1 for these roles).
- What happens when a dashboard is opened before any module data exists?
  Empty states throughout — counts of zero with labels, not errors.
- What happens to failed/pending online payments in financial figures?
  They are counted (failed/pending count, DR-02) but never included in
  collections — only reconciled payments collect money (Spec 010).
  Refunds in period are shown as their own figure, not silently netted
  into collections.
- What happens when a custom range is invalid (end before start)? The
  backend rejects it with a field-level error (FR-010); no partial
  report is shown.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST display a role-specific dashboard after
  sign-in, showing only records and figures the signed-in role is
  authorised to see (Master Plan FR-018, §6 M10). The role set is
  exactly the 7 built roles — Admin, Doctor, Nurse, Receptionist, Lab
  Technician, Pharmacist, Billing (DR-03). No role may see another
  role's work queue or figures through the dashboard.
- **FR-002**: Dashboards MUST show the DR-01 report list. Admin overview:
  today's appointments by status, registrations in period, encounters
  in period, lab pending/completed, prescriptions issued, invoices by
  status, collections, outstanding balance. Each other role sees only
  its own queue counts: Doctor — own appointments/encounters; Lab
  Technician — pending requests; Billing — unpaid/partially-paid
  invoices; Receptionist — today's appointments/check-ins (and pending
  duplicate reviews); Nurse/Pharmacist — counts within their existing
  access only.
- **FR-003**: Reports MUST support the DR-08 date ranges (Today / Last
  7 days / Last 30 days / custom, Asia/Karachi boundaries) plus
  department and status filters where the report has them (Master Plan
  FR-019, M10). Filters MUST apply identically to the list and to the
  totals shown with it. Filtered lists MUST be paginated and sorted
  deterministically (Master Plan FR-024).
- **FR-004**: Every total shown on a dashboard or report MUST be computed
  from the source records it summarises, at query time, with the same
  filters as the list it accompanies (M10: "report totals reconcile with
  source records"). The system MUST NOT keep a separate stored totals
  figure that can drift from the source records.
- **FR-005**: Exports MUST be CSV only (DR-04), download-only and never
  stored server-side (DR-05), permitted only for a role authorised for
  that report, and audit-logged (who, when, which report, which
  filters, how many rows). Exports MUST contain no unnecessary patient
  identifiers (DR-06): never a CNIC / B-Form number, phone number, or
  date of birth in any export for any role; patient name and MRN only
  in a patient-level report for a role authorised to see them;
  aggregate reports MUST contain no patient identifiers at all; no
  clinical notes in any export. The same identifier rule applies to
  on-screen report rows.
- **FR-006**: Financial figures (DR-02) MUST be visible to Billing and
  Admin only: collections in period split cash vs online
  (cash = manual counter payments, Spec 008; online = gateway
  payments, Spec 010), outstanding total, invoices by status,
  refunds in period, and failed/pending online payment count. No other
  role sees any money figure on any dashboard, report, or export.
  Failed/pending online payments MUST NOT count as collections;
  refunds MUST be shown as their own figure.
- **FR-007**: Dashboards and reports MUST NOT expose clinical content
  beyond the viewing role's authorisation. Admin sees operational
  aggregates without automatic access to clinical content (Master Plan
  §5); Billing sees financial data only; Doctor sees their own scope only.
- **FR-008**: The system MUST enforce permissions on the backend for every
  dashboard figure, report, and export: the backend MUST re-check the
  caller's role and scope (own / hospital-wide; department only as an
  Admin filter, DR-03) for each query, not rely on the UI hiding a
  section.
- **FR-009**: The system MUST record audit events for exports and for
  access to sensitive reports (actor, report, filters, timestamp,
  outcome) (Master Plan FR-020). Audit records MUST NOT contain
  passwords, tokens, clinical content, or patient identifiers beyond
  what the report itself legitimately contains.
- **FR-010**: The system MUST return understandable errors without
  exposing secrets, stack traces, or unnecessary patient data (Master
  Plan FR-023), and MUST validate filter input on the backend (Master
  Plan FR-021) — e.g. an end date before a start date is rejected with a
  field-level error.
- **FR-011**: The system MUST reject unauthenticated access to all
  dashboard, report, and export endpoints.
- **FR-012**: Dashboard and report responses MUST meet the provisional
  performance target for common operations (Master Plan NFR-05: within 2
  seconds under a small demo dataset and local test conditions). Totals
  MUST be computed by aggregate queries over indexed source tables, not
  by loading full record sets into application memory.
- **FR-013**: Dashboard and report figures MUST be computed fresh on
  load and on manual refresh only; there MUST be no auto-refresh timer
  and no live push (DR-07).
- **FR-014**: Visual comparison, where shown, MUST use simple CSS bars;
  no chart library or other new frontend dependency is added for M10
  (DR-09). Status MUST NOT be conveyed by colour alone.

### Key Entities

- **DashboardView**: Not a stored entity. A per-role, per-scope assembly
  of counts, queues, summaries, and metrics, computed at request time
  from source records (patients, appointments, encounters, laboratory
  requests, prescriptions, invoices, payments, online payments — all
  built, M1–M9). Key attributes: role, scope (own / hospital-wide),
  sections shown, figures shown. Nothing about it is stored; it is
  recomputed on every load (DR-07).
- **Report**: A defined, authorised query over source records with
  filters (date range per DR-08, department, status), a list, and
  totals. Key attributes: report definition (which records, which
  filters), applied filters, list (paginated), totals (computed from
  the same filtered source records). The report list is DR-01/DR-02.
- **ReportExport**: The audit record of an export — the only stored
  trace (DR-05). Key attributes: report, exported-by, exported-at,
  applied filters, row count, format (always CSV, DR-04). The exported
  file itself is generated, downloaded, and not stored; it is labelled
  with generation time and filters.
- **AuditEvent**: Who did what, when, to which report/export, and whether
  it succeeded (shared `audit` app; see Spec 001 data-model.md).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Signed in as each of the 7 roles, the dashboard shows that
  role's DR-01 counts and queues and nothing outside its authorised
  scope, in manual and automated permission tests. Money figures appear
  for Billing/Admin only (DR-02).
- **SC-002**: For every report total in test data, the total equals the
  count or sum computed directly from the source records with the same
  filters — 100% reconciliation across all reports and filter
  combinations tested, including the cash/online collections split
  and refunds.
- **SC-003**: Applying a date-range preset/custom range, department, or
  status filter changes the list and the totals to exactly the matching
  records, in automated tests, with Asia/Karachi day boundaries.
- **SC-004**: No export or report row produced in test data contains a
  CNIC / B-Form number, phone number, or date of birth; patient
  identifiers never exceed name + MRN, and aggregates carry none
  (DR-06).
- **SC-005**: A user attempting to view a report or export outside their
  role/scope is denied by the backend (not merely by a hidden link) in
  automated permission tests.
- **SC-006**: Exports are CSV, audit-logged, and leave no stored file on
  the server (DR-04/DR-05), verified in automated tests.
- **SC-007**: All P1 acceptance scenarios above pass against the
  implemented feature before it is considered complete.

## Permissions

Dashboard and report access by role — exactly the 7 built roles
(DR-03). "Own" means records assigned to or created by the user; "All"
means hospital-wide where authorised. Department is an Admin filter on
records that carry one, never a staff scope (no staff department field
exists).

| Role | Dashboard (DR-01) | Hospital-wide ops aggregates | Financial metrics (DR-02) | Clinical content | Exports (CSV, DR-04) |
|---|---|---|---|---|---|
| Admin | Overview: today's appointments by status, registrations, encounters, lab pending/completed, prescriptions, invoices by status, collections, outstanding | Yes (department filter available) | Yes | No automatic access (Master Plan §5) | Yes, authorised reports only |
| Receptionist | Today's appointments/check-ins, duplicate reviews pending | No | No | No | Yes, appointments/registration reports only |
| Doctor | Own appointments, own encounters/drafts | No | No | Own patients' authorised history only | Yes, own-scope reports only |
| Nurse | Counts within existing access only | No | No | Assigned duties only | Only where their existing access grants it |
| Lab Technician | Pending lab requests | No | No | No | Lab reports within existing access only |
| Pharmacist | Counts within existing access only | No | No | No | Only where their existing access grants it |
| Billing | Unpaid/partially-paid invoices + DR-02 figures | No | Yes | No | Yes, financial reports only |

There is no Department Manager or Auditor / Supervisor login role in v1
(DR-03; Spec 002 decided these are Admin views). Nurse / Lab /
Pharmacist / Billing have no patient search in v1 (Spec 001) and this
spec grants them no wider view.

## Data fields

There is no new stored data in this feature beyond the audit record of an
export. The fields below are the filter and output fields of reports.

- **Filters (all reports where applicable)**: date range (preset Today /
  Last 7 days / Last 30 days, or custom start/end — Asia/Karachi days,
  DR-08), department (Admin filter where the record carries one),
  status (the status enum of the records being reported on, e.g.
  appointment status, invoice status), page, page size, sort.
- **Dashboard figures**: counts (integers, never negative), sums of
  money (`Decimal`, 2dp, PKR — financial sections only, Billing/Admin
  only, DR-02), queues (paginated lists of the underlying records,
  showing only fields the role may see).
- **Report rows**: only fields the viewing role is authorised to see for
  those records. Patient-identifying fields in a row are limited by
  DR-06: name and MRN only, in patient-level reports for authorised
  roles; never CNIC / B-Form, never phone, never date of birth.
- **ReportExport audit record**: report, exported-by, exported-at,
  applied filters, row count, format (CSV).

## Assumptions

- The hospital is a single organisation; one deployment instance (Master
  Plan §2.4).
- Authentication and RBAC (M1) and every summarised module (patients M3,
  appointments M4, encounters M5, laboratory M6, prescriptions M7,
  billing M8, online payments M9) are built and tagged; this spec
  summarises existing records only and collects no new data.
- The role set is exactly the 7 built roles; staff users have no
  department field (DR-03).
- All demo/test data is synthetic; no real patient records are used.
- Display timezone for dates/times is Asia/Karachi; timestamps are stored
  in UTC and displayed in Asia/Karachi (ADR-001). Date filters use
  Asia/Karachi day boundaries (DR-08).
- The stack in `docs/adr/001-stack.md` is ACCEPTED by the owner
  (2026-11-22); Python 3.12 / Node 20 LTS. No chart library is installed
  and none is added for M10 (DR-09).
- Patient identity and privacy rules are inherited from Spec 001 and are
  not re-decided here: MRN `MC-YYYY-NNNNNN`; required patient fields
  name / DOB / phone / gender / CNIC-B-Form; blood group optional;
  patient statuses Active / Inactive / Merged / Archived; CNIC encrypted
  at rest, full view only Receptionist/Admin, masked otherwise, never
  searchable; Nurse / Lab / Pharmacist / Billing have no patient search
  in v1.
- Money is PKR only (Spec 008 B-02, Spec 010 OP-08); financial figures
  derive from Spec 008 invoices/payments/refunds and Spec 010 online
  payments, never invented from non-billing data.

## Decisions

### Approved decisions DR-01–DR-09 (owner, 2026-12-25, as proposed)

- **DR-01 — Report list (OQ-009-1)**: Admin overview — today's
  appointments by status, registrations in period, encounters in
  period, lab pending/completed, prescriptions issued, invoices by
  status, collections, outstanding balance. Each other role sees only
  its own queue counts (Doctor: own appointments/encounters; Lab:
  pending requests; Billing: unpaid/partial invoices; Receptionist:
  today's appointments/check-ins; Nurse/Pharmacist: counts within
  their existing access only).
- **DR-02 — Financial figures (OQ-009-6)**: Billing and Admin only —
  collections in period split cash vs online, outstanding total,
  invoices by status, refunds in period, failed/pending online payment
  count. No other role sees any money figure.
- **DR-03 — No new roles (OQ-009-3, OQ-009-8)**: Dashboard uses the
  existing 7 roles; department reporting is an Admin filter, not a
  Department Manager role. Staff have no department assignment and none
  is added.
- **DR-04 — Exports CSV only in v1 (OQ-009-2)**: Role-checked,
  audit-logged CSV download per report; printable/PDF view deferred to
  M11 if wanted.
- **DR-05 — Exports download-only, never stored (OQ-009-4)**: The audit
  record (who/what/when/filters) is the only trace; no stored file with
  patient identifiers to retain or leak.
- **DR-06 — Identifiers: name + MRN only (OQ-009-7)**: No phone, no
  date of birth, and never CNIC/B-Form in any report row or export, any
  role.
- **DR-07 — Refresh (OQ-009-5)**: Fresh on load + manual refresh button.
  No auto-refresh timer, no live push. Totals computed from source
  records at query time (FR-004).
- **DR-08 — Date ranges**: Presets Today / Last 7 days / Last 30 days +
  custom range, boundaries in Asia/Karachi. Department and status
  filters where the report has them.
- **DR-09 — Charts**: Simple CSS bars, no new dependency. A chart
  library can come in M11 polish if the demo needs it.

### Inherited rules (not re-decided)

The rules below come from the Master Plan, the constitution, ADR-001, or
earlier approved specs; changing one requires a change to its source,
not to this spec.

- **Inherited — role-specific summaries (Master Plan §4.2, §6 M10)**:
  start with simple, role-specific summaries; advanced analytics later.
- **Inherited — totals reconcile (Master Plan §6 M10)**: report totals
  reconcile with source records.
- **Inherited — exports protected, identifiers minimised (Master Plan
  §6 M10)**: protect exports and avoid exposing unnecessary patient
  identifiers.
- **Inherited — role access boundaries (Master Plan §5, Spec 002)**:
  Admin has no automatic entitlement to read all clinical content;
  Department Manager / Auditor are Admin views in v1, not login roles;
  Billing sees billing data with clinical notes hidden.
- **Inherited — patient privacy (Spec 001 D-06/D-07/D-12)**: CNIC /
  B-Form encrypted, Receptionist/Admin only, never searchable; no
  patient search in v1 for Nurse / Lab / Pharmacist / Billing.
- **Inherited — no separate totals store (Constitution Principle II,
  Master Plan §10.3)**: one source of truth for business rules and data;
  totals are computed from source records, not kept in a second store
  that can drift.

## Open Questions

None open. OQ-009-1–OQ-009-8 from the 2026-11-22 draft were resolved
2026-12-25 by DR-01–DR-09 above (DR-03 closes both OQ-009-3 and
OQ-009-8; DR-08 is additional). Implementation detail that remains —
exact endpoint shapes, the cash/online bucketing of `Payment`
records, query/index choices — belongs to the M10-T02 plan, not to an
open owner question.

## Deferred (not decided here)

- **Advanced analytics, trends, forecasting**: deferred per Master Plan
  §4.2 (P2) and §6 M10 ("advanced analytics later").
- **Printable/PDF report views and a chart library**: M11 polish if
  wanted (DR-04, DR-09).
- **Patient portal and notifications**: out of scope for this feature
  (Master Plan §4.2 P2, M13).
- **Real-time / live dashboard updates**: not in scope (DR-07).
- **Master Plan §§19–23 missing**: the Master Plan body ends at §18.1;
  §§19–23 (deployment, risk register, governance/decision log,
  acceptance, open decisions) are listed in the contents but absent from
  the document. Explicitly deferred: they must be supplied or formally
  deferred before release planning (Phase 8), but they do not block this
  feature's specification.
- **Auth/session strategy is decided (Spec 001 D-09, ADR-001)**; no auth
  question is reopened here.
