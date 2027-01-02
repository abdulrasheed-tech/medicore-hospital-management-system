# MediCore Deployment Guide

**Status**: Draft (Master Plan deliverable D-10).
**Date**: 2026-11-22
**Sources**: Master Plan v1.0 §§2.4, 9 (NFR-12/13), 10, 15.2, 16.3, 17;
Constitution Principles III, IV; ADR-001; Spec 001 plan.

This guide covers local development setup and the demo environment. There
is no production hospital deployment: MediCore is an academic project and
must not be represented as a certified clinical system or production-ready
hospital platform (Master Plan, "How to Read This Plan"). The hosting
provider for the hosted demo: **VR-02 override 2026-12-27 —
Vercel for both frontend + Django backend, Neon Postgres,
M11-T07 after the release tag, synthetic data only. Deployed
live 2027-01-02** at
https://medicore-hospital-management-system-eosin.vercel.app/
(public landing page at the root, sign-in at `/login`). There
is no viva for this project (owner, 2027-01-02), so no
fallback gate applies; the local runbook below stays the
backup if the hosted demo is unavailable. Master Plan §19 is
missing from the supplied document; the hosted-demo decisions
are recorded in §8 instead.

## 1. Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Python | 3.12 | Verify against what the lab machines actually run; a patch-level change needs no new ADR, a major-version change does (ADR-001) |
| Node.js | 20 LTS | Verify against the lab machines at scaffold |
| PostgreSQL | 16 | Required by Constitution Principle IV; SQLite is not a substitute |
| Git | any recent | GitHub is the remote |
| Modern desktop browser | current | Exact browser matrix to be chosen before release (architecture.md OQ-6) |

No other services are required: no Redis, no message queue, no object
storage, no email server in v1 (password reset is optional and subject to
email configuration).

## 2. Repository layout

```text
medicore-hospital-management-system/
├── backend/            # Django + DRF (config/, apps/, tests/)
├── frontend/           # React + TypeScript + Vite
├── docs/               # This guide, architecture, data model, API contract, ADRs
├── specs/              # Spec Kit feature specifications
├── .specify/           # Constitution, templates
└── .env.example        # Template only — copy to .env, never commit .env
```

Backend Django apps are created only when their scope is approved
(Master Plan §10.4). Do not create every app at initialisation.

## 3. Configuration (.env vars)

Copy `.env.example` to `.env` in the backend directory (and a separate
one for the frontend if it needs one). **Never commit `.env`** (Master Plan
§15.2). All values below are placeholders/examples, not real secrets.

### 3.1 Backend (`backend/.env`)

| Variable | Example | Notes |
|---|---|---|
| `DJANGO_SECRET_KEY` | `change-me-to-a-long-random-string` | Required. Generate per environment; never reuse across environments; never commit. |
| `DEBUG` | `True` (local) / `False` (hosted) | Must be `False` in any hosted/demo environment. |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Add the demo host when one exists. |
| `DATABASE_URL` | `postgres://medicore:password@localhost:5432/medicore` | PostgreSQL connection. Or discrete `DB_NAME` / `DB_USER` / `DB_PASSWORD` / `DB_HOST` / `DB_PORT` vars if the settings use those instead — the settings file is authoritative; this table lists the values it must provide. |
| `NATIONAL_ID_HASH_SECRET` | `change-me-test-only-secret` | Required. Server-side secret for the deterministic HMAC-SHA256 of national_id (Spec 001 data-model.md). Never commit; never a per-record salt; rotating it invalidates the stored hashes — see §7. |
| `NATIONAL_ID_ENCRYPTION_KEY` | `change-me-encryption-key` | Required. Key for encrypting `national_id` at rest. Never commit. Key management/rotation is OQ-3. |
| `TIME_ZONE` | `Asia/Karachi` | Display timezone; timestamps stored in UTC (ADR-001). |
| `SESSION_COOKIE_SECURE` | `True` (hosted) / `False` (local http) | Secure HttpOnly session cookie; `True` wherever HTTPS is used. |
| `CSRF_COOKIE_SECURE` | `True` (hosted) / `False` (local http) | As above. |
| `SESSION_COOKIE_AGE` | `43200` | Session expiry in seconds — value is provisional, see OQ-4. |
| `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_HOST_USER` / `EMAIL_HOST_PASSWORD` | (empty by default) | Only if password reset is configured. Empty/unset means the reset endpoint is unavailable (Master Plan M01). |
| `FRONTEND_URL` | `http://localhost:5173` | Used for any links sent to users (e.g. password reset, if configured) and CORS/CSRF trusted origins. |

### 3.2 Frontend (`frontend/.env`)

| Variable | Example | Notes |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Backend base URL. Same-origin in the demo if the frontend is served by the same host (preferred — avoids cross-origin cookie complexity). |

## 4. Local setup (first time, clean checkout)

