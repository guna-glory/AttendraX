from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, HTTPException
from fastapi import Response
from sqlalchemy import text

from ..core.rbac import Role
from ..dependencies import DbSession, require_roles
from ..schemas.auth import Principal
from ..schemas.faculty import (
    FacultyAssignment,
    FacultySubjectAssignmentsResponse,
    DashboardAbsenteesResponse,
    DashboardAbsenteesRow,
    FacultyClassReportResponse,
    FacultyReportMetrics,
    FacultySubjectReportResponse,
    MarkingRosterResponse,
    MarkingSlotsResponse,
    MarkingSubmitRequest,
    DashboardScheduleResponse,
    DashboardScheduleRow,
    DashboardStudentRow,
    DashboardStudentsResponse,
    DashboardSummaryResponse,
    AttendanceSummaryRow,
    PaginatedMeta,
    SubjectSummaryRow,
    SlotRow,
    SubjectAssignmentCreate,
    SubjectAssignmentDelete,
    SubjectListResponse,
    StudentGroupUpdate,
    StudentRow,
)
from ..services.faculty_service import (
    add_faculty_subject,
    assign_students_to_faculty_subject,
    get_at_risk_students,
    get_faculty_assignments,
    get_faculty_dashboard_summary,
    get_faculty_staff_row,
    get_faculty_subjects,
    get_marking_roster,
    get_students_for_faculty_subject,
    get_subjects_for_class_from_timetable,
    get_today_absentees_by_period,
    get_today_schedule,
    get_top_students,
    list_faculty_subjects_for_class,
    remove_faculty_subject,
    resolve_marking_slots,
    save_attendance_records,
)
from ..services.faculty_reports_service import (
    get_class_attendance_summary,
    get_subject_attendance_summary,
    get_subject_summary_for_class,
)
from ..services.settings_service import ensure_default_settings, load_all_settings
from ..services.utils import normalize_subject, parse_date_yyyy_mm_dd


router = APIRouter(prefix="/faculty", tags=["faculty"])


