# MediCore — Hospital Management System

Final-year academic project: a web-based Hospital Management System
for a single hospital, built spec-first (Spec-Driven Development),
module by module M0–M11. Modules M1–M11 are complete and tagged
(`M1-v1.0.0` … `M11-v1.0.0`, plus whole-system `v1.0.0` on the
M11 release commit). Live demo (M11-T07, deployed 2027-01-02):
https://medicore-hospital-management-system-eosin.vercel.app/ —
public landing page at the root, staff sign-in at `/login`,
synthetic seeded data only. There is no viva for this project
(owner, 2027-01-02); this repository plus the live demo are the
final deliverable.

> **Honest note:** academic prototype, synthetic patient data only.
> Not a certified clinical system or production hospital platform.
> See [known limits](docs/known-limits.md).

## What it does

- Auth + RBAC: exactly seven roles — Admin, Doctor, Nurse,
  Receptionist, Lab Technician, Pharmacist, Billing. Money
  figures Billing/Admin only.
- Hospital setup: departments, staff, service catalog.
- Patient registration with unique MRN, patient search.
- Appointments, encounters, laboratory, prescriptions.
- Billing: invoices, counter payments, receipts, refunds.
- Online payments v1: sandbox/fake gateway, PKR, HMAC webhook,
  Admin-only full refunds. No real settlement.
- Dashboard + nine role-scoped reports, CSV download
  (audit-logged, name + MRN only).

## Stack

React + TypeScript + Vite + Tailwind/shadcn frontend; Django 5.2
LTS + DRF backend; PostgreSQL production, SQLite dev/E2E; session
auth (HttpOnly cookie + CSRF), no JWT in v1; pytest, Vitest,
Playwright. Backend 704 tests, frontend 510, E2E 15 (M11 release).

## Run it (demo)

Full steps: [deployment guide](docs/deployment-guide.md). Short
version — backend from `backend/`:

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
```

Set the `MEDICORE_DEMO_PASSWORD` environment variable from your
secrets manager, then run `python manage.py seed_demo_data`
(creates 7 role users + synthetic journey; refuses a non-empty
database, so do not create an admin first), then
`python manage.py runserver`. Frontend from `frontend/`:
`npm install && npm run dev` (http://localhost:5173).

Tests: `python -m pytest` in `backend/`, `npm test` and
`npm run test:e2e` in `frontend/`.

## Docs

- [User manual (per role)](docs/user-manual.md)
- [Known limits](docs/known-limits.md)
- [Verification report](docs/verification-report.md)
- [Report alignment checklist](docs/report-alignment-checklist.md)
- Specs `specs/001`–`specs/011`, architecture `docs/architecture.md`,
  API contract `docs/api-contract.md`, ADRs `docs/adr/`

## Workflow

Spec before code, one module task at a time, cross-fork PR, merge
only all 4 CI green, verify post-merge main CI, sync fork, tag
per module. Never commit secrets or real patient data.

MIT — see `LICENSE`.
