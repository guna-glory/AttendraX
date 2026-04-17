from __future__ import annotations

from pydantic import BaseModel, Field

from ..core.rbac import Role


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class FacultyLoginRequest(BaseModel):
    username: str
    password: str


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class StudentLoginRequest(BaseModel):
    reg_no: str = Field(..., description="Registration number (any format; server will sanitize)")
    password: str | None = Field(None, description="Student access password from student_auth CSV")
    dob: str | None = Field(None, description="Legacy field; treated as password if password is absent")


class Principal(BaseModel):
    role: Role
    # Only one of these will be populated depending on role
    admin_id: int | None = None
    staff_id: int | None = None
    student_id: int | None = None

    username: str | None = None  # for admin/faculty
    reg_no: str | None = None  # for student
