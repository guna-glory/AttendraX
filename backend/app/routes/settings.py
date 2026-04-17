from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text

from ..core.rbac import Role
from ..dependencies import DbSession, require_roles
from ..schemas.auth import Principal
from ..schemas.settings import (
    SettingsResponse,
    SettingsUpdateRequest,
    FacultySettingsResponse,
    FacultySettingsUpdateRequest,
)
from ..services.settings_service import (
    ensure_default_settings,
    load_all_settings,
    set_setting,
    load_faculty_settings,
    set_faculty_setting,
)


router = APIRouter(prefix="/settings", tags=["settings"])


# Faculty-specific settings endpoints
@router.get("/faculty", response_model=FacultySettingsResponse)
def get_faculty_settings(db: DbSession, principal: Principal = Depends(require_roles(Role.FACULTY))):
    raw = load_faculty_settings(db, principal.username or "")
    
    def as_bool(key: str) -> bool:
        v = raw.get(key)
        if v is None or v == "":
            return False
        return v == "True"

    enrolled = 0
    mapped = 0
    auth_cnt = 0

    if principal.username:
        staff_class = db.execute(
            text("SELECT class_name FROM staff WHERE username = :u"),
            {"u": principal.username}
        ).scalar()
        if staff_class:
            enrolled = db.execute(
                text('SELECT COUNT(*) FROM students WHERE LOWER("class") = LOWER(:c)'), 
                {"c": staff_class}
            ).scalar() or 0
            
            mapped = db.execute(
                text('SELECT COUNT(*) FROM timetable WHERE LOWER("class") = LOWER(:c)'), 
                {"c": staff_class}
            ).scalar() or 0
            
            auth_cnt = db.execute(
                text('SELECT COUNT(*) FROM student_auth a JOIN students s ON a.reg_no = s.reg_no WHERE LOWER(s."class") = LOWER(:c)'), 
                {"c": staff_class}
            ).scalar() or 0

    
    return FacultySettingsResponse(
        semester=raw.get("semester"),
        academic_year=raw.get("academic_year"),
        default_landing_page=as_bool("default_landing_page"),
        enrolled_students=enrolled,
        mapped_periods=mapped,
        auth_mappings=auth_cnt,
        class_name=staff_class,
    )


@router.put("/faculty")
def update_faculty_settings(
    payload: FacultySettingsUpdateRequest,
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    faculty_username = principal.username or ""
    
    if payload.semester is not None:
        set_faculty_setting(db, faculty_username, "semester", payload.semester)
    if payload.academic_year is not None:
        set_faculty_setting(db, faculty_username, "academic_year", payload.academic_year)
    
    set_faculty_setting(db, faculty_username, "default_landing_page", str(payload.default_landing_page))
    
    if payload.enrolled_students is not None:
        set_faculty_setting(db, faculty_username, "enrolled_students", str(payload.enrolled_students))
    if payload.mapped_periods is not None:
        set_faculty_setting(db, faculty_username, "mapped_periods", str(payload.mapped_periods))
    if payload.auth_mappings is not None:
        set_faculty_setting(db, faculty_username, "auth_mappings", str(payload.auth_mappings))
    
    return {"ok": True}


# Legacy system-wide settings endpoints (kept for backward compatibility)
@router.get("", response_model=SettingsResponse)
def get_settings(db: DbSession, _principal=Depends(require_roles(Role.ADMIN, Role.FACULTY))):
    ensure_default_settings(db)
    raw = load_all_settings(db)

    def as_int(key: str) -> int | None:
        v = raw.get(key)
        return int(v) if v is not None and v != "" else None

    def as_bool(key: str) -> bool | None:
        v = raw.get(key)
        if v is None or v == "":
            return None
        return v == "True"

    return SettingsResponse(
        semester=raw.get("semester"),
        academic_year=raw.get("academic_year"),
        total_periods=as_int("total_periods"),
        min_attendance=as_int("min_attendance"),
        allow_same_day_edit=as_bool("allow_same_day_edit"),
        auto_advance=as_bool("auto_advance"),
        default_landing=raw.get("default_landing"),
        show_charts=as_bool("show_charts"),
    )


@router.put("")
def update_settings(payload: SettingsUpdateRequest, db: DbSession, _principal=Depends(require_roles(Role.ADMIN, Role.FACULTY))):
    # Streamlit saves values as strings.
    if payload.semester is not None:
        set_setting(db, "semester", payload.semester)
    if payload.academic_year is not None:
        set_setting(db, "academic_year", payload.academic_year)
    if payload.total_periods is not None:
        set_setting(db, "total_periods", str(payload.total_periods))
    if payload.min_attendance is not None:
        set_setting(db, "min_attendance", str(payload.min_attendance))
    if payload.allow_same_day_edit is not None:
        set_setting(db, "allow_same_day_edit", str(payload.allow_same_day_edit))
    if payload.auto_advance is not None:
        set_setting(db, "auto_advance", str(payload.auto_advance))
    if payload.default_landing is not None:
        set_setting(db, "default_landing", payload.default_landing)
    if payload.show_charts is not None:
        set_setting(db, "show_charts", str(payload.show_charts))

    return {"ok": True}
