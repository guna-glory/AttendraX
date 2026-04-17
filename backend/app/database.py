from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy import event
from sqlalchemy.orm import DeclarativeBase, sessionmaker


# NOTE: Phase 3 requirement: preserve existing SQLite schema exactly.
# We connect to the existing DB file and DO NOT auto-create/modify tables.


def _default_sqlite_url() -> str:
    # Resolve relative to repository root at runtime.
    # (backend/app/database.py -> repo root is 2 levels up)
    repo_root = Path(__file__).resolve().parents[2]
    db_path = repo_root / "attendance.db"
    return f"sqlite:///{db_path.as_posix()}"


SQLALCHEMY_DATABASE_URL = _default_sqlite_url()

# SQLite needs check_same_thread=False for FastAPI (multi-threaded request handling)
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
    # Enforce FK constraints per-connection (SQLite default is OFF).
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys = ON")
    cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
