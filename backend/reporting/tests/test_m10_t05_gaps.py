"""Reporting backend gap tests (Spec 009, M10-T05).

Gap analysis verdicts against tasks.md T05 (backend scope):
- US1/US2/FR-004/SC-002 reconciliation: T03 covered single filters;
  combined status+department+custom and method+route+custom were
  unprobed -> covered here against direct ORM counts/sums.
- FR-008/DR-03 scope: T03 covered own-scope basics; another doctor's
  data in *every* module, Nurse department changed between requests,
  and must-change-password refusal were unprobed -> covered here.
- DR-08 periods: T03 covered appointments/registrations/payments
  boundaries; encounters/lab/prescriptions/invoices/refunds bases and
  the exact 366-day cap edge were unprobed -> covered here.
- DR-04/DR-05 export: T03 covered over-cap and ``=``/``@`` guards;
  exactly-at-cap, ``+``/``-``/tab/CR/leading-space formula variants
  and comma/quote/newline name escaping were unprobed -> covered here.
- FR-009 audit: metadata leak probe under combined filters added.
- Dashboard definitions: duplicate-review transitions, check-ins
  edges, failed-online ``updated_at`` proxy movement, and
  prescriptions issued (created-before/finalised-in period vs the
  dashboard figure) added.

Run: backend/.venv/bin/python -m pytest reporting/tests/
"""

import csv
import io
from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.db.models import Sum

from appointments.models import Appointment
from audit.models import AuditEvent
from billing.models import Payment
from encounters.models import Encounter
from patients.models import DuplicateCandidate
from payments.models import OnlinePayment

from .test_m10_t03_reporting import (
    client_for,
    get,
    make_appointment,
    make_department,
    make_encounter,
    make_invoice,
    make_lab,
    make_online,
    make_patient,
    make_payment,
    make_prescription,
    make_profile,
    make_refund,
    make_visit_type,
    pkt_dt,
    today,
)


@pytest.fixture(autouse=True)
def _seed_role_groups():
    # Same autouse seed as T03; importing that module's fixture does
    # not register it for this module, so declare it here too.
    call_command("seed_roles")


def custom(day_from, day_to=None):
    day_to = day_to or day_from
    return (
        f"range=custom&date_from={day_from.isoformat()}"
        f"&date_to={day_to.isoformat()}"
    )


def csv_rows(content):
    """Parse export bytes, skipping the two ``#`` preamble lines."""
    text = content.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text, newline="")))
    assert rows[0][0].startswith("# MediCore report:")
    assert rows[1][0].startswith("# Generated:")
    return rows[2], rows[3:]


# --- Combined-filter reconciliation ------------------------------------------

@pytest.mark.django_db
def test_combined_status_department_custom_appointments_reconcile():
    dept_a, dept_b = make_department("AAA"), make_department("BBB")
    visit = make_visit_type()
    provider = make_profile(department=dept_a)
    patient = make_patient()
    day = today() - timedelta(days=5)
    make_appointment(patient, provider, dept_a, visit, status="Arrived",
                     start=pkt_dt(day, 9))
    make_appointment(patient, provider, dept_a, visit, status="Arrived",
                     start=pkt_dt(day + timedelta(days=1), 9))
    make_appointment(patient, provider, dept_a, visit, status="Arrived",
                     start=pkt_dt(day + timedelta(days=3), 9))  # out of range
    make_appointment(patient, provider, dept_a, visit, status="Scheduled",
                     start=pkt_dt(day, 11))  # wrong status
    make_appointment(patient, provider, dept_b, visit, status="Arrived",
                     start=pkt_dt(day, 12))  # wrong department
    admin = client_for("admin")
    resp = get(
        admin,
        f"/api/reports/appointments/?{custom(day, day + timedelta(days=1))}"
        f"&status=Arrived&department={dept_a.pk}",
    ).json()
    orm = Appointment.objects.filter(
        status="Arrived", department=dept_a,
        scheduled_start__gte=pkt_dt(day, 0),
        scheduled_start__lt=pkt_dt(day + timedelta(days=2), 0),
    ).count()
    assert resp["totals"]["count"] == resp["count"] == orm == 2
    assert len(resp["results"]) == 2
    assert {r["department_name"] for r in resp["results"]} == {dept_a.name}
    by_status = {r["status"]: r["count"] for r in resp["totals"]["by_status"]}
    assert by_status["Arrived"] == 2
    assert sum(by_status.values()) == 2
    assert resp["totals"]["by_department"] == [
        {"department": dept_a.pk, "department_name": dept_a.name, "count": 2}
    ]


