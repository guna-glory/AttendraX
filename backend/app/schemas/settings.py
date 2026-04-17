from __future__ import annotations

from pydantic import BaseModel


class FacultySettingsResponse(BaseModel):
    semester: str | None = None
    academic_year: str | None = None
    default_landing_page: bool = False  # True = Mark Attendance, False = Dashboard
    enrolled_students: int | None = 0
    mapped_periods: int | None = 0
    auth_mappings: int | None = 0
    class_name: str | None = None


class FacultySettingsUpdateRequest(BaseModel):
    semester: str | None = None
    academic_year: str | None = None
    default_landing_page: bool = False
    enrolled_students: int | None = None
    mapped_periods: int | None = None
    auth_mappings: int | None = None


# Legacy system-wide settings (kept for backward compatibility)
class SettingsResponse(BaseModel):
    semester: str | None = None
    academic_year: str | None = None
    total_periods: int | None = None
    min_attendance: int | None = None
    allow_same_day_edit: bool | None = None
    auto_advance: bool | None = None
    default_landing: str | None = None
    show_charts: bool | None = None


class SettingsUpdateRequest(BaseModel):
    semester: str | None = None
    academic_year: str | None = None
    total_periods: int | None = None
    min_attendance: int | None = None
    allow_same_day_edit: bool | None = None
    auto_advance: bool | None = None
    default_landing: str | None = None
    show_charts: bool | None = None
