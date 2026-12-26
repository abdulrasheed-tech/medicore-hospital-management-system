# Tasks: Dashboard and Reports (009) — Module M10

**Spec**: [spec.md](./spec.md) (APPROVED 2026-12-25, DR-01–DR-09)

**Plan**: [plan.md](./plan.md) (converged with the built M1–M9 codebase
in M10-T02; report registry, money bucketing, API shapes, CSV/audit
design all pinned there)

**Status**: COMPLETE 2026-12-26 — T03 PR #57, T04 PR #58, T05 PR #59,
T06 review/converge PR #60; final counts backend 699, frontend 510,
E2E 15 (baselines 582 / 437 / 13); tagged `M10-v1.0.0` on the T06
merge commit after post-merge main CI green.

This file follows the per-module task definitions in
`docs/modules-and-schedule.md`: T03 backend, T04 frontend, T05 tests,
T06 review + converge + tag. Each task is worked test-first, committed in
the `M10-T0<m> (feat/fix/docs/test): ...` format, pushed to the fork,
opened as a cross-fork PR, and merged only when all 4 CI checks are
green. The post-merge main CI run for the merge commit and the fork sync
are verified before a task is reported done — green PR checks alone are
not done.

Starting baselines at M10-T02 (main `78d6378`): backend 582 passed,
frontend 437 passed + build clean, E2E 13 passed. Later tasks must not
regress these suites; new tests increase the counts. Test targets below
are floors, not quotas.

## M10-T03 — Backend: reporting registry, dashboard/reports/financial APIs, CSV export + audit

**Type**: feat

