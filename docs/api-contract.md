# MediCore API Contract

**Status**: Draft for approval (part of Master Plan deliverable D-04).
**Date**: 2026-11-22
**Sources**: Master Plan v1.0 §§8, 14; Constitution Principles III, IV, VII;
Spec 001 (patient endpoints, decisions D-01–D-13); ADR-001; `docs/data-model.md`.

This contract is the single source of truth for the REST API. Implementation
must match it; if implementation needs to differ, this document is amended
first (Constitution VII). Endpoint groups for P1-candidate modules are marked
**[P1]** — they are defined here so clients can be planned, but they are not
committed scope until their feature specs are approved (Master Plan §4.4).

## 1. Conventions

### 1.1 Base, format, auth

- Base path: `/api/` (no version prefix in v1 — see OQ-1).
- All requests/responses are JSON. All timestamps are ISO 8601 UTC
  (e.g. `2026-11-22T10:30:00Z`); clients display them in Asia/Karachi.
  Dates are `YYYY-MM-DD`.
- **Auth**: Django session authentication. The browser sends the session
  cookie (secure, HttpOnly) and a CSRF token on state-changing requests
  (`POST`/`PATCH`/`PUT`/`DELETE`). No JWT, no bearer tokens in v1
  (ADR-001; Spec 001 D-09). Unauthenticated requests to protected endpoints
  return `401`. There is no public/anonymous API.
