"""Reporting query services (Spec 009, M10-T03).

One registry-driven queryset builder feeds rows, totals and CSV
export, so every figure reconciles with the records it summarises
(FR-004) and scope can never be applied to rows but not totals.

Money bucketing is pinned (plan.md): online = a ``billing.Payment``
linked from an ``OnlinePayment`` row (``Exists``); cash/counter =
every other payment. Never bucket by ``method`` (counter and gateway
Easypaisa are identical by method) and never by ``recorded_by IS
NULL`` (SET_NULL would re-bucket a deleted recorder's manual
payments as online).
"""

import csv
import io
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.db.models import Count, Exists, OuterRef, Sum
from django.utils import timezone

from accounts.models import Role
from accounts.permissions import user_has_role
from appointments.models import Appointment
from billing.models import Invoice, Payment, PaymentMethod, Refund
from encounters.models import Encounter
from laboratory.models import LabRequest
from organization.models import Department
from patients.models import DuplicateCandidate, Patient
from payments.models import OnlinePayment
from prescriptions.models import Prescription

from .registry import REPORTS
from .serializers import row_for

PKT = ZoneInfo("Asia/Karachi")
EXPORT_CAP = 10_000
ZERO = Decimal("0.00")


class ReportValidationError(Exception):
    """Field-level 400 errors, e.g. {"status": ["..."]}."""

    def __init__(self, errors):
        self.errors = errors
        super().__init__(str(errors))


@dataclass(frozen=True)
class Period:
    range: str
    date_from: date
    date_to: date

    def as_dict(self):
        return {
            "range": self.range,
            "date_from": self.date_from.isoformat(),
            "date_to": self.date_to.isoformat(),
            "timezone": "Asia/Karachi",
        }

    def dt_bounds(self):
        """[from 00:00 PKT, to+1 00:00 PKT) as aware datetimes."""
        start = datetime.combine(self.date_from, time.min, tzinfo=PKT)
        end = datetime.combine(self.date_to + timedelta(days=1), time.min, tzinfo=PKT)
        return start, end


def _parse_date(params, name, errors):
    raw = params.get(name)
    if not raw:
        errors[name] = ["This field is required for a custom range."]
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        errors[name] = ["Enter a valid date (YYYY-MM-DD)."]
        return None


def resolve_period(params, default_range="30d"):
    """Resolve range=today|7d|30d|custom to whole Asia/Karachi days."""
    range_name = params.get("range") or default_range
    if range_name not in ("today", "7d", "30d", "custom"):
        raise ReportValidationError(
            {"range": ["Choose one of: today, 7d, 30d, custom."]}
        )
    today = timezone.localdate()
    if range_name == "custom":
        errors = {}
        date_from = _parse_date(params, "date_from", errors)
        date_to = _parse_date(params, "date_to", errors)
        if errors:
            raise ReportValidationError(errors)
        if date_from > date_to:
            raise ReportValidationError(
                {"date_to": ["date_to must be on or after date_from."]}
            )
        if (date_to - date_from).days + 1 > 366:
            raise ReportValidationError(
                {"date_to": ["Custom range must not exceed 366 days."]}
            )
        return Period(range_name, date_from, date_to)
    days = {"today": 1, "7d": 7, "30d": 30}[range_name]
    return Period(range_name, today - timedelta(days=days - 1), today)