**Depends on**: M10-T01 (Spec 009 approval, merged PR #55) and M10-T02
(this plan and task list).

### Scope

- Fill the existing flat `backend/reporting/` app (already in
  `INSTALLED_APPS`; no new app, **no model, no migration**):
  `registry.py`, `services.py`, `serializers.py`, `permissions.py`,
  `views.py`, `urls.py`, tests. Update `models.py` docstring to state
  reporting stores nothing (audit reuse). Include URLs under `/api/` in
  `backend/medicore/urls.py`. Routes exactly as plan.md API contract:
  `GET /api/reports/dashboard/`, `GET /api/reports/`,
  `GET /api/reports/{slug}/`, `GET /api/reports/financial/`,
  `GET /api/reports/{slug}/export/`. No write methods (405).
- Report registry per plan.md table — slugs `appointments`,
  `registrations`, `encounters`, `lab`, `prescriptions`, `invoices`,
  `payments`, `refunds`, `financial` — each defined once with: allowed
  roles, scope function, date-basis field, status/method/route enums,
  department-filter capability, row allow-list, export columns
  (prescriptions export excludes medication), totals builder,
  `aggregate_only` flag (Admin encounters/prescriptions, financial).
  Deny-by-default: unknown slug 404, known slug + wrong role generic
  403, unauthenticated 401. Role checks via
  `accounts.permissions.user_has_role` (group membership), never
  `user.role == ...` in views.
- Scope inside the queryset (plan.md): Doctor own
  (`provider.user` / `clinician` / `requester` / `prescriber` =
  caller; unlinked provider profile → empty, not error); Nurse existing
  Spec 004 department scope via linked staff profile (no profile →
  empty); Admin/Receptionist/Lab/Billing per registry table; Pharmacist
  no reports, empty dashboard sections. Totals and export use the
  **same** filtered queryset builder as rows — no second query path.
- Period resolution (DR-08): `range=today|7d|30d|custom`, whole
  Asia/Karachi days ending today for presets, custom inclusive both
  ends, defaults today (dashboard) / 30d (reports, financial), span cap
  366 days, `date_from > date_to` → 400 field error. Datetime bases
  filter `[from 00:00 PKT, to+1 00:00 PKT)`; `Payment.date` /
  `Refund.date` filter by date range. Resolved period echoed in every
  response.
- Filter validation (FR-010): `status` exact enum per report else 400
  (never silently ignored); `department` Admin-only on
  appointments/encounters (encounters via `appointment.department`,
  walk-ins excluded when set), supplied otherwise → 400, unknown id →
  400; `method`/`route` only where the registry allows, exact values
  else 400. Pagination `MediCorePagination` (20/100), deterministic
  ordering per registry. By-status/by-method breakdowns include zero
  counts for closed enums.
- Dashboard assembly per plan.md composition table: only authorised
  sections present (absent, never zero/null, for denied sections —
  money block present only for Billing/Admin); counts only + report
  slug/filter link hints, no embedded patient rows; `generated_at`,
  role, period in the response. Snapshot figures (`lab_pending_now`,
  `duplicate_reviews_pending_now`, `my_draft_encounters_now`,
  invoices-by-status, outstanding, `online_pending_now`) labelled as
  current/`as_of`, never period-filtered.
- Money (DR-02, plan.md bucketing — implement exactly):
  online = `Exists(OnlinePayment(payment=OuterRef))`, cash/counter =
  all other `Payment` rows; **never** bucket by `method` alone and
  **never** by `recorded_by IS NULL` (SET_NULL). Collections split +
  total identity, by-method breakdown, refunds total separate and never
  netted, `online_failed_in_period` (Failed + `updated_at` in period),
  `online_pending_now` (Initiated + `expires_at > now`; reporting never
  mutates lazy-expiry state), outstanding + invoices-by-status current
  snapshots with `as_of`. Money serialised as decimal strings,
  `"currency": "PKR"`; no fee/settlement/net field anywhere.
- CSV export (DR-04/DR-05/DR-06): same registry queryset + filters as
  the on-screen report, role re-checked independently; 10,000-row cap
  computed first (over cap → 400 narrow-range, never truncation);
  built in memory, **never written to disk/storage**; UTF-8 BOM,
  `#` preamble (title, generated-at PKT, period, filters), header row,
  formula-injection guard on `= + - @` tab CR cell starts; filename
  `medicore-{slug}-{date_from}-to-{date_to}.csv`;
  `Content-Disposition: attachment`. Aggregate exports carry no patient
  identifiers.
- Audit (FR-009): via `audit.services.record_event` only.
  `report.export` success with metadata {range, date_from, date_to,
  status, department, method, route, row_count, format: "csv"},
  target `Report`/slug; denied known-slug export audited
  outcome=failure metadata {slug} then 403; sensitive views
  (`financial`, `payments`, `invoices`, `refunds`) write `report.view`
  with the same metadata shape; dashboard/operational views not
  audited. No patient identifiers or row contents in any metadata.
- Serializers enforce DR-06 allow-lists: patient identifiers ⊆
  {name, MRN} on patient-level reports only; `national_id`, phone, DOB
  keys never present; no clinical notes/diagnosis/reason/result values
  anywhere; Admin lab rows carry test name + status only; refunds rows
  never carry `reference`/`reason`.
- Record every implementation judgement call in code comments for the
  M10-T06 review (plan.md already flags: prescriptions date basis,
  lab-completed / online-failed `updated_at` proxies, default ranges,
  sensitive-view audit set, dashboard counts+links vs embedded queues).
- Update `docs/api-contract.md` §13, `docs/architecture.md` (reporting
  row + §9), and `docs/modules-and-schedule.md` to the implemented
  backend state.

### Verification

- Backend tests written first, target **≥45 new** (582 → ~627+),
  covering:
  - registry/permission matrix: 7 roles × dashboard/list/each slug/
    financial/export — allowed get data, denied generic 403 with no
    leakage, unauthenticated 401, unknown slug 404, write methods 405;
    Pharmacist empty dashboard + empty report list; money keys absent
    for Doctor/Nurse/Receptionist/Lab/Pharmacist everywhere;
  - scope isolation: Doctor sees only own appointments/encounters/lab/
    prescriptions in rows **and totals**; unlinked Doctor profile →
    empty; Nurse department scope, other-department rows/totals
    invisible, no-profile empty, `?department=` from Nurse → 400;
    Admin encounters/prescriptions aggregate-only (no rows/identifiers/
    medication), Admin lab rows without result values;
  - reconciliation matrix (SC-002): every report × preset/status/
    department/route filters — totals == direct ORM count/sum with the
    same filters; dashboard figure == report figure same period/scope;
  - money bucketing: counter Easypaisa + gateway Easypaisa fixtures
    split correctly; counter Card/JazzCash/Bank Transfer in cash;
    gateway payment with `recorded_by` null in online; manual payment
    whose recorder was deleted (SET_NULL) stays cash; cash + online ==
    total == direct `Sum(Payment.amount)`; refunds separate, not
    netted, period by `Refund.date`; failed/pending excluded from
    collections, pending respects `expires_at`, reporting does not
    expire Initiated rows; outstanding == sum of Unpaid/Partial
    balances, snapshot unaffected by period;
  - period boundaries: frozen-clock preset resolution (today/7d/30d),
    PKT midnight in/out for datetime and DateField bases, custom
    inclusive ends, invalid range/span/status/department/method/route
    → 400 field errors;
  - identifiers (SC-004): every report/export response inspected — no
    CNIC value, phone, DOB, `national_id` key; name+MRN ceiling;
    aggregate exports identifier-free; prescriptions export without
    medication; refunds without reference/reason;
  - export (SC-006): CSV preamble/header/rows match the filtered
    report, BOM present, formula-injection cell guarded, cap refusal
    at 10,001 rows with no partial file, audit success/failure events
    with exact metadata limits, sensitive `report.view` events, no file
    created under `MEDIA_ROOT`/cwd, denied export 403 + failure audit;
  - pagination/ordering deterministic; zero-count enum breakdowns;
    empty-scope responses are explicit zeros/empty lists, not errors.
- Full backend pytest suite passes from `backend/` with no regression
  from 582; frontend tests/build and E2E still pass; all 4 CI jobs
  green on the PR and on post-merge main; fork synced.

### Out of scope

Frontend (T04), E2E journeys (T05), PDF/print export (DR-04, M11),
chart library (DR-09), new roles/department assignment (DR-03),
`completed_at`/`failed_at` schema additions (T06 judgement only),
caching/materialised totals (FR-004), notifications/portal/analytics.

## M10-T04 — Frontend: role dashboard, reports page, CSS bars, CSV download

**Type**: feat

**Depends on**: M10-T03 merged (the API contract above is live on main).
Load `DESIGN.md` + antislop skills before UI/copy work (repo AGENTS.md).

### Scope

- Typed client `frontend/src/lib/reports.ts`: dashboard, report list,
  report detail, financial, export download (authenticated fetch, blob,
  filename from `Content-Disposition`). Money stays decimal strings;
  display formatting only, no float arithmetic and no client-side money
  summing (billing.ts precedent); totals always from the API.
- Replace placeholder `DashboardPage.tsx`: period preset control
  (Today / Last 7 days / Last 30 days / Custom with date inputs),
  manual Refresh button, **no auto-refresh timer** (DR-07); one card
  per section present in the response (absent section → no card, in
  particular no money card without `financial`); count cards link to
  `/reports?report={slug}` with matching filters; snapshot figures
  labelled "now"/as-of vs period figures labelled with the resolved
  period; collections card shows Counter (manual) vs Online with the
  bucketing definition in copy, refunds separate, failed/pending
  labelled per plan.md; explicit empty states per role (incl.
  Pharmacist no-sections state); loading/error states with retry.
- New `ReportsPage.tsx` at `/reports`: picker from `GET /api/reports/`
  (server role-filtered; deep link `?report=` preselects), filter
  controls rendered from the report's declared filters (preset/custom,
  status select with exact enum labels, department select Admin-only
  where supported, method/route where applicable), totals summary,
  CSS `StatusBars` (label + count text always visible, width % of max,
  status never by colour alone — FR-014), paginated table with exactly
  the API's allow-listed columns, aggregate-only reports render totals
  + explanatory copy instead of an empty table, Export CSV button with
  cap/denied errors surfaced verbatim, "no records match" state with
  filters still visible (spec US2 scenario 4).
