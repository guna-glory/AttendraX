from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from ..models.tables import Attendance, Student, Timetable
from .utils import normalize_subject


def get_student_by_id(db: Session, student_id: int) -> Student | None:
    return db.get(Student, student_id)


def get_attendance_by_student(db: Session, student_id: int):
    # Mirrors database.py ordering used in UI (no explicit order there)
    rows = db.execute(
        select(Attendance.date, Attendance.period, Attendance.subject, Attendance.status)
        .where(Attendance.student_id == student_id)
    ).all()
    return [(d, int(p), s or "", st or "") for d, p, s, st in rows]


def get_student_attendance_summary(db: Session, student_id: int):
    records = get_attendance_by_student(db, student_id)
    if not records:
        return 0, 0, 0.0

    total = len(records)
    present = sum(1 for r in records if r[3] == "P")
    percentage = round((present / total) * 100, 2) if total else 0.0
    return total, present, percentage


def get_subject_wise_summary(db: Session, student_id: int):
    records = get_attendance_by_student(db, student_id)
    data: dict[str, dict[str, int]] = {}

    for _d, _p, sub, stat in records:
        data.setdefault(sub, {"P": 0, "A": 0})
        if stat in ("P", "A"):
            data[sub][stat] += 1

    rows = []
    for sub, counts in data.items():
        total = counts["P"] + counts["A"]
        pct = round((counts["P"] / total) * 100, 2) if total else 0.0
        rows.append((sub, counts["P"], total, pct))

    rows.sort(key=lambda r: r[3])
    return rows


def get_history(db: Session, student_id: int):
    records = get_attendance_by_student(db, student_id)
    rows = []
    for d, p, sub, stat in records:
        day = datetime.strptime(d, "%Y-%m-%d").strftime("%A") if d else ""
        rows.append((d, day, p, sub, "Present" if stat == "P" else "Absent"))

    rows.sort(key=lambda r: r[0] or "", reverse=True)
    return rows


def get_last_5_working_days_attendance(db: Session, student_id: int, class_name: str, total_periods: int):
    # Mirrors app.py logic: uses timetable days to decide which dates count.
    working_days_rows = db.execute(
        select(func.distinct(Timetable.day)).where(Timetable.class_name == class_name)
    ).all()
    working_days = [r[0] for r in working_days_rows if r[0]]

    results: dict[str, dict[int, dict[str, str]]] = {}
    today = date.today()
    checked = 0

    while len(results) < 5 and checked < 14:
        day_name = today.strftime("%A")
        if day_name in working_days:
            day_str = str(today)
            results[day_str] = {p: {"status": "-", "subject": ""} for p in range(1, total_periods + 1)}

            rows = db.execute(
                select(Attendance.period, Attendance.subject, Attendance.status).where(
                    Attendance.student_id == student_id, Attendance.date == day_str
                )
            ).all()

            for p, sub, stat in rows:
                results[day_str][int(p)] = {
                    "status": stat or "-",
                    "subject": (sub or "")[:4].upper(),
                }

        today -= timedelta(days=1)
        checked += 1

    return dict(sorted(results.items()))


def get_student_alerts(
    db: Session,
    student_id: int,
    class_name: str,
    total_periods: int,
    *,
    min_attendance: int,
):
    """Mirrors Streamlit get_attendance_alerts() behavior.

    Adds a threshold warning based on the configured min_attendance.
    Returns structured alert objects for API consumption.
    """

    _total, _present, total_pct = get_student_attendance_summary(db, student_id)
    grid = get_last_5_working_days_attendance(db, student_id, class_name, total_periods)

    missed = 0
    marked = 0
    for day in grid.values():
        for period in day.values():
            status = period.get("status")
            if status == "A":
                missed += 1
            if status in ("P", "A"):
                marked += 1

    alerts: list[dict[str, object]] = []

    # Alert 1: Missed classes
    if missed >= 2:
        alerts.append(
            {
                "type": "missed_classes",
                "severity": "warning",
                "message": f"You missed {missed} classes in the last 5 working days.",
                "data": {"missed": missed, "window_days": 5},
            }
        )

    # Calculate Current Month Attendance (for Short-term Vibe)
    today = date.today()
    first_day = today.replace(day=1).strftime("%Y-%m-%d")
    # To get last day safely
    next_month = today.replace(day=28) + timedelta(days=4)
    last_day = next_month - timedelta(days=next_month.day)
    last_day_str = last_day.strftime("%Y-%m-%d")
    
    month_rows = db.execute(
        select(Attendance.status).where(
            Attendance.student_id == student_id,
            Attendance.date >= first_day,
            Attendance.date <= last_day_str
        )
    ).all()
    
    month_marked = 0
    month_present = 0
    for (stat,) in month_rows:
        if stat in ("P", "A"):
            month_marked += 1
            if stat == "P":
                month_present += 1

    recent_pct: float | None = None
    if month_marked > 0:
        recent_pct = round((month_present / month_marked) * 100, 2)

    # Alert 2: Attendance drop estimation
    if marked > 0:
        five_day_pct = round(((marked - missed) / marked) * 100, 2)
        drop = round(total_pct - five_day_pct, 2)
        if drop >= 3:
            alerts.append(
                {
                    "type": "attendance_drop",
                    "severity": "warning",
                    "message": f"Your attendance dropped by {drop}% in recent days.",
                    "data": {
                        "drop": drop,
                        "recent_percentage": five_day_pct,
                        "overall_percentage": total_pct,
                    },
                }
            )

    # Alert 3: Threshold warning
    if total_pct < float(min_attendance):
        severity = "warning"
        if total_pct < 60:
            severity = "critical"
        alerts.append(
            {
                "type": "threshold_warning",
                "severity": severity,
                "message": f"Overall attendance {total_pct}% is below the required {min_attendance}% threshold.",
                "data": {"threshold": min_attendance, "overall_percentage": total_pct},
            }
        )

    return {
        "total_percentage": total_pct,
        "recent_percentage": recent_pct,
        "alerts": alerts,
    }


