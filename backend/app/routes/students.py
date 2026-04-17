from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..core.rbac import Role
from ..dependencies import DbSession, get_current_principal, require_roles
from ..models.tables import Student
from ..schemas.auth import Principal
from ..schemas.student import (
    HistoryResponse,
    HistoryRow,
    RecentGridCell,
    RecentGridResponse,
    StudentAlert,
    StudentAlertsResponse,
    StudentSummaryResponse,
    SubjectSummaryResponse,
    SubjectSummaryRow,
    LiveClassScheduleResponse,
    LiveClassRow,
)
from ..services.settings_service import ensure_default_settings, load_all_settings
from ..services.student_service import (
    get_history,
    get_last_5_working_days_attendance,
    get_student_attendance_summary,
    get_student_alerts,
    get_subject_wise_summary,
    get_live_class_schedule,
)


router = APIRouter(prefix="/students", tags=["students"])


@router.get("/me/summary", response_model=StudentSummaryResponse)
def my_summary(db: DbSession, principal: Principal = Depends(get_current_principal), _role=Depends(require_roles(Role.STUDENT))):
    total, present, pct = get_student_attendance_summary(db, int(principal.student_id or 0))
    return StudentSummaryResponse(total=total, present=present, percentage=pct)


@router.get("/me/subjects", response_model=SubjectSummaryResponse)
def my_subjects(db: DbSession, principal: Principal = Depends(get_current_principal), _role=Depends(require_roles(Role.STUDENT))):
    rows = get_subject_wise_summary(db, int(principal.student_id or 0))
    return SubjectSummaryResponse(
        rows=[SubjectSummaryRow(subject=s, present=p, total=t, percentage=pct) for s, p, t, pct in rows]
    )


@router.get("/me/history", response_model=HistoryResponse)
def my_history(db: DbSession, principal: Principal = Depends(get_current_principal), _role=Depends(require_roles(Role.STUDENT))):
    rows = get_history(db, int(principal.student_id or 0))
    return HistoryResponse(rows=[HistoryRow(date=d, day=day, period=p, subject=sub, status=st) for d, day, p, sub, st in rows])


@router.get("/me/recent-grid", response_model=RecentGridResponse)
def my_recent_grid(db: DbSession, principal: Principal = Depends(get_current_principal), _role=Depends(require_roles(Role.STUDENT))):
    ensure_default_settings(db)
    settings = load_all_settings(db)
    student = db.get(Student, int(principal.student_id or 0))
    class_name = student.class_name if student and student.class_name else settings.get("class_name", "")
    total_periods = int(settings.get("total_periods", "8"))

    if not class_name:
        raise HTTPException(status_code=400, detail="Class name missing")

    grid = get_last_5_working_days_attendance(db, int(principal.student_id or 0), class_name, total_periods)

    out: dict[str, dict[int, RecentGridCell]] = {}
    for day, periods in grid.items():
        out[day] = {p: RecentGridCell(status=v["status"], subject=v["subject"]) for p, v in periods.items()}

    return RecentGridResponse(grid=out)


@router.get("/me/alerts", response_model=StudentAlertsResponse)
def my_alerts(db: DbSession, principal: Principal = Depends(get_current_principal), _role=Depends(require_roles(Role.STUDENT))):
    ensure_default_settings(db)
    settings = load_all_settings(db)
    student = db.get(Student, int(principal.student_id or 0))
    class_name = student.class_name if student and student.class_name else settings.get("class_name", "")
    total_periods = int(settings.get("total_periods", "8"))
    min_attendance = int(settings.get("min_attendance", "75"))

    if not class_name:
        raise HTTPException(status_code=400, detail="Class name missing")

    data = get_student_alerts(
        db,
        int(principal.student_id or 0),
        class_name,
        total_periods,
        min_attendance=min_attendance,
    )

    return StudentAlertsResponse(
        total_percentage=float(data["total_percentage"]),
        recent_percentage=(float(data["recent_percentage"]) if data["recent_percentage"] is not None else None),
        alerts=[StudentAlert(**a) for a in data["alerts"]],
    )


@router.get("/me/live-schedule", response_model=LiveClassScheduleResponse)
def my_live_schedule(db: DbSession, principal: Principal = Depends(get_current_principal), _role=Depends(require_roles(Role.STUDENT))):
    """Get the live class schedule (timetable with locations and faculty)."""
    ensure_default_settings(db)
    settings = load_all_settings(db)
    student = db.get(Student, int(principal.student_id or 0))
    class_name = student.class_name if student and student.class_name else settings.get("class_name", "")
    total_periods = int(settings.get("total_periods", "8"))

    if not class_name:
        raise HTTPException(status_code=400, detail="Class name missing")

    rows_data = get_live_class_schedule(db, int(principal.student_id or 0), class_name, total_periods)
    rows = [LiveClassRow(**row) for row in rows_data]

    return LiveClassScheduleResponse(rows=rows)