- Nav: Reports entry only for roles with ≥1 report (all except
  Pharmacist — gate on the same role list the API enforces, lib-level
  helper like `canViewAppointments`); dashboard remains the home route
  for every role. Denied roles make zero report API calls beyond
  dashboard/list.
- Accessibility/responsive: labelled controls, 44px targets, visible
  focus, keyboard-operable filters/pagination, table horizontal scroll
  on mobile without page overflow, Signal Ink tokens via existing
  theme, no emoji UI, honest labels (no "cash" without the
  counter/manual definition, no live/real-time wording).

### Verification

- Component tests, target **≥30 new** (437 → ~467+): per-role dashboard
  fixtures render exactly their sections; money card absent for
  Doctor/Receptionist fixtures even if a stray field is present in a
  mock (render keyed on `financial` presence); preset/custom change
  re-queries with exact params; Refresh re-queries, fake timers prove
  no auto-refetch; report picker/filter rendering per declared filters
  (department control Admin-only); totals + CSS bars labels/counts;
  aggregate-only rendering; pagination; export success download +
  10,000-row cap error + denied error; empty/no-match/error/loading
  states; Pharmacist no nav entry + empty dashboard; no CNIC/phone/DOB
  text rendered from fixtures; money formatting from decimal strings
  without float drift (e.g. `0.10 + 0.20` displays from API total, not
  computed).