def get_live_class_schedule(db: Session, student_id: int, class_name: str, total_periods: int):
    """
    Get the timetable for the student's class with location and faculty info.
    Supports multiple subjects per period (e.g., "SUBJECT1 / SUBJECT2 / SUBJECT3" with locations "LOC1 / LOC2 / LOC3")
    
    Returns:
        List of dicts with period, day, subjects (list), locations (list), faculty, and status
    """
    # Get student class if not provided
    if not class_name:
        student = get_student_by_id(db, student_id)
        if not student:
            return []
        class_name = student.class_name or ""
    
    if not class_name:
        return []
    
    # Build a map of subject -> faculty usernames for quick lookup (from faculty_subjects table)
    # Store as list to support multiple faculty per subject
    faculty_map: dict[str, list[str]] = {}
    from ..models.tables import FacultySubject
    
    faculty_rows = db.execute(
        select(FacultySubject.subject, FacultySubject.faculty_username)
    ).all()
    
    for subject, username in faculty_rows:
        if subject:
            normalized = normalize_subject(subject)
            if normalized not in faculty_map:
                faculty_map[normalized] = []
            faculty_map[normalized].append(username)
    
    # Get today's day name
    today_name = datetime.now().strftime("%A")  # Monday, Tuesday, etc.

    # Get timetable for this class for today
    timetable_rows = db.execute(
        select(Timetable.period, Timetable.day, Timetable.subject, Timetable.display_subject, Timetable.location)
        .where(Timetable.class_name == class_name)
        .where(func.lower(Timetable.day) == today_name.lower())
        .order_by(Timetable.period)
    ).all()
    
    def split_by_slash(text: str | None) -> list[str]:
        """Split text by '/' separator and strip whitespace"""
        if not text:
            return []
        return [part.strip() for part in text.split('/') if part.strip()]
    
    rows = []
    for period, day, subject, display_subject, location in timetable_rows:
        # Split subjects and locations (supports 1, 2, 3+ items)
        subjects_list = split_by_slash(subject)
        locations_list = split_by_slash(location)
        
        # Check if full combined subject has a faculty assignment (for combined subjects like A/B)
        combined_faculty_list = faculty_map.get(normalize_subject(subject)) if subject else None
        # Join multiple faculty with " / "
        combined_faculty = " / ".join(combined_faculty_list) if combined_faculty_list else None
        
        # Build subject-location pairs
        subject_location_pairs = []
        for i, subj in enumerate(subjects_list):
            loc = locations_list[i] if i < len(locations_list) else "-"
            
            # Try to find faculty: first check the full combined subject, then individual
            if combined_faculty:
                faculty_name = combined_faculty
            else:
                faculty_list = faculty_map.get(normalize_subject(subj))
                faculty_name = " / ".join(faculty_list) if faculty_list else None
            
            subject_location_pairs.append({
                "subject": subj,
                "location": loc,
                "faculty": faculty_name
            })
        
        # If no subjects found, create an empty slot
        if not subject_location_pairs:
            subject_location_pairs = [{
                "subject": "-",
                "location": "-",
                "faculty": None
            }]
        
        # Determine status (for displaying UI indicators)
        status = "upcoming"
        if day == today_name:
            status = "upcoming"
        
        # Extract first faculty for backwards compatibility field
        first_faculty = None
        if subject_location_pairs:
            first_faculty = subject_location_pairs[0].get("faculty")
        
        rows.append({
            "period": period or 0,
            "day": day or "",
            "display_subject": display_subject or subject or "",  # Use display_subject if available, fall back to subject
            "subject_location_pairs": subject_location_pairs,  # New format
            "faculty": first_faculty,  # For backwards compatibility
            "subject": subject or "",  # Keep original for backwards compatibility
            "location": location,  # Keep original for backwards compatibility
            "status": status,
        })
    
    return rows
