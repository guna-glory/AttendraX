from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.orm import Session


def get_admin_kpis(db: Session, min_attendance: int):
    total_classes = db.execute(text("SELECT COUNT(DISTINCT class) FROM students")).scalar() or 0
    total_faculty = db.execute(text("SELECT COUNT(*) FROM staff")).scalar() or 0
    total_students = db.execute(text("SELECT COUNT(*) FROM students")).scalar() or 0

    rows = db.execute(
        text(
            """
            SELECT student_id,
                   SUM(CASE WHEN status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(*) AS total
            FROM attendance
            GROUP BY student_id
            """
        )
    ).all()

    defaulters = 0
    for _sid, p, t in rows:
        if t and (p / t) * 100 < min_attendance:
            defaulters += 1

    return total_classes, total_faculty, total_students, defaulters


def get_admin_attendance_trend(db: Session, class_name: str | None = None):
    if class_name:
        rows = db.execute(
            text(
                """
                SELECT a.date,
                       SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                       COUNT(*) AS total
                FROM attendance a
                JOIN students s ON s.student_id = a.student_id
                WHERE s.class = :c
                GROUP BY a.date
                ORDER BY a.date
                """
            ),
            {"c": class_name},
        ).all()
    else:
        rows = db.execute(
            text(
                """
                SELECT date,
                       SUM(CASE WHEN status='P' THEN 1 ELSE 0 END) AS present,
                       COUNT(*) AS total
                FROM attendance
                GROUP BY date
                ORDER BY date
                """
            )
        ).all()

    trend = []
    for d, p, t in rows:
        if t:
            trend.append((d, round((p / t) * 100, 2)))
    return trend


def get_global_defaulters(db: Session, min_attendance: int):
    rows = db.execute(
        text(
            """
            SELECT s.reg_no, s.name, s.class,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(a.id) AS total
            FROM students s
            LEFT JOIN attendance a ON s.student_id = a.student_id
            GROUP BY s.student_id
            """
        )
    ).all()

    defaulters = []
    for reg_no, name, cls, p, t in rows:
        # Handle None values from SQL aggregates
        p = p or 0
        t = t or 0
        
        # Only process students with attendance records
        if t > 0:
            try:
                percent = round((p / t) * 100, 2)
                if percent < min_attendance:
                    defaulters.append((reg_no, name, cls, percent, p, t))
            except (TypeError, ValueError) as e:
                # Skip records that can't be processed
                continue

    defaulters.sort(key=lambda x: x[3])
    return defaulters


def get_all_students_attendance_summary(db: Session):
    rows = db.execute(
        text(
            """
            SELECT s.reg_no, s.name, s.class,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(a.id) AS total
            FROM students s
            LEFT JOIN attendance a ON s.student_id = a.student_id
            GROUP BY s.student_id
            ORDER BY s.class, s.reg_no
            """
        )
    ).all()

    summary = []
    for reg_no, name, cls, p, t in rows:
        percent = round((p / t) * 100, 2) if t else 0.0
        summary.append((reg_no, name, cls, p or 0, t or 0, percent))
    return summary


def get_class_students_attendance_summary(db: Session, class_name: str):
    rows = db.execute(
        text(
            """
            SELECT s.reg_no, s.name, s.class,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(a.id) AS total
            FROM students s
            LEFT JOIN attendance a ON s.student_id = a.student_id
            WHERE s.class = :c
            GROUP BY s.student_id
            ORDER BY s.reg_no
            """
        ),
        {"c": class_name},
    ).all()

    summary = []
    for reg_no, name, cls, p, t in rows:
        percent = round((p / t) * 100, 2) if t else 0.0
        summary.append((reg_no, name, cls, p or 0, t or 0, percent))
    return summary


def get_admin_class_overview(db: Session, min_attendance: int):
    """Mirrors Streamlit get_admin_class_overview(min_attendance).

    Average attendance is computed as the average of per-student percentages within each class.
    """

    classes = [r[0] for r in db.execute(text("SELECT DISTINCT class FROM students ORDER BY class")).all() if r[0]]
    if not classes:
        return []

    totals = {
        cls: int(cnt or 0)
        for cls, cnt in db.execute(
            text("SELECT class, COUNT(*) FROM students GROUP BY class")
        ).all()
        if cls
    }

    per_student = db.execute(
        text(
            """
            SELECT s.class AS class_name,
                   a.student_id AS student_id,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(*) AS total
            FROM attendance a
            JOIN students s ON s.student_id = a.student_id
            GROUP BY s.class, a.student_id
            """
        )
    ).all()

    by_class: dict[str, list[float]] = {}
    defaulters_by_class: dict[str, int] = {}
    for cls, _sid, p, t in per_student:
        if not cls or not t:
            continue
        pct = (float(p or 0) / float(t)) * 100.0
        by_class.setdefault(cls, []).append(pct)
        if pct < float(min_attendance):
            defaulters_by_class[cls] = defaulters_by_class.get(cls, 0) + 1

    overview = []
    for cls in classes:
        percentages = by_class.get(cls, [])
        avg_att = round(sum(percentages) / len(percentages), 2) if percentages else 0.0
        overview.append(
            (
                cls,
                int(totals.get(cls, 0)),
                float(avg_att),
                int(defaulters_by_class.get(cls, 0)),
            )
        )

    return overview


def get_class_drilldown(db: Session, class_name: str, min_attendance: int):
    """Mirrors Streamlit get_class_drilldown(class_name, min_attendance)."""

    faculty = (
        db.execute(text("SELECT username FROM staff WHERE class_name = :c LIMIT 1"), {"c": class_name}).scalar()
        or "Not Assigned"
    )
    total_students = (
        db.execute(text("SELECT COUNT(*) FROM students WHERE class = :c"), {"c": class_name}).scalar() or 0
    )

    rows = db.execute(
        text(
            """
            SELECT a.student_id,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(*) AS total
            FROM attendance a
            WHERE a.student_id IN (SELECT student_id FROM students WHERE class = :c)
            GROUP BY a.student_id
            """
        ),
        {"c": class_name},
    ).all()

    percentages: list[float] = []
    defaulters = 0
    for _sid, p, t in rows:
        if not t:
            continue
        pct = (float(p or 0) / float(t)) * 100.0
        percentages.append(pct)
        if pct < float(min_attendance):
            defaulters += 1

    avg_attendance = round(sum(percentages) / len(percentages), 2) if percentages else 0.0
    return faculty, int(total_students), float(avg_attendance), int(defaulters)


def get_class_average_attendance(db: Session):
    """Mirrors Streamlit get_class_average_attendance().

    This is the overall present/total ratio across all attendance rows within the class.
    """

    rows = db.execute(
        text(
            """
            SELECT s.class,
                   SUM(CASE WHEN a.status='P' THEN 1 ELSE 0 END) AS present,
                   COUNT(a.id) AS total
            FROM students s
            LEFT JOIN attendance a ON s.student_id = a.student_id
            GROUP BY s.class
            ORDER BY s.class
            """
        )
    ).all()

    out = []
    for cls, p, t in rows:
        if not cls or not t:
            continue
        pct = round((float(p or 0) / float(t)) * 100.0, 2)
        out.append((cls, pct))
    return out