- Frontend suite + build pass with no regression from 437; backend and
  E2E still pass; all 4 CI green on PR and post-merge main; fork
  synced. Mobile-viewport check of dashboard + reports (Admin and
  Doctor fixtures) before reporting.

### Out of scope

E2E journeys (T05), chart library (DR-09), PDF/print (DR-04), saved
report definitions, scheduled/emailed reports, dashboard
customisation/widgets, real-time updates (DR-07).

## M10-T05 — Tests: gap analysis, reconciliation/permission probes, E2E journeys

**Type**: test

**Depends on**: M10-T04 merged.

### Scope

- Gap analysis against Spec 009: US1–US4 acceptance scenarios,
  FR-001–FR-014, SC-001–SC-007, DR-01–DR-09, permissions table —
  verdict per item in test-file headers (M8/M9-T05 pattern); close gaps
  test-first, fixing any production bug found with a failing test
  first.
- Backend gap probes, target **≥20 new**: reconciliation under
  combined filters (status + department + custom range together);
  boundary instants (23:59:59 PKT / 00:00:00 next day, UTC equivalents)
  on every date basis; 366-day cap edge; export exactly at cap;
  formula-injection variants (`=`, `+`, `-`, `@`, tab, CR, leading
  spaces); patient name with comma/quote/newline CSV escaping;
  duplicate-review pending count transitions; check-ins-today
  definition edges (arrived yesterday, completed today); Doctor with
  linked profile but another doctor's data in every module; Nurse
  profile department changed between requests; Admin department filter
  on encounters excluding walk-ins; failed-online `updated_at` proxy
  behaviour after dispute/final-state callbacks; audit metadata leak
  probes (no identifiers under any filter combination); must-change-
  password user refused per existing middleware behaviour.
- Frontend gap probes, target **≥8 new**: custom range invalid
  (end < start) client + server error display; long patient/provider
  names wrapping on mobile; zero-max CSS bars (all zero counts) without
  NaN widths; export filename handling; period label rendering for
  snapshot vs period figures; report deep-link to a slug the role
  cannot run (graceful denied state, no crash, no data).
- Playwright E2E, **+2 journeys (13 → 15)**: (1) Receptionist signs in
  → dashboard shows today's appointments + duplicate reviews → opens
  appointments report (today) → totals match visible rows → exports CSV
  and the download is received; (2) Billing records a counter payment
  and completes a sandbox online payment → financial dashboard/report
  shows counter vs online split and total reconciling with the invoice
  payments → Doctor signs in and sees no money figure on dashboard or
  reports (and no financial report in the picker).

### Verification

- New tests pass; full backend/frontend/E2E suites pass with counts
  reported against 582 / 437 / 13 baselines (expected ≈627+ / 467+ /
  15 after T03–T05); all 4 CI green on PR and post-merge main; fork
  synced.

### Out of scope

New features beyond gap fixes; load/performance testing beyond NFR-05
demo-scale sanity; PDF export; analytics.

## M10-T06 — Review + converge, then tag M10-v1.0.0

**Type**: docs/review

**Depends on**: M10-T05 merged.

### Scope

- Verify Spec 009 US1–US4 / FR-001–FR-014 / SC-001–SC-007 /
  DR-01–DR-09 against T03–T05 implementation and tests; confirm or
  correct every judgement call recorded in plan.md and in code
  (cash/online bucketing by `OnlinePayment` link, prescriptions date
  basis, lab-completed/online-failed `updated_at` proxies, default
  ranges, sensitive-view audit set, dashboard counts+links, Pharmacist
  empty state, Nurse inherited department scope, status-filter 400 vs
  ignore, export GET + preamble + cap). Any correction is test-first.
- Converge docs: spec/plan/tasks status, `docs/modules-and-schedule.md`
  M10 complete, api-contract §13 as implemented, architecture reporting
  row/§9 — no stale draft/awaiting wording; known limitations recorded
  honestly (proxy dates, aggregate-only Admin reports, no PDF/chart
  library until M11 if wanted).
- Tag `M10-v1.0.0` on the upstream merge commit with release notes
  (DR-01–DR-09, registry reports, bucketing rule, final test counts);
  verify post-merge main CI green for that exact commit and fork synced
  before tagging/reporting done.

### Verification

- All 4 CI green on PR and post-merge main; tag + release published;
  final backend/frontend/E2E counts reported against 582 / 437 / 13.

### Out of scope

M11 verification/release work, PDF/print reports, chart library, real
gateway/merchant onboarding, Master Plan §§19–23.
