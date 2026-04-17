from __future__ import annotations

from pydantic import BaseModel


class FacultyAssignment(BaseModel):
    class_name: str
    subject: str


class FacultySubjectAssignmentsResponse(BaseModel):
    assignments: list[FacultyAssignment]


class SubjectListResponse(BaseModel):
    subjects: list[str]


class SlotRow(BaseModel):
    period: int
    class_name: str


class MarkingSlotsResponse(BaseModel):
    date: str
    day: str
    subject: str
    matching_periods: list[SlotRow]


class StudentRow(BaseModel):
    student_id: int
    reg_no: str
    name: str


class PreviousPeriodData(BaseModel):
    period: int
    attendance: dict[int, str]  # student_id -> 'P' or 'A'


class MarkingRosterResponse(BaseModel):
    class_id: int
    class_name: str
    date: str
    period: int
    subject: str
    locked: bool
    locked_reason: str | None = None
    students: list[StudentRow]
    existing: dict[int, str]
    previous_periods: list[PreviousPeriodData] = []  # New field


class SubmitStatus(BaseModel):
    student_id: int
    status: str  # 'P' or 'A'


class MarkingSubmitRequest(BaseModel):
    class_name: str
    date: str  # YYYY-MM-DD
    period: int
    subject: str
    statuses: list[SubmitStatus]


class SubjectAssignmentCreate(BaseModel):
    faculty_username: str
    subject: str


class SubjectAssignmentDelete(BaseModel):
    faculty_username: str
    subject: str


class StudentGroupUpdate(BaseModel):
    student_ids: list[int]


class DashboardSummaryResponse(BaseModel):
    class_name: str
    total_students: int
    total_classes: int
    total_present: int
    avg_attendance_pct: float
    defaulters: int
    min_attendance: int


class DashboardScheduleRow(BaseModel):
    period: int
    time_range: str | None
    display_subject: str | None = None  # User-facing display name
    subject: str
    status: str | None


class DashboardScheduleResponse(BaseModel):
    date: str
    day: str
    current_subject: str | None
    rows: list[DashboardScheduleRow]


class DashboardAbsenteesRow(BaseModel):
    period: int
    subject: str
    absentees: int | None


class DashboardAbsenteesResponse(BaseModel):
    date: str
    day: str
    rows: list[DashboardAbsenteesRow]


class DashboardStudentRow(BaseModel):
    reg_no: str
    name: str
    percentage: float
    present: int
    total: int


class DashboardStudentsResponse(BaseModel):
    class_name: str
    rows: list[DashboardStudentRow]
    limit: int
    threshold: int | None = None


class PaginatedMeta(BaseModel):
    page: int
    page_size: int
    total_items: int


class AttendanceSummaryRow(BaseModel):
    reg_no: str
    name: str
    class_name: str | None = None
    present: int
    absent: int
    total: int
    percentage: float


class SubjectSummaryRow(BaseModel):
    subject: str
    present: int
    absent: int
    total: int
    percentage: float


class FacultyReportMetrics(BaseModel):
    students: int
    avg_attendance_pct: float
    defaulters: int
    threshold: int


class FacultyClassReportResponse(BaseModel):
    class_name: str
    report_type: str  # date_range | monthly | overall
    start: str | None = None
    end: str | None = None
    month: int | None = None
    year: int | None = None
    meta: PaginatedMeta
    metrics: FacultyReportMetrics
    rows: list[AttendanceSummaryRow]
    subject_summary: list[SubjectSummaryRow] | None = None


class FacultySubjectReportResponse(BaseModel):
    subject: str
    classes: list[str]
    report_type: str  # date_range | monthly
    start: str | None = None
    end: str | None = None
    month: int | None = None
    year: int | None = None
    meta: PaginatedMeta
    metrics: FacultyReportMetrics
    rows: list[AttendanceSummaryRow]