@router.get("/assignments", response_model=FacultySubjectAssignmentsResponse)
def assignments(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    items = get_faculty_assignments(db, principal.username or "")
    return FacultySubjectAssignmentsResponse(
        assignments=[FacultyAssignment(class_name=c, subject=s) for c, s in items]
    )


@router.get("/marking/subjects", response_model=SubjectListResponse)
def marking_subjects(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    subjects = get_faculty_subjects(db, principal.username or "")
    return SubjectListResponse(subjects=subjects)


@router.get("/marking/slots", response_model=MarkingSlotsResponse)
def marking_slots(subject: str, date: str, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    assignments = get_faculty_assignments(db, principal.username or "")
    if not assignments:
        raise HTTPException(status_code=403, detail="No subjects are assigned to this faculty account. Attendance marking is disabled.")

    day_name, matching = resolve_marking_slots(db, principal.username or "", subject, date)
    if not matching:
        raise HTTPException(status_code=404, detail="No classes scheduled for this subject on this day")

    return MarkingSlotsResponse(
        date=date,
        day=day_name,
        subject=subject,
        matching_periods=[SlotRow(period=p, class_name=c) for p, c in matching],
    )


@router.get("/marking/roster", response_model=MarkingRosterResponse)
def marking_roster(
    subject: str,
    date: str,
    class_name: str,
    period: int,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    assignments = get_faculty_assignments(db, principal.username or "")
    if not assignments:
        raise HTTPException(status_code=403, detail="No subjects are assigned to this faculty account. Attendance marking is disabled.")

    data, err = get_marking_roster(db, principal.username or "", class_name, subject, date, period)
    if err:
        raise HTTPException(status_code=400, detail=err)

    students = [StudentRow(student_id=s.student_id, reg_no=s.reg_no, name=s.name) for s in data["students"]]
    locked = bool(data["locked"])
    locked_reason = "Attendance cannot be marked for future dates" if locked else None
    previous_periods = [
        {"period": p["period"], "attendance": p["attendance"]}
        for p in data.get("previous_periods", [])
    ]

    return MarkingRosterResponse(
        class_id=int(data["class_id"]),
        class_name=class_name,
        date=date,
        period=period,
        subject=subject,
        locked=locked,
        locked_reason=locked_reason,
        students=students,
        existing={int(k): v for k, v in data["existing"].items()},
        previous_periods=previous_periods,
    )


@router.post("/marking/submit")
def marking_submit(payload: MarkingSubmitRequest, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff:
        raise HTTPException(status_code=401, detail="Invalid faculty")

    roster, err = get_marking_roster(
        db,
        principal.username or "",
        payload.class_name,
        payload.subject,
        payload.date,
        payload.period,
    )
    if err:
        raise HTTPException(status_code=400, detail=err)

    if roster["locked"]:
        raise HTTPException(status_code=423, detail="Attendance cannot be marked for future dates")

    statuses = [(s.student_id, s.status) for s in payload.statuses]

    try:
        save_attendance_records(
            db,
            class_id=int(roster["class_id"]),
            subject_faculty_id=int(staff.id),
            subject=payload.subject,
            att_date=payload.date,
            period=payload.period,
            statuses=statuses,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {"ok": True}


# ---- Faculty Dashboard (Coordinator / class faculty only) ----


@router.get("/dashboard/summary", response_model=DashboardSummaryResponse)
def dashboard_summary(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    ensure_default_settings(db)
    settings = load_all_settings(db)
    min_attendance = int(settings.get("min_attendance", "75"))

    data = get_faculty_dashboard_summary(db, staff.class_name, min_attendance)
    return DashboardSummaryResponse(**data)


@router.get("/dashboard/subject-summary", response_model=list[SubjectSummaryRow])
def dashboard_subject_summary(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    rows = get_subject_summary_for_class(db, class_name=staff.class_name)
    return [SubjectSummaryRow(**r) for r in rows]


@router.get("/dashboard/today-schedule", response_model=DashboardScheduleResponse)
def dashboard_today_schedule(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    data = get_today_schedule(db, staff.class_name)
    return DashboardScheduleResponse(
        date=data["date"],
        day=data["day"],
        current_subject=data["current_subject"],
        rows=[DashboardScheduleRow(**r) for r in data["rows"]],
    )


@router.get("/dashboard/today-absentees-by-period", response_model=DashboardAbsenteesResponse)
def dashboard_today_absentees_by_period(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    data = get_today_absentees_by_period(db, staff.class_name)
    return DashboardAbsenteesResponse(
        date=data["date"],
        day=data["day"],
        rows=[DashboardAbsenteesRow(**r) for r in data["rows"]],
    )


@router.get("/dashboard/top-students", response_model=DashboardStudentsResponse)
def dashboard_top_students(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    limit: int = 5,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    limit = max(1, min(limit, 50))
    rows = get_top_students(db, staff.class_name, limit)
    return DashboardStudentsResponse(
        class_name=staff.class_name,
        rows=[DashboardStudentRow(**r) for r in rows],
        limit=limit,
    )


@router.get("/dashboard/at-risk", response_model=DashboardStudentsResponse)
def dashboard_at_risk(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    threshold: int = 75,
    limit: int = 5,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = max(0, min(threshold, 100))
    limit = max(1, min(limit, 50))
    rows = get_at_risk_students(db, staff.class_name, threshold, limit)
    return DashboardStudentsResponse(
        class_name=staff.class_name,
        rows=[DashboardStudentRow(**r) for r in rows],
        limit=limit,
        threshold=threshold,
    )


# ---- Coordinator / class-faculty endpoints (requires staff.class_name) ----

@router.get("/staff")
def staff_list(db: DbSession, _principal=Depends(require_roles(Role.FACULTY))):
    # This endpoint is used by the coordinator Subject Assignment UI.
    # For Phase 5 we keep it simple: return usernames only.
    rows = db.execute(text("SELECT username, class_name FROM staff ORDER BY username")).all()
    return {"rows": [{"username": u, "class_name": c} for u, c in rows]}


@router.get("/classes/{class_name}/subjects", response_model=SubjectListResponse)
def class_subjects(class_name: str, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    # Preserve Streamlit behavior: subjects are derived from timetable for that class.
    subjects = get_subjects_for_class_from_timetable(db, class_name)
    return SubjectListResponse(subjects=subjects)


@router.get("/classes/{class_name}/students", response_model=list[StudentRow])
def class_students(class_name: str, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    rows = db.execute(
        text(
            """
            SELECT student_id, reg_no, name
            FROM students
            WHERE UPPER(TRIM(class)) = UPPER(TRIM(:class_name))
            ORDER BY reg_no
            """
        ),
        {"class_name": class_name},
    ).all()

    return [StudentRow(student_id=int(sid), reg_no=str(reg), name=str(nm)) for sid, reg, nm in rows]


@router.get("/classes/{class_name}/subject-assignments")
def subject_assignments(class_name: str, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    rows = list_faculty_subjects_for_class(db, class_name)
    return {"assignments": [{"faculty_username": f, "class_name": c, "subject": s} for f, c, s in rows]}


@router.post("/classes/{class_name}/subject-assignments")
def create_subject_assignment(class_name: str, payload: SubjectAssignmentCreate, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    add_faculty_subject(db, payload.faculty_username, class_name, payload.subject)
    return {"ok": True}


@router.delete("/classes/{class_name}/subject-assignments")
def delete_subject_assignment(class_name: str, payload: SubjectAssignmentDelete, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    remove_faculty_subject(db, payload.faculty_username, class_name, payload.subject)
    return {"ok": True}


@router.get("/classes/{class_name}/subject-assignments/{faculty_username}/{subject}/students")
def get_group_students(class_name: str, faculty_username: str, subject: str, db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    ids = get_students_for_faculty_subject(db, faculty_username, class_name, subject)
    return {"student_ids": ids}


@router.get("/classes/{class_name}/subject-assignments/students")
def get_group_students_safe(
    class_name: str,
    faculty_username: str,
    subject: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    from ..services.faculty_service import get_unassigned_students_for_subject
    
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    # Get currently assigned student IDs for this faculty
    assigned_ids = get_students_for_faculty_subject(db, faculty_username, class_name, subject)
    
    # Get student lists (unassigned and assigned to other faculty)
    # Pass current faculty so it doesn't lock their own assignments
    student_lists = get_unassigned_students_for_subject(db, class_name, subject, current_faculty_username=faculty_username)
    
    return {
        "student_ids": assigned_ids,  # Currently assigned to this faculty-subject
        "unassigned_students": student_lists.get("unassigned_students", []),  # Available to assign
        "assigned_to_other_faculty": student_lists.get("assigned_to_other_faculty", [])  # Greyed out
    }


@router.put("/classes/{class_name}/subject-assignments/{faculty_username}/{subject}/students")
def update_group_students(
    class_name: str,
    faculty_username: str,
    subject: str,
    payload: StudentGroupUpdate,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    try:
        assign_students_to_faculty_subject(db, faculty_username, class_name, subject, payload.student_ids)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    return {"ok": True, "assigned": len(payload.student_ids)}


@router.put("/classes/{class_name}/subject-assignments/students")
def update_group_students_safe(
    class_name: str,
    payload: StudentGroupUpdate,
    faculty_username: str,
    subject: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    try:
        assign_students_to_faculty_subject(db, faculty_username, class_name, subject, payload.student_ids)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    return {"ok": True, "assigned": len(payload.student_ids)}


def _get_min_attendance(db: DbSession) -> int:
    ensure_default_settings(db)
    settings = load_all_settings(db)
    return int(settings.get("min_attendance", "75"))


def _collect_all_pages(fetch_page, *, total_items: int) -> list[dict]:
    page_size = 200
    pages = max(1, (total_items + page_size - 1) // page_size)
    out: list[dict] = []
    for page in range(1, pages + 1):
        data = fetch_page(page=page, page_size=page_size)
        out.extend(data["rows"])
    return out


def _rows_to_csv(rows: list[dict]) -> str:
    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["Reg No", "Name", "Class", "Present", "Absent", "Total", "Percentage"])
    for r in rows:
        w.writerow(
            [
                r.get("reg_no", ""),
                r.get("name", ""),
                r.get("class_name", ""),
                r.get("present", 0),
                r.get("absent", 0),
                r.get("total", 0),
                r.get("percentage", 0.0),
            ]
        )
    return out.getvalue()


# ---- Faculty Reports (Class faculty + Subject faculty) ----


@router.get("/reports/class/date-range", response_model=FacultyClassReportResponse)
def report_class_date_range(
    start: str,
    end: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    page: int = 1,
    page_size: int = 50,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    start_d = parse_date_yyyy_mm_dd(start)
    end_d = parse_date_yyyy_mm_dd(end)
    if start_d > end_d:
        raise ValueError("Start date must be on or before end date")

    threshold = _get_min_attendance(db)
    data = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        start=str(start_d),
        end=str(end_d),
    )
    subject_summary = get_subject_summary_for_class(db, class_name=staff.class_name, start=str(start_d), end=str(end_d))

    return FacultyClassReportResponse(
        class_name=staff.class_name,
        report_type="date_range",
        start=str(start_d),
        end=str(end_d),
        month=None,
        year=None,
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
        subject_summary=[SubjectSummaryRow(**r) for r in subject_summary],
    )


@router.get("/reports/class/monthly", response_model=FacultyClassReportResponse)
def report_class_monthly(
    month: int,
    year: int,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    page: int = 1,
    page_size: int = 50,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = _get_min_attendance(db)
    data = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        month=month,
        year=year,
    )
    subject_summary = get_subject_summary_for_class(db, class_name=staff.class_name, month=month, year=year)

    return FacultyClassReportResponse(
        class_name=staff.class_name,
        report_type="monthly",
        start=None,
        end=None,
        month=month,
        year=year,
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
        subject_summary=[SubjectSummaryRow(**r) for r in subject_summary],
    )


@router.get("/reports/class/date-range.csv")
def report_class_date_range_csv(
    start: str,
    end: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    start_d = parse_date_yyyy_mm_dd(start)
    end_d = parse_date_yyyy_mm_dd(end)
    if start_d > end_d:
        raise ValueError("Start date must be on or before end date")

    threshold = _get_min_attendance(db)
    first = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=1,
        page_size=200,
        start=str(start_d),
        end=str(end_d),
    )
    rows = _collect_all_pages(
        lambda page, page_size: get_class_attendance_summary(
            db,
            class_name=staff.class_name,
            threshold=threshold,
            page=page,
            page_size=page_size,
            start=str(start_d),
            end=str(end_d),
        ),
        total_items=int(first["meta"]["total_items"]),
    )
    return Response(content=_rows_to_csv(rows), media_type="text/csv")


@router.get("/reports/class/monthly.csv")
def report_class_monthly_csv(
    month: int,
    year: int,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = _get_min_attendance(db)
    first = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=1,
        page_size=200,
        month=month,
        year=year,
    )
    rows = _collect_all_pages(
        lambda page, page_size: get_class_attendance_summary(
            db,
            class_name=staff.class_name,
            threshold=threshold,
            page=page,
            page_size=page_size,
            month=month,
            year=year,
        ),
        total_items=int(first["meta"]["total_items"]),
    )
    return Response(content=_rows_to_csv(rows), media_type="text/csv")


@router.get("/reports/subject/date-range", response_model=FacultySubjectReportResponse)
def report_subject_date_range(
    subject: str,
    start: str,
    end: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    class_name: str | None = None,
    page: int = 1,
    page_size: int = 50,
):
    assignments = get_faculty_assignments(db, principal.username or "")
    if not assignments:
        raise HTTPException(
            status_code=403,
            detail="No subjects are assigned to this faculty account. Reports are disabled.",
        )

    subject_norm = normalize_subject(subject)
    allowed_classes = sorted({c for c, s in assignments if normalize_subject(s) == subject_norm})
    if not allowed_classes:
        raise HTTPException(status_code=403, detail="Subject is not assigned to this faculty")
    if class_name and class_name not in allowed_classes:
        raise HTTPException(status_code=403, detail="Requested class is not permitted for this subject")

    start_d = parse_date_yyyy_mm_dd(start)
    end_d = parse_date_yyyy_mm_dd(end)
    if start_d > end_d:
        raise ValueError("Start date must be on or before end date")

    threshold = _get_min_attendance(db)
    data = get_subject_attendance_summary(
        db,
        subject=subject_norm,
        allowed_classes=allowed_classes,
        class_name=class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        start=str(start_d),
        end=str(end_d),
    )

    return FacultySubjectReportResponse(
        subject=data["subject"],
        classes=data["classes"],
        report_type="date_range",
        start=str(start_d),
        end=str(end_d),
        month=None,
        year=None,
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
    )


@router.get("/reports/subject/monthly", response_model=FacultySubjectReportResponse)
def report_subject_monthly(
    subject: str,
    month: int,
    year: int,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    class_name: str | None = None,
    page: int = 1,
    page_size: int = 50,
):
    assignments = get_faculty_assignments(db, principal.username or "")
    if not assignments:
        raise HTTPException(
            status_code=403,
            detail="No subjects are assigned to this faculty account. Reports are disabled.",
        )

    subject_norm = normalize_subject(subject)
    allowed_classes = sorted({c for c, s in assignments if normalize_subject(s) == subject_norm})
    if not allowed_classes:
        raise HTTPException(status_code=403, detail="Subject is not assigned to this faculty")
    if class_name and class_name not in allowed_classes:
        raise HTTPException(status_code=403, detail="Requested class is not permitted for this subject")

    threshold = _get_min_attendance(db)
    data = get_subject_attendance_summary(
        db,
        subject=subject_norm,
        allowed_classes=allowed_classes,
        class_name=class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        month=month,
        year=year,
    )

    return FacultySubjectReportResponse(
        subject=data["subject"],
        classes=data["classes"],
        report_type="monthly",
        start=None,
        end=None,
        month=month,
        year=year,
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
    )


@router.get("/reports/subject/date-range.csv")
def report_subject_date_range_csv(
    subject: str,
    start: str,
    end: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    class_name: str | None = None,
):
    assignments = get_faculty_assignments(db, principal.username or "")
    if not assignments:
        raise HTTPException(status_code=403, detail="No subjects are assigned to this faculty account. Reports are disabled.")

    subject_norm = normalize_subject(subject)
    allowed_classes = sorted({c for c, s in assignments if normalize_subject(s) == subject_norm})
    if not allowed_classes:
        raise HTTPException(status_code=403, detail="Subject is not assigned to this faculty")
    if class_name and class_name not in allowed_classes:
        raise HTTPException(status_code=403, detail="Requested class is not permitted for this subject")

    start_d = parse_date_yyyy_mm_dd(start)
    end_d = parse_date_yyyy_mm_dd(end)
    if start_d > end_d:
        raise ValueError("Start date must be on or before end date")

    threshold = _get_min_attendance(db)
    first = get_subject_attendance_summary(
        db,
        subject=subject_norm,
        allowed_classes=allowed_classes,
        class_name=class_name,
        threshold=threshold,
        page=1,
        page_size=200,
        start=str(start_d),
        end=str(end_d),
    )
    rows = _collect_all_pages(
        lambda page, page_size: get_subject_attendance_summary(
            db,
            subject=subject_norm,
            allowed_classes=allowed_classes,
            class_name=class_name,
            threshold=threshold,
            page=page,
            page_size=page_size,
            start=str(start_d),
            end=str(end_d),
        ),
        total_items=int(first["meta"]["total_items"]),
    )
    return Response(content=_rows_to_csv(rows), media_type="text/csv")


@router.get("/reports/subject/monthly.csv")
def report_subject_monthly_csv(
    subject: str,
    month: int,
    year: int,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    class_name: str | None = None,
):
    assignments = get_faculty_assignments(db, principal.username or "")
    if not assignments:
        raise HTTPException(status_code=403, detail="No subjects are assigned to this faculty account. Reports are disabled.")

    subject_norm = normalize_subject(subject)
    allowed_classes = sorted({c for c, s in assignments if normalize_subject(s) == subject_norm})
    if not allowed_classes:
        raise HTTPException(status_code=403, detail="Subject is not assigned to this faculty")
    if class_name and class_name not in allowed_classes:
        raise HTTPException(status_code=403, detail="Requested class is not permitted for this subject")

    threshold = _get_min_attendance(db)
    first = get_subject_attendance_summary(
        db,
        subject=subject_norm,
        allowed_classes=allowed_classes,
        class_name=class_name,
        threshold=threshold,
        page=1,
        page_size=200,
        month=month,
        year=year,
    )
    rows = _collect_all_pages(
        lambda page, page_size: get_subject_attendance_summary(
            db,
            subject=subject_norm,
            allowed_classes=allowed_classes,
            class_name=class_name,
            threshold=threshold,
            page=page,
            page_size=page_size,
            month=month,
            year=year,
        ),
        total_items=int(first["meta"]["total_items"]),
    )
    return Response(content=_rows_to_csv(rows), media_type="text/csv")


# ---- Class Overview (Coordinator / class faculty only) ----


@router.get("/class-overview/overall", response_model=FacultyClassReportResponse)
def class_overview_overall(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    page: int = 1,
    page_size: int = 50,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = _get_min_attendance(db)
    data = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
    )

    return FacultyClassReportResponse(
        class_name=staff.class_name,
        report_type="overall",
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
        subject_summary=None,
    )


@router.get("/class-overview/date-range", response_model=FacultyClassReportResponse)
def class_overview_date_range(
    start: str,
    end: str,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    page: int = 1,
    page_size: int = 50,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    start_d = parse_date_yyyy_mm_dd(start)
    end_d = parse_date_yyyy_mm_dd(end)
    if start_d > end_d:
        raise ValueError("Start date must be on or before end date")

    threshold = _get_min_attendance(db)
    data = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        start=str(start_d),
        end=str(end_d),
    )

    return FacultyClassReportResponse(
        class_name=staff.class_name,
        report_type="date_range",
        start=str(start_d),
        end=str(end_d),
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
        subject_summary=None,
    )


@router.get("/class-overview/monthly", response_model=FacultyClassReportResponse)
def class_overview_monthly(
    month: int,
    year: int,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    page: int = 1,
    page_size: int = 50,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = _get_min_attendance(db)
    data = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        month=month,
        year=year,
    )

    return FacultyClassReportResponse(
        class_name=staff.class_name,
        report_type="monthly",
        month=month,
        year=year,
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
        subject_summary=None,
    )


@router.get("/class-overview/defaulters", response_model=FacultyClassReportResponse)
def class_overview_defaulters(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    mode: str = "overall",
    start: str | None = None,
    end: str | None = None,
    month: int | None = None,
    year: int | None = None,
    page: int = 1,
    page_size: int = 50,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = _get_min_attendance(db)

    kwargs: dict[str, object] = {}
    if mode == "date_range":
        if not start or not end:
            raise ValueError("start and end are required for date_range mode")
        start_d = parse_date_yyyy_mm_dd(start)
        end_d = parse_date_yyyy_mm_dd(end)
        if start_d > end_d:
            raise ValueError("Start date must be on or before end date")
        kwargs = {"start": str(start_d), "end": str(end_d)}
    elif mode == "monthly":
        if month is None or year is None:
            raise ValueError("month and year are required for monthly mode")
        kwargs = {"month": int(month), "year": int(year)}
    elif mode == "overall":
        kwargs = {}
    else:
        raise ValueError("Invalid mode")

    data = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=page,
        page_size=page_size,
        defaulters_only=True,
        **kwargs,
    )

    return FacultyClassReportResponse(
        class_name=staff.class_name,
        report_type=f"defaulters_{mode}",
        start=kwargs.get("start"),
        end=kwargs.get("end"),
        month=kwargs.get("month"),
        year=kwargs.get("year"),
        meta=PaginatedMeta(**data["meta"]),
        metrics=FacultyReportMetrics(**data["metrics"]),
        rows=[AttendanceSummaryRow(**r) for r in data["rows"]],
        subject_summary=None,
    )


@router.get("/class-overview/export.csv")
def class_overview_export_csv(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    mode: str = "overall",
    start: str | None = None,
    end: str | None = None,
    month: int | None = None,
    year: int | None = None,
    defaulters_only: bool = False,
):
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")

    threshold = _get_min_attendance(db)

    kwargs: dict[str, object] = {}
    if mode == "date_range":
        if not start or not end:
            raise ValueError("start and end are required for date_range mode")
        start_d = parse_date_yyyy_mm_dd(start)
        end_d = parse_date_yyyy_mm_dd(end)
        if start_d > end_d:
            raise ValueError("Start date must be on or before end date")
        kwargs = {"start": str(start_d), "end": str(end_d)}
    elif mode == "monthly":
        if month is None or year is None:
            raise ValueError("month and year are required for monthly mode")
        kwargs = {"month": int(month), "year": int(year)}
    elif mode == "overall":
        kwargs = {}
    else:
        raise ValueError("Invalid mode")

    first = get_class_attendance_summary(
        db,
        class_name=staff.class_name,
        threshold=threshold,
        page=1,
        page_size=200,
        defaulters_only=defaulters_only,
        **kwargs,
    )
    rows = _collect_all_pages(
        lambda page, page_size: get_class_attendance_summary(
            db,
            class_name=staff.class_name,
            threshold=threshold,
            page=page,
            page_size=page_size,
            defaulters_only=defaulters_only,
            **kwargs,
        ),
        total_items=int(first["meta"]["total_items"]),
    )
    return Response(content=_rows_to_csv(rows), media_type="text/csv")
