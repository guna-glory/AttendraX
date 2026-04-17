from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import and_, delete, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models.tables import (
    Attendance,
    Class,
    FacultySubject,
    FacultySubjectGroup,
    Staff,
    Student,
    Timetable,
)
from .utils import is_date_within_deadline, normalize_subject, parse_date_yyyy_mm_dd


def get_faculty_assignments(db: Session, faculty_username: str) -> list[tuple[str, str]]:
    rows = db.execute(
        select(FacultySubject.class_name, FacultySubject.subject)
        .where(FacultySubject.faculty_username == faculty_username)
        .order_by(FacultySubject.class_name)
    ).all()
    return [(c, s) for c, s in rows]


def get_faculty_subjects(db: Session, faculty_username: str) -> list[str]:
    assignments = get_faculty_assignments(db, faculty_username)
    subjects = sorted({normalize_subject(s) for _c, s in assignments if s is not None})
    return subjects


def get_subjects_for_class_from_timetable(db: Session, class_name: str) -> list[str]:
    """Get distinct subjects available for assignment in a specific class.
    
    Returns subjects from:
    1. Faculty assignments (subjects already assigned to faculty in this class)
    2. Timetable entries (all subjects in the class timetable, even if no faculty assigned yet)
    This ensures all timetabled subjects are available for assignment, even before faculty assignment.
    """
    # Get subjects from faculty assignments
    faculty_rows = db.execute(
        select(func.distinct(FacultySubject.subject))
        .where(FacultySubject.class_name == class_name)
        .order_by(FacultySubject.subject)
    ).all()
    faculty_subjects = {(r[0] or "").strip() for r in faculty_rows if (r[0] or "").strip()}
    
    # Get subjects from timetable (for this class)
    timetable_rows = db.execute(
        select(func.distinct(Timetable.subject))
        .where(Timetable.class_name == class_name)
        .order_by(Timetable.subject)
    ).all()
    timetable_subjects = {(r[0] or "").strip() for r in timetable_rows if (r[0] or "").strip()}
    
    # Combine and sort
    all_subjects = sorted(faculty_subjects | timetable_subjects)
    return all_subjects