@pytest.mark.django_db
def test_combined_method_route_custom_payments_reconcile():
    patient = make_patient()
    invoice = make_invoice(patient, total="9000.00", balance="0.00",
                           status="Paid")
    day = today() - timedelta(days=4)
    gateway = make_payment(invoice, "2000.00", method="Easypaisa",
                           pay_date=day)
    make_online(invoice, payment=gateway, gateway="Easypaisa",
                amount="2000.00")
    make_payment(invoice, "1000.00", method="Easypaisa", pay_date=day)  # counter
    late = make_payment(invoice, "4000.00", method="Easypaisa",
                        pay_date=day + timedelta(days=2))  # out of range
    make_online(invoice, payment=late, gateway="Easypaisa", amount="4000.00")
    other = make_payment(invoice, "500.00", method="Cash", pay_date=day)
    make_online(invoice, payment=other, gateway="Easypaisa", amount="500.00")

    billing = client_for("billing")
    resp = get(
        billing,
        f"/api/reports/payments/?{custom(day)}&method=Easypaisa&route=online",
    ).json()
    assert resp["totals"]["count"] == resp["count"] == 1
    assert resp["totals"]["total"] == "2000.00"
    assert resp["results"][0]["route"] == "online"
    routes = {r["route"]: r["total"] for r in resp["totals"]["by_route"]}
    assert routes == {"cash": "0.00", "online": "2000.00"}
    # Financial summary over the same custom day reconciles with ORM.
    fin = get(billing, f"/api/reports/financial/?{custom(day)}").json()
    orm_total = Payment.objects.filter(date=day).aggregate(
        total=Sum("amount"))["total"]
    assert fin["collections_total"] == str(
        orm_total.quantize(Decimal("0.01"))) == "3500.00"
    assert fin["collections_cash"] == "1000.00"
    assert fin["collections_online"] == "2500.00"


@pytest.mark.django_db
def test_combined_status_department_custom_encounters_walkin_excluded():
    dept_a, dept_b = make_department("AAA"), make_department("BBB")
    visit = make_visit_type()
    doc = client_for("doctor")
    provider = make_profile(department=dept_a, user=doc.user)
    patient = make_patient()
    day = today() - timedelta(days=3)
    # Encounter.appointment is one-to-one: one appointment per encounter.
    def appt(dept, hour):
        return make_appointment(patient, provider, dept, visit,
                                start=pkt_dt(day, hour))

    make_encounter(patient, doc.user, when=pkt_dt(day, 10),
                   status="Finalized", appointment=appt(dept_a, 9))  # match
    make_encounter(patient, doc.user, when=pkt_dt(day, 11),
                   status="Draft", appointment=appt(dept_a, 10))  # wrong status
    make_encounter(patient, doc.user, when=pkt_dt(day, 12),
                   status="Finalized", appointment=appt(dept_b, 11))  # wrong dept
    make_encounter(patient, doc.user, when=pkt_dt(day, 13),
                   status="Finalized", appointment=None)  # walk-in
    make_encounter(patient, doc.user, when=pkt_dt(day + timedelta(days=1), 10),
                   status="Finalized", appointment=appt(dept_a, 12))  # out of range
    admin = client_for("admin")
    resp = get(
        admin,
        f"/api/reports/encounters/?{custom(day)}"
        f"&status=Finalized&department={dept_a.pk}",
    ).json()
    orm = Encounter.objects.filter(
        status="Finalized", appointment__department=dept_a,
        encounter_datetime__gte=pkt_dt(day, 0),
        encounter_datetime__lt=pkt_dt(day + timedelta(days=1), 0),
    ).count()
    assert resp["totals"]["count"] == orm == 1
    assert resp["aggregate_only"] is True and resp["results"] == []
    # Without the department filter the walk-in is included.
    unfiltered = get(
        admin, f"/api/reports/encounters/?{custom(day)}&status=Finalized"
    ).json()
    assert unfiltered["totals"]["count"] == 3