def validate_filters(definition, user, params):
    """Exact-enum filter validation (FR-010). Never silently ignore."""
    errors = {}
    filters = {"status": None, "department": None, "method": None, "route": None}

    status = params.get("status")
    if status:
        if status not in definition.status_enum:
            errors["status"] = ["Invalid status for this report."]
        else:
            filters["status"] = status

    method = params.get("method")
    if method:
        if method not in definition.method_enum:
            errors["method"] = ["Invalid method for this report."]
        else:
            filters["method"] = method

    route = params.get("route")
    if route:
        if route not in definition.route_enum:
            errors["route"] = ["Invalid route for this report."]
        else:
            filters["route"] = route

    department = params.get("department")
    if department:
        if not definition.department_filter or not user_has_role(user, Role.ADMIN):
            errors["department"] = [
                "Department filter is available to Admin on this report only."
            ]
        else:
            # Department PKs are integers (organization reference data);
            # plan.md said UUID — deviation recorded for T06.
            try:
                dept_id = int(department)
            except (TypeError, ValueError):
                errors["department"] = ["Unknown department."]
            else:
                if not Department.objects.filter(pk=dept_id).exists():
                    errors["department"] = ["Unknown department."]
                else:
                    filters["department"] = dept_id

    if errors:
        raise ReportValidationError(errors)
    return filters


def _staff_profile(user):
    return getattr(user, "staff_profile", None)


def scoped_queryset(slug, user):
    """Base queryset with the caller's scope applied inside it."""
    if slug == "appointments":
        qs = Appointment.objects.select_related(
            "patient", "provider", "department", "visit_type"
        )
        if user_has_role(user, Role.DOCTOR):
            profile = _staff_profile(user)
            if profile is None:
                return qs.none()
            return qs.filter(provider=profile)
        if user_has_role(user, Role.NURSE):
            # Existing Spec 004 access: linked profile's department.
            profile = _staff_profile(user)
            if profile is None or profile.department_id is None:
                return qs.none()
            return qs.filter(department_id=profile.department_id)
        return qs
    if slug == "registrations":
        return Patient.objects.all()
    if slug == "encounters":
        qs = Encounter.objects.select_related("patient", "appointment")
        if user_has_role(user, Role.DOCTOR) and not user_has_role(user, Role.ADMIN):
            return qs.filter(clinician=user)
        return qs
    if slug == "lab":
        qs = LabRequest.objects.select_related("patient")
        if user_has_role(user, Role.DOCTOR) and not user_has_role(
            user, Role.ADMIN, Role.LAB_TECHNICIAN
        ):
            return qs.filter(requester=user)
        return qs
    if slug == "prescriptions":
        qs = Prescription.objects.select_related("patient")
        if user_has_role(user, Role.DOCTOR) and not user_has_role(user, Role.ADMIN):
            return qs.filter(prescriber=user)
        return qs
    if slug == "invoices":
        return Invoice.objects.select_related("patient")
    if slug == "payments":
        return annotate_route(Payment.objects.select_related("invoice__patient"))
    if slug == "refunds":
        return Refund.objects.select_related("invoice__patient")
    raise ValueError(f"No queryset for report {slug!r}")


def annotate_route(qs):
    return qs.annotate(
        is_online=Exists(OnlinePayment.objects.filter(payment=OuterRef("pk")))
    )


# Date basis per report: (field, is_datefield)
_DATE_BASIS = {
    "appointments": ("scheduled_start", False),
    "registrations": ("created_at", False),
    "encounters": ("encounter_datetime", False),
    "lab": ("created_at", False),
    "prescriptions": ("created_at", False),
    "invoices": ("created_at", False),
    "payments": ("date", True),
    "refunds": ("date", True),
}

_ORDERING = {
    "appointments": ("-scheduled_start", "-id"),
    "registrations": ("-created_at", "-id"),
    "encounters": ("-encounter_datetime", "-id"),
    "lab": ("-created_at", "-id"),
    "prescriptions": ("-created_at", "-id"),
    "invoices": ("-created_at", "-id"),
    "payments": ("-date", "-id"),
    "refunds": ("-date", "-id"),
}


def apply_period(qs, slug, period):
    field, is_date = _DATE_BASIS[slug]
    if is_date:
        return qs.filter(**{f"{field}__range": (period.date_from, period.date_to)})
    start, end = period.dt_bounds()
    return qs.filter(**{f"{field}__gte": start, f"{field}__lt": end})


