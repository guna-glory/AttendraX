from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.orm import Session

from .utils import normalize_subject


def _build_in_clause(prefix: str, values: list[str]) -> tuple[str, dict[str, str]]:
    if not values:
        raise ValueError("At least one value is required")

    params: dict[str, str] = {}
    placeholders: list[str] = []
    for idx, value in enumerate(values):
        key = f"{prefix}{idx}"
        params[key] = value
        placeholders.append(f":{key}")

    return f"({', '.join(placeholders)})", params


def _coerce_pagination(page: int, page_size: int) -> tuple[int, int, int]:
    page = max(1, int(page))
    page_size = max(1, min(int(page_size), 200))
    offset = (page - 1) * page_size
    return page, page_size, offset


def get_class_attendance_summary(
    db: Session,
    *,
    class_name: str,
    threshold: int,
    page: int,
    page_size: int,
    defaulters_only: bool = False,
    start: str | None = None,
    end: str | None = None,
    month: int | None = None,
    year: int | None = None,
):
    """Aggregated per-student attendance summary for a class.

    Mirrors Streamlit class overview SQL semantics:
    - filters are applied via attendance rows (students with no rows in scope won't appear)
    - percentage is per-student present/total
    """

    if start is not None and end is not None:
        date_filter_sql = "AND a.date BETWEEN :start AND :end"
        extra_params: dict[str, object] = {"start": start, "end": end}
    elif month is not None and year is not None:
        if not (1 <= int(month) <= 12):
            raise ValueError("Invalid month")
        date_filter_sql = (
            "AND CAST(strftime('%m', a.date) AS INTEGER) = :month "
            "AND CAST(strftime('%Y', a.date) AS INTEGER) = :year"
        )
        extra_params = {"month": int(month), "year": int(year)}
    else:
        date_filter_sql = ""
        extra_params = {}

    page, page_size, offset = _coerce_pagination(page, page_size)

    cte = f"""
    WITH per_student AS (
        SELECT
            s.student_id AS student_id,
            s.reg_no AS reg_no,
            s.name AS name,
            s.class AS class_name,
            SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN a.status = 'A' THEN 1 ELSE 0 END) AS absent,
            COUNT(a.id) AS total
        FROM students s
        LEFT JOIN attendance a ON s.student_id = a.student_id
        WHERE UPPER(TRIM(s.class)) = UPPER(TRIM(:class_name))
          {date_filter_sql}
        GROUP BY s.student_id
    )
    """

    filtered_where = ""
    if defaulters_only:
        filtered_where = "WHERE (present * 100.0) / NULLIF(total, 0) < :threshold"

    base_params: dict[str, object] = {
        "class_name": class_name,
        **extra_params,
        "threshold": int(threshold),
        "limit": page_size,
        "offset": offset,
    }

    total_items = (
        db.execute(text(cte + f"SELECT COUNT(*) FROM per_student {filtered_where}"), base_params).scalar() or 0
    )

    metrics_sql = (
        "SELECT "
        "AVG(ROUND((present * 100.0) / NULLIF(total, 0), 2)) AS avg_pct, "
        "SUM(CASE WHEN (present * 100.0) / NULLIF(total, 0) < :threshold THEN 1 ELSE 0 END) AS defaulters "
        "FROM per_student"
    )
    if defaulters_only:
        metrics_sql = (
            "SELECT "
            "AVG(ROUND((present * 100.0) / NULLIF(total, 0), 2)) AS avg_pct, "
            "COUNT(*) AS defaulters "
            "FROM per_student "
            "WHERE (present * 100.0) / NULLIF(total, 0) < :threshold"
        )

    metrics_row = db.execute(text(cte + metrics_sql), base_params).one_or_none()

    avg_pct = float(metrics_row[0]) if metrics_row and metrics_row[0] is not None else 0.0
    defaulters = int(metrics_row[1]) if metrics_row and metrics_row[1] is not None else 0

    rows = db.execute(
        text(
            cte
            + f"""
            SELECT
                reg_no,
                name,
                class_name,
                COALESCE(present, 0) AS present,
                COALESCE(absent, 0) AS absent,
                COALESCE(total, 0) AS total,
                ROUND((present * 100.0) / NULLIF(total, 0), 2) AS percentage
            FROM per_student
            {filtered_where}
            ORDER BY reg_no
            LIMIT :limit OFFSET :offset
            """
        ),
        base_params,
    ).all()

    out_rows = []
    for reg_no, name, cls, p, a, t, pct in rows:
        out_rows.append(
            {
                "reg_no": reg_no,
                "name": name,
                "class_name": cls,
                "present": int(p or 0),
                "absent": int(a or 0),
                "total": int(t or 0),
                "percentage": float(pct or 0.0),
            }
        )

    return {
        "meta": {"page": page, "page_size": page_size, "total_items": int(total_items)},
        "metrics": {
            "students": int(total_items),
            "avg_attendance_pct": round(avg_pct, 2),
            "defaulters": defaulters,
            "threshold": int(threshold),
        },
        "rows": out_rows,
    }


