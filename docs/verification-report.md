# MediCore Verification Report (M11, Spec 011)

Evidence record for the release quality gate (test-strategy §7).
Each M11 task appends its checks: command, date, outcome. Failures
are recorded plainly, never edited into passes.

## M11-T03 — Seed + drills (2026-12-28)

### seed_demo_data (VR-03)

- Implemented `backend/accounts/management/commands/seed_demo_data.py`:
  exactly 7 role users (`demo_admin`, `demo_doctor`, `demo_nurse`,
  `demo_receptionist`, `demo_lab`, `demo_pharmacist`, `demo_billing`),
  2 departments, service catalog, 3 synthetic patients, one complete
  journey (appointment → encounter → lab completed with result →
  prescription → invoice Paid → cash payment) plus upcoming
  appointment, pending lab and unpaid invoice so role queues are
  non-empty. Dates relative to run day (Asia/Karachi).
- Refuses a non-empty database (any user or patient) with a clear
  message; never duplicates or overwrites. Reset = flush/drop,
  migrate, re-run.
- Password from `MEDICORE_DEMO_PASSWORD` env or `--password`,
  policy-validated, printed once to the operator, never defaulted
  in code, never committed. No password: command refuses.
- `--volume N` adds N synthetic patients + appointments (VR-06),
  same refusal rule.
- Tests `accounts/tests/test_seed_demo_data.py`: 5 passed
  (7 roles + journey, refusal, no-password refusal, money
  Billing/Admin only on seeded dashboard, volume).

### Fresh-install drill (gate 4–5)

Environment honesty: this VM has **no Docker and no PostgreSQL**
(`docker: command not found`, no `pg_dump`/`psql`). The drill ran
the documented steps against a clean SQLite database (the documented
no-Postgres fallback); the Postgres variant below is documented but
**not yet executed at T03** — executed 2026-12-29 on real
PostgreSQL 16.2; see M11-T06 section below. Gate cleared.

Executed 2026-12-28 (clean file `/tmp/medicore-drill/fresh.sqlite3`):

```bash
DATABASE_URL env var \
  python manage.py migrate --noinput        # all migrations OK
MEDICORE_DEMO_PASSWORD env var (set from secrets manager) python manage.py seed_demo_data
# Seeded: 7 role users, 2 departments, 3 patients,
# journey invoice INV-2026-000001 Paid PKR 2300.00
python manage.py seed_demo_data             # second run
# CommandError: Database is not empty ... refuses to run
```

Doc fix found by the drill: deployment-guide §4 told operators to
run `createsuperuser` before `seed_demo_data`, which would make the
seed refuse (non-empty DB). §4/§6 corrected in this PR: seed first
(it creates the demo Admin), or `create_first_admin` for a non-demo
install — not both.

Postgres variant to execute where Docker exists:

```bash
docker compose up -d db
DATABASE_URL env var \
  python manage.py migrate
MEDICORE_DEMO_PASSWORD env var (set from secrets manager) DATABASE_URL env var python manage.py seed_demo_data
```

### Backup/restore drill (VR-10, gate 6)

Executed 2026-12-28 on the drill database (SQLite file copy =
restore-to-scratch equivalent; Postgres `pg_dump`/`pg_restore`
variant documented in deployment-guide §7, not executed at T03
for the same no-Postgres reason; executed 2026-12-29 (T06 below)):

```bash
cp fresh.sqlite3 backup.sqlite3             # scratch restore
DATABASE_URL env var \
  python manage.py migrate --check          # OK, no pending migrations
# sign-in demo_admin/demo_billing: login True, 7 users,
# 3 patients, 2 appointments visible; billing dashboard 200
# with seeded PKR 2300 collections visible
```

Key-pairing note: the backup does **not** include `.env` secrets.
Restore requires the same `NATIONAL_ID_ENCRYPTION_KEY` and
`NATIONAL_ID_HASH_SECRET` that encrypted/hashed the stored
national IDs; without them CNIC values are unreadable and hashes
unverifiable (deployment-guide §7). Back those secrets up
separately and securely; never rotate them casually after data
exists.

## M11-T04 — Security + performance + a11y (2026-12-28)

### Security (VR-05)
- `manage.py check --deploy --settings=medicore.settings.prod` with
  real-shaped env secrets: **no issues (0 silenced)**. Prod hardening
  engaged: DEBUG off, secure cookies, HSTS 1y+subdomains+preload,
  SSL redirect, X-Frame DENY, refuses insecure SECRET_KEY / missing
  national-id keys.
- Secrets scan: no committed `.env`, no hard-coded secret values in
  code (dev-only placeholders only). CI secrets scan also gates PRs.
- Dependency audit (pip-audit): Django 5.1.4 + DRF 3.15.2 carried
  known CVEs — **fixed**: Django 5.2.20 (LTS), DRF 3.18.3,
  python-dotenv 1.2.2. pytest 8.3.4 advisory is dev-only, recorded
  as Medium limit. npm audit endpoint policy-blocked in this VM —
  not executed, recorded honestly; CI install is the gate.
- Login lockout re-verified: 5 failures → 15-min lockout tests pass
  (auth decisions + seed suites, 40 passed). No DRF throttle classes
  configured; lockout is the brute-force control (Spec 002 D-11).
- Error inspection: unauthenticated API 401, unknown API 404,
  Billing patient-search 403 (role scope), no stack traces in prod
  shape (DEBUG off).

### Performance (VR-06)
Seed `--volume 1000` (1,003 patients/appointments), SQLite fallback
(no Postgres in VM — same caveat as T03), test-client medians of 5:
dashboard 19ms, financial 10ms, patient search 7ms, invoice list
20ms, appointments report 17ms. **All far under 2s NFR-05: PASS.**
Postgres re-time not run; SQLite numbers recorded with database
named per FR-006, disclosed in known limits.

