from __future__ import annotations

import sys
import tempfile
from pathlib import Path
from typing import List
import csv
import io

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import func, delete, text

from ..core.rbac import Role
from ..dependencies import DbSession, require_roles
from ..schemas.auth import Principal
from ..services.faculty_service import get_faculty_staff_row
from ..services.imports_service import (
    import_student_auth,
    import_students,
    import_timetable,
)
from ..services.utils import normalize_subject
from ..models.tables import Timetable, Student


router = APIRouter(prefix="/imports", tags=["imports"])


# ── Pydantic Models ──────────────────────────────────────────────────────

class TimetableRowData(BaseModel):
    day: str
    period: int | str
    subject: str
    location: str | None = None


class TimetableJsonPayload(BaseModel):
    rows: List[TimetableRowData]


def _require_coordinator(db: DbSession, principal: Principal) -> str:
    staff = get_faculty_staff_row(db, principal.username or "")
    if not staff or not staff.class_name:
        raise HTTPException(status_code=403, detail="Staff class not assigned")
    return staff.class_name


# ── CSV / XLSX upload endpoints ──────────────────────────────────────────────

@router.post("/students-csv")
async def students_csv(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    file: UploadFile = File(...),
):
    staff_class = _require_coordinator(db, principal)
    content = await file.read()
    filename = file.filename or "data.csv"
    try:
        added, skipped, columns = import_students(db, staff_class, content, filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {"added": added, "skipped_duplicates": skipped, "columns": columns, "class_name": staff_class}


@router.post("/timetable-csv")
async def timetable_csv(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    file: UploadFile = File(...),
):
    staff_class = _require_coordinator(db, principal)
    content = await file.read()
    filename = file.filename or "data.csv"
    try:
        added, columns = import_timetable(db, staff_class, content, filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {"added": added, "columns": columns, "class_name": staff_class}


@router.post("/student-auth-csv")
async def student_auth_csv(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    file: UploadFile = File(...),
):
    _ = _require_coordinator(db, principal)
    content = await file.read()
    filename = file.filename or "data.csv"
    try:
        added, skipped, columns = import_student_auth(db, content, filename)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return {
        "added": added,
        "skipped_invalid_auth": skipped,
        "skipped_invalid_dob": skipped,
        "columns": columns,
    }




# ── JSON timetable save (for human-in-the-loop) ─────────────────────────────

@router.post("/timetable-json")
async def timetable_json(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
    payload: TimetableJsonPayload = None,
):
    """
    Save user-edited timetable entries to the database.
    Called after PDF extraction and user review/editing.
    """
    staff_class = _require_coordinator(db, principal)
    
    if not payload or not payload.rows:
        raise HTTPException(status_code=400, detail="No timetable rows provided")
    
    try:
        added = 0
        for row in payload.rows:
            # Convert period to int if it's a string
            period = int(row.period) if isinstance(row.period, str) else row.period
            
            db.add(Timetable(
                class_name=staff_class,
                day=row.day.strip(),
                period=period,
                subject=normalize_subject(row.subject),
            ))
            added += 1
        
        db.commit()
        return {
            "added": added,
            "class_name": staff_class,
            "message": f"Successfully saved {added} timetable entries",
        }
    except ValueError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"Invalid data format: {str(exc)}")
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to save timetable: {str(exc)}")


# ── Template download ───────────────────────────────────────────────────────

TEMPLATES = {
    "students": {
        "filename": "students_master_template.csv",
        "content": "reg_no,name,email,phone_number,dob\n21CS001,Alice Johnson,alice@example.com,9876543210,2003-05-15\n21CS002,Bob Smith,bob@example.com,9876543211,2003-08-22\n",
    },
    "timetable": {
        "filename": "timetable_template.csv",
        "content": "class,day,period,subject_name_to_be_displayed,actual_subjects,location\nMC1,Monday,1,Mandatory Course-I,MANAGEMENT ELECTIVE,A205\nMC1,Monday,2,Core Database,DBMS,A206\nMC1,Monday,3,Programming-I,JAVA,A207\nMC1,Monday,4,Break,,\nMC1,Monday,5,Humanities Electives,GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE,A203 / A204 / A205\nMC1,Monday,6,Media & Cognition,MULTIMEDIA AND ANIMATION / COGNITIVE SCIENCE,A303 / A305\nMC1,Monday,7,Algorithms,DSA,A210\nMC1,Monday,8,Discrete Systems,DISCRETE MATH,A211\nMC1,Tuesday,1,Mandatory Course-I,MANAGEMENT ELECTIVE,A205\nMC1,Tuesday,2,Core Database,DBMS,A206\nMC1,Tuesday,3,Web Development,JAVA / WEB DEVELOPMENT,A207 / A208\nMC1,Tuesday,4,Break,,\nMC1,Tuesday,5,Humanities Electives,GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE,A203 / A204 / A205\nMC1,Tuesday,6,Scripting Languages,PYTHON,A209\nMC1,Tuesday,7,Algorithms,DSA,A210\nMC1,Tuesday,8,Discrete Systems,DISCRETE MATH,A211\nMC1,Wednesday,1,Mandatory Course-I,MANAGEMENT ELECTIVE,A205\nMC1,Wednesday,2,Core Database,DBMS,A206\nMC1,Wednesday,3,Programming-I,JAVA,A207\nMC1,Wednesday,4,Break,,\nMC1,Wednesday,5,Humanities Electives,GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE,A203 / A204 / A205\nMC1,Wednesday,6,Media & Cognition,MULTIMEDIA AND ANIMATION / COGNITIVE SCIENCE,A303 / A305\nMC1,Wednesday,7,Algorithms,DSA,A210\nMC1,Wednesday,8,Discrete Systems,DISCRETE MATH,A211\nMC1,Thursday,1,Mandatory Course-I,MANAGEMENT ELECTIVE,A205\nMC1,Thursday,2,Database Design,DBMS / DATABASE DESIGN,A206 / A207\nMC1,Thursday,3,Programming-I,JAVA,A207\nMC1,Thursday,4,Break,,\nMC1,Thursday,5,Humanities Electives,GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE,A203 / A204 / A205\nMC1,Thursday,6,Media & Cognition,MULTIMEDIA AND ANIMATION / COGNITIVE SCIENCE,A303 / A305\nMC1,Thursday,7,Algorithms,DSA,A210\nMC1,Thursday,8,Final Project,PROJECT,A301\nMC1,Friday,1,Mandatory Course-I,MANAGEMENT ELECTIVE,A205\nMC1,Friday,2,Core Database,DBMS,A206\nMC1,Friday,3,Web Development,JAVA / WEB DEVELOPMENT,A207 / A208\nMC1,Friday,4,Break,,\nMC1,Friday,5,Humanities Electives,GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE,A203 / A204 / A205\nMC1,Friday,6,Media & Cognition,MULTIMEDIA AND ANIMATION / COGNITIVE SCIENCE,A303 / A305\nMC1,Friday,7,Algorithms,DSA,A210\nMC1,Friday,8,Final Project,PROJECT,A301\nCSE-A,Monday,1,Data Structures,DATA STRUCTURES,A101\nCSE-A,Monday,2,Operating Systems,OPERATING SYSTEMS,A102\nCSE-A,Monday,3,Networks & Design,COMPUTER NETWORKS / SYSTEM DESIGN,A103 / A104\nCSE-A,Monday,4,Break,,\nCSE-A,Monday,5,Database Systems,DATABASE SYSTEMS,A105\nCSE-A,Monday,6,Web Technologies,WEB TECHNOLOGIES,A106\nCSE-A,Monday,7,Artificial Intelligence,ARTIFICIAL INTELLIGENCE,A107\nCSE-A,Monday,8,Project Lab,PROJECT LAB,A108\nCSE-A,Tuesday,1,Data Structures,DATA STRUCTURES,A101\nCSE-A,Tuesday,2,Operating Systems,OPERATING SYSTEMS,A102\nCSE-A,Tuesday,3,Networks & Design,COMPUTER NETWORKS / SYSTEM DESIGN,A103 / A104\nCSE-A,Tuesday,4,Break,,\nCSE-A,Tuesday,5,Database Systems,DATABASE SYSTEMS,A105\nCSE-A,Tuesday,6,Web Technologies,WEB TECHNOLOGIES,A106\nCSE-A,Tuesday,7,Artificial Intelligence,ARTIFICIAL INTELLIGENCE,A107\nCSE-A,Tuesday,8,Project Lab,PROJECT LAB,A108\n",
    },
    "student-auth": {
        "filename": "student_auth_template.csv",
        "content": "reg_no,dob\n21CS001,2003-05-15\n21CS002,2003-08-22\n",
    },
}


@router.get("/template/{kind}")
async def download_template(kind: str):
    tpl = TEMPLATES.get(kind)
    if not tpl:
        raise HTTPException(status_code=404, detail=f"Unknown template: {kind}. Use: {', '.join(TEMPLATES)}")

    from io import BytesIO

    return StreamingResponse(
        BytesIO(tpl["content"].encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{tpl["filename"]}"'},
    )


# ── Delete endpoints ────────────────────────────────────────────────────────

@router.delete("/delete-students")
async def delete_students(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    """Delete all students for the faculty's assigned class."""
    staff_class = _require_coordinator(db, principal)
    
    stmt = delete(Student).where(
        func.upper(func.trim(Student.class_name)) == func.upper(func.trim(staff_class))
    )
    result = db.execute(stmt)
    db.commit()
    
    return {"deleted": result.rowcount, "class_name": staff_class}


@router.delete("/delete-timetable")
async def delete_timetable(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    """Delete all timetable entries for the faculty's assigned class."""
    staff_class = _require_coordinator(db, principal)
    
    stmt = delete(Timetable).where(
        func.upper(func.trim(Timetable.class_name)) == func.upper(func.trim(staff_class))
    )
    result = db.execute(stmt)
    db.commit()
    
    return {"deleted": result.rowcount, "class_name": staff_class}


@router.get("/export-students")
def export_students(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    staff_class = _require_coordinator(db, principal)
    rows = db.execute(
        text('SELECT reg_no, name, email, phone_number FROM students WHERE LOWER("class") = LOWER(:c)'),
        {"c": staff_class}
    ).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["reg_no", "name", "email", "phone_number"])
    for row in rows:
        writer.writerow([row[0], row[1], row[2] or "", row[3] or ""])
    
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{staff_class}_students.csv"'}
    )


@router.get("/export-timetable")
def export_timetable(
    db: DbSession,
    principal: Principal = Depends(require_roles(Role.FACULTY)),
):
    staff_class = _require_coordinator(db, principal)
    rows = db.execute(
        text('SELECT day, period, subject, location, display_subject FROM timetable WHERE LOWER("class") = LOWER(:c) ORDER BY day, period'),
        {"c": staff_class}
    ).fetchall()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["day", "period", "subject", "location", "display_subject"])
    for row in rows:
        writer.writerow([row[0], row[1], row[2], row[3] or "", row[4] or ""])
    
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{staff_class}_timetable.csv"'}
    )

