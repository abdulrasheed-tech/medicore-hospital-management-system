# Final-Report Alignment Checklist (VR-09) — completed 2027-01-02

Owner decision 2027-01-02: **there is no viva for this project**,
and the project is to be completed fully as-is. The college
report draft location was never supplied and Master Plan
sections 19–23 are missing from the supplied PDF (body ends
before §19); neither blocks completion. This checklist is
therefore closed against the shipped system and repository
documentation, which are the final record. If a report is
written later, align it to the facts below — do not invent
§§19–23 content.

- [x] Scope matches shipped system: modules M1–M11 complete,
      tagged `M1-v1.0.0` … `M11-v1.0.0` plus whole-system
      `v1.0.0`; M11-T07 hosted deployment live 2027-01-02
- [x] Modules listed: Auth/RBAC, Hospital Setup, Patient
      Registration, Appointments, Encounters, Laboratory,
      Prescription, Billing, Online Payments, Dashboard/Reports,
      Verification/Release
- [x] Seven roles named exactly (Admin, Doctor, Nurse,
      Receptionist, Lab Technician, Pharmacist, Billing);
      no Department Manager/Auditor login roles
- [x] Money visibility Billing/Admin only
- [x] Online payments described as sandbox/fake gateway v1, PKR,
      no real settlement claimed
- [x] Stack: React/TypeScript/Vite, Django 5.2 LTS/DRF,
      PostgreSQL production, SQLite dev/E2E, Playwright
- [x] Test counts at M11 release: backend 704, frontend 510,
      E2E 15; CI all 4 jobs green on the release merge commit
- [x] Seeded data synthetic only, no real patients anywhere
- [x] Known limits mirror docs/known-limits.md
- [x] Deployment: live demo
      https://medicore-hospital-management-system-eosin.vercel.app/
      (landing page at root, sign-in at `/login`, Vercel +
      Neon, synthetic data); local runbook in
      docs/deployment-guide.md
- [x] Diagrams/specs: docs/architecture.md, docs/data-model.md,
      specs/001–011
- [x] Demo script (no viva; for any walkthrough): landing page,
      7 role logins, full patient journey, report + CSV export,
      refund approval, login lockout
