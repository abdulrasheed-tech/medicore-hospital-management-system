# MediCore — Modules, Tasks & Daily Schedule

**Status**: Living plan, owner-approved structure (2026-11-22). Updated when a module
starts, finishes, or a decision changes it.

## Rules (owner-set)

1. **Specs and complete documentation before coding** — no implementation work
   starts on a module until its spec is approved.
2. **Daily work** — tasks are worked on every day; progress is reported in the
   8pm PKT daily check-in.
3. **Modules and tasks** — the project is divided into modules `M1, M2, M3, ...`.
   Each module has tasks `M1-T01, M1-T02, ...`. A task may have sub-tasks
   `M1-T01-A, M1-T01-B, ...` when it needs breaking down; otherwise the task
   stands alone.
4. **Commit format** — every commit names its task, in this exact format:

   ```
   M1-T01 (feat/fix/docs/test/chore): short description
   ```

   Examples: `M3-T03 (feat): add Patient model and MRN generation`,
   `M1-T05 (test): cover role-based access denial`, `M0-T01 (docs): add Spec 002`.
   A commit that does not belong to a task does not get made.
5. **Module completion = tag + version** — when a module is finished (all its
   tasks done, tests passing, spec converged), it is tagged on GitHub with a
   version so every module is trackable. Tag format: `M<n>-v<major>.<minor>.0`
   (first release of a module is `v1.0.0`, e.g. `M1-v1.0.0`). The tag points at
   the merge commit that completed the module, and the release notes list the
   module's tasks and what was verified.

## Modules

