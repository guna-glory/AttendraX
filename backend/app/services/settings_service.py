from __future__ import annotations

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from ..models.tables import AppSetting, FacultySetting


def load_all_settings(db: Session) -> dict[str, str]:
    rows = db.execute(select(AppSetting)).scalars().all()
    return {r.key: (r.value or "") for r in rows}


def set_setting(db: Session, key: str, value: str) -> None:
    existing = db.get(AppSetting, key)
    if existing:
        existing.value = value
        db.add(existing)
    else:
        db.add(AppSetting(key=key, value=value))
    db.commit()


# Faculty-specific settings
def load_faculty_settings(db: Session, faculty_username: str) -> dict[str, str]:
    rows = db.execute(
        select(FacultySetting).where(FacultySetting.faculty_username == faculty_username)
    ).scalars().all()
    return {r.key: (r.value or "") for r in rows}


def set_faculty_setting(db: Session, faculty_username: str, key: str, value: str) -> None:
    existing = db.execute(
        select(FacultySetting).where(
            and_(FacultySetting.faculty_username == faculty_username, FacultySetting.key == key)
        )
    ).scalar_one_or_none()
    
    if existing:
        existing.value = value
        db.add(existing)
    else:
        db.add(FacultySetting(faculty_username=faculty_username, key=key, value=value))
    db.commit()


def ensure_default_settings(db: Session) -> None:
    # Mirrors defaults embedded in app.py session hydration
    defaults: dict[str, str] = {
        "class_name": "AI&DS",
        "semester": "Sem 5",
        "academic_year": "2024–2025",
        "total_periods": "8",
        "min_attendance": "75",
        "allow_same_day_edit": "True",
        "auto_advance": "True",
        "default_landing": "Home",
        "show_charts": "True",
    }

    existing = load_all_settings(db)
    changed = False
    for k, v in defaults.items():
        if k not in existing:
            db.add(AppSetting(key=k, value=v))
            changed = True
    if changed:
        db.commit()
