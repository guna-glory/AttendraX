from __future__ import annotations

import csv
import io

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text

from ..core.rbac import Role
from ..dependencies import DbSession, require_roles
from ..schemas.admin import (
    AdminDashboardDefaulterRow,
    AdminDashboardDefaultersResponse,
    AdminDashboardKpisResponse,
    AdminDashboardTrendPoint,
    AdminDashboardTrendResponse,
    AdminClassDrilldownResponse,
    AdminClassesResponse,
    AdminClassRow,
    ClassAverageAttendanceResponse,
    ClassAverageAttendanceRow,
    ClassOverviewResponse,
    ClassOverviewRow,
    AdminClassStudentItem,
    AdminClassStudentsResponse,
    AdminClassFacultySubjectItem,
    AdminClassFacultySubjectsResponse,
    AdminClassTodayScheduleRow,
    AdminClassTodayScheduleResponse,
)
from ..schemas.staff import StaffCreateRequest, StaffUpdateRequest, StaffRow
from ..services import admin_service
from ..services.settings_service import ensure_default_settings, load_all_settings
from ..services.staff_service import add_staff, delete_staff, list_staff, update_staff


router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/dashboard/kpis", response_model=AdminDashboardKpisResponse)
def kpis(db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    ensure_default_settings(db)
    settings = load_all_settings(db)
    min_att = int(settings.get("min_attendance", "75"))

    tc, tf, ts, td = admin_service.get_admin_kpis(db, min_att)
    return AdminDashboardKpisResponse(
        total_classes=int(tc),
        total_faculty=int(tf),
        total_students=int(ts),
        defaulters=int(td),
        min_attendance=int(min_att),
    )


@router.get("/dashboard/trend", response_model=AdminDashboardTrendResponse)
def trend(db: DbSession, class_name: str | None = None, _principal=Depends(require_roles(Role.ADMIN))):
    data = admin_service.get_admin_attendance_trend(db, class_name=class_name)
    return AdminDashboardTrendResponse(
        trend=[AdminDashboardTrendPoint(date=str(d), attendance_pct=float(pct)) for d, pct in data]
    )


@router.get("/dashboard/defaulters", response_model=AdminDashboardDefaultersResponse)
def defaulters(db: DbSession, min_attendance: int | None = None, _principal=Depends(require_roles(Role.ADMIN))):
    if min_attendance is None:
        ensure_default_settings(db)
        settings = load_all_settings(db)
        min_attendance = int(settings.get("min_attendance", "75"))

    rows = admin_service.get_global_defaulters(db, min_attendance)
    return AdminDashboardDefaultersResponse(
        min_attendance=int(min_attendance),
        rows=[
            AdminDashboardDefaulterRow(reg_no=str(r), name=str(n), class_name=str(c), attendance_pct=float(pct))
            for r, n, c, pct, _p, _t in rows
        ],
    )


@router.get("/dashboard/class-average-attendance", response_model=ClassAverageAttendanceResponse)
def class_average_attendance(db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    rows = admin_service.get_class_average_attendance(db)
    return ClassAverageAttendanceResponse(
        rows=[ClassAverageAttendanceRow(class_name=cls, average_attendance_pct=float(pct)) for cls, pct in rows]
    )


@router.get("/dashboard/class-overview", response_model=ClassOverviewResponse)
def class_overview(db: DbSession, min_attendance: int | None = None, _principal=Depends(require_roles(Role.ADMIN))):
    if min_attendance is None:
        ensure_default_settings(db)
        settings = load_all_settings(db)
        min_attendance = int(settings.get("min_attendance", "75"))

    rows = admin_service.get_admin_class_overview(db, int(min_attendance))
    return ClassOverviewResponse(
        min_attendance=int(min_attendance),
        rows=[
            ClassOverviewRow(
                class_name=cls,
                total_students=int(total),
                average_attendance_pct=float(avg_pct),
                defaulters=int(defs),
            )
            for cls, total, avg_pct, defs in rows
        ],
    )


@router.get("/classes", response_model=AdminClassesResponse)
def classes(db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    ensure_default_settings(db)
    settings = load_all_settings(db)
    min_attendance = int(settings.get("min_attendance", "75"))

    # Map of class_name -> coordinator username (if any)
    staff_rows = db.execute(text("SELECT class_name, username FROM staff WHERE class_name IS NOT NULL")).all()
    staff_map: dict[str, str] = {}
    for cls, username in staff_rows:
        if cls and username and cls not in staff_map:
            staff_map[str(cls)] = str(username)

    overview = admin_service.get_admin_class_overview(db, min_attendance)
    out_rows = []
    for cls, total, avg_pct, defs in overview:
        out_rows.append(
            AdminClassRow(
                class_name=str(cls),
                faculty=staff_map.get(str(cls), "Not Assigned"),
                total_students=int(total),
                avg_attendance_pct=float(avg_pct),
                defaulters=int(defs),
            )
        )

    return AdminClassesResponse(min_attendance=min_attendance, rows=out_rows)


@router.get("/classes/{class_name}/drilldown", response_model=AdminClassDrilldownResponse)
def class_drilldown(db: DbSession, class_name: str, _principal=Depends(require_roles(Role.ADMIN))):
    ensure_default_settings(db)
    settings = load_all_settings(db)
    min_attendance = int(settings.get("min_attendance", "75"))

    faculty, total_students, avg_att, defaulters = admin_service.get_class_drilldown(db, class_name, min_attendance)
    return AdminClassDrilldownResponse(
        class_name=class_name,
        faculty=faculty,
        total_students=total_students,
        avg_attendance_pct=avg_att,
        defaulters=defaulters,
        min_attendance=min_attendance,
    )


@router.get(
    "/classes/{class_name}/students-attendance",
    response_model=AdminClassStudentsResponse,
)
def get_class_students_attendance(
    class_name: str, db: DbSession, _principal=Depends(require_roles(Role.ADMIN))
):
    rows = admin_service.get_class_students_attendance_summary(db, class_name)
    students = [
        {"reg_no": r[0], "name": r[1], "class_name": r[2], "present": r[3], "total": r[4], "percentage": r[5]}
        for r in rows
    ]
    return {"students": students}


@router.get(
    "/classes/{class_name}/faculty-subjects",
    response_model=AdminClassFacultySubjectsResponse,
)
def get_class_faculty_subjects(
    class_name: str, db: DbSession, _principal=Depends(require_roles(Role.ADMIN))
):
    from ..services.faculty_service import list_faculty_subjects_for_class
    rows = list_faculty_subjects_for_class(db, class_name)
    faculty_subjects = [
        {"faculty_username": r[0], "subject": r[2]}
        for r in rows
    ]
    return {"faculty_subjects": faculty_subjects}


@router.get(
    "/classes/{class_name}/today-schedule",
    response_model=AdminClassTodayScheduleResponse,
)
def get_class_today_schedule(
    class_name: str, db: DbSession, _principal=Depends(require_roles(Role.ADMIN))
):
    from ..services.faculty_service import get_today_schedule
    schedule = get_today_schedule(db, class_name)
    return schedule


@router.get("/reports/all-students.csv")
def all_students_csv(db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    rows = admin_service.get_all_students_attendance_summary(db)

    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["Register No", "Name", "Class", "Present", "Total", "Attendance %"])
    for reg, name, cls, p, t, pct in rows:
        w.writerow([reg, name, cls, p, t, pct])

    return Response(content=out.getvalue(), media_type="text/csv")


@router.get("/reports/class-students.csv")
def class_students_csv(db: DbSession, class_name: str, _principal=Depends(require_roles(Role.ADMIN))):
    if not class_name or not class_name.strip():
        raise HTTPException(status_code=400, detail="class_name is required")

    rows = admin_service.get_class_students_attendance_summary(db, class_name.strip())

    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["Register No", "Name", "Class", "Present", "Total", "Attendance %"])
    for reg, name, cls, p, t, pct in rows:
        w.writerow([reg, name, cls, p, t, pct])

    return Response(content=out.getvalue(), media_type="text/csv")


@router.get("/reports/defaulters.csv")
def defaulters_csv(db: DbSession, min_attendance: int | None = None, _principal=Depends(require_roles(Role.ADMIN))):
    if min_attendance is None:
        ensure_default_settings(db)
        settings = load_all_settings(db)
        min_attendance = int(settings.get("min_attendance", "75"))

    rows = admin_service.get_global_defaulters(db, min_attendance)

    out = io.StringIO()
    w = csv.writer(out)
    w.writerow(["Register No", "Name", "Class", "Present", "Total", "Attendance %"])
    for reg, name, cls, pct, p, t in rows:
        w.writerow([reg, name, cls, p, t, pct])

    return Response(content=out.getvalue(), media_type="text/csv")


# ----- Faculty management -----

@router.get("/staff", response_model=list[StaffRow])
def get_staff(db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    rows = list_staff(db)
    return [StaffRow(username=r.username or "", class_name=r.class_name) for r in rows]


@router.post("/staff")
def create_staff(payload: StaffCreateRequest, db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    ok = add_staff(db, payload.username, payload.password, payload.class_name.strip() if payload.class_name else None)
    if not ok:
        raise HTTPException(status_code=409, detail="Faculty username already exists")
    return {"ok": True}


@router.put("/staff/{username}")
def edit_staff(username: str, payload: StaffUpdateRequest, db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    update_staff(
        db,
        username,
        new_password=payload.new_password,
        new_class=(payload.new_class.upper() if payload.new_class else None) if payload.new_class is not None else None,
    )
    return {"ok": True}


@router.delete("/staff/{username}")
def remove_staff(username: str, db: DbSession, _principal=Depends(require_roles(Role.ADMIN))):
    delete_staff(db, username)
    return {"ok": True}