def build_queryset(definition, user, period, filters):
    """The single filtered queryset behind rows, totals and export."""
    qs = scoped_queryset(definition.slug, user)
    qs = apply_period(qs, definition.slug, period)
    if filters.get("status"):
        qs = qs.filter(status=filters["status"])
    if filters.get("method"):
        qs = qs.filter(method=filters["method"])
    if filters.get("route"):
        qs = qs.filter(is_online=(filters["route"] == "online"))
    if filters.get("department"):
        if definition.slug == "encounters":
            # Walk-ins have no appointment/department and are excluded
            # when the filter is set (documented in plan.md).
            qs = qs.filter(appointment__department_id=filters["department"])
        else:
            qs = qs.filter(department_id=filters["department"])
    return qs.order_by(*_ORDERING[definition.slug])


def _money(value):
    return str((value or ZERO).quantize(Decimal("0.01")))


def _by_status(qs, enum):
    counts = {
        row["status"]: row["n"]
        for row in qs.order_by().values("status").annotate(n=Count("id"))
    }
    return [{"status": s, "count": counts.get(s, 0)} for s in enum]


def _by_method(qs):
    rows = {
        row["method"]: row
        for row in qs.order_by().values("method").annotate(n=Count("id"), total=Sum("amount"))
    }
    return [
        {
            "method": method,
            "count": rows.get(method, {}).get("n", 0),
            "total": _money(rows.get(method, {}).get("total")),
        }
        for method, _label in PaymentMethod.choices
    ]


def totals_for(definition, user, qs, period):
    slug = definition.slug
    count = qs.count()
    if slug == "appointments":
        totals = {"count": count, "by_status": _by_status(qs, definition.status_enum)}
        if user_has_role(user, Role.ADMIN):
            dept_rows = (
                qs.order_by().values("department_id", "department__name")
                .annotate(n=Count("id"))
                .order_by("department__name")
            )
            totals["by_department"] = [
                {
                    "department": row["department_id"],
                    "department_name": row["department__name"],
                    "count": row["n"],
                }
                for row in dept_rows
            ]
        return totals
    if slug in ("registrations", "encounters", "lab"):
        return {"count": count, "by_status": _by_status(qs, definition.status_enum)}
    if slug == "prescriptions":
        start, end = period.dt_bounds()
        # Issued is a separate finalised_at-basis figure (plan.md):
        # derive it from the scoped queryset, not ``qs`` — ``qs`` is
        # already filtered on created_at (and any status filter), so
        # filtering it again would drop prescriptions created before
        # the period but finalised in it and disagree with the
        # dashboard's prescriptions_issued_in_period.
        issued = scoped_queryset(slug, user).filter(
            status=Prescription.Status.FINALIZED,
            finalised_at__gte=start,
            finalised_at__lt=end,
        ).count()
        return {
            "count": count,
            "by_status": _by_status(qs, definition.status_enum),
            "issued_in_period": issued,
        }
    if slug == "invoices":
        rows = {
            row["status"]: row
            for row in qs.order_by().values("status").annotate(
                n=Count("id"), total=Sum("total"), balance=Sum("balance")
            )
        }
        by_status = [
            {
                "status": status,
                "count": rows.get(status, {}).get("n", 0),
                "total": _money(rows.get(status, {}).get("total")),
                "balance": _money(rows.get(status, {}).get("balance")),
            }
            for status in definition.status_enum
        ]
        outstanding = qs.filter(
            status__in=(Invoice.Status.UNPAID, Invoice.Status.PARTIALLY_PAID)
        ).aggregate(total=Sum("balance"))["total"]
        return {
            "count": count,
            "by_status": by_status,
            "outstanding": _money(outstanding),
            "currency": "PKR",
        }
    if slug == "payments":
        agg = qs.aggregate(
            total=Sum("amount"),
            online=Sum("amount", filter=_online_q()),
            cash=Sum("amount", filter=_cash_q()),
        )
        return {
            "count": count,
            "total": _money(agg["total"]),
            "by_route": [
                {"route": "cash", "total": _money(agg["cash"])},
                {"route": "online", "total": _money(agg["online"])},
            ],
            "by_method": _by_method(qs),
            "currency": "PKR",
        }
    if slug == "refunds":
        total = qs.aggregate(total=Sum("amount"))["total"]
        return {
            "count": count,
            "total": _money(total),
            "by_method": _by_method(qs),
            "currency": "PKR",
        }
    raise ValueError(f"No totals for report {slug!r}")