# --- Boundary instants on the remaining date bases ---------------------------
# Each: 00:00:00 PKT and 23:59:59 PKT on the day are in; 23:59:59 the
# day before and 00:00:00 the day after are out (custom single day).

@pytest.mark.django_db
def test_boundary_registrations_created_at():
    day = today() - timedelta(days=6)
    make_patient(created_at=pkt_dt(day, 0, 0, 0))
    make_patient(created_at=pkt_dt(day, 23, 59, 59))
    make_patient(created_at=pkt_dt(day - timedelta(days=1), 23, 59, 59))
    make_patient(created_at=pkt_dt(day + timedelta(days=1), 0, 0, 0))
    resp = get(client_for("admin"),
               f"/api/reports/registrations/?{custom(day)}").json()
    assert resp["totals"]["count"] == resp["count"] == 2


@pytest.mark.django_db
def test_boundary_encounters_encounter_datetime():
    doc = client_for("doctor")
    patient = make_patient()
    day = today() - timedelta(days=6)
    for when in (pkt_dt(day, 0, 0, 0), pkt_dt(day, 23, 59, 59),
                 pkt_dt(day - timedelta(days=1), 23, 59, 59),
                 pkt_dt(day + timedelta(days=1), 0, 0, 0)):
        make_encounter(patient, doc.user, when=when, status="Finalized")
    resp = get(doc, f"/api/reports/encounters/?{custom(day)}").json()
    assert resp["totals"]["count"] == resp["count"] == 2


@pytest.mark.django_db
def test_boundary_lab_created_at():
    doc = client_for("doctor")
    patient = make_patient()
    enc = make_encounter(patient, doc.user, status="Finalized")
    day = today() - timedelta(days=6)
    for when in (pkt_dt(day, 0, 0, 0), pkt_dt(day, 23, 59, 59),
                 pkt_dt(day - timedelta(days=1), 23, 59, 59),
                 pkt_dt(day + timedelta(days=1), 0, 0, 0)):
        make_lab(patient, enc, doc.user, created_at=when)
    resp = get(doc, f"/api/reports/lab/?{custom(day)}").json()
    assert resp["totals"]["count"] == resp["count"] == 2


@pytest.mark.django_db
def test_boundary_prescriptions_created_at():
    doc = client_for("doctor")
    patient = make_patient()
    enc = make_encounter(patient, doc.user, status="Finalized")
    day = today() - timedelta(days=6)
    for when in (pkt_dt(day, 0, 0, 0), pkt_dt(day, 23, 59, 59),
                 pkt_dt(day - timedelta(days=1), 23, 59, 59),
                 pkt_dt(day + timedelta(days=1), 0, 0, 0)):
        make_prescription(patient, enc, doc.user, created_at=when)
    resp = get(doc, f"/api/reports/prescriptions/?{custom(day)}").json()
    assert resp["totals"]["count"] == resp["count"] == 2


@pytest.mark.django_db
def test_boundary_invoices_created_at():
    patient = make_patient()
    day = today() - timedelta(days=6)
    for when in (pkt_dt(day, 0, 0, 0), pkt_dt(day, 23, 59, 59),
                 pkt_dt(day - timedelta(days=1), 23, 59, 59),
                 pkt_dt(day + timedelta(days=1), 0, 0, 0)):
        make_invoice(patient, created_at=when)
    resp = get(client_for("billing"),
               f"/api/reports/invoices/?{custom(day)}").json()
    assert resp["totals"]["count"] == resp["count"] == 2


