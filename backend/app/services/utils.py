from __future__ import annotations

from datetime import date, datetime, timedelta


def normalize_subject(subject: str | None) -> str:
    return (subject or "").strip().upper()


def last_5_working_days(today: date | None = None) -> list[date]:
    today = today or date.today()
    working_days: list[date] = []
    current = today
    while len(working_days) < 5:
        if current.weekday() < 5:
            working_days.append(current)
        current -= timedelta(days=1)
    return working_days


def is_date_within_deadline(selected: date, today: date | None = None) -> bool:
    if today is None:
        today = date.today()
    return selected <= today


def get_last_5_working_days_range(today: date | None = None) -> tuple[date, date]:
    days = last_5_working_days(today=today)
    return min(days), max(days)


def parse_date_yyyy_mm_dd(value: str) -> date:
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError("Invalid date format, expected YYYY-MM-DD") from exc
