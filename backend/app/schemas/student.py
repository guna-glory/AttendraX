from __future__ import annotations

from pydantic import BaseModel


class StudentSummaryResponse(BaseModel):
    total: int
    present: int
    percentage: float


class SubjectSummaryRow(BaseModel):
    subject: str
    present: int
    total: int
    percentage: float


class SubjectSummaryResponse(BaseModel):
    rows: list[SubjectSummaryRow]


class HistoryRow(BaseModel):
    date: str
    day: str
    period: int
    subject: str
    status: str


class HistoryResponse(BaseModel):
    rows: list[HistoryRow]


class RecentGridCell(BaseModel):
    status: str
    subject: str


class RecentGridResponse(BaseModel):
    grid: dict[str, dict[int, RecentGridCell]]


class StudentAlert(BaseModel):
    type: str  # missed_classes | attendance_drop | threshold_warning
    severity: str  # info | warning | critical
    message: str
    data: dict[str, int | float | str] | None = None


class SubjectLocationPair(BaseModel):
    subject: str
    location: str | None = None
    faculty: str | None = None


class LiveClassRow(BaseModel):
    period: int
    day: str
    display_subject: str | None = None  # User-facing display name
    subject: str | None = None  # Keep for backwards compatibility
    location: str | None = None  # Keep for backwards compatibility
    faculty: str | None = None  # Keep for backwards compatibility
    subject_location_pairs: list[SubjectLocationPair] | None = None  # New format for multi-subject periods
    status: str  # on_break | upcoming | ongoing | completed


class LiveClassScheduleResponse(BaseModel):
    rows: list[LiveClassRow]
    current_period: int | None = None
    current_day: str | None = None
class StudentAlertsResponse(BaseModel):
    total_percentage: float
    recent_percentage: float | None = None
    alerts: list[StudentAlert]