def add_faculty_subject(db: Session, faculty_username: str, class_name: str, subject: str) -> None:
    db.add(
        FacultySubject(
            faculty_username=faculty_username,
            class_name=class_name,
            subject=normalize_subject(subject),
        )
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


def remove_faculty_subject(db: Session, faculty_username: str, class_name: str, subject: str) -> None:
    norm = normalize_subject(subject)
    db.execute(
        delete(FacultySubject).where(
            and_(
                FacultySubject.faculty_username == faculty_username,
                FacultySubject.class_name == class_name,
                FacultySubject.subject == norm,
            )
        )
    )
    # Also remove group rows (Streamlit implicitly loses them after removal)
    db.execute(
        delete(FacultySubjectGroup).where(
            and_(
                FacultySubjectGroup.faculty_username == faculty_username,
                FacultySubjectGroup.class_name == class_name,
                FacultySubjectGroup.subject == norm,
            )
        )
    )
    db.commit()


def list_faculty_subjects_for_class(db: Session, class_name: str) -> list[tuple[str, str, str]]:
    rows = db.execute(select(FacultySubject.faculty_username, FacultySubject.class_name, FacultySubject.subject)).all()
    return [r for r in rows if (r[1] or "").strip().upper() == class_name.strip().upper()]


def get_students_by_class(db: Session, class_name: str) -> list[Student]:
    return (
        db.execute(
            select(Student)
            .where(func.upper(func.trim(Student.class_name)) == func.upper(func.trim(class_name)))
            .order_by(Student.reg_no)
        )
        .scalars()
        .all()
    )


def assign_students_to_faculty_subject(
    db: Session,
    faculty_username: str,
    class_name: str,
    subject: str,
    student_ids: list[int],
) -> None:
    norm = normalize_subject(subject)

    # Enforce: a student can belong to only one faculty group per (class, subject).
    # (We enforce in application logic rather than DB constraints to avoid schema changes.)
    if student_ids:
        conflict_rows = db.execute(
            select(
                FacultySubjectGroup.student_id,
                FacultySubjectGroup.faculty_username,
                Student.reg_no,
                Student.name,
            )
            .select_from(FacultySubjectGroup)
            .join(Student, Student.student_id == FacultySubjectGroup.student_id)
            .where(
                and_(
                    func.upper(func.trim(FacultySubjectGroup.class_name))
                    == func.upper(func.trim(class_name)),
                    FacultySubjectGroup.subject == norm,
                    FacultySubjectGroup.student_id.in_([int(s) for s in student_ids]),
                    FacultySubjectGroup.faculty_username != faculty_username,
                )
            )
        ).all()

        if conflict_rows:
            examples = []
            for sid, other_fac, reg_no, name in conflict_rows[:10]:
                label = (reg_no or str(sid) or "").strip()
                if name:
                    label = f"{label} ({name})"
                examples.append(f"{label} → {other_fac}")

            suffix = "; ".join(examples)
            more = "" if len(conflict_rows) <= 10 else f" (+{len(conflict_rows) - 10} more)"
            raise ValueError(
                "Some students are already assigned to another faculty for this subject. "
                f"Remove them there first: {suffix}{more}"
            )

    # Replace-all semantics (matches database.py implementation)
    db.execute(
        delete(FacultySubjectGroup).where(
            and_(
                FacultySubjectGroup.faculty_username == faculty_username,
                FacultySubjectGroup.class_name == class_name,
                FacultySubjectGroup.subject == norm,
            )
        )
    )

    for sid in student_ids:
        db.add(
            FacultySubjectGroup(
                faculty_username=faculty_username,
                class_name=class_name,
                subject=norm,
                student_id=sid,
            )
        )

    db.commit()


def get_students_for_faculty_subject(
    db: Session,
    faculty_username: str,
    class_name: str,
    subject: str,
) -> list[int]:
    norm = normalize_subject(subject)
    rows = db.execute(
        select(FacultySubjectGroup.student_id).where(
            and_(
                FacultySubjectGroup.faculty_username == faculty_username,
                FacultySubjectGroup.class_name == class_name,
                FacultySubjectGroup.subject == norm,
            )
        )
    ).all()
    return [r[0] for r in rows]


def get_unassigned_students_for_subject(
    db: Session,
    class_name: str,
    subject: str,
    current_faculty_username: str | None = None,
) -> dict:
    """
    Get all students in the class with assignment status for this subject.
    Returns dict with:
    - unassigned_students: Students NOT assigned to this subject (can be assigned)
    - assigned_to_other_faculty: Students assigned to OTHER faculty for this subject (locked)
    """
    norm = normalize_subject(subject)
    
    # Get all students in this class
    all_students = db.execute(
        select(Student.student_id, Student.reg_no, Student.name)
        .where(func.upper(func.trim(Student.class_name)) == func.upper(func.trim(class_name)))
        .order_by(Student.reg_no)
    ).all()
    
    # Get students already assigned to this subject (by ANY faculty)
    assigned_students = db.execute(
        select(FacultySubjectGroup.student_id, FacultySubjectGroup.faculty_username).where(
            and_(
                FacultySubjectGroup.class_name == class_name,
                FacultySubjectGroup.subject == norm,
            )
        )
    ).all()
    
    assigned_map = {r[0]: r[1] for r in assigned_students}  # {student_id: faculty_username}
    
    unassigned = []
    assigned_other = []
    
    for s in all_students:
        student_data = {"student_id": s[0], "reg_no": s[1], "name": s[2]}
        if s[0] in assigned_map:
            faculty_username = assigned_map[s[0]]
            # Only mark as "assigned_to_other" if assigned to DIFFERENT faculty
            if current_faculty_username and faculty_username == current_faculty_username:
                # This is the current faculty's own assignment - don't lock it
                unassigned.append(student_data)
            else:
                # Assigned to another faculty - lock it
                student_data["assigned_faculty"] = faculty_username
                assigned_other.append(student_data)
        else:
            unassigned.append(student_data)
    
    return {
        "unassigned_students": unassigned,
        "assigned_to_other_faculty": assigned_other
    }


def get_or_create_class_id(db: Session, class_name: str) -> int:
    existing = db.execute(select(Class).where(Class.name == class_name)).scalar_one_or_none()
    if existing:
        return existing.id

    new = Class(name=class_name)
    db.add(new)
    db.commit()
    db.refresh(new)
    return new.id


def resolve_marking_slots(
    db: Session,
    faculty_username: str,
    subject: str,
    att_date: str,
) -> tuple[str, list[tuple[int, str]]]:
    # Mirrors app.py: scan all assigned classes for this subject on that weekday.
    subj = normalize_subject(subject)
    day_name = parse_date_yyyy_mm_dd(att_date).strftime("%A")

    assignments = get_faculty_assignments(db, faculty_username)
    matching: list[tuple[int, str]] = []

    for class_name, s in assignments:
        if normalize_subject(s) != subj:
            continue

        rows = db.execute(
            text(
                """
                SELECT period, subject
                FROM timetable
                WHERE UPPER(TRIM(class)) = UPPER(TRIM(:class_name))
                  AND LOWER(day) = LOWER(:day)
                  AND UPPER(TRIM(subject)) = UPPER(TRIM(:subject))
                ORDER BY period
                """
            ),
            {"class_name": class_name, "day": day_name, "subject": subj},
        ).all()

        for period, _subj in rows:
            matching.append((int(period), class_name))

    return day_name, matching


def get_marking_roster(
    db: Session,
    faculty_username: str,
    class_name: str,
    subject: str,
    att_date: str,
    period: int,
):
    subj = normalize_subject(subject)

    # Streamlit parity: if no explicit group assignment exists for this subject,
    # faculty can mark attendance for the full class (backward compatibility).
    all_students = get_students_by_class(db, class_name)
    assigned_ids = set(get_students_for_faculty_subject(db, faculty_username, class_name, subj))

    if assigned_ids:
        students = [s for s in all_students if s.student_id in assigned_ids]
        if not students:
            return None, "Assigned student list is empty."
    else:
        students = all_students
        if not students:
            return None, "Class has no students."

    class_id = get_or_create_class_id(db, class_name)

    # Existing records check (block overwrite if other subject)
    existing: dict[int, str] = {}
    rows = db.execute(
        select(Attendance.student_id, Attendance.subject, Attendance.status).where(
            and_(Attendance.class_id == class_id, Attendance.date == att_date, Attendance.period == period)
        )
    ).all()

    for sid, sub, stat in rows:
        if normalize_subject(sub) != subj:
            return None, f"Attendance is already marked for a different subject ({sub}) for this period. Cannot overwrite."
        existing[int(sid)] = stat

    locked = not is_date_within_deadline(parse_date_yyyy_mm_dd(att_date))

    # Fetch previous periods of the same subject on the same date
    previous_periods: list[dict] = []
    prev_period_rows = db.execute(
        text(
            """
            SELECT DISTINCT period
            FROM attendance
            WHERE class_id = :class_id
              AND date = :date
              AND UPPER(TRIM(subject)) = UPPER(TRIM(:subject))
              AND period < :period
            ORDER BY period
            """
        ),
        {"class_id": class_id, "date": att_date, "subject": subj, "period": period},
    ).all()

    for (prev_period,) in prev_period_rows:
        prev_attendance: dict[int, str] = {}
        prev_rows = db.execute(
            select(Attendance.student_id, Attendance.status).where(
                and_(
                    Attendance.class_id == class_id,
                    Attendance.date == att_date,
                    Attendance.period == prev_period,
                    func.upper(func.trim(Attendance.subject)) == func.upper(func.trim(subj)),
                )
            )
        ).all()
        
        for sid, stat in prev_rows:
            prev_attendance[int(sid)] = stat
        
        if prev_attendance:
            previous_periods.append({"period": prev_period, "attendance": prev_attendance})

    return {
        "class_id": class_id,
        "students": students,
        "existing": existing,
        "locked": locked,
        "previous_periods": previous_periods,
    }, None


def save_attendance_records(
    db: Session,
    *,
    class_id: int,
    subject_faculty_id: int,
    subject: str,
    att_date: str,
    period: int,
    statuses: list[tuple[int, str]],
) -> None:
    subj = normalize_subject(subject)

    for student_id, status in statuses:
        status = status.upper()
        if status not in {"P", "A"}:
            raise ValueError("Invalid status")

        row = Attendance(
            student_id=student_id,
            class_id=class_id,
            subject=subj,
            subject_faculty_id=subject_faculty_id,
            date=att_date,
            period=period,
            status=status,
        )
        db.add(row)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            existing = db.execute(
                select(Attendance).where(
                    and_(Attendance.student_id == student_id, Attendance.date == att_date, Attendance.period == period)
                )
            ).scalar_one_or_none()

            if not existing:
                raise

            if existing.class_id != class_id or normalize_subject(existing.subject) != subj:
                raise ValueError("Attendance already marked for different subject/class")

            existing.status = status
            existing.subject_faculty_id = subject_faculty_id
            db.add(existing)
            db.commit()


def get_faculty_staff_row(db: Session, username: str) -> Staff | None:
    return db.execute(select(Staff).where(Staff.username == username)).scalar_one_or_none()


def get_faculty_dashboard_summary(db: Session, class_name: str, min_attendance: int) -> dict:
    rows = db.execute(
        text(
            """
            SELECT s.student_id,
                   s.reg_no,
                   s.name,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(a.id) AS total
            FROM students s
            LEFT JOIN attendance a ON s.student_id = a.student_id
            WHERE UPPER(TRIM(s.class)) = UPPER(TRIM(:class_name))
            GROUP BY s.student_id, s.reg_no, s.name
            ORDER BY s.reg_no
            """
        ),
        {"class_name": class_name},
    ).all()

    total_students = len(rows)
    total_classes = 0
    total_present = 0
    defaulters = 0

    for _sid, _reg, _name, present, total in rows:
        present_i = int(present or 0)
        total_i = int(total or 0)

        total_classes += total_i
        total_present += present_i

        if total_i:
            pct = (present_i / total_i) * 100
            if pct < min_attendance:
                defaulters += 1

    avg_att = round((total_present / total_classes) * 100, 2) if total_classes else 0.0

    return {
        "class_name": class_name,
        "total_students": total_students,
        "total_classes": total_classes,
        "total_present": total_present,
        "avg_attendance_pct": avg_att,
        "defaulters": defaulters,
        "min_attendance": min_attendance,
    }


def get_today_schedule(db: Session, class_name: str, now_dt: datetime | None = None) -> dict:
    now_dt = now_dt or datetime.now()
    day_name = now_dt.strftime("%A")

    period_time = {
        1: ("08:15", "09:05"),
        2: ("09:05", "09:55"),
        3: ("10:05", "10:55"),
        4: ("10:55", "11:45"),
        5: ("12:45", "13:30"),
        6: ("13:30", "14:15"),
        7: ("14:25", "15:10"),
        8: ("15:10", "15:55"),
    }

    rows = db.execute(
        text(
            """
            SELECT period, subject, display_subject
            FROM timetable
            WHERE LOWER(day) = LOWER(:day)
              AND LOWER("class") = LOWER(:class_name)
            ORDER BY period
            """
        ),
        {"day": day_name, "class_name": class_name},
    ).all()

    now_str = now_dt.strftime("%H:%M")
    current_subject: str | None = None
    schedule_rows: list[dict] = []

    for period, subject, display_subject in rows:
        p = int(period)
        start, end = period_time.get(p, ("", ""))
        status = None
        displayed_name = display_subject or subject or ""
        if start and end and start <= now_str <= end:
            status = "Current"
            current_subject = displayed_name.strip() or None
        schedule_rows.append(
            {
                "period": p,
                "time_range": f"{start}-{end}" if start and end else None,
                "display_subject": displayed_name.strip(),
                "subject": (subject or "").strip(),
                "status": status,
            }
        )

    return {
        "date": str(now_dt.date()),
        "day": day_name,
        "current_subject": current_subject,
        "rows": schedule_rows,
    }


def get_today_absentees_by_period(db: Session, class_name: str, today: date | None = None) -> dict:
    today = today or date.today()
    day_name = today.strftime("%A")
    today_str = str(today)

    timetable_rows = db.execute(
        text(
            """
            SELECT period, subject
            FROM timetable
            WHERE LOWER(day) = LOWER(:day)
              AND LOWER("class") = LOWER(:class_name)
            ORDER BY period
            """
        ),
        {"day": day_name, "class_name": class_name},
    ).all()

    abs_rows = db.execute(
        text(
            """
            SELECT a.period, COUNT(*)
            FROM attendance a
            JOIN students s ON s.student_id = a.student_id
            WHERE a.date = :today
              AND a.status = 'A'
              AND UPPER(TRIM(s.class)) = UPPER(TRIM(:class_name))
            GROUP BY a.period
            """
        ),
        {"today": today_str, "class_name": class_name},
    ).all()

    abs_map = {int(p): int(c or 0) for p, c in abs_rows}

    out_rows: list[dict] = []
    for period, subject in timetable_rows:
        p = int(period)
        out_rows.append(
            {
                "period": p,
                "subject": (subject or "").strip(),
                "absentees": abs_map.get(p),
            }
        )

    return {
        "date": today_str,
        "day": day_name,
        "rows": out_rows,
    }


def _get_class_student_percentages(db: Session, class_name: str) -> list[dict]:
    rows = db.execute(
        text(
            """
            SELECT s.reg_no,
                   s.name,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(a.id) AS total
            FROM students s
            LEFT JOIN attendance a ON s.student_id = a.student_id
            WHERE UPPER(TRIM(s.class)) = UPPER(TRIM(:class_name))
            GROUP BY s.student_id, s.reg_no, s.name
            ORDER BY s.reg_no
            """
        ),
        {"class_name": class_name},
    ).all()

    out: list[dict] = []
    for reg_no, name, present, total in rows:
        present_i = int(present or 0)
        total_i = int(total or 0)
        if not total_i:
            continue
        out.append(
            {
                "reg_no": reg_no or "",
                "name": name or "",
                "percentage": round((present_i / total_i) * 100, 2),
                "present": present_i,
                "total": total_i,
            }
        )
    return out


def get_top_students(db: Session, class_name: str, limit: int) -> list[dict]:
    rows = _get_class_student_percentages(db, class_name)
    rows.sort(key=lambda r: r["percentage"], reverse=True)
    return rows[:limit]


def get_at_risk_students(db: Session, class_name: str, threshold: int, limit: int) -> list[dict]:
    rows = [r for r in _get_class_student_percentages(db, class_name) if r["percentage"] < threshold]
    rows.sort(key=lambda r: r["percentage"])
    return rows[:limit]
