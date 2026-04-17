from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from ..core.security import create_access_token
from ..dependencies import DbSession, get_current_principal
from ..schemas.auth import (
    AdminLoginRequest,
    FacultyLoginRequest,
    StudentLoginRequest,
    TokenResponse,
    Principal,
)
from ..services.auth_service import authenticate_admin, authenticate_faculty, authenticate_student


router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/faculty/login", response_model=TokenResponse)
def faculty_login(payload: FacultyLoginRequest, db: DbSession):
    result = authenticate_faculty(db, payload.username, payload.password)
    if not result:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Username or Password")

    token = create_access_token(subject=result.subject)
    return TokenResponse(access_token=token)


@router.post("/admin/login", response_model=TokenResponse)
def admin_login(payload: AdminLoginRequest, db: DbSession):
    result = authenticate_admin(db, payload.username, payload.password)
    if not result:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid admin credentials")

    token = create_access_token(subject=result.subject)
    return TokenResponse(access_token=token)


@router.post("/student/login", response_model=TokenResponse)
def student_login(payload: StudentLoginRequest, db: DbSession):
    access_key = (payload.password or payload.dob or "").strip()
    result = authenticate_student(db, payload.reg_no, access_key)
    if not result:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Register Number or Password")

    token = create_access_token(subject=result.subject)
    return TokenResponse(access_token=token)


@router.get("/me", response_model=Principal)
def get_current_user(principal: Principal = Depends(get_current_principal)):
    """Get the current authenticated principal from the JWT token."""
    return principal