def _online_q():
    from django.db.models import Q

    return Q(is_online=True)


def _cash_q():
    from django.db.models import Q

    return Q(is_online=False)


def invoices_by_status_now():
    rows = {
        row["status"]: row
        for row in Invoice.objects.values("status").annotate(
            n=Count("id"), total=Sum("total"), balance=Sum("balance")
        )
    }
    return [
        {
            "status": status,
            "count": rows.get(status, {}).get("n", 0),
            "total": _money(rows.get(status, {}).get("total")),
            "balance": _money(rows.get(status, {}).get("balance")),
        }
        for status, _label in Invoice.Status.choices
    ]


def financial_summary(period):
    """DR-02 block. Billing/Admin only — enforced by the view."""
    payments = annotate_route(
        Payment.objects.filter(date__range=(period.date_from, period.date_to))
    )
    agg = payments.aggregate(
        total=Sum("amount"),
        online=Sum("amount", filter=_online_q()),
        cash=Sum("amount", filter=_cash_q()),
    )
    refunds = Refund.objects.filter(date__range=(period.date_from, period.date_to))
    refund_agg = refunds.aggregate(total=Sum("amount"), n=Count("id"))
    start, end = period.dt_bounds()
    failed = OnlinePayment.objects.filter(
        status=OnlinePayment.Status.FAILED, updated_at__gte=start, updated_at__lt=end
    ).count()
    now = timezone.now()
    pending = OnlinePayment.objects.filter(
        status=OnlinePayment.Status.INITIATED, expires_at__gt=now
    ).count()
    outstanding = Invoice.objects.filter(
        status__in=(Invoice.Status.UNPAID, Invoice.Status.PARTIALLY_PAID)
    ).aggregate(total=Sum("balance"))["total"]
    return {
        "currency": "PKR",
        "period": period.as_dict(),
        "collections_cash": _money(agg["cash"]),
        "collections_online": _money(agg["online"]),
        "collections_total": _money(agg["total"]),
        "collections_by_method": _by_method(payments),
        "refunds_total": _money(refund_agg["total"]),
        "refunds_count": refund_agg["n"],
        "online_failed_in_period": failed,
        "online_pending_now": pending,
        "outstanding_now": _money(outstanding),
        "invoices_by_status_now": invoices_by_status_now(),
        "as_of": timezone.localtime(now).isoformat(),
    }


# --- Dashboard ---------------------------------------------------------------

_LAB_OPEN = (
    LabRequest.Status.REQUESTED,
    LabRequest.Status.COLLECTED,
    LabRequest.Status.RECEIVED,
    LabRequest.Status.IN_PROGRESS,
)


def _section(data, report=None, filters=None):
    section = dict(data)
    if report:
        section["report"] = report
    if filters:
        section["filters"] = filters
    return section


def _appointments_today(user):
    period = resolve_period({"range": "today"})
    qs = apply_period(scoped_queryset("appointments", user), "appointments", period)
    return _section(
        {
            "count": qs.count(),
            "by_status": _by_status(qs, REPORTS["appointments"].status_enum),
        },
        report="appointments",
        filters={"range": "today"},
    )