def get_subject_summary_for_class(
    db: Session,
    *,
    class_name: str,
    start: str | None = None,
    end: str | None = None,
    month: int | None = None,
    year: int | None = None,
):
    if start is not None and end is not None:
        date_filter_sql = "AND a.date BETWEEN :start AND :end"
        extra_params: dict[str, object] = {"start": start, "end": end}
    elif month is not None and year is not None:
        if not (1 <= int(month) <= 12):
            raise ValueError("Invalid month")
        date_filter_sql = (
            "AND CAST(strftime('%m', a.date) AS INTEGER) = :month "
            "AND CAST(strftime('%Y', a.date) AS INTEGER) = :year"
        )
        extra_params = {"month": int(month), "year": int(year)}
    else:
        date_filter_sql = ""
        extra_params = {}

    sql = f"""
    SELECT
        UPPER(TRIM(a.subject)) AS subject,
        SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS present,
        SUM(CASE WHEN a.status = 'A' THEN 1 ELSE 0 END) AS absent,
        COUNT(a.id) AS total
    FROM attendance a
    JOIN students s ON s.student_id = a.student_id
    WHERE UPPER(TRIM(s.class)) = UPPER(TRIM(:class_name))
      {date_filter_sql}
    GROUP BY UPPER(TRIM(a.subject))
    ORDER BY UPPER(TRIM(a.subject))
    """

    params: dict[str, object] = {"class_name": class_name, **extra_params}

    rows = db.execute(text(sql), params).all()
    out = []
    for subject, present, absent, total in rows:
        t = int(total or 0)
        p = int(present or 0)
        a = int(absent or 0)
        pct = round((p / t) * 100, 2) if t else 0.0
        out.append({"subject": subject or "", "present": p, "absent": a, "total": t, "percentage": pct})
    return out


def get_subject_attendance_summary(
    db: Session,
    *,
    subject: str,
    allowed_classes: list[str],
    threshold: int,
    page: int,
    page_size: int,
    class_name: str | None = None,
    start: str | None = None,
    end: str | None = None,
    month: int | None = None,
    year: int | None = None,
):
    subject_norm = normalize_subject(subject)
    if not subject_norm:
        raise ValueError("Subject is required")

    scoped_classes = [c for c in allowed_classes if c]
    if class_name:
        if class_name not in scoped_classes:
            raise ValueError("Requested class is not permitted for this subject")
        scoped_classes = [class_name]

    in_clause, in_params = _build_in_clause("cls", scoped_classes)

    if start is not None and end is not None:
        date_filter_sql = "AND a.date BETWEEN :start AND :end"
        extra_params: dict[str, object] = {"start": start, "end": end}
    elif month is not None and year is not None:
        if not (1 <= int(month) <= 12):
            raise ValueError("Invalid month")
        date_filter_sql = (
            "AND CAST(strftime('%m', a.date) AS INTEGER) = :month "
            "AND CAST(strftime('%Y', a.date) AS INTEGER) = :year"
        )
        extra_params = {"month": int(month), "year": int(year)}
    else:
        raise ValueError("A date range or month/year is required")

    page, page_size, offset = _coerce_pagination(page, page_size)

    cte = f"""
    WITH per_student AS (
        SELECT
            s.student_id AS student_id,
            s.reg_no AS reg_no,
            s.name AS name,
            s.class AS class_name,
            SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN a.status = 'A' THEN 1 ELSE 0 END) AS absent,
            COUNT(a.id) AS total
        FROM students s
        JOIN attendance a ON s.student_id = a.student_id
        WHERE UPPER(TRIM(a.subject)) = :subject
          AND UPPER(TRIM(s.class)) IN {in_clause}
          {date_filter_sql}
        GROUP BY s.student_id
        HAVING COUNT(a.id) > 0
    )
    """

    params: dict[str, object] = {
        "subject": subject_norm,
        "threshold": int(threshold),
        "limit": page_size,
        "offset": offset,
        **extra_params,
        **in_params,
    }

    total_items = (
        db.execute(text(cte + "SELECT COUNT(*) FROM per_student"), params).scalar() or 0
    )

    metrics_row = db.execute(
        text(
            cte
            + """
            SELECT
                AVG(ROUND((present * 100.0) / NULLIF(total, 0), 2)) AS avg_pct,
                SUM(CASE WHEN (present * 100.0) / NULLIF(total, 0) < :threshold THEN 1 ELSE 0 END) AS defaulters
            FROM per_student
            """
        ),
        params,
    ).one_or_none()

    avg_pct = float(metrics_row[0]) if metrics_row and metrics_row[0] is not None else 0.0
    defaulters = int(metrics_row[1]) if metrics_row and metrics_row[1] is not None else 0

    rows = db.execute(
        text(
            cte
            + """
            SELECT
                reg_no,
                name,
                class_name,
                COALESCE(present, 0) AS present,
                COALESCE(absent, 0) AS absent,
                COALESCE(total, 0) AS total,
                ROUND((present * 100.0) / NULLIF(total, 0), 2) AS percentage
            FROM per_student
            ORDER BY class_name, reg_no
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    ).all()

    out_rows = []
    for reg_no, name, cls, p, a, t, pct in rows:
        out_rows.append(
            {
                "reg_no": reg_no,
                "name": name,
                "class_name": cls,
                "present": int(p or 0),
                "absent": int(a or 0),
                "total": int(t or 0),
                "percentage": float(pct or 0.0),
            }
        )

    return {
        "subject": subject_norm,
        "classes": scoped_classes,
        "meta": {"page": page, "page_size": page_size, "total_items": int(total_items)},
        "metrics": {
            "students": int(total_items),
            "avg_attendance_pct": round(avg_pct, 2),
            "defaulters": defaulters,
            "threshold": int(threshold),
        },
        "rows": out_rows,
    }
