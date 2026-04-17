from __future__ import annotations

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .core.rbac import Role
from .core.security import decode_token
from .database import get_db
from .schemas.auth import Principal


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/faculty/login")


def get_current_principal(
    token: Annotated[str, Depends(oauth2_scheme)],
) -> Principal:
    try:
        payload = decode_token(token)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )

    data = payload.get("data")
    if not isinstance(data, dict):
        raise HTTPException(status_code=401, detail="Invalid token data")

    role_value = data.get("role")
    try:
        role = Role(role_value)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token role")

    return Principal(
        role=role,
        admin_id=data.get("admin_id"),
        staff_id=data.get("staff_id"),
        student_id=data.get("student_id"),
        username=data.get("username"),
        reg_no=data.get("reg_no"),
    )


def require_roles(*allowed: Role) -> Callable:
    allowed_set = set(allowed)

    def _dep(principal: Annotated[Principal, Depends(get_current_principal)]) -> Principal:
        if principal.role not in allowed_set:
            raise HTTPException(status_code=403, detail="Forbidden")
        return principal

    return _dep


DbSession = Annotated[Session, Depends(get_db)]