def dashboard_sections(user, period):
    """Only authorised sections are present — absent, never zero."""
    sections = {}
    start, end = period.dt_bounds()
    today_start, today_end = resolve_period({"range": "today"}).dt_bounds()

    if user_has_role(user, Role.ADMIN):
        sections["appointments_today_by_status"] = _appointments_today(user)
        registrations = apply_period(Patient.objects.all(), "registrations", period)
        sections["registrations_in_period"] = _section(
            {"count": registrations.count()}, report="registrations"
        )
        encounters = apply_period(Encounter.objects.all(), "encounters", period)
        sections["encounters_in_period_by_status"] = _section(
            {
                "count": encounters.count(),
                "by_status": _by_status(encounters, REPORTS["encounters"].status_enum),
            },
            report="encounters",
        )
        sections["lab_pending_now"] = _section(
            {"count": LabRequest.objects.filter(status__in=_LAB_OPEN).count()},
            report="lab",
        )
        sections["lab_completed_in_period"] = _section(
            {
                "count": LabRequest.objects.filter(
                    status=LabRequest.Status.COMPLETED,
                    updated_at__gte=start,
                    updated_at__lt=end,
                ).count()
            },
            report="lab",
        )
        sections["prescriptions_issued_in_period"] = _section(
            {
                "count": Prescription.objects.filter(
                    status=Prescription.Status.FINALIZED,
                    finalised_at__gte=start,
                    finalised_at__lt=end,
                ).count()
            },
            report="prescriptions",
        )
        sections["invoices_by_status_now"] = _section(
            {"by_status": invoices_by_status_now()}, report="invoices"
        )
        sections["financial"] = financial_summary(period)
        return sections

    if user_has_role(user, Role.RECEPTIONIST):
        sections["appointments_today_by_status"] = _appointments_today(user)
        sections["check_ins_today"] = _section(
            {
                "count": Appointment.objects.filter(
                    arrived_at__gte=today_start, arrived_at__lt=today_end
                ).count()
            },
            report="appointments",
            filters={"range": "today"},
        )
        sections["duplicate_reviews_pending_now"] = _section(
            {
                "count": DuplicateCandidate.objects.filter(
                    decision=DuplicateCandidate.Decision.PENDING
                ).count()
            }
        )
        return sections

    if user_has_role(user, Role.DOCTOR):
        sections["my_appointments_today_by_status"] = _appointments_today(user)
        encounters = apply_period(
            Encounter.objects.filter(clinician=user), "encounters", period
        )
        sections["my_encounters_in_period_by_status"] = _section(
            {
                "count": encounters.count(),
                "by_status": _by_status(encounters, REPORTS["encounters"].status_enum),
            },
            report="encounters",
        )
        sections["my_draft_encounters_now"] = _section(
            {
                "count": Encounter.objects.filter(
                    clinician=user, status=Encounter.Status.DRAFT
                ).count()
            },
            report="encounters",
            filters={"status": Encounter.Status.DRAFT},
        )
        sections["my_lab_pending_now"] = _section(
            {
                "count": LabRequest.objects.filter(
                    requester=user, status__in=_LAB_OPEN
                ).count()
            },
            report="lab",
        )
        return sections

    if user_has_role(user, Role.NURSE):
        sections["appointments_today_by_status"] = _appointments_today(user)
        return sections

    if user_has_role(user, Role.LAB_TECHNICIAN):
        queue = LabRequest.objects.filter(status__in=_LAB_OPEN)
        sections["lab_queue_now_by_status"] = _section(
            {
                "count": queue.count(),
                "by_status": [
                    {
                        "status": status,
                        "count": queue.filter(status=status).count(),
                    }
                    for status in _LAB_OPEN
                ],
            },
            report="lab",
        )
        sections["lab_completed_in_period"] = _section(
            {
                "count": LabRequest.objects.filter(
                    status=LabRequest.Status.COMPLETED,
                    updated_at__gte=start,
                    updated_at__lt=end,
                ).count()
            },
            report="lab",
        )
        return sections

    if user_has_role(user, Role.BILLING):
        sections["invoices_by_status_now"] = _section(
            {"by_status": invoices_by_status_now()}, report="invoices"
        )
        open_invoices = Invoice.objects.filter(
            status__in=(Invoice.Status.UNPAID, Invoice.Status.PARTIALLY_PAID)
        )
        sections["unpaid_or_partial_now"] = _section(
            {
                "count": open_invoices.count(),
                "outstanding": _money(
                    open_invoices.aggregate(total=Sum("balance"))["total"]
                ),
                "currency": "PKR",
            },
            report="invoices",
        )
        sections["financial"] = financial_summary(period)
        return sections

    # Pharmacist (and any role with no reporting access): explicit
    # empty state — no invented figure (plan.md).
    return sections