@pytest.mark.django_db
def test_boundary_refunds_date_field():
    patient = make_patient()
    day = today() - timedelta(days=6)
    # Refund.invoice is one-to-one: one invoice per refund.
    for amount, refund_date in (
        ("100.00", day),
        ("200.00", day - timedelta(days=1)),
        ("400.00", day + timedelta(days=1)),
    ):
        invoice = make_invoice(patient, total="9000.00", balance="0.00",
                               status="Refunded")
        make_refund(invoice, amount, refund_date=refund_date)
    resp = get(client_for("billing"),
               f"/api/reports/refunds/?{custom(day)}").json()
    assert resp["totals"]["count"] == resp["count"] == 1
    assert resp["totals"]["total"] == "100.00"


# --- 366-day cap edge + export exactly at cap --------------------------------

@pytest.mark.django_db
@pytest.mark.parametrize(
    "date_from,date_to,expected",
    [
        ("2024-01-01", "2024-12-31", 200),  # leap year: exactly 366 days
        ("2024-01-01", "2025-01-01", 400),  # 367 days
        ("2023-01-01", "2023-12-31", 200),  # 365 days
        ("2023-01-01", "2024-01-01", 200),  # 366 inclusive, non-leap span
    ],
)
def test_custom_range_366_day_cap_edge(date_from, date_to, expected):
    admin = client_for("admin")
    resp = get(
        admin,
        f"/api/reports/registrations/?range=custom"
        f"&date_from={date_from}&date_to={date_to}",
    )
    assert resp.status_code == expected
    if expected == 400:
        assert "date_to" in resp.json()
    else:
        assert resp.json()["period"]["date_from"] == date_from
        assert resp.json()["period"]["date_to"] == date_to


@pytest.mark.django_db
def test_export_exactly_at_cap_succeeds(monkeypatch):
    from reporting import services

    monkeypatch.setattr(services, "EXPORT_CAP", 3)
    for _ in range(3):
        make_patient()
    admin = client_for("admin")
    resp = get(admin, "/api/reports/registrations/export/?range=today")
    assert resp.status_code == 200
    _header, rows = csv_rows(resp.content)
    assert len(rows) == 3
    event = AuditEvent.objects.get(action="report.export", outcome="success")
    assert event.metadata["row_count"] == 3


# --- Formula-injection variants + CSV escaping --------------------------------

@pytest.mark.django_db
@pytest.mark.parametrize(
    "name",
    [
        "=2+5+cmd", "+2+5+cmd", "-2+5+cmd", "@SUM(A1:A9)",
        "\t=2+5+cmd", "\r=2+5+cmd", "\tcmd", "\rcmd",
        "  =2+5+cmd", " +2+5+cmd", " -2+5+cmd", "  @SUM(A1:A9)",
        " \t=2+5+cmd",
    ],
)
def test_csv_formula_injection_variants(name):
    make_patient(name=name)
    admin = client_for("admin")
    resp = get(admin, "/api/reports/registrations/export/?range=today")
    assert resp.status_code == 200
    header, rows = csv_rows(resp.content)
    cell = rows[0][header.index("patient_name")]
    assert cell == "'" + name


@pytest.mark.django_db
@pytest.mark.parametrize(
    "name",
    [
        "Khan, Ayesha",
        'Khan "Ayesha" Bibi',
        "Khan\nAyesha",
        'Khan, "Ayesha"\nBibi',
    ],
)
def test_csv_name_comma_quote_newline_escaping(name):
    make_patient(name=name)
    admin = client_for("admin")
    resp = get(admin, "/api/reports/registrations/export/?range=today")
    header, rows = csv_rows(resp.content)
    assert len(rows) == 1
    assert rows[0][header.index("patient_name")] == name


# --- Dashboard definition edges ------------------------------------------------

@pytest.mark.django_db
def test_duplicate_pending_count_transitions():
    patient = make_patient()
    candidates = [
        DuplicateCandidate.objects.create(
            candidate_patient=patient, new_registration_data={},
            matched_on="phone", is_blocking=False, decision="pending",
        )
        for _ in range(2)
    ]
    receptionist = client_for("receptionist")

    def pending():
        dash = get(receptionist, "/api/reports/dashboard/").json()
        return dash["sections"]["duplicate_reviews_pending_now"]["count"]

    assert pending() == 2
    DuplicateCandidate.objects.filter(pk=candidates[0].pk).update(
        decision="different_person")
    assert pending() == 1
    DuplicateCandidate.objects.filter(pk=candidates[1].pk).update(
        decision="same_person")
    assert pending() == 0
    DuplicateCandidate.objects.create(
        candidate_patient=patient, new_registration_data={},
        matched_on="name_dob", is_blocking=True, decision="pending",
    )
    assert pending() == 1


