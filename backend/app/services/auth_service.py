from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..core.rbac import Role
from ..core.security import hash_password, verify_password
from ..models.tables import Admin, Staff, Student, StudentAuth


@dataclass(frozen=True)
class AuthResult:
    role: Role
    subject: dict


def _sanitize_reg_no(value: str) -> str:
    # Mirrors app.py: alnum-only, then strip
    return "".join(ch for ch in value if ch.isalnum()).strip()


def _sanitize_student_access(value: str) -> str:
    """Sanitize and normalize student access key (DOB).
    Handles multiple formats: DDMMYYYY, DD.MM.YYYY, DD-MM-YYYY, DD/MM/YYYY
    Returns normalized format: DDMMYYYY (digits only)
    """
    normalized = (value or "").strip()
    # Remove common separators
    normalized = normalized.replace(".", "").replace("-", "").replace("/", "")
    # Keep only digits
    normalized = "".join(ch for ch in normalized if ch.isdigit())
    return normalized


def authenticate_admin(db: Session, username: str, password: str) -> AuthResult | None:
    row = db.execute(select(Admin).where(Admin.username == username)).scalar_one_or_none()
    if not row:
        return None

    if not verify_password(password, row.password):
        return None

    # Hybrid upgrade: if legacy plaintext matched, rehash & store
    if row.password is not None and not row.password.startswith("$2"):
        row.password = hash_password(password)
        db.add(row)
        db.commit()

    return AuthResult(
        role=Role.ADMIN,
        subject={"role": Role.ADMIN, "admin_id": row.id, "username": row.username},
    )


def authenticate_faculty(db: Session, username: str, password: str) -> AuthResult | None:
    row = db.execute(select(Staff).where(Staff.username == username)).scalar_one_or_none()
    if not row:
        return None

    if not verify_password(password, row.password):
        return None

    if row.password is not None and not row.password.startswith("$2"):
        row.password = hash_password(password)
        db.add(row)
        db.commit()

    return AuthResult(
        role=Role.FACULTY,
        subject={"role": Role.FACULTY, "staff_id": row.id, "username": row.username},
    )


def authenticate_student(db: Session, reg_no: str, access_key: str) -> AuthResult | None:
    reg_no_s = _sanitize_reg_no(reg_no)
    access_s = _sanitize_student_access(access_key)
    if not reg_no_s or not access_s:
        return None

    auth = db.execute(select(StudentAuth).where(StudentAuth.reg_no == reg_no_s)).scalar_one_or_none()
    if not auth:
        return None

    # Normalize stored DOB as well (remove separators, keep only digits)
    stored_dob = _sanitize_student_access(auth.dob or "")
    if stored_dob != access_s:
        return None

    # Some legacy datasets contain duplicate reg_no rows; do not crash login.
    # Pick a deterministic first row (lowest student_id).
    student = (
        db.execute(
            select(Student)
            .where(Student.reg_no == reg_no_s)
            .order_by(Student.student_id.asc())
        )
        .scalars()
        .first()
    )
    if not student:
        # Mirrors Streamlit: "Student profile not found"
        return None

    return AuthResult(
        role=Role.STUDENT,
        subject={"role": Role.STUDENT, "student_id": student.student_id, "reg_no": reg_no_s},
    )
