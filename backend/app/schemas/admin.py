from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class AdminDashboardKpisResponse(BaseModel):
    total_classes: int
    total_faculty: int
    total_students: int
    defaulters: int
    min_attendance: int


class AdminDashboardTrendPoint(BaseModel):
    date: str
    attendance_pct: float


class AdminDashboardTrendResponse(BaseModel):
    trend: list[AdminDashboardTrendPoint]


class AdminDashboardDefaulterRow(BaseModel):
    reg_no: str
    name: str
    class_name: str
    attendance_pct: float


class AdminDashboardDefaultersResponse(BaseModel):
    min_attendance: int
    rows: list[AdminDashboardDefaulterRow]


class AdminClassRow(BaseModel):
    class_name: str
    faculty: str
    total_students: int
    avg_attendance_pct: float
    defaulters: int


class AdminClassesResponse(BaseModel):
    min_attendance: int
    rows: list[AdminClassRow]


class AdminClassDrilldownResponse(BaseModel):
    class_name: str
    faculty: str
    total_students: int
    avg_attendance_pct: float
    defaulters: int
    min_attendance: int


class ClassAverageAttendanceRow(BaseModel):
    class_name: str
    average_attendance_pct: float


class ClassAverageAttendanceResponse(BaseModel):
    rows: list[ClassAverageAttendanceRow]


class ClassOverviewRow(BaseModel):
    class_name: str
    total_students: int
    average_attendance_pct: float
    defaulters: int


class ClassOverviewResponse(BaseModel):
    min_attendance: int
    rows: list[ClassOverviewRow]


class AdminClassStudentItem(BaseModel):
    reg_no: str
    name: str
    class_name: str
    present: int
    total: int
    percentage: float


class AdminClassStudentsResponse(BaseModel):
    students: list[AdminClassStudentItem]


class AdminClassFacultySubjectItem(BaseModel):
    subject: str
    faculty_username: str


class AdminClassFacultySubjectsResponse(BaseModel):
    faculty_subjects: list[AdminClassFacultySubjectItem]


class AdminClassTodayScheduleRow(BaseModel):
    period: int
    time_range: str | None = None
    subject: str
    status: str | None = None


class AdminClassTodayScheduleResponse(BaseModel):
    date: str
    day: str
    current_subject: str | None
    rows: list[AdminClassTodayScheduleRow]