# --- CSV export --------------------------------------------------------------

_FORMULA_STARTS = ("=", "+", "-", "@", "\t", "\r")


def _guard_cell(value):
    text = "" if value is None else str(value)
    # Spreadsheets ignore leading whitespace before a formula, so
    # "  =cmd" / " \t+cmd" must be guarded too, not just "=cmd".
    stripped = text.lstrip(" \t\r\n")
    if text[:1] in _FORMULA_STARTS or stripped[:1] in ("=", "+", "-", "@"):
        return "'" + text
    return text


def build_csv(definition, user, period, filters):
    """Return (csv_bytes, row_count). Raises ReportValidationError
    over the 10,000-row cap — never silent truncation, never stored."""
    generated = timezone.localtime(timezone.now()).isoformat()
    filter_text = ", ".join(
        f"{key}={value}" for key, value in filters.items() if value
    ) or "none"
    preamble = [
        f"# MediCore report: {definition.title}",
        f"# Generated: {generated} (Asia/Karachi); period: "
        f"{period.date_from.isoformat()} to {period.date_to.isoformat()} "
        f"({period.range}); filters: {filter_text}",
    ]
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    for line in preamble:
        buffer.write(line + "\r\n")

    if definition.slug == "financial":
        summary = financial_summary(period)
        writer.writerow(["metric", "value"])
        metrics = [
            ("currency", summary["currency"]),
            ("collections_cash", summary["collections_cash"]),
            ("collections_online", summary["collections_online"]),
            ("collections_total", summary["collections_total"]),
            ("refunds_total", summary["refunds_total"]),
            ("refunds_count", summary["refunds_count"]),
            ("online_failed_in_period", summary["online_failed_in_period"]),
            ("online_pending_now", summary["online_pending_now"]),
            ("outstanding_now", summary["outstanding_now"]),
            ("as_of", summary["as_of"]),
        ]
        for row in summary["collections_by_method"]:
            metrics.append((f"collections_method_{row['method']}", row["total"]))
        for row in summary["invoices_by_status_now"]:
            metrics.append((f"invoices_{row['status']}_count", row["count"]))
            metrics.append((f"invoices_{row['status']}_balance", row["balance"]))
        for metric, value in metrics:
            writer.writerow([_guard_cell(metric), _guard_cell(value)])
        return buffer.getvalue().encode("utf-8-sig"), len(metrics)

    qs = build_queryset(definition, user, period, filters)
    from .permissions import is_aggregate_only

    if is_aggregate_only(user, definition):
        totals = totals_for(definition, user, qs, period)
        writer.writerow(["status", "count"])
        rows = totals.get("by_status", [])
        for row in rows:
            writer.writerow([_guard_cell(row["status"]), row["count"]])
        return buffer.getvalue().encode("utf-8-sig"), len(rows)

    row_count = qs.count()
    if row_count > EXPORT_CAP:
        raise ReportValidationError(
            {
                "export": [
                    f"Export exceeds {EXPORT_CAP} rows; narrow the date range."
                ]
            }
        )
    fields = definition.export_fields
    writer.writerow(list(fields))
    for obj in qs.iterator():
        row = row_for(definition.slug, obj)
        writer.writerow([_guard_cell(row.get(field)) for field in fields])
    return buffer.getvalue().encode("utf-8-sig"), row_count