### Accessibility / mobile (VR-07)
Phone-width (390px) screenshots dashboard/reports/patients/invoices
inspected. Found + **fixed**: header nav overflowed every page on
mobile (horizontal scroll, clipped Sign out) — nav now wraps/scrolls
within header, username hidden on small screens; re-check overflow
false on dashboard/reports/patients. Labels/aria present (198
label/aria usages), focus-visible styles present, viewport meta set.
Medium limit: Invoices create-form row still overflows at 390px
(fields usable via scroll; fix in T05 manual polish if time).

## M11-T05 — Docs + Playwright (2026-12-29)

README rewrite, per-role manual, known-limits, report-alignment
checklist merged PR #65 (merge aebdccf, main CI #137 all 4 green).
Playwright CI retries 2, trace retain-on-failure, failure artifact
upload 14 days (workflow commit ffe501f).

## M11-T06 — Review + dual tag (2026-12-30)

### Postgres drill executed (VR-10, gate 6) — 2026-12-29 evening

Real embedded PostgreSQL 16.2 (pgserver binaries, local socket,
synthetic data only — not Docker Compose): fresh migrate OK;
seed_demo_data 7 roles / 2 departments / 3 patients, journey
invoice Paid PKR 2,300; second seed refused; pg_dump custom
format restored into scratch DB; migrate --check clean; 7 users,
3 patients, demo_admin + demo_billing login verified. Result
DRILL_OK. This supersedes the T03 "not executed" notes above.

### Review vs Spec 011

- FR-001 no new features: M11 code = seed_demo_data, Playwright
  CI config, Critical/High fixes (Django/DRF CVE upgrade, mobile
  nav). PASS.
- FR-002 gate evidence: T03 seed/drills, T04 security/perf/a11y,
  T05 docs, this section. PASS.
- FR-003 seed: 7 roles, journey, refuses non-empty, no committed
  password, --volume. PASS (5 seed tests).
- FR-004 fresh install: SQLite 2026-12-28 + Postgres 2026-12-29,
  doc trap fixed. PASS.
- FR-005 security: deploy check clean, secrets scan, pip-audit
  fixed, lockout, error inspection. npm audit policy-blocked in
  VM — recorded limit, CI install gate. PASS with disclosed limit.
- FR-006 performance: volume 1000 medians 7–20ms vs 2s, SQLite
  named; Postgres re-time not run, disclosed. PASS with limit.
- FR-007 a11y/mobile: 390px walk, nav overflow fixed, invoices
  form overflow Medium limit. PASS.
- FR-008 Playwright retries/artifacts: merged T05. PASS.
- FR-009 backup/restore Postgres: executed above. PASS.
- FR-010 README/manual: T05, converged T06. PASS.
- FR-011 known limits: published, converged T06. PASS.
- FR-012 report alignment: checklist published; owner inputs
  (report draft, Master Plan sections 19-23, viva date) still
  owed, recorded not invented. PASS with owner gap.
- FR-013 local-only: superseded by owner override 2026-12-27
  (Vercel both halves, T07 after tag, synthetic only, fallback
  gate). Recorded in plan.md + deployment guide.
- FR-014 dual tag: M11-v1.0.0 + v1.0.0 on T06 merge commit only
  after main CI green + fork synced.
- SC-001..SC-007: met as above; counts backend 704, frontend
  510, E2E 15. Zero open Critical/High defects.

Verdict: PASS. Tag after merge CI green.

## Non-deployment close-out (2027-01-01)

Owner asked to complete all MediCore tasks other than deployment.
Fixed: invoices phone-width overflow (wrapping MRN/service rows,
scrollable line/list tables, inputs min-w-0/max-w-full); setup
departments/services/staff lists fetch every page (were page 1);
phone search + duplicate warning match 03xx <-> +923xx forms
(unit test added). npm audit re-tried 2027-01-01: still
policy-blocked (403) in this VM, recorded not hidden. Postgres
perf re-time: not run (no Postgres in VM; SQLite medians stand,
disclosed). Remaining owner-only: live Neon/Vercel deploy + env,
viva date, report draft, Master Plan sections 19-23.

## Final close-out — hosted deployment + landing page (2027-01-02)

Owner decisions: deploy MediCore live; then "there will be no
viva for this project, complete this project fully"
(2027-01-02). Viva date, report draft and Master Plan
§§19–23 are closed as not applicable / not supplied — see
report-alignment-checklist.md.

- Neon Postgres (free) + Vercel Hobby project created;
  environment variables set in Vercel only (names in
  deployment-guide §8.1; no secret values in repo or chat).
- Build fixes verified live: pip `--break-system-packages`,
  correct production settings module, legacy `routes` with
  WSGI path restoration (rewrites did not route to Django),
  migrations in build, one-time seed against the empty
  database then removed from the build command.
- Public landing page at the root for signed-out visitors
  (sign-in CTA to `/login`); signed-in staff still land on
  their role dashboard. Verified at 1280px and 390px, no
  horizontal overflow.
- Live verification 2027-01-02:
  https://medicore-hospital-management-system-eosin.vercel.app/
  root 200 with landing headline in the served bundle,
  `/login` 200, `GET /api/health/` 200 status ok, and all
  seven seeded role logins (Admin, Doctor, Nurse,
  Receptionist, Lab Technician, Pharmacist, Billing) signed
  in and out successfully against seeded synthetic data.
- Remaining owner housekeeping (not blocking): delete the
  unused standalone Neon project `medicore` (connected
  database is the marketplace Neon project); confirm the
  origin environment variables name the `-eosin` hostname
  exactly (deployment-guide §8.2 step 5).