| Module | Name | Spec | Status | Version (when tagged) |
|---|---|---|---|---|
| M0 | Foundation & Documentation | 001–009 + docs/ | Done — specs + docs written; scaffold unparked and merged 2026-11-23 (upstream PR #5) | — |
| M1 | Auth & RBAC | 002 | **Complete — tagged M1-v1.0.0** 2026-11-27 on `cbfc7f0` (PR #12 merge) | M1-v1.0.0 |
| M2 | Hospital Setup | 003 | Spec 003 **Approved** 2026-11-25 (D-08–D-15); T03 backend merged 2026-11-26 (upstream PR #11); T04 frontend merged 2026-11-27 (upstream PR #13, main `307375f`); T05 tests merged 2026-11-28 (upstream PR #14, main `b249347`); T06 review merged 2026-11-28 (upstream PR #15, main `d3c4cf3`). **Complete — tagged M2-v1.0.0** 2026-11-28 on `d3c4cf3` (PR #15 merge) | M2-v1.0.0 |
| M3 | Patient Registration | 001 | **Approved** 2026-11-22 (D-01–D-13); T03 backend merged 2026-11-29 (upstream PR #16, main `545c07a`); T04 frontend merged 2026-11-29 (upstream PR #17, main `d0ebaf7`); T05 tests merged 2026-11-30 (upstream PR #19, main `3e244ff`); T06 review merged 2026-12-01 (upstream PR #20, main `f853ce6`); **Complete, tagged M3-v1.0.0 on `f853ce6`** | M3-v1.0.0 |
| M4 | Appointments | 004 | Spec 004 **Approved** 2026-11-29 (D-09–D-15); merged 2026-11-29 (upstream PR #18, main `41bd18b`); T03 backend merged 2026-12-01 (upstream PR #21, main `91a0065`); T04 frontend merged 2026-12-02 (upstream PR #22, main `15a7dd5`); T05 tests merged 2026-12-02 (upstream PR #23, main `1086b34`); T06 review merged 2026-12-03 (upstream PR #25, main `d7c1c05`). **Complete — tagged M4-v1.0.0** 2026-12-03 on `d7c1c05` (PR #25 merge) | M4-v1.0.0 |
| M5 | Encounters | 005 | Spec 005 **Approved** 2026-12-03 (E-09–E-15); merged 2026-12-03 (upstream PR #24, main `fb30b3c`); T03 backend merged 2026-12-03 (upstream PR #26, main `4b33d97`); T04 frontend merged 2026-12-04 (upstream PR #27, main `7ef9a53`); T05 tests merged 2026-12-05 (upstream PR #28, main `082c84a`); T06 review merged 2026-12-07 (upstream PR #30, main `84c6a80`). **Complete — tagged M5-v1.0.0** 2026-12-07 on `84c6a80` (PR #30 merge) | M5-v1.0.0 |
| M6 | Laboratory | 007 | **Decided 2026-11-22: Laboratory** is the P1 supporting module; Spec 007 **Approved** 2026-12-07 (Q-001–Q-006 resolved as L-08–L-13); merged 2026-12-07 (upstream PR #29, main `ca0701e`). T03 backend merged 2026-12-08 (upstream PR #31, main `bf46d84`); T04 frontend merged 2026-12-09 (upstream PR #32, main `20c181a`); T05 tests merged 2026-12-10 (upstream PR #33, main `9fe0b3f`); T06 review merged 2026-12-11 (upstream PR #34, main `3e5012b`). **Complete — tagged M6-v1.0.0** 2026-12-11 on `3e5012b` (PR #34 merge) | M6-v1.0.0 |
| M7 | Prescription | 006 | Spec 006 **Approved** 2026-12-11 (Q-001–Q-006 resolved as P-06–P-11, plus P-12 Doctor own-only view); P-13 creation ownership approved 2026-12-12; own module (owner decision 2026-11-22). T01 approval docs merged 2026-12-11 (upstream PR #35, main `e1ac115`); T02 plan round merged 2026-12-12 (upstream PR #36, main `69b0938`); T03 backend merged 2026-12-13 (upstream PR #37, main `2dedf20`); T04 frontend merged 2026-12-13 (upstream PR #38, main `d2e7bd5`); T05 tests merged 2026-12-14 (upstream PR #39, main `8951799`, post-merge main CI run #83 green); T06 review/converge merged 2026-12-15 (upstream PR #40, main `2091fa4`, post-merge run #85 green). **Complete — tagged M7-v1.0.0** 2026-12-15 on `2091fa4` (PR #40 merge) | M7-v1.0.0 |
| M8 | Billing | 008 | Spec 008 **Approved** 2026-12-16 (B-01–B-12 resolving OQ-008-2–OQ-008-13); own module (owner decision 2026-11-22). M8-T01 approval merged (PR #41, main `e3bdd5d`); M8-T02 plan/tasks merged (PR #42, main `da4c471`); M8-T03 backend merged (PR #43, main `2e4a2cf`); M8-T04 frontend merged (PR #44, main `8df7fc6`); M8-T05 tests merged (PR #46, main `2d6dae7`); M8-T06 review merged (PR #47, main `0fe810e`, post-merge run #99 green); **M8 complete, tagged M8-v1.0.0** 2026-12-20 | M8-v1.0.0 |
| M9 | Online Payments | 010 | Spec 010 **Approved** 2026-12-21 (OP-01–OP-11 resolving OQ-010-2–OQ-010-10; gateways OQ-010-1 resolved 2026-11-22); own module (owner decision 2026-11-22). M9-T01 approval merged 2026-12-21 (PR #48, main `eb561d0`); M9-T02 plan/tasks merged 2026-12-21 (PR #49, main `8b3144e`); M9-T03 backend merged 2026-12-21 (PR #50, main `f699047`); M9-T04 frontend merged 2026-12-22 (PR #51, main `95d5d86`); M9-T05 tests/E2E merged 2026-12-23 (PR #52, main `6a5b305`); M9-T06 review/converge 2026-12-24 (Spec 010 verified, judgement calls confirmed, out-of-order failure-callback + future paid_at fixes test-first); **M9 complete — tagged M9-v1.0.0 on the T06 merge commit** | M9-v1.0.0 |
| M10 | Dashboard & Reports | 009 | Spec 009 **Approved** 2026-12-25 (DR-01–DR-09 resolving OQ-009-1–OQ-009-8). M10-T01 spec update merged 2026-12-25 (PR #55, main `78d6378`); M10-T02 plan/tasks merged 2026-12-25 (PR #56, main `2371081`); M10-T03 backend merged 2026-12-26 (PR #57, main `2fae38c`, backend 656); M10-T04 frontend merged 2026-12-26 (PR #58, main `404d421`, frontend 483); M10-T05 tests/E2E merged 2026-12-26 (PR #59, main `78356a6`, backend 699, frontend 510, E2E 15); M10-T06 review/converge 2026-12-26 (Spec 009 US1–US4/FR-001–FR-014/SC-001–SC-007/DR-01–DR-09 verified, judgement calls confirmed incl. department integer-PK deviation and `updated_at` proxies, docs converged); **M10 complete — tagged M10-v1.0.0 on the T06 merge commit** | M10-v1.0.0 |
| M11 | Verification & Release | 011 | Spec 011 **Approved** 2026-12-27 (VR-01–VR-12); T01 PR #61, T02 PR #62 (T07 Vercel override), T03 seed PR #63, T04 security/perf/a11y PR #64, T05 docs PR #65, Postgres drill executed 2026-12-29, T06 review PASS 2026-12-30; **M11 complete — tagged M11-v1.0.0 + v1.0.0 on T06 merge commit**; T07 Vercel + Neon deployment live 2027-01-02 with public landing page; no viva (owner 2027-01-02), project complete | M11-v1.0.0 + v1.0.0 |

## Task template (per module)

| Task | Work | Type |
|---|---|---|
| `M<n>-T01` | Feature specification (spec.md) | docs |
| `M<n>-T02` | Technical plan (plan.md, research, data model) | docs |
| `M<n>-T03` | Backend: models, migrations, API | feat |
| `M<n>-T04` | Frontend: screens, forms, API wiring | feat |
| `M<n>-T05` | Tests: unit, API permission, E2E for the module | test |
| `M<n>-T06` | Review + converge: verify against spec, fix gaps | fix/chore |

Sub-tasks use `M<n>-T0<m>-A`, `M<n>-T0<m>-B`, ... (e.g. `M3-T03-A`: Patient
model + MRN; `M3-T03-B`: registration API + duplicate review).

### Current task list (as of 2026-11-22)

- **M0-T01** — Specs 001–009 written. **Done** (Spec 001 approved; 002–009 draft).
- **M0-T02** — Complete documentation (architecture, data model, API contract,
  UX flows, test strategy, deployment guide). **Done**, this document included.
- **M0-T03** — Application scaffold (Django + React shells). **Done** — unparked and merged 2026-11-23 (upstream PR #5, main `4fcd5f8`).
- **M1-T01 / M1-T02** — Spec 002 written and **approved 2026-11-23** (D-09–D-19).
- **M1-T03** — Auth backend. **Done**, merged 2026-11-23 (upstream PR #6, main `91ff686`).
- **M1-T04** — User-admin API + auth audit events. **Done**, merged 2026-11-24 (upstream PR #7, main `68d3308`).
- **M1-T05** — Frontend auth. **Done**, merged 2026-11-25 (upstream PR #9, main `e606570`).
- **M1-T06** — Review + converge. **Done 2026-11-27** — verified Spec 002 D-01–D-19 against code; one gap fixed (`accounts.enable` audit event on reactivation); module complete, tagged M1-v1.0.0 on `cbfc7f0`.
- **M2-T01 / M2-T02** — Spec 003 written and **approved 2026-11-25** (D-08–D-15).
- **M2-T03** — Organisation backend. **Done**, merged 2026-11-26 (upstream PR #11, main `3d715a7`).
- **M2-T04** — Frontend: departments/staff/services screens. **Done**, merged 2026-11-27 (upstream PR #13, main `307375f`).
- **M2-T05** — Tests: deny beyond create, deactivate/reactivate audit, FR-010 sort/search/pagination, unauthenticated coverage, plus first Playwright E2E journey. **Done**, merged 2026-11-28 (upstream PR #14, main `b249347`; all 4 CI checks green incl. E2E).
- **M2-T06** — Review + converge. **Done 2026-11-28** — verified Spec 003 US1–US5, FR-001–FR-013, SC-001–SC-007, D-01–D-15; two gaps fixed (staff↔account link now visible on the user record; deactivated categories hidden from the new-service select); module complete, tagged M2-v1.0.0 on `d3c4cf3` (upstream PR #15).
- **M4-T01** — Spec 004 approved 2026-11-29 (OQ-001–OQ-007 resolved as
  D-09–D-15). **M8-T01 / M9-T01 / M10-T01** — specs written, drafts
  awaiting owner/supervisor approval. (M7-T01 Spec 006 approved
  2026-12-11, see below.)
- **M3-T01 / M3-T02** — **Done and approved.**
- **M3-T03** — Patient Registration backend (Patient model + MRN, registration API, duplicate review, corrections). **Done**, merged 2026-11-29 (upstream PR #16, main `545c07a`; all 4 CI checks green).
- **M3-T04** — Patient Registration frontend (patient search, registration form + duplicate dialog, patient profile). **Done**, merged 2026-11-29 (upstream PR #17, main `d0ebaf7`; all 4 CI checks green).
- **M3-T05** — Tests: patient E2E journey + coverage gaps. **Done**, merged 2026-11-30 (upstream PR #19, main `3e244ff`; all 4 CI checks green).
- **M3-T06** — Review/converge: verify Spec 001 against T03/T04/T05, fix gaps test-first, amend api-contract/data-model for the duplicate-review flow choices. **Done 2026-12-01** — no behaviour gaps, 15 new probe tests; module complete, tagged M3-v1.0.0 on `f853ce6` (upstream PR #20).
- **M4-T03** — Appointments backend (Appointment model + API, conflict rules, check-in window, status transitions, merge re-pointing, visit-type/department deletion refusal). **Done**, merged 2026-12-01 (upstream PR #21, main `91a0065`; all 4 CI checks green).
- **M4-T04** — Appointments frontend (schedule list + booking form, appointment detail with check-in/complete/cancel/no-show/reschedule). **Done**, merged 2026-12-02 (upstream PR #22, main `15a7dd5`; all 4 CI checks green).
- **M4-T05** — Tests: appointments gap tests + appointments E2E journey. **Done**, merged 2026-12-02 (upstream PR #23, main `1086b34`; all 4 CI checks green).
- **M4-T06** — Review + converge: verify Spec 004 against T03/T04/T05, fix gaps test-first. **Done 2026-12-03** — verified Spec 004 US1–US6, FR-001–FR-016, SC-001–SC-007, D-01–D-15; two issues fixed test-first (PatientsPage stale-response race; date-rotted AppointmentsPage test); CI failed on 3 reschedule tests (test bug — hard-coded 10:00 target equalled the fixture's own start in the 09:30–10:00 window), fixed by deriving the target from the fixture start; module complete, tagged M4-v1.0.0 on `d7c1c05` (upstream PR #25).
- **M5-T01** — Spec 005 approved 2026-12-03 (Q-001–Q-007 resolved as E-09–E-15). **M8-T01 / M9-T01 / M10-T01** — specs written, drafts awaiting owner/supervisor approval. (M7-T01 Spec 006 approved 2026-12-11, see below.)
- **M5-T03** — Encounters backend (Encounter/EncounterNote/DiagnosisEntry/EncounterCorrection models + API, author-only rules, finalise + traceable corrections, schedule-context view for Receptionist, no clinical access for Admin). **Done**, merged 2026-12-03 (upstream PR #26, main `4b33d97`; all 4 CI checks green).
- **M5-T04** — Encounters frontend (Doctor work queue, encounter detail with draft edit / finalise / traceable correction, walk-in start, start from arrived appointment, patient encounter history). **Done**, merged 2026-12-04 (upstream PR #27, main `7ef9a53`; all 4 CI checks green).
- **M5-T05** — Encounters tests round (gap analysis vs Spec 005, encounters E2E journey, merge re-pointing fix). **Done**, merged 2026-12-05 (upstream PR #28, main `082c84a`; all 4 CI checks green; post-merge main run went red once on a one-off SQLite lock, re-ran green with no code change).
- **M5-T06** — Encounters review / converge (Spec 005 verification, judgement calls T03 #1–#14 + T04 #1–#7, PatientProfilePage form-sync fix, SQLite busy-timeout fix). **Done 2026-12-07** — module complete, tagged M5-v1.0.0 on `84c6a80` (upstream PR #30).
- **M6-T01** — Spec 007 approved 2026-12-07 (Q-001–Q-006 resolved as L-08–L-13). **Done**, merged 2026-12-07 (upstream PR #29, main `ca0701e`; all 4 CI checks green). **M6 Laboratory unblocked.**
- **M6-T03** — Laboratory backend (laboratory app: LabRequest/LabResult/LabResultCorrection models + API, state machine, permissions per Spec 007, merge re-pointing). **Done**, merged 2026-12-08 (upstream PR #31, main `bf46d84`; all 4 CI checks green; backend 372 passed).
- **M6-T04** — Laboratory frontend (lab queue + request detail, result entry, traceable corrections, role gates). **Done**, merged 2026-12-09 (upstream PR #32, main `20c181a`; all 4 CI checks green; frontend 256 passed).
- **M6-T05** — Laboratory tests round (gap analysis vs Spec 007, lab E2E journey, permission/coverage probes, US2-4 vs L-01 panel evidence). **Done**, merged 2026-12-10 (upstream PR #33, main `9fe0b3f`; all 4 CI checks green; backend 399 passed, frontend 284 passed, E2E 7 passed).
- **M6-T06** — Laboratory review / converge (Spec 007 verification, judgement calls T03 #1–#12 + T04 calls, US2-4 wording amended + new decision L-14, stale-docs fixes). **Done 2026-12-11** — module complete, tagged M6-v1.0.0 on `3e5012b` (upstream PR #34; backend 404 passed, frontend 284 passed, E2E 7 passed).
- **M7-T01** — Spec 006 approved 2026-12-11 (Q-001–Q-006 resolved as P-06–P-11, plus P-12 Doctor own-only view). **Done**, merged 2026-12-11 (upstream PR #35, main `e1ac115`; all 4 CI checks green). **M7 Prescription unblocked.**
- **M7-T02** — Prescription plan round (plan converged with the implemented codebase, tasks.md written, P-13 creation ownership recorded, patient-merge re-pointing contract specified). **Done**, merged 2026-12-12 (upstream PR #36, main `69b0938`; all 4 CI checks green, post-merge main CI run #77 green).
- **M7-T03** — Prescription backend (flat `prescriptions` app, Doctor-only own-only API, P-13 creation ownership, audit events, patient-merge re-pointing). **Done**, merged 2026-12-13 (upstream PR #37, main `2dedf20`; all 4 CI checks green, post-merge main CI run #79 green; backend 463 passed, frontend 284 passed, E2E 7 passed).
- **M7-T04** — Prescription frontend (typed client, `/prescriptions` list + create form with own-finalised-encounter picker, `/prescriptions/:id` detail/edit/finalise/cancel, encounter prescription history, Doctor-only routes/nav). **Done**, merged 2026-12-13 (upstream PR #38, main `d2e7bd5`; all 4 CI checks green, post-merge main CI run #81 green; backend 463 passed, frontend 344 passed, E2E 7 passed).
- **M7-T05** — Prescription tests round (gap analysis vs Spec 006, prescriptions E2E journey, permission/coverage probes). **Done**, merged 2026-12-14 (upstream PR #39, main `8951799`; all 4 CI checks green, post-merge main CI run #83 green; 30 new tests, no production gaps; backend 483 passed, frontend 352 passed, E2E 9 passed).
- **M7-T06** — Prescription review / converge (Spec 006 verification, judgement calls T03 #1–#9 + T04 calls, stale-docs fixes). **Done 2026-12-15** — module complete, tagged M7-v1.0.0 on `2091fa4` (upstream PR #40).
- **M8-T01** — Spec 008 Billing approved 2026-12-16 (B-01–B-12), merged PR #41 (main e3bdd5d). **M8 Billing unblocked.**
- **M8-T02** — Billing plan converged with codebase + tasks.md (T03 backend, T04 frontend, T05 tests, T06 review). **Done**, merged 2026-12-16 (upstream PR #42, main `da4c471`).
- **M8-T03** — Billing backend (flat `billing` app, `Service.price` B-12, invoices/payments/void/refund/lookup API, BillingSequence numbering, audit events, patient-merge re-pointing). **Done**, merged 2026-12-17 (upstream PR #43, main `2e4a2cf`; all 4 CI checks green, post-merge main CI run #91 green; backend 515 passed).
- **M8-T04** — Billing frontend (`lib/billing.ts` typed client, `/invoices` list + MRN-lookup create flow, `/invoices/:id` detail with record-payment/void/Admin-refund and print-friendly receipt view, Admin service-price editing in setup, Billing/Admin-only routes/nav). **Done**, merged 2026-12-17 (upstream PR #44, main `8df7fc6`; all 4 CI checks green, post-merge main CI run #93 green; frontend 406 passed).
- **M8-T05** — Billing tests (gap analysis vs Spec 008, backend/frontend gap probes, E2E billing journey + no-access role probes). **Done**, merged 2026-12-19 (upstream PR #46, main `2d6dae7`; post-merge main CI run #97 green; backend 536, frontend 426, E2E 11; two bugs fixed test-first: quantity-overflow 500→400, zero-total Paid refund validation).
- **M8-T06** — Billing review + converge. **Done** 2026-12-20, merged PR #47 (main `0fe810e`, all 4 CI green, post-merge main run #99 green): Spec 008 US1–US4/FR-001–FR-017/SC-001–SC-006/B-01–B-12 verified against T03–T05, judgement calls confirmed, docs converged; **M8 complete, tagged M8-v1.0.0**.
- **M9-T01** — Spec 010 Online Payments approved 2026-12-21 (OP-01–OP-11 as proposed, resolving OQ-010-2–OQ-010-10; gateways Easypaisa/JazzCash/bank transfer primary + Stripe card, OQ-010-1 resolved 2026-11-22). **Done**, merged 2026-12-21 (upstream PR #48, main `eb561d0`). **M9 Online Payments unblocked.**
- **M9-T02** — Online Payments plan converged with codebase (flat `payments` app, fake gateway adapter default OP-10, HMAC webhook, lazy 24h expiry, one-active constraint) + tasks.md (T03 backend, T04 frontend, T05 tests, T06 review + tag M9-v1.0.0). **Done**, merged 2026-12-21 (PR #49, main `8b3144e`).
- **M9-T04** — Online Payments frontend (invoice section initiate/re-issue/link/expiry, sandbox simulate, `/online-payments` list, Admin refund, dispute badge). **Done**, merged 2026-12-22 (PR #51, main `95d5d86`, frontend 432).
- **M9-T03** — Online Payments backend (flat `payments` app, fake gateway OP-10, HMAC webhook reconciliation, lazy 24h expiry, duplicate/late-success/conflict rules, dispute flag, Admin full refund, sandbox simulate). **Done**, merged 2026-12-21 (PR #50, main `f699047`, backend 560).
- **M9-T05** — Online Payments gap tests + E2E (expiry boundary, malformed webhook, dispute/refund probes, frontend gaps, Playwright journey; signed non-object JSON webhook 500→400 fixed test-first). **Done**, merged 2026-12-23 (PR #52, main `6a5b305`, all 4 CI green; backend 579, frontend 437, E2E 13).
- **M9-T06** — Online Payments review + converge. **Done** 2026-12-24: Spec 010 US1–US3/FR-001–FR-019/SC-001–SC-006/OP-01–OP-11 verified against T03–T05, judgement calls 1–8 confirmed, two gaps fixed test-first (out-of-order failure callback overwriting the idempotency event id / failure_reason on Paid; future gateway paid_at creating a future-dated Payment), docs converged; **M9 complete, tagged M9-v1.0.0 on the T06 merge commit**.
- **M10-T01** — Spec 009 Dashboard & Reports updated and approved 2026-12-25 (DR-01–DR-09 as proposed, resolving OQ-009-1–OQ-009-8: per-role report list, Billing/Admin-only money figures with cash-vs-online split + refunds + failed/pending count, no new roles, CSV-only download-only audit-logged exports, name+MRN only, fresh-on-load, Today/7d/30d/custom Asia/Karachi, CSS bars). **Done**, merged 2026-12-25 (PR #55, main `78d6378`, post-merge main CI green, fork synced).
- **M10-T02** — Dashboard & Reports plan converged with codebase (flat `reporting` app, registry of 9 reports, cash/online bucketing pinned by `OnlinePayment` link — never method or `recorded_by`, CSV-only download-only export with audit reuse, no model/migration) + tasks.md (T03 backend, T04 frontend, T05 tests/E2E, T06 review + tag M10-v1.0.0). **Done**, merged 2026-12-25 (PR #56, main `2371081`, post-merge main CI green, fork synced).
- **M10-T03** — Dashboard & Reports backend (registry of 9 reports, deny-by-default per-role dashboard/list/detail/financial/export, Asia/Karachi period resolution, cash/online bucketing by `OnlinePayment` link, CSV export with 10,000-row cap + formula-injection guard + audit reuse, name+MRN identifier ceiling, no model/migration). **Done**, merged 2026-12-26 (PR #57, main `2fae38c`, post-merge main CI run #119 all 4 green, fork synced; 74 new backend tests, backend 656).
- **M10-T04** — Dashboard & Reports frontend (`lib/reports.ts` typed client, role dashboard replacing placeholder, `/reports` picker + declared filters + CSS StatusBars + paginated allow-listed table + CSV download, Reports nav hidden for Pharmacist, money card only when API sends `financial`). **Done**, merged 2026-12-26 (PR #58, main `404d421`, post-merge main CI all 4 green, fork synced; frontend 483).
- **M10-T05** — Dashboard & Reports gap tests (43 backend: combined-filter reconciliation, PKT boundaries, 366-day/cap edges, formula/CSV escaping, scope/role/audit probes; 27 frontend probes; 2 E2E journeys receptionist export + billing split/doctor no-money). Bugs fixed test-first: CSV formula guard leading whitespace, prescriptions issued double-filter, custom-range validation/stale figures, export filename parsing, dashboard stray-money gating. **Done**, merged 2026-12-26 (PR #59, main `78356a6`, post-merge main CI all 4 green, fork synced; backend 699, frontend 510, E2E 15).
- **M10-T06** — Dashboard & Reports review + converge. **Done** 2026-12-26: Spec 009 US1–US4/FR-001–FR-014/SC-001–SC-007/DR-01–DR-09 verified against T03–T05, judgement calls confirmed (bucketing by `OnlinePayment` link, prescriptions `created_at` basis, lab/failed `updated_at` proxies, default ranges, sensitive-view audit set, counts+links dashboard, department integer-PK deviation), docs converged; **M10 complete, tagged M10-v1.0.0 on the T06 merge commit**.

## Daily schedule

Work runs every day, one task at a time, in module order. The 8pm PKT daily
check-in reports the task worked on, what was finished, and the next task.

| Week | Focus | Exit |
|---|---|---|
| 23–29 Nov 2026 | Specs 002 + 003 approved; M0-T03 scaffold unparked (23 Nov); M1-T03/T04/T05 merged (23–25 Nov); M2-T03 merged (26 Nov); M1-T06 review done + M1 tagged (27 Nov); M2-T04 merged (27 Nov); M2-T05 merged (28 Nov); M2-T06 review done + M2 tagged (28 Nov); M3-T03 backend merged (29 Nov); M3-T04 frontend merged (29 Nov); Spec 004 approved (29 Nov) | M1 tagged M1-v1.0.0; M2 tagged M2-v1.0.0, a day early |
| 30 Nov–6 Dec | M3-T05 tests, M3-T06 review + **tag M3-v1.0.0**; M4 appointments begin; M4-T06 review + **tag M4-v1.0.0**; Spec 005 approved; M5-T03 backend merged; M5-T04 frontend merged (4 Dec); M5-T05 tests begin (5 Dec) | M3 tagged, M4 tagged, M5 underway |
| 7–13 Dec | M5 Encounters (T05 tests merged 5 Dec; T06 review merged 7 Dec, **tag M5-v1.0.0** on `84c6a80`); Spec 007 (Laboratory) approved + merged 7 Dec (PR #29, main `ca0701e`); M6-T03 backend merged 8 Dec (PR #31, main `bf46d84`); M6-T04 frontend merged 9 Dec (PR #32, main `20c181a`); M6-T05 tests merged 10 Dec (PR #33, main `9fe0b3f`); M6-T06 review merged 11 Dec (PR #34, main `3e5012b`, **tag M6-v1.0.0**); Spec 006 (Prescriptions) approved 11 Dec (P-06–P-12, PR #35, main `e1ac115`); M7-T02 plan round merged 12 Dec (P-13, PR #36, main `69b0938`); M7-T03 backend merged 13 Dec (PR #37, main `2dedf20`); M7-T04 frontend begins 13 Dec | M5 tagged, M6 tagged, M7 underway |
| 14–20 Dec | M7 Prescription (T04 frontend merged; T05 tests, T06 review) | M7 underway |
| 21 Dec–3 Jan | M7 Prescription continues | M7 underway |
| Jan 2027 | M7 Prescription → **tag M7-v1.0.0**; M8 Billing begins | Prescription complete |
| Feb 2027 | M8 Billing → **tag M8-v1.0.0**; M9 Online Payments → **tag M9-v1.0.0** | Billing + payments complete |
| Mar 2027 | M8 Billing → **tag M8-v1.0.0**; M9 Online Payments → **tag M9-v1.0.0** | Billing + payments complete |
| Apr 2027 | M10 Dashboard & Reports → **tag M10-v1.0.0**; M11 verification, security review, deployment, submission | Release candidate |

Dates are a plan, not a promise — a slipped task moves the weeks after it, and
the change is recorded here and in the daily check-in. The Master Plan roadmap
(6–7 months, Phases 0–9) is the outer frame; this table is the working schedule
inside it.

## How a module is marked complete

1. All its T01–T06 tasks are done and committed in the `M<n>-T0<m> (...)` format.
2. Its tests pass; the spec's acceptance scenarios are verified (converge step).
3. The work is merged to upstream main via a Contribute PR.
4. A GitHub tag `M<n>-v1.0.0` is created on the merge commit, with release notes
   listing the tasks and verification evidence.
5. This table is updated: status → Complete, version filled in.
