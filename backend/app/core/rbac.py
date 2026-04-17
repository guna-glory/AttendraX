from __future__ import annotations

from enum import StrEnum


class Role(StrEnum):
    ADMIN = "admin"
    FACULTY = "faculty"
    STUDENT = "student"
