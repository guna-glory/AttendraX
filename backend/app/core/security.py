from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
from jose import JWTError, jwt

from .config import settings


def is_bcrypt_hash(value: str | None) -> bool:
    if not value:
        return False
    # passlib bcrypt hashes typically start with $2b$, $2a$, or $2y$
    return value.startswith("$2")


def hash_password(plain_password: str) -> str:
    hashed = bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(plain_password: str, stored_password: str | None) -> bool:
    if stored_password is None:
        return False

    if is_bcrypt_hash(stored_password):
        try:
            return bcrypt.checkpw(
                plain_password.encode("utf-8"),
                stored_password.encode("utf-8"),
            )
        except ValueError:
            return False

    # Legacy behavior: passwords are stored in plaintext in SQLite.
    return plain_password == stored_password


def create_access_token(*, subject: dict[str, Any], expires_minutes: int | None = None) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=(expires_minutes or settings.access_token_exp_minutes))

    role = subject.get("role")
    # jose expects 'sub' to be a string
    # Handle both string and Role enum comparisons
    role_str = str(role).lower() if role else ""
    if "admin" in role_str:
        sub = f"admin:{subject.get('admin_id', '')}"
    elif "faculty" in role_str:
        sub = f"faculty:{subject.get('staff_id', '')}"
    elif "student" in role_str:
        sub = f"student:{subject.get('student_id', '')}"
    else:
        sub = "unknown"

    payload: dict[str, Any] = {
        "sub": sub,
        "data": subject,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }

    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except JWTError as exc:
        raise ValueError("Invalid token") from exc

    if not isinstance(payload.get("sub"), str):
        raise ValueError("Invalid token subject")

    data = payload.get("data")
    if not isinstance(data, dict):
        raise ValueError("Invalid token data")

    return payload
