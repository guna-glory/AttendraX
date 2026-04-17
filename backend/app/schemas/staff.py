from __future__ import annotations

from pydantic import BaseModel


class StaffRow(BaseModel):
    username: str
    class_name: str | None = None


class StaffCreateRequest(BaseModel):
    username: str
    password: str
    class_name: str | None = None


class StaffUpdateRequest(BaseModel):
    new_password: str | None = None
    new_class: str | None = None
