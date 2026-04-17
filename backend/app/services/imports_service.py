from __future__ import annotations

import csv
from io import BytesIO, StringIO

from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from ..models.tables import Student, StudentAuth, Timetable
from .utils import normalize_subject


# ---------------------------------------------------------------------------
# File parsing helpers (CSV + XLSX)
# ---------------------------------------------------------------------------

def parse_csv(content: bytes) -> tuple[list[str], list[dict[str, str]]]:
    text = content.decode("utf-8", errors="replace")
    reader = csv.DictReader(StringIO(text))
    if reader.fieldnames is None:
        return [], []

    columns = [c.strip().lower() for c in reader.fieldnames]
    rows: list[dict[str, str]] = []

    for r in reader:
        row: dict[str, str] = {}
        for k, v in r.items():
            if k is None:
                continue
            row[k.strip().lower()] = (v or "").strip()
        rows.append(row)

    return columns, rows


def parse_xlsx(content: bytes) -> tuple[list[str], list[dict[str, str]]]:
    """Parse an Excel .xlsx file into the same (columns, rows) format."""
    from openpyxl import load_workbook

    wb = load_workbook(filename=BytesIO(content), read_only=True, data_only=True)
    ws = wb.active
    if ws is None:
        return [], []

    all_rows = list(ws.iter_rows(values_only=True))
    wb.close()

    if not all_rows:
        return [], []

    # First row = header
    columns = [str(c).strip().lower() for c in all_rows[0] if c is not None]
    rows: list[dict[str, str]] = []

    for raw_row in all_rows[1:]:
        row: dict[str, str] = {}
        for idx, val in enumerate(raw_row):
            if idx < len(columns):
                row[columns[idx]] = str(val).strip() if val is not None else ""
        rows.append(row)

    return columns, rows


def parse_file(content: bytes, filename: str) -> tuple[list[str], list[dict[str, str]]]:
    """Auto-detect CSV vs XLSX by filename extension."""
    if filename.lower().endswith(".xlsx"):
        return parse_xlsx(content)
    return parse_csv(content)


# ---------------------------------------------------------------------------
# Import functions
# ---------------------------------------------------------------------------

def import_students(db: Session, class_name: str, content: bytes, filename: str = "data.csv") -> tuple[int, int, list[str]]:
    columns, rows = parse_file(content, filename)
    required = {"reg_no", "name"}
    if not required.issubset(set(columns)):
        missing = sorted(required - set(columns))
        raise ValueError(f"Missing required columns: {', '.join(missing)}")

    added = 0
    skipped = 0

    for r in rows:
        reg_no = str(r.get("reg_no", "")).strip()
        name = str(r.get("name", "")).strip()
        if not reg_no or not name:
            continue

        exists = db.execute(
            select(Student.student_id).where(
                Student.reg_no == reg_no,
                func.upper(func.trim(Student.class_name)) == func.upper(func.trim(class_name)),
            )
        ).first()

        if exists:
            skipped += 1
            continue

        # Extract optional fields
        email = str(r.get("email", "")).strip() or None
        phone_number = str(r.get("phone_number", "") or r.get("phone", "")).strip() or None
        dob = str(r.get("dob", "")).strip() or None

        # Create student record
        db.add(Student(
            reg_no=reg_no,
            name=name,
            class_name=class_name,
            class_id=None,
            email=email,
            phone_number=phone_number,
        ))
        db.commit()

        # If DOB is provided, create/update StudentAuth record
        if dob:
            existing_auth = db.get(StudentAuth, reg_no)
            if existing_auth:
                existing_auth.dob = dob
                db.add(existing_auth)
            else:
                db.add(StudentAuth(reg_no=reg_no, dob=dob))
            db.commit()

        added += 1

    return added, skipped, columns


def import_timetable(db: Session, class_name: str, content: bytes, filename: str = "data.csv") -> tuple[int, list[str]]:
    columns, rows = parse_file(content, filename)
    
    # Support both old format (subject) and new format (subject_name_to_be_displayed, actual_subjects)
    has_new_format = "actual_subjects" in columns
    has_old_format = "subject" in columns
    
    if not has_new_format and not has_old_format:
        raise ValueError("Missing required column: use either 'subject' (old format) or 'actual_subjects' (new format)")
    
    required_old = {"day", "period"}
    if not required_old.issubset(set(columns)):
        missing = sorted(required_old - set(columns))
        raise ValueError(f"Missing required columns: {', '.join(missing)}")

    added = 0
    for r in rows:
        # Always use the passed class_name parameter (coordinator's assigned class)
        # Ignore CSV class column as it typically contains subject abbreviations
        actual_class = class_name
        
        day = str(r.get("day", "")).strip()
        period_raw = str(r.get("period", "")).strip()
        
        # Determine subject and display_subject based on format
        if has_new_format:
            # New format: actual_subjects -> subject, subject_name_to_be_displayed -> display_subject
            subject = str(r.get("actual_subjects", "")).strip()
            display_subject = str(r.get("subject_name_to_be_displayed", "")).strip() or None
        else:
            # Old format: subject -> subject, no display_subject
            subject = str(r.get("subject", "")).strip()
            display_subject = None
        
        location = str(r.get("location", "")).strip() if "location" in columns else None
        
        if not day or not period_raw or not subject:
            continue

        try:
            period = int(period_raw)
        except ValueError:
            continue

        # Check if this exact entry already exists to prevent duplicates
        normalized_subject = normalize_subject(subject)
        existing = db.execute(
            select(Timetable).where(
                and_(
                    func.lower(func.trim(Timetable.class_name)) == func.lower(func.trim(actual_class)),
                    func.lower(Timetable.day) == func.lower(day),
                    Timetable.period == period,
                    func.lower(func.trim(Timetable.subject)) == func.lower(func.trim(normalized_subject))
                )
            )
        ).first()
        
        # If exact entry exists, skip it (don't duplicate)
        if existing:
            continue

        db.add(Timetable(
            class_name=actual_class, 
            day=day, 
            period=period, 
            subject=normalized_subject,
            display_subject=display_subject,
            location=location if location else None
        ))
        db.commit()
        added += 1

    return added, columns


def import_student_auth(db: Session, content: bytes, filename: str = "data.csv") -> tuple[int, int, list[str]]:
    columns, rows = parse_file(content, filename)
    column_set = {str(c).strip().lower() for c in columns}
    if "reg_no" not in column_set:
        raise ValueError("Missing required column: reg_no")
    if not ({"password", "access", "dob"} & column_set):
        raise ValueError("Missing required auth column: use one of password, access, or dob")

    added = 0
    skipped = 0

    for r in rows:
        reg_no = str(r.get("reg_no", "")).strip()
        access_raw = str(r.get("password", "") or r.get("access", "") or r.get("dob", "")).strip()
        if not reg_no or not access_raw:
            continue

        existing = db.get(StudentAuth, reg_no)
        if existing:
            existing.dob = access_raw
            db.add(existing)
        else:
            db.add(StudentAuth(reg_no=reg_no, dob=access_raw))

        db.commit()
        added += 1

    return added, skipped, columns


# Backward-compatible aliases so other code that imports the old names still works
import_students_csv = import_students
import_timetable_csv = import_timetable
import_student_auth_csv = import_student_auth