@pytest.mark.django_db
def test_check_ins_today_definition_edges():
    dept = make_department("OPD")
    visit = make_visit_type()
    provider = make_profile(department=dept)
    patient = make_patient()
    yesterday, tomorrow = today() - timedelta(days=1), today() + timedelta(days=1)
    # Arrived yesterday, completed (status) by today: not a check-in today.
    make_appointment(patient, provider, dept, visit, status="Completed",
                     start=pkt_dt(yesterday, 9),
                     arrived_at=pkt_dt(yesterday, 9, 5))
    # Scheduled yesterday, arrived today: a check-in today.
    make_appointment(patient, provider, dept, visit, status="Arrived",
                     start=pkt_dt(yesterday, 10),
                     arrived_at=pkt_dt(today(), 0, 0, 0))
    # Scheduled and arrived today, last instant of the day.
    make_appointment(patient, provider, dept, visit, status="Arrived",
                     start=pkt_dt(today(), 11),
                     arrived_at=pkt_dt(today(), 23, 59, 59))
    # Arrived just before today / just after today / never arrived.
    make_appointment(patient, provider, dept, visit, status="Arrived",
                     start=pkt_dt(today(), 12),
                     arrived_at=pkt_dt(yesterday, 23, 59, 59))
    make_appointment(patient, provider, dept, visit, status="Arrived",
                     start=pkt_dt(today(), 13),
                     arrived_at=pkt_dt(tomorrow, 0, 0, 0))
    make_appointment(patient, provider, dept, visit, status="Scheduled",
                     start=pkt_dt(today(), 14), arrived_at=None)
    dash = get(client_for("receptionist"),
               "/api/reports/dashboard/").json()
    assert dash["sections"]["check_ins_today"]["count"] == 2
    # Scheduled-basis figure is a different definition: 4 scheduled today.
    assert dash["sections"]["appointments_today_by_status"]["count"] == 4


# --- Scope: other doctor everywhere, nurse department change ------------------

def _other_doctor_setup():
    dept = make_department("OPD")
    visit = make_visit_type()
    doc_a, doc_b = client_for("doctor"), client_for("doctor")
    make_profile(department=dept, user=doc_a.user, name="Dr A")
    profile_b = make_profile(department=dept, user=doc_b.user, name="Dr B")
    patient = make_patient(name="Other Doctor Patient")
    make_appointment(patient, profile_b, dept, visit)
    enc_b = make_encounter(patient, doc_b.user, status="Draft")
    make_lab(patient, enc_b, doc_b.user, status="Requested")
    make_prescription(patient, enc_b, doc_b.user, status="Finalized",
                      finalised_at=pkt_dt(today(), 12),
                      medication="OTHERDOCTORMED")
    return doc_a, doc_b, patient


@pytest.mark.django_db
@pytest.mark.parametrize(
    "slug", ["appointments", "encounters", "lab", "prescriptions"])
def test_doctor_sees_none_of_other_doctors_data(slug):
    doc_a, _doc_b, patient = _other_doctor_setup()
    resp = get(doc_a, f"/api/reports/{slug}/?range=today")
    assert resp.status_code == 200
    body = resp.json()
    assert body["totals"]["count"] == 0
    assert body["count"] == 0 and body["results"] == []
    assert patient.full_name not in resp.content.decode()
    if slug == "prescriptions":
        assert body["totals"]["issued_in_period"] == 0
    export = get(doc_a, f"/api/reports/{slug}/export/?range=today")
    assert export.status_code == 200
    text = export.content.decode("utf-8-sig")
    assert patient.full_name not in text
    assert patient.mrn not in text
    assert "OTHERDOCTORMED" not in text


