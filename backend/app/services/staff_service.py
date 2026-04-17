from __future__ import annotations

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models.tables import Staff


def list_staff(db: Session) -> list[Staff]:
    return db.execute(select(Staff).order_by(Staff.username)).scalars().all()


def add_staff(db: Session, username: str, password: str, class_name: str | None) -> bool:
    # Preserve current behavior: plaintext stored initially (bcrypt upgrade happens on login)
    staff = Staff(username=username, password=password, class_name=class_name)
    db.add(staff)
    try:
        db.commit()
        return True
    except IntegrityError:
        db.rollback()
        return False


def update_staff(db: Session, username: str, *, new_password: str | None, new_class: str | None) -> None:
    row = db.execute(select(Staff).where(Staff.username == username)).scalar_one_or_none()
    if not row:
        return

    if new_password:
        # Preserve current UI behavior: allows reset; store as plaintext and upgrade on next login.
        row.password = new_password
    if new_class is not None:
        row.class_name = new_class

    db.add(row)
    db.commit()


def delete_staff(db: Session, username: str) -> None:
    db.execute(delete(Staff).where(Staff.username == username))
    db.commit()