- **Permissions**: every endpoint lists its required permission. Checks run
  on the backend before data is returned or mutated; deny by default.
  Object-level checks apply on every detail lookup (changing an ID in the
  URL must not leak another role's forbidden record).
- **IDs in URLs**: the UUID `id` of the record, except patient lookup by
  MRN which uses the `?search=` query (see §7). The MRN may appear in a
  path only where this contract says so; the full national_id never appears
  in a URL.

### 1.2 Errors (all endpoints)

```json
{
  "detail": "Human-readable message.",
  "code": "permission_denied",
  "errors": { "phone": ["Phone must be 9-15 digits."] }
}
```

- `detail`: always present, human-readable, no secrets/stack traces/patient
  data beyond what the caller's role may see (Master Plan FR-023).
- `code`: machine-readable string, always present on errors.
- `errors`: field-level errors, present only on validation failures (400).
- Status codes: `200` OK, `201` Created, `204` No Content, `400` validation,
  `401` unauthenticated, `403` forbidden (authenticated but not permitted),
  `404` not found (also used where revealing existence would leak data),
  `409` conflict / duplicate-warning payload (see §7.1), `429` throttled.
  `500` is never returned with a stack trace.

### 1.3 Pagination, filtering, sorting

- List endpoints are paginated (Master Plan FR-024). Response shape:

```json
{
  "count": 128,
  "next": "/api/patients/?page=2",
  "previous": null,
  "results": [ { "..." : "..." } ]
}
```

- Query params: `page` (default 1), `page_size` (default 20, max 100).
  These defaults are adopted by this contract; they are not Master Plan
  decisions.
- Filtering uses only the filters listed per endpoint. Unknown filter params
  are ignored (never an error, never a data leak).
- Sorting uses `?ordering=<field>` with only the whitelisted fields per
  endpoint; default sort is stated per endpoint. No unbounded lists are ever
  returned.
- Search: `?search=` where listed. Patient name search requires a minimum
  of 3 characters (Spec 001 D-06).

### 1.4 Field visibility rules (apply everywhere)

- `national_id`: **never** in list responses; in detail responses only for
  Receptionist/Admin (full value), masked to last 4 digits for all other
  permitted roles. Never searchable. `national_id_hash` is never exposed.
- Passwords, tokens, and hashes are never exposed.
- List responses contain only the fields the caller's role may see; detail
  responses may contain more, per the same rule.

## 2. `/api/auth/` — Authentication (P0, M01)

| Method & path | Permission | Request | Response | Notes |
|---|---|---|---|---|
| `POST /api/auth/login/` | None (public endpoint, throttled) | `{ "username": "...", "password": "..." }` | `200 { "user": { ... } }` + session cookie | Sets the session cookie. Failed attempts return `401` with a generic message (no "user not found" vs "wrong password" distinction). Throttled against brute force. |
| `POST /api/auth/logout/` | Authenticated | — (CSRF required) | `204` | Destroys the server-side session. |
| `GET /api/auth/me/` | Authenticated | — | `200 User object` (see §3) | Current user, roles, and permissions. Used by the frontend to build role-aware navigation. |
| `POST /api/auth/password-change/` | Authenticated | `{ "old_password": "...", "new_password": "..." }` | `200 { "detail": "Password changed." }` | New password must meet Django's validators. |
| `POST /api/auth/password-reset/` | None | `{ "email": "..." }` | `200` (generic) | **Only if email is configured.** Otherwise this endpoint does not exist in the deployment (Master Plan M01: optional, subject to email configuration). Response is generic whether or not the email exists. |

User object shape (`GET /api/auth/me/`, and nested in other responses):

```json
{
  "id": "uuid",
  "username": "a.receptionist",
  "email": "receptionist@hospital.example",
  "first_name": "Ayesha",
  "last_name": "Khan",
  "is_active": true,
  "roles": ["Receptionist"],
  "permissions": ["patients.view_patient", "patients.add_patient"]
}
```

## 3. `/api/users/` — User administration (P0, M01)

Admin only (permission `accounts.manage_users`).

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/users/` | Admin | `?search=&is_active=&role=&page=` | Paginated user list (User object shape, §2). `search` matches username/first/last name. |
| `POST /api/users/` | Admin | `{ username, email, first_name, last_name, password, roles: [...] }` | `201` User object. Password is set server-side, never returned. |
| `GET /api/users/{id}/` | Admin | — | `200` User object + staff profile link where one exists. |
| `PATCH /api/users/{id}/` | Admin | `{ first_name, last_name, email, is_active, roles }` (partial) | `200` User object. Setting `is_active=false` disables the account (revokes access). |
| `POST /api/users/{id}/reset-password/` | Admin | `{ "new_password": "..." }` or `{}` for a generated one | `200 { "detail": "..." }`. The new password is returned **once** in this response if generated, never stored or logged in plaintext. Exact behaviour (admin-set vs generated) is an OQ — see OQ-4. |
| `POST /api/users/{id}/disable/` | Admin | `{ "reason": "..." }` | `200` User object with `is_active=false`. Reason is audited. Prefer this over `PATCH is_active` so the reason is recorded. |

Rules: a user cannot disable themselves; a user cannot grant themselves
privileges; role changes are audited (`auth.role_change`). No user deletion
endpoint — disable instead.

## 4. `/api/roles/` — Roles and permissions (P0, M01)

Admin only.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/roles/` | Admin | `?page=` | Paginated roles: `{ id, name, description, permissions: [codes], is_active }`. |
| `POST /api/roles/` | Admin | `{ name, description, permissions: [codes] }` | `201` Role object. |
| `GET /api/roles/{id}/` | Admin | — | `200` Role object. |
| `PATCH /api/roles/{id}/` | Admin | `{ name, description, permissions, is_active }` (partial) | `200` Role object. Role/permission changes are audited. |
| `GET /api/roles/permissions/` | Admin | — | `200 [ { "code": "...", "description": "..." } ]` — the full permission catalogue. |

No role deletion endpoint while the role is assigned to any user; deactivate
instead. Whether multiple roles per user are permitted is OQ-3 in
`docs/data-model.md`.

## 5. `/api/departments/` — Departments (P0, M02)

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/departments/` | Authenticated (any role) | `?is_active=&page=` | Paginated: `{ id, name, code, description, is_active }`. |
| `POST /api/departments/` | Admin | `{ name, code, description }` | `201` Department object. |
| `GET /api/departments/{id}/` | Authenticated | — | `200` Department object. |
| `PATCH /api/departments/{id}/` | Admin | `{ name, code, description, is_active }` (partial) | `200` Department object. |
| `DELETE /api/departments/{id}/` | — | — | **Does not exist.** A department in use by historical records cannot be deleted; deactivate with `is_active=false` (Master Plan M02). |

## 6. `/api/staff/` — Staff profiles (P0, M02)

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/staff/` | Admin; Department Manager (own department) | `?department=&status=&search=&page=` | Paginated: `{ id, user, staff_code, department, job_title, blood_group, phone, status }`. `search` matches name/staff_code. |
| `POST /api/staff/` | Admin | `{ user, staff_code, department, job_title, blood_group, phone }` | `201` Staff object. `blood_group` optional, A+ to O- (Spec 001 D-13). |
| `GET /api/staff/{id}/` | Admin; Department Manager (own department); the staff member themselves | — | `200` Staff object. |
| `PATCH /api/staff/{id}/` | Admin | `{ department, job_title, blood_group, phone, status }` (partial) | `200` Staff object. Status change instead of delete. |

`staff_code` format is not decided (data-model.md OQ-5); the contract
requires only that it is unique and non-empty.

## 7. `/api/patients/` — Patients (P0, M03; Spec 001 — binding)

Permissions (Spec 001): Receptionist/Admin — search, register, correct,
view correction/duplicate history, merge (Admin only). Doctor — read-only
search/view of demographics/summary. Nurse / Lab Technician / Pharmacist /
Billing — **no patient-search access in v1**; their specs grant access when
their workflows are specified.

### 7.1 Register — `POST /api/patients/`

- Permission: Receptionist, Admin.
- Request:

```json
{
  "full_name": "Ahmed Raza",
  "date_of_birth": "1990-05-14",
  "sex": "Male",
  "phone": "+923001234567",
  "national_id": "35202-1234567-1",
  "blood_group": "O+",
  "address": "Street 4, Bhakkar",
  "emergency_contact_name": "Sara Raza",
  "emergency_contact_phone": "+923001234568"
}
```

- Required: `full_name`, `date_of_birth`, `sex`, `phone`, `national_id`.
  Optional: `blood_group`, `address`, `emergency_contact_name`,
  `emergency_contact_phone`.
- Validation (backend, authoritative): `date_of_birth` not in the future;
  `phone` matches `^\+?[0-9]{9,15}$`; `sex` in {Male, Female, Other};
  `national_id` exactly 13 digits after stripping dashes; `blood_group` in
  the eight values when given. Failures return `400` with field-level
  `errors`.
- Success: `201` with the Patient object (see §7.4). The MRN is generated
  server-side; a client-supplied MRN is ignored/rejected.
- **Duplicate warning: `409`** with a duplicate-candidate payload (not a
  plain error) when an exact name + date-of-birth match or an exact
  national_id match exists:

```json
{
  "detail": "A possible duplicate patient record exists.",
  "code": "duplicate_candidate",
  "candidates": [
    { "patient_id": "uuid", "mrn": "MC-2026-000123", "full_name": "Ahmed Raza",
      "date_of_birth": "1990-05-14", "matched_on": "name_dob", "blocking": true }
  ],
  "duplicate_review_id": "uuid",
  "duplicate_review_ids": ["uuid"],
  "blocking": true
}
```

  `duplicate_review_id` is the first blocking candidate's review id;
  `duplicate_review_ids` lists every blocking candidate's review id, in
  the same order as `candidates` (clients pair them by index). A phone-only
  match returns a non-blocking warning instead: the registration proceeds
  with `201` and a `warnings` array containing the phone-match candidate.
  The client then calls `POST .../duplicate-review/` (see §7.5) to resolve
  a blocking warning with a decision + reason; only then may the
  registration be re-submitted — by repeating `POST /api/patients/` with
  the same payload plus `duplicate_review_ids` (the resolved review ids).
  Resolving "different person" for a national_id match is refused (a CNIC /
  B-Form number belongs to one person — correct the existing record
  instead); the refusal is a `400`. No fuzzy matching in v1.

### 7.2 Search/list — `GET /api/patients/`

- Permission: Receptionist, Admin, Doctor (read-only).
- Query: `?search=&status=&page=&page_size=&ordering=`.
  `search` matches MRN (exact), full name (minimum 3 characters), or phone.
  No CNIC/national_id search exists in v1, by design.
- Default ordering: `full_name`, then `mrn`. Allowed `ordering` values:
  `full_name`, `-full_name`, `created_at`, `-created_at`, `mrn`.
- Response: paginated list of Patient summaries — `{ id, mrn, full_name,
  date_of_birth, sex, phone, blood_group, status, created_at }`.
  No national_id, no clinical/financial detail in list views.
- No match: `200` with `count: 0` and empty `results` (the frontend shows
  an explicit "no match found" state with a path to register).

### 7.3 Detail — `GET /api/patients/{id}/`

- Permission: Receptionist, Admin, Doctor (read-only).
- Response: full Patient object (see §7.4) plus, once later features exist,
  an authorised visit history (appointments/encounters — shape defined by
  those specs). In v1 the visit history is an empty list.
- `404` if the patient does not exist or the caller has no access.

### 7.4 Patient object shape

```json
{
  "id": "uuid",
  "mrn": "MC-2026-000123",
  "full_name": "Ahmed Raza",
  "date_of_birth": "1990-05-14",
  "sex": "Male",
  "phone": "+923001234567",
  "blood_group": "O+",
  "address": "Street 4, Bhakkar",
  "emergency_contact_name": "Sara Raza",
  "emergency_contact_phone": "+923001234568",
  "national_id": "35202-1234567-1",
  "national_id_masked": "*********5671",
  "status": "Active",
  "created_by": "uuid",
  "created_at": "2026-11-22T10:30:00Z",
  "updated_at": "2026-11-22T10:30:00Z"
}
```

`national_id` (full) appears only for Receptionist/Admin; all other
permitted roles receive `national_id_masked` only (last 4 digits visible).
`national_id_hash` is never present.

### 7.5 Correct, status, duplicate review, merge, history

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `PATCH /api/patients/{id}/` | Receptionist, Admin | Partial demographics (any of the §7.1 fields except `mrn`; `national_id` change is allowed but re-checks uniqueness and is audited) | `200` Patient object. Each changed field writes a PatientCorrection row (old/new value, author, timestamp). |
| `POST /api/patients/{id}/duplicate-review/` | Receptionist (own warning), Admin | `{ "duplicate_review_id": "uuid", "decision": "different_person" \| "same_person", "reason": "..." }` | `200 { "decision": "...", "patient_id": "uuid or null" }`. `reason` is mandatory. "different_person" allows the registration to proceed (re-submit with `duplicate_review_ids`); "same_person" blocks creation and returns the existing patient. "different_person" on a national_id match is refused (`400`) — a CNIC / B-Form number belongs to one person. |
| `GET /api/patients/{id}/corrections/` | Receptionist, Admin; Doctor (read-only, for patients they may view) | `?page=` | Paginated: `{ id, field, old_value, new_value, author, created_at }`. National_id values are masked here. |
| `GET /api/patients/{id}/duplicates/` | Receptionist, Admin, Doctor (read-only, for patients they may view — Spec 001 permissions table) | `?page=` | Paginated duplicate-review history for this patient. |
| `POST /api/patients/{id}/merge/` | Admin only | `{ "losing_patient_id": "uuid", "reason": "..." }` | `200 { "kept_mrn": "...", "archived_mrn": "..." }`. The losing record's status becomes Merged (never deleted); kept MRN, archived MRN, reason, and actor are recorded. `reason` mandatory. |
| `POST /api/patients/{id}/status/` | Receptionist, Admin | `{ "status": "Inactive" \| "Archived", "reason": "..." }` | `200` Patient object. `reason` mandatory. Status `Merged` cannot be set here (merge endpoint only). |

No `DELETE /api/patients/{id}/` endpoint exists. Ever.

## 8. `/api/appointments/` — Appointments (P0, M04; Spec 004 APPROVED 2026-11-29)

Statuses are Scheduled / Arrived / Completed / Cancelled / No-show
(Spec 004 D-01/D-02 — there is no "Checked-in" state; Arrived is the
check-in state). Start times align to fixed 30-minute slots (:00/:30,
D-14); duration defaults to 30 minutes, editable per appointment
(D-09). Department is derived from the provider's department; a
supplied department must match it. `scheduled_end` is returned (start
+ duration) and may be sent instead of `duration_minutes` on create.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/appointments/` | Receptionist, Admin (all); Doctor (own only); Nurse (own department, read-only) | `?date=&date_from=&date_to=&patient=&provider=&department=&status=&search=&page=&ordering=` (`search=` matches patient MRN exact or name, min 3 chars) | Paginated: `{ id, patient { id, mrn, full_name }, provider { id, staff_id, full_name }, department, visit_type, scheduled_start, scheduled_end, duration_minutes, status, status_reason, notes, arrived_at, created_by, created_at }`. Default ordering `scheduled_start`. No national_id in any form (FR-016). |
| `POST /api/appointments/` | Receptionist, Admin | `{ patient, provider, visit_type, scheduled_start, duration_minutes?, scheduled_end?, department?, notes? }` | `201` Appointment object. Conflict rules validated server-side (D-03: no overlap for the same provider or the same patient; only Scheduled / Arrived block a slot). |
| `GET /api/appointments/{id}/` | Receptionist, Admin; Doctor (own); Nurse (own department) | — | `200` Appointment object. |
| `PATCH /api/appointments/{id}/` | Receptionist, Admin | Partial; scheduling fields only while Scheduled (reschedule re-checks conflicts, past rule, slot grid) | `200` Appointment object. |
| `POST /api/appointments/{id}/check-in/` | Receptionist, Admin | — | `200` Appointment object (Arrived, `arrived_at` set). Only inside the window 30 minutes before to 30 minutes after start (D-11); refused outside it. |
| `POST /api/appointments/{id}/complete/` | Receptionist, Admin; Doctor (own appointments) | — | `200` Appointment object (Completed). Only from Arrived. |
| `POST /api/appointments/{id}/cancel/` | Receptionist, Admin | `{ "reason": "..." }` | `200` Appointment object (Cancelled). From Scheduled or Arrived; `reason` mandatory (D-05). The slot is freed. |
| `POST /api/appointments/{id}/no-show/` | Receptionist, Admin | `{ "reason": "..." }` | `200` Appointment object (No-show). From Scheduled only, marked manually (D-12); `reason` mandatory. |

No delete endpoint; cancellation is the retirement path. Terminal states (Completed / Cancelled / No-show) accept no further change. On patient merge (Admin-only, §7), the losing record's appointments re-point to the surviving record with an `appointment.repointed` audit event per appointment (D-15); the merge is refused if re-pointing would double-book the survivor.

## 9. `/api/encounters/` — Encounters (P0, M05; Spec 005 APPROVED 2026-12-03, implemented M5-T03)

An encounter is the record of the actual care interaction — distinct from an appointment, which only reserves a visit (E-02). It starts only from an Arrived appointment or an approved walk-in (E-01, E-09). Statuses are Draft / Finalized only; Finalized is terminal and changes only through a traceable correction (E-08, E-11). Diagnosis entries are free text in v1, no coding system (E-03). Notes are a single "Clinical notes" text area (E-10). Finalising does NOT change the linked appointment's status (E-15).

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/encounters/` | Doctor (own only); Receptionist (schedule context only, no clinical content) | `?patient=&status=&clinician=&date_from=&date_to=&page=` | Paginated, newest first. Doctor rows: `{ id, patient, appointment, clinician, encounter_datetime, reason_for_visit, status, notes, diagnoses, corrections, finalised_by, finalised_at, created_by, created_at, updated_at }`. Receptionist rows: `{ id, patient, appointment, clinician, encounter_datetime, status, created_at }` only. |
| `POST /api/encounters/` | Doctor | `{ patient, appointment, encounter_datetime?, reason_for_visit }` — appointment-linked path; or `{ patient, walk_in: true, encounter_datetime?, reason_for_visit }` — approved walk-in path (E-09). `encounter_datetime` defaults to now; it must not be in the future. | `201` Encounter object (status Draft). `400` when the appointment is not Arrived, the appointment is for a different patient, the patient is not Active, a Draft already exists for the patient (the error names the existing draft), an encounter already exists for the appointment, neither appointment nor `walk_in` is given, or both are given. |
| `GET /api/encounters/{id}/` | Doctor (own only); Receptionist (schedule context only) | — | `200` Encounter object (full for the authoring Doctor, schedule-only for a Receptionist). Another Doctor's encounter is `403`. |
| `PATCH /api/encounters/{id}/` | Doctor (author, while Draft) | `{ reason_for_visit?, encounter_datetime?, notes?, diagnoses?: ["..."] }` (partial). `diagnoses` appends new entries; it never replaces existing ones. | `200` Encounter object. A Finalised encounter is rejected (`400` — correct it instead). `PUT` is `405`. |
| `POST /api/encounters/{id}/finalize/` | Doctor (author) | — | `200` Encounter object (status Finalized, `finalised_by`/`finalised_at` set). Refused (`400`) without reason for visit, notes, and at least one diagnosis entry (E-04), or when already Finalized. The linked appointment stays Arrived (E-15). |
| `GET /api/encounters/{id}/corrections/` | Doctor (author); Receptionist (schedule context — no clinical content in corrections) | — | `200` Paginated correction history in chronological order: `[ { id, field, diagnosis_entry, old_value, new_value, author, reason, created_at } ]`. |
| `POST /api/encounters/{id}/corrections/` | Doctor (author) | `{ "target": "reason_for_visit" \| "notes" \| "diagnosis", "diagnosis_id"?, "new_value": "...", "reason": "..." }` | `201` Correction object. Refused (`400`) on a Draft encounter, without a reason, or with a blank new value. The current value is updated; the old value stays visible in the history. |
| `DELETE /api/encounters/{id}/diagnoses/{entry_id}/` | Doctor (author, while Draft) | — | `204` (empty). Refused (`400`) on a Finalized encounter — correct it instead. |

No delete endpoint for encounters; a finalised encounter is never hard-deleted (E-08, FR-022). Admin has NO encounter access in v1 — no list, no detail, no create (E-12, Master Plan §5). Nurse / Lab Technician / Pharmacist / Billing have no encounter access in this spec. Every mutation is audited (`encounter.create`, `encounter.update`, `encounter.finalize`, `encounter.correct`); audit metadata carries ids and status only — never notes, diagnosis, or reason-for-visit text (E-06). No national_id appears in any encounter representation.

OQ-7 (walk-in encounters) RESOLVED 2026-12-03 (M5-T01): walk-in recording by the Receptionist IS the approval in v1; the Doctor accepts by starting the encounter (`walk_in: true`, no appointment). There is no separate walk-in approval record in v1.

## 10. `/api/prescriptions/` — Prescriptions **[M7]** (Spec 006, approved 2026-12-11; P-13 added 2026-12-12; backend implemented in M7-T03, 2026-12-13)

A Doctor creates a prescription only on their own finalised encounter
(P-13), sees only their own prescriptions (P-12), and only the
prescriber edits, finalises, or cancels (P-07). **Admin has NO
prescription access in v1**, and neither do Receptionist / Nurse /
Lab Technician / Pharmacist (P-09) / Billing. One record is exactly
one medication (P-11); medication fields are free text, no catalog in
v1 (P-06). Lists use `MediCorePagination` (20/page, max 100), default
ordering newest first, and filters never widen the own-only scope. No
`PUT` and no `DELETE` on any prescription endpoint (405) —
prescriptions are never hard-deleted (FR-022). No representation
contains `national_id`, encounter notes, or diagnoses. Creation is
refused for a non-Active patient (appointments/encounters/laboratory
precedent); a malformed patient/encounter list filter is a `400`,
never a `500`. Implementation judgement calls are recorded in
`backend/prescriptions/services.py` for the M7-T06 review.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/prescriptions/` | Doctor (own only) | `?encounter=&patient=&status=&ordering=&page=&page_size=` | Paginated prescription list: `{ id, patient: { id, mrn, full_name }, encounter: { id, status, encounter_datetime }, prescriber, medication_name, strength, dosage, route, frequency, duration, instructions, status, created_by, created_at, updated_at, finalised_by, finalised_at, cancelled_by, cancelled_at, cancellation_reason }`. |
| `POST /api/prescriptions/` | Doctor | `{ encounter, medication_name, strength, dosage, route, frequency, duration, instructions? }` | `201` Prescription object (status Draft). Encounter must be Finalized (`400` otherwise, P-02) and authored by the signed-in Doctor (`403` otherwise, P-13, with no other Doctor identity or encounter-detail leak). Patient and prescriber are server-derived. The six structured fields are required and non-blank, instructions optional (P-01). |
| `GET /api/prescriptions/{id}/` | Doctor (prescriber only) | — | `200` Prescription object. Another Doctor's prescription is denied (P-12). |
| `PATCH /api/prescriptions/{id}/` | Doctor (prescriber, while Draft) | Partial medication fields / instructions | `200` Prescription object. Encounter, patient, prescriber, and status cannot be changed by PATCH; Finalized/Cancelled edits are refused (`400`, P-03). |
| `POST /api/prescriptions/{id}/finalize/` | Doctor (prescriber) | — | `200` Prescription object (status Finalized, `finalised_by`/`finalised_at` set). Already Finalized or Cancelled is refused (`400`). |
| `POST /api/prescriptions/{id}/cancel/` | Doctor (prescriber only — no other Doctor, no Admin) | `{ "reason": "..." }` | `200` Prescription object (Cancelled). Reason required; Cancelled is terminal. |

No dosing recommendations, no automated treatment advice, and no safety
checking (interaction / allergy / duplicate, P-08) or print step
(P-10) — the API records what a clinician entered, nothing more.

Audit events (FR-020): `prescription.create`, `prescription.finalize`,
`prescription.cancel`, `prescription.repointed` — actor, action,
target, timestamp, outcome. Audit metadata carries ids, MRN, and
status/MRN context only — no medication fields, instructions,
cancellation reason, or CNIC. On patient merge, prescriptions re-point
to the surviving patient inside the merge transaction with one
`prescription.repointed` event each; re-pointing never refuses the
merge because prescriptions have no per-patient uniqueness rule.

## 11. `/api/lab-requests/` and `/api/lab-results/` — Laboratory **[M6]** (Spec 007, approved 2026-12-07)

Lab staff see the queue with minimum patient identifiers only (MRN + name — never `national_id`, L-06). Doctors see only their own requests. **Admin has NO lab access in v1** (Spec 007 permissions table; Master Plan §5: no automatic entitlement to clinical content). Receptionist / Billing / Pharmacist / Nurse are denied on all lab endpoints. There is **no approval step in v1** (L-10): entering a result completes the request, and every result's `approval_status` is `"Not required"`; the `approved_by` / `approved_at` fields exist in the data model but stay unused. No `DELETE` and no `PUT` on any lab endpoint (405) — lab records are never hard-deleted (FR-022). No separate `GET .../results/` list endpoint: results are nested in the request detail.

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/lab-requests/` | Lab Technician (queue), Doctor (own requests only) | `?patient=&encounter=&status=&requester=&ordering=&page=` | Paginated (20/page, max 100), default ordering `created_at` ascending (FIFO queue): `{ id, patient: { id, mrn, full_name }, encounter: { id, status, encounter_datetime }, requester, test_name, specimen_type, collected_at, collected_by, status, results: [ ... ], created_by, created_at, updated_at, cancelled_by, cancelled_at, cancellation_reason }`. |
| `POST /api/lab-requests/` | Doctor | `{ patient, encounter, test_name, specimen_type? }` | `201` LabRequest (status Requested). The encounter must be Finalized and belong to the patient (L-02); the patient must be Active; `test_name` is required free text (L-08, no catalog in v1). Standalone requests and draft-encounter requests are refused with `400`. |
| `GET /api/lab-requests/{id}/` | Lab Technician, requesting Doctor | — | `200` LabRequest object, with `results` nested (each result with its `corrections`). |
| `POST /api/lab-requests/{id}/advance/` | Lab Technician | `{ "status": "Collected" \| "Received" \| "In-progress", "specimen_type"?, "collected_at"? }` | `200` LabRequest object. Exactly the next state in the chain (L-04); skipping or going backwards is refused with `400`. Specimen type is required at Collected (FR-014a; a type given at creation satisfies it); `collected_by` is the signed-in Lab user, `collected_at` defaults to now and cannot be in the future. Completed is reached only by entering a result; Cancelled only via `cancel/` — naming either here is refused. |
| `POST /api/lab-requests/{id}/cancel/` | Requesting Doctor (own requests), Lab Technician | `{ "reason": "..." }` | `200` LabRequest (Cancelled). Before completion only (L-05); `reason` is required; Completed is terminal and cannot be cancelled. |
| `POST /api/lab-requests/{id}/results/` | Lab Technician | `{ value, unit, reference_range }` | `201` LabResult. All three fields required (L-07, L-09). From In-progress the request becomes Completed; a further result on a Completed request adds a panel row and the request stays Completed (L-01). Requests in Requested / Collected / Received / Cancelled cannot take a result (`400`). |
| `GET /api/lab-results/{id}/` | Lab Technician, requesting Doctor | — | `200` LabResult: `{ id, value, unit, reference_range, author, entered_at, approved_by: null, approved_at: null, approval_status: "Not required", corrections: [ ... ], created_at }`. |
| `GET /api/lab-results/{id}/corrections/` | Lab Technician, requesting Doctor | — | `200` paginated correction history, chronological. |
| `POST /api/lab-results/{id}/corrections/` | Lab Technician (any) | `{ "field": "value" \| "unit" \| "reference_range", "new_value", "reason" }` | `201` LabResultCorrection. Any Lab staff member may correct a completed result with a reason (L-12); the old value stays visible in the correction history — never a silent overwrite (FR-015c). |

Audit events (FR-020): `lab.request_create`, `lab.status_change`, `lab.result_entry`, `lab.result_correct`, `lab.request_cancel`, `lab.request_repointed` — actor, action, target, timestamp, outcome. Audit metadata carries ids, MRN, and status only — no test name, no result values, no CNIC.

## 12. `/api/invoices/` and `/api/payments/` — Billing **[M8]** (Spec 008, approved 2026-12-16, B-01–B-12; backend implemented M8-T03)

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/invoices/` | Billing, Admin | `?patient=&status=&date_from=&date_to=&page=` | Paginated: `{ id, invoice_number, patient, encounter, currency, subtotal, discount_total, tax_total, total, amount_paid, balance, status, created_at }`. All money fields are decimal strings (e.g. `"1500.00"`), never floats. |
| `POST /api/invoices/` | Billing, Admin | `{ patient, appointment?, encounter?, lines: [{ service, quantity }], discount?: { type, value, reason } }` | `201` Invoice object with `INV-YYYY-NNNNNN` number (B-01). At least one of appointment/encounter required (B-09); unit prices snapshotted from the Admin-set catalog price (B-12); discount authorisation per B-05; tax always 0 (B-06); PKR (B-03). Totals computed server-side with Decimal; client-supplied totals/prices are ignored. |
| `GET /api/invoices/{id}/` | Billing, Admin | — | `200` Invoice object with `lines: [...]`. |
| `POST /api/invoices/{id}/void/` | Billing (Unpaid only), Admin | `{ "reason": "..." }` | `200` Invoice (Voided). Audited; never a delete. |
| `POST /api/invoices/{id}/refund/` | Admin only (B-07) | `{ "reason": "...", "method", "date", "reference" }` | `200` Invoice (Refunded). Full-amount only in v1; partial refunds refused (B-07). Audited. |
| `GET /api/payments/` | Billing, Admin | `?invoice=&method=&date_from=&date_to=&page=` | Paginated payments. |
| `POST /api/payments/` | Billing, Admin | `{ invoice, amount, method, reference?, date, backdate_reason? }` | `201` Payment object with system-generated `RCPT-YYYY-NNNNNN` receipt reference (B-02). Rejected (`400`) if `amount <= 0`, if it would overpay the invoice, if a non-cash method lacks a reference (B-04), or if the date is future / >7 days past / backdated without reason (B-10). Invoice `amount_paid`, `balance`, and `status` update in the same transaction. |
| `GET /api/payments/{id}/` | Billing, Admin | — | `200` Payment object. |

Offline/manual payment recording only (B-04). Online payment collection
is §12a below (Spec 010, module M9). `method` values: Cash / Card / Bank
Transfer / Easypaisa / JazzCash. Currency: PKR only (B-03), serialised
as a constant for display; no currency field is stored. Route shapes
finalised in M8-T02: flat `/api/invoices/` + `/api/payments/` (no
`/api/billing/` prefix), no `PUT`/`PATCH`/`DELETE` (405), and no
payment-void endpoint — Spec 008 corrections are invoice void (Unpaid)
and Admin refund (Paid) only. Billing's narrow patient lookup (B-12) is
`GET /api/invoices/lookup/?mrn=` (Billing/Admin): exact MRN match only,
returns `{ patient: { id, mrn, full_name }, appointments: [{ id, date,
status }], encounters: [{ id, date, status }] }` — no CNIC, no clinical
content, no free-text search; unknown MRN is a generic `404`; every
lookup is audited (`invoice.lookup`). Denied roles (Doctor,
Receptionist, Nurse, Lab Technician, Pharmacist) get a generic `403`
on every billing endpoint with no record leak; unauthenticated `401`.
Audit events: `invoice.create`, `invoice.void`, `invoice.refund`,
`payment.create`, `invoice.lookup`, `invoice.repointed` — metadata
carries ids, invoice/receipt numbers, MRN, status, and amounts as
decimal strings only, never reason text or transaction references.

## 12a. `/api/online-payments/` — Online Payments **[M9]** (Spec 010, approved 2026-12-21 OP-01–OP-11)

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `POST /api/online-payments/` | Billing, Admin | `{ invoice, amount, gateway }` | `201` OnlinePayment (Initiated) with gateway reference, payment link, `expires_at` (24h, OP-04). Gateway picked at initiation: Easypaisa / JazzCash / Bank Transfer / Card (OP-07); partial amount allowed (OP-11); initiating expires any previous active payment for the invoice (re-issue). Rejected (`400`) if over balance, non-positive/3dp, or invoice Paid/Voided/Refunded. |
| `GET /api/online-payments/` | Billing, Admin | `?invoice=&status=&gateway=&page=` | Paginated online payments, newest first; lazy 24h expiry applied. |
| `GET /api/online-payments/{id}/` | Billing, Admin | — | `200` OnlinePayment object with status history. |
| `POST /api/online-payments/webhook/` | Gateway (HMAC-verified, no session auth) | Canonical callback `{ event_id, gateway_reference, status, amount, paid_at?, failure_reason? }`, `X-MediCore-Signature` HMAC-SHA256 | Unverified → `401`, nothing recorded. Verified success creates a Spec 008 Payment (method = chosen gateway, RCPT receipt OP-06, `recorded_by` null) and updates the invoice in one transaction; duplicate event id → `200` no-op (OP-05); amount mismatch → `400`; unknown reference → `404`; dispute flags Admin-visible only (OP-09). |
| `POST /api/online-payments/{id}/simulate/` | Billing, Admin (sandbox/fake mode only) | `{ outcome: succeeded\|failed\|dispute }` | Drives the same signed reconciliation path for demo/E2E (OP-10); `404` outside fake mode. |
| `POST /api/online-payments/{id}/refund/` | Admin only (OP-03) | `{ "reason": "...", "reference?": "..." }` | `200` OnlinePayment (Refunded): full refund only, Paid online payment + Paid invoice, Spec 008 Refund created in the same transaction. Audited. |

No card data ever enters MediCore; v1 runs sandbox/test mode with a fake
gateway adapter by default (OP-10), credentials from environment only.
No fee is added or shown (OP-01) and no settlement field/date exists
(OP-02); currency PKR constant (OP-08). No `PUT`/`PATCH`/`DELETE` (405);
denied roles generic `403`, unauthenticated `401` on staff endpoints.
Contract converged in M9-T02; backend implemented in M9-T03 (branch `m9-t03-backend`): responses carry invoice number/status, patient id/MRN/name, `sandbox` flag, reconciled payment/receipt and audit history; webhook answers duplicate/conflict `200`, amount mismatch `400`, unknown reference `404`, unverified `401`.

## 13. `/api/reports/` — Dashboards and reports **[M10]** (Spec 009, approved 2026-12-25 DR-01–DR-09; shapes converged in M10-T02 plan; implemented M10-T03–T05, reviewed M10-T06 2026-12-26, tagged M10-v1.0.0)

Read-only; no write methods (405). Registry-driven, deny-by-default:
unknown slug `404`, known slug + wrong role generic `403`,
unauthenticated `401`, validation `400` field errors. Totals are
computed from the same filtered queryset as rows and reconcile with
source records. Periods: `range=today|7d|30d|custom` (+ `date_from`/
`date_to` for custom, inclusive whole Asia/Karachi days, 366-day cap);
resolved period echoed in every response. Patient identifiers are name
+ MRN only; no endpoint or export returns national_id, phone, or date of
birth (DR-06); money figures are Billing/Admin only (DR-02).

| Method & path | Permission | Request | Response |
|---|---|---|---|
| `GET /api/reports/dashboard/` | Any authenticated role | `?range=&date_from=&date_to=` (default today) | `200 {role, generated_at, period, sections}` — only authorised sections present (absent, never zero, when denied); counts + report link hints, no patient rows |
| `GET /api/reports/` | Any authenticated role | — | `200 {results: [{slug, title, description, filters, exportable}]}` — only reports the caller's role may run (Pharmacist: empty) |
| `GET /api/reports/{slug}/` | Registry roles per slug (`appointments`, `registrations`, `encounters`, `lab`, `prescriptions`, `invoices`, `payments`, `refunds`) | `?range=&date_from=&date_to=&status=&department=&method=&route=&page=&page_size=` | `200 {report, period, filters_applied, totals, count, next, previous, results}` — totals from the same filtered queryset; Admin encounters/prescriptions aggregate-only (`results: []`) |
| `GET /api/reports/financial/` | Billing, Admin | `?range=&date_from=&date_to=` (default 30d) | `200` DR-02 block: collections cash (counter/manual) vs online split + total + by-method, refunds total (never netted), failed-in-period / pending-now online counts, outstanding + invoices-by-status current snapshots with `as_of`; decimal strings, `currency: "PKR"` |
| `GET /api/reports/{slug}/export/` | Registry roles per slug (incl. `financial`) | Same filter params, pagination ignored | `200 text/csv` attachment (UTF-8 BOM, `#` preamble with generated-at/period/filters), max 10,000 rows else `400`; download-only, never stored, audit-logged (DR-04/DR-05) |

Cash/online bucketing (pinned M10-T02): **online** = a `billing.Payment`
linked from an `OnlinePayment` row; **cash** = every other (Spec 008
counter) payment, including counter Card/Easypaisa/JazzCash/Bank
Transfer. Method alone and `recorded_by IS NULL` are never the test.
`status` must match the report's exact enum else `400`; `department`
is Admin-only on `appointments`/`encounters`, else `400`, and takes
the integer Department PK (that table has no UUID; unknown or
non-integer → `400` — deviation confirmed in M10-T06). Exports and
sensitive views (`financial`/`payments`/`invoices`/`refunds`) write
`report.export` / `report.view` audit events (filters + row count only,
no identifiers).

## 14. Audit access

There is **no public audit-write endpoint**. Audit events are written
server-side by the audit service. Read access:

| Method & path | Permission | Notes |
|---|---|---|
| `GET /api/audit-events/` | Admin; Auditor/Supervisor | `?actor=&action=&target_type=&date_from=&date_to=&page=`. Paginated. Metadata contains no sensitive content. |

The exact path/prefix for this group is provisional (`/api/audit-events/`
is adopted by this contract; it was not in the Master Plan's illustrative
list in §14.2).

## Open Questions

- **OQ-1 — API versioning.** Master Plan §14.1 says version "when
  compatibility needs justify it". This contract adopts unversioned `/api/`
  for the single browser client. Confirm whether `/api/v1/` should be
  adopted from the start to avoid a later breaking change.
- **OQ-2 — Duplicate-review confirmation flow. RESOLVED 2026-12-01
  (M3-T06 review):** the two-step flow is adopted — `409` with the
  candidate payload, then `POST .../duplicate-review/` with a decision +
  mandatory reason, then re-submit `POST /api/patients/` with
  `duplicate_review_ids` (the resolved review ids). The single-call
  alternative is rejected: the review decision and the registration are
  separate auditable acts, and the re-submit keeps the 409 payload as the
  single source of the candidates. See §7.1/§7.5 as amended.
- **OQ-3 — `sex` vs `gender` field name. RESOLVED 2026-12-01 (M3-T06
  review):** the API field is `sex` (Male / Female / Other), matching the
  Spec 001 data-model; the UI labels it "Gender". No `gender` field exists
  on the API.
- **OQ-4 — Admin password reset behaviour.** Whether `POST
  /api/users/{id}/reset-password/` sets an admin-chosen password or
  generates one (and how it reaches the user) is not decided, and depends
  on whether email is configured.
- **OQ-5 — Billing approvals.** Who may void an invoice (Billing alone, or
  Admin approval required?) and whether partial refunds exist are not
  decided; the billing spec must define them.
- **OQ-6 — Report exports. RESOLVED 2026-12-25 (M10-T01, Spec 009
  DR-04/DR-05/DR-06):** CSV only, download-only and never stored,
  role-checked and audit-logged; identifiers name + MRN only, never
  CNIC/B-Form, phone, or date of birth. See §13 as amended.
- **OQ-7 — Walk-in encounters without an appointment. RESOLVED 2026-12-03
  (M5-T01, Spec 005 E-09):** walk-in recording by the Receptionist IS the
  approval in v1; the Doctor accepts by starting the encounter
  (`walk_in: true`, no appointment). See §9 as amended.
- **OQ-8 — Doctor's patient-search scope.** Spec 001 grants Doctors
  read-only patient search. Whether a Doctor may search *all* patients or
  only patients in their authorised care relationships is not decided;
  the encounters/appointments specs must define the object-level rule.