@pytest.mark.django_db
def test_doctor_dashboard_none_of_other_doctors_data():
    doc_a, _doc_b, _patient = _other_doctor_setup()
    dash = get(doc_a, "/api/reports/dashboard/?range=today").json()
    sections = dash["sections"]
    assert sections["my_appointments_today_by_status"]["count"] == 0
    assert sections["my_encounters_in_period_by_status"]["count"] == 0
    assert sections["my_draft_encounters_now"]["count"] == 0
    assert sections["my_lab_pending_now"]["count"] == 0


@pytest.mark.django_db
def test_nurse_department_changed_between_requests():
    dept_a, dept_b = make_department("AAA"), make_department("BBB")
    visit = make_visit_type()
    nurse = client_for("nurse")
    profile = make_profile(role="nurse", department=dept_a, user=nurse.user)
    provider = make_profile(department=dept_a)
    patient = make_patient()
    make_appointment(patient, provider, dept_a, visit, status="Arrived")
    make_appointment(patient, provider, dept_b, visit, status="Scheduled",
                     start=pkt_dt(today(), 11))
    make_appointment(patient, provider, dept_b, visit, status="Scheduled",
                     start=pkt_dt(today(), 12))

    first = get(nurse, "/api/reports/appointments/?range=today").json()
    assert first["totals"]["count"] == 1
    assert first["results"][0]["department_name"] == dept_a.name

    profile.department = dept_b
    profile.save(update_fields=["department"])

    second = get(nurse, "/api/reports/appointments/?range=today").json()
    assert second["totals"]["count"] == 2
    assert {r["department_name"] for r in second["results"]} == {dept_b.name}
    dash = get(nurse, "/api/reports/dashboard/").json()
    assert dash["sections"]["appointments_today_by_status"]["count"] == 2


# --- Failed-online updated_at proxy --------------------------------------------

@pytest.mark.django_db
def test_failed_online_updated_at_proxy_moves_with_callbacks():
    patient = make_patient()
    invoice = make_invoice(patient)
    yesterday = today() - timedelta(days=1)
    tomorrow = today() + timedelta(days=1)
    online = make_online(invoice, status="Initiated",
                         updated_at=pkt_dt(yesterday, 12))
    billing = client_for("billing")

    def failed(query):
        return get(billing, f"/api/reports/financial/?{query}").json()[
            "online_failed_in_period"]

    assert failed("range=today") == 0
    # Final failure callback today: updated_at moves into the period.
    OnlinePayment.objects.filter(pk=online.pk).update(
        status="Failed", updated_at=pkt_dt(today(), 12))
    assert failed("range=today") == 1
    assert failed(custom(yesterday)) == 0
    # A later dispute/reconciliation touch moves the proxy out of
    # today into tomorrow — documented proxy limitation, not a
    # failure-date figure (plan.md judgement call for T06).
    OnlinePayment.objects.filter(pk=online.pk).update(
        updated_at=pkt_dt(tomorrow, 0, 0, 0))
    assert failed("range=today") == 0
    assert failed(custom(tomorrow)) == 1
    # Boundary instants of the proxy basis.
    OnlinePayment.objects.filter(pk=online.pk).update(
        updated_at=pkt_dt(today(), 23, 59, 59))
    assert failed("range=today") == 1
    OnlinePayment.objects.filter(pk=online.pk).update(
        updated_at=pkt_dt(today(), 0, 0, 0))
    assert failed("range=today") == 1


# --- Audit metadata leak probe + must-change-password ---------------------------