Backend:

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then fill in real local values
python manage.py migrate         # applies all migrations; must work from fresh
# Demo install: seed synthetic data (creates one user per role,
# including the demo Admin). It refuses a non-empty database, so
# do NOT create an admin first.
MEDICORE_DEMO_PASSWORD env var (set from secrets manager) python manage.py seed_demo_data
# Non-demo install instead: python manage.py create_first_admin --username admin
python manage.py runserver       # http://localhost:8000
```

Frontend (second terminal):

```bash
cd frontend
npm install
cp .env.example .env             # if the frontend has one; set VITE_API_BASE_URL
npm run dev                      # http://localhost:5173
```

Health check: `GET http://localhost:8000/api/auth/me/` returns `401` when
signed out (proves the API is up and auth is enforced); after signing in
it returns the current user. There is no unauthenticated health endpoint
that exposes system internals — whether a dedicated `/api/health/` endpoint
exists is OQ-5.

## 5. Migrations

- Migrations are version-controlled and reproducible (Constitution IV).
- Create after a model change: `python manage.py makemigrations`, review
  the generated migration, then `python manage.py migrate`.
- Never edit an applied migration; never hand-edit the database schema.
  Fix forward with a new migration.
- Migrations must apply cleanly from a fresh setup — this is part of the
  release quality gate (Master Plan §16.3). Verify with a fresh database
  before any demo: drop/recreate the DB, run `migrate`, confirm no errors.
- Roll back one step only with `python manage.py migrate <app> <previous>`
  in development. In a demo environment, prefer restoring from backup (§7)
  over rolling migrations back.

## 6. Seed data (synthetic only)

- Command (implemented M11-T03, Spec 011 VR-03):
  `MEDICORE_DEMO_PASSWORD env var (set from secrets manager) python manage.py seed_demo_data`
  (`--password` also accepted; `--volume N` adds N synthetic
  patients/appointments for performance checks).
- Seeds: role groups, departments, service catalog, one user per
  role (7: `demo_admin`, `demo_doctor`, `demo_nurse`,
  `demo_receptionist`, `demo_lab`, `demo_pharmacist`, `demo_billing`),
  synthetic patients (invented 13-digit national_id values), and one
  complete journey — appointment, encounter, lab request with result,
  prescription, paid invoice and payment — dated relative to the run
  day so dashboards are non-empty whenever the demo runs.
- **All seeded patient data is synthetic.** Never seed real patient
  records. Reset before demonstrations (Master Plan §16.1): flush or
  drop the database, run `migrate`, re-run the seed.
- The seed **refuses a non-empty database** (any existing user or
  patient) with a clear message; it never duplicates or overwrites
  records. Do not run `createsuperuser`/`create_first_admin` before
  seeding a demo.
- The demo password comes from the environment/argument at runtime,
  is printed once to the operator, and is documented only in the
  demo run sheet (not in this guide, not in the repository). It is
  never defaulted in code.

## 7. Backup and restore

PostgreSQL only (the application stores no business data anywhere else).

Backup:

```bash
pg_dump -U medicore -h localhost -d medicore -F c -f medicore-YYYY-MM-DD.backup
```

- Store the backup file securely (it contains patient data, including
  encrypted national_id values — treat it as sensitive; do not upload it
  to any shared drive or chat).
- The backup does **not** include the `.env` secrets. The
  `NATIONAL_ID_HASH_SECRET` and `NATIONAL_ID_ENCRYPTION_KEY` must be
  backed up separately and securely by whoever owns the environment: a
  database restore without the same secrets makes the stored national_id
  values unreadable and the hashes unverifiable. Rotating either secret
  after data exists is a data-loss event for those fields unless a
  re-encryption/re-hash migration is written — do not rotate casually.

Restore:

```bash
dropdb -U medicore -h localhost medicore
createdb -U medicore -h localhost medicore
pg_restore -U medicore -h localhost -d medicore -F c medicore-YYYY-MM-DD.backup
```

- **Test the restore at least once** before release review (Master Plan
  NFR-12, §16.3): restore to a scratch database, run migrations check
  (`python manage.py migrate --check`), sign in, and confirm a seeded
  patient and an appointment are visible.
- Restore verification is part of the release quality gate; record the date
  and result in the demo run sheet.

## 8. How to run (day to day)