@pytest.mark.django_db
def test_audit_metadata_no_identifiers_under_filter_combinations():
    dept = make_department("OPD")
    visit = make_visit_type()
    provider = make_profile(department=dept)
    patient = make_patient(name="Zzsecretname Patient")
    make_appointment(patient, provider, dept, visit, status="Arrived")
    invoice = make_invoice(patient, status="Paid", balance="0.00")
    payment = make_payment(invoice, "1000.00", method="Easypaisa")
    make_online(invoice, payment=payment, gateway="Easypaisa",
                amount="1000.00")
    make_refund(invoice, "100.00", method="Cash")

    admin, billing = client_for("admin"), client_for("billing")
    day = custom(today())
    assert get(admin, f"/api/reports/appointments/export/?{day}"
                      f"&status=Arrived&department={dept.pk}").status_code == 200
    assert get(billing, f"/api/reports/payments/export/?{day}"
                        "&method=Easypaisa&route=online").status_code == 200
    assert get(billing, f"/api/reports/invoices/?{day}&status=Paid").status_code == 200
    assert get(billing, f"/api/reports/refunds/export/?{day}&method=Cash").status_code == 200
    assert get(billing, f"/api/reports/financial/?{day}").status_code == 200

    events = list(AuditEvent.objects.filter(action__startswith="report."))
    assert len(events) == 5
    allowed_keys = {"range", "date_from", "date_to", "status", "department",
                    "method", "route", "format", "row_count"}
    for event in events:
        assert set(event.metadata) <= allowed_keys, event.metadata
        blob = str(event.metadata)
        assert "Zzsecretname" not in blob
        assert patient.mrn not in blob
        assert patient.phone not in blob
        assert "national_id" not in blob


@pytest.mark.django_db
def test_must_change_password_user_refused_everywhere():
    admin = client_for("admin")
    type(admin.user).objects.filter(pk=admin.user.pk).update(
        must_change_password=True)
    for path in ("/api/reports/dashboard/", "/api/reports/",
                 "/api/reports/appointments/", "/api/reports/financial/",
                 "/api/reports/registrations/export/"):
        resp = get(admin, path)
        assert resp.status_code == 403, path
        assert resp.json()["code"] == "password_change_required", path
    # Clearing the flag (password changed) restores access.
    type(admin.user).objects.filter(pk=admin.user.pk).update(
        must_change_password=False)
    assert get(admin, "/api/reports/dashboard/").status_code == 200


# --- Prescriptions issued: created-before / finalised-in period -----------------

@pytest.mark.django_db
def test_prescriptions_issued_created_before_finalised_in_period():
    doc = client_for("doctor")
    patient = make_patient()
    enc = make_encounter(patient, doc.user, status="Finalized")
    five_days_ago = pkt_dt(today() - timedelta(days=5), 10)
    yesterday = today() - timedelta(days=1)
    # Created before the period, finalised in it: issued, not in count.
    make_prescription(patient, enc, doc.user, status="Finalized",
                      created_at=five_days_ago,
                      finalised_at=pkt_dt(today(), 12))
    # Created and finalised in the period: both figures.
    make_prescription(patient, enc, doc.user, status="Finalized",
                      finalised_at=pkt_dt(today(), 13))
    # Created in the period, still Draft: count only.
    make_prescription(patient, enc, doc.user, status="Draft")
    # Created before, finalised yesterday: issued yesterday only.
    make_prescription(patient, enc, doc.user, status="Finalized",
                      created_at=five_days_ago,
                      finalised_at=pkt_dt(yesterday, 12))

    resp = get(doc, "/api/reports/prescriptions/?range=today").json()
    assert resp["totals"]["count"] == 2  # created_at basis
    assert resp["totals"]["issued_in_period"] == 2  # finalised_at basis

    # Status filter does not shrink the separate issued figure.
    filtered = get(
        doc, "/api/reports/prescriptions/?range=today&status=Finalized"
    ).json()
    assert filtered["totals"]["count"] == 1
    assert filtered["totals"]["issued_in_period"] == 2

    # Yesterday: nothing created, one issued.
    resp_y = get(doc, f"/api/reports/prescriptions/?{custom(yesterday)}").json()
    assert resp_y["totals"]["count"] == 0
    assert resp_y["totals"]["issued_in_period"] == 1

    # Admin report + dashboard agree with the doctor figure.
    admin = client_for("admin")
    admin_resp = get(admin, "/api/reports/prescriptions/?range=today").json()
    assert admin_resp["totals"]["issued_in_period"] == 2
    dash = get(admin, "/api/reports/dashboard/?range=today").json()
    assert (
        dash["sections"]["prescriptions_issued_in_period"]["count"]
        == resp["totals"]["issued_in_period"] == 2
    )