| Task | Command |
|---|---|
| Backend | `cd backend && source .venv/bin/activate && python manage.py runserver` |
| Frontend | `cd frontend && npm run dev` |
| Backend tests | `cd backend && python -m pytest` |
| Frontend tests | `cd frontend && npm test` (Vitest) |
| E2E tests | `cd frontend && npx playwright test` (or the repo's documented E2E command) |
| Lint/format | Per the repo's configured tools (documented in the README when chosen — see OQ-6) |

Stop conditions: if `migrate` fails, if the seed command fails, or if the
login page does not load, do not demo around the failure — fix it or record
it as a known defect with its severity (see `docs/test-strategy.md` §7).

## 9. Demo environment notes

- Same steps as §4, on a clean machine/VM, with `DEBUG=False`,
  `ALLOWED_HOSTS` set to the demo host, and HTTPS if the host supports it.
- Demo data is seeded fresh (§6) before each demonstration; the demo uses
  the seeded synthetic patients only.
- A demo run sheet (separate from this guide) should list: the demo URL,
  the seeded accounts per role, the scripted journey (WF-01 → WF-02, plus
  any included P1 flow), and the fallback (screenshots/video) if the live
  demo fails. The run sheet is a Phase 9 deliverable (Master Plan §17),
  not part of this guide.
- Do not leave a demo environment running with known critical defects, and
  do not present the demo as a certified clinical system or a
  production-ready hospital platform.

## Open Questions

- **OQ-1 — Hosting provider.** Resolved 2026-12-27 (VR-02
  override) and deployed 2027-01-02: Vercel + Neon, §8.
  Master Plan §19 remains missing from the supplied document.
- **OQ-2 — Production server.** The WSGI server (e.g. Gunicorn) and
  static-file/HTTPS arrangement are not decided; the architecture plan
  assumes a conventional Django deployment without fixing the server.
- **OQ-3 — Encryption key management/rotation.** How the national_id
  encryption key is stored (environment variable only, or a key manager)
  and rotated is not decided. Environment-variable storage is the working
  assumption for v1.
- **OQ-4 — Session expiry length.** `SESSION_COOKIE_AGE` has no decided
  value; the 12-hour example in §3.1 is provisional.
- **OQ-5 — Health-check endpoint.** Resolved: `GET /api/health/`
  exists and returns a minimal status object, verified live
  2027-01-02.
- **OQ-6 — Lint/format tooling.** Formatter/linter choices (e.g. Ruff/
  Black for Python, ESLint/Prettier for TypeScript) are not decided in any
  source; the README must record them once chosen.
- **OQ-7 — Seed command name and behaviour.** The command name
  `seed_demo_data` and its idempotency behaviour are provisional (see §6);
  the implementation must confirm them and amend this guide.

## 8. Hosted demo on Vercel + Neon (M11-T07, live 2027-01-02)

One Vercel project serves both halves (VR-02 override): the Vite
frontend as static output and Django as a Python serverless function
(`api/index.py`; legacy `routes` in `vercel.json` send the API, admin
and static paths to the function with the original path restored by
the WSGI wrapper, then filesystem, then SPA fallback — rewrites did
not work for this setup, verified live). WhiteNoise serves
collected admin static from inside the function. The function bundle
installs the slim root `requirements.txt` (mirrored at
`backend/requirements-prod.txt`, no pytest); CI keeps the full set.
The build command builds the frontend, installs the slim backend
requirements, collects static and runs migrations. Seeding was a
one-time step against the empty Neon database and is deliberately
not in the build command (the seed refuses a non-empty database).
Synthetic demo data only — never real patient data on this URL.

### 8.1 Environment variables (names only, values in Vercel)

Set these in the Vercel project (Production). Values are never
committed and never shared in chat; the account owner types them
directly into Vercel and Neon.

- `DJANGO_SETTINGS_MODULE` — production settings module
  (`medicore.settings.prod`).
- `SECRET_KEY` — fresh random value, generated by the owner.
- `DATABASE_URL` — Neon **pooled** connection string.
- `CONN_MAX_AGE` — `0` (serverless; the pooler owns connections).
- `ALLOWED_HOSTS` — the Vercel deployment hostname
  (`medicore-hospital-management-system-eosin.vercel.app`;
  a leading-dot `.vercel.app` entry also covers preview hosts).
- `CSRF_TRUSTED_ORIGINS` — the deployment origin, with scheme
  (`https://medicore-hospital-management-system-eosin.vercel.app`).
- `FRONTEND_ORIGIN` — same origin (frontend is same-origin).
- `TIME_ZONE` — `Asia/Karachi`.
- `NATIONAL_ID_ENCRYPTION_KEY` and `NATIONAL_ID_HASH_SECRET` —
  fresh values for the demo database; losing them makes seeded
  national IDs unreadable, rotating the hash secret invalidates
  stored hashes.

### 8.2 How it was deployed (2027-01-02, for reproducibility)

1. Neon Postgres (free tier) connected to the Vercel project;
   its pooled connection string is injected as the database URL
   environment variable — the value is never viewed or recorded.
2. Vercel project created from the repository root
   (`vercel.json` supplies build/output settings) with every
   variable in §8.1 set in Vercel; generated secrets exist only
   there. The demo password for the seven seed roles is
   operator-held and never committed.
3. Migrations run in the build command; the seed ran once
   against the empty database and was then removed from the
   build. Never expose migrate/seed as web endpoints.
4. Verified live: landing page and `/login` over HTTPS,
   `/api/health/` OK, all seven role logins, seeded dashboards.
   See verification-report.md, final close-out section.
5. Housekeeping still open for the account owner: delete the
   unused standalone Neon project `medicore` (the connected
   database is the marketplace Neon project), and confirm the
   §8.1 origin variables name the `-eosin` hostname exactly.

### 8.3 Acceptance and rollback

Cold starts are expected on serverless Hobby tier; login,
dashboard and report loads verified within a few seconds.
There is no viva depending on this URL (owner, 2027-01-02);
the local runbook (§4) stays the backup. Rollback is
redeploying the previous Vercel deployment; database rollback
is the pg_dump/restore drill (§7).
