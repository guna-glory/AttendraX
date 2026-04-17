from __future__ import annotations

import logging
from sqlalchemy import select, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker
from .models.tables import Admin
from .core.security import hash_password

logger = logging.getLogger(__name__)


def apply_integrity_migrations(engine: Engine) -> None:
    """Apply idempotent integrity upgrades to the existing SQLite file.

    This is intentionally conservative:
    - No table rebuilds.
    - No API/schema contract changes.
    - Uses triggers/indexes to enforce integrity for future writes.
    """

    statements: list[str] = [
        "PRAGMA foreign_keys = ON",
        # Departments + default
        """
        CREATE TABLE IF NOT EXISTS departments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL CHECK(length(trim(name)) > 0)
        )
        """,
        "INSERT OR IGNORE INTO departments (id, name) VALUES (1, 'GENERAL')",
        # Add classes.department_id when missing
        "ALTER TABLE classes ADD COLUMN department_id INTEGER",
    ]

    # Run in a single transaction; ignore 'duplicate column' on older DBs.
    with engine.begin() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys = ON")
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS departments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL CHECK(length(trim(name)) > 0)
            )
            """
        )
        conn.exec_driver_sql("INSERT OR IGNORE INTO departments (id, name) VALUES (1, 'GENERAL')")

        # Create base auth and core tables if they don't exist (preserves existing schema)
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS admin (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS staff (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE,
                password TEXT,
                class_name TEXT
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS classes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT UNIQUE NOT NULL
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS students (
                student_id INTEGER PRIMARY KEY AUTOINCREMENT,
                reg_no TEXT NOT NULL,
                name TEXT NOT NULL,
                class TEXT NOT NULL,
                class_id INTEGER,
                email TEXT,
                phone_number TEXT
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS student_auth (
                reg_no TEXT PRIMARY KEY,
                dob TEXT NOT NULL
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS timetable (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                class TEXT,
                day TEXT,
                period INTEGER,
                subject TEXT,
                location TEXT
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS attendance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                student_id INTEGER,
                class_id INTEGER,
                subject TEXT,
                subject_faculty_id INTEGER,
                date TEXT,
                period INTEGER,
                status TEXT,
                UNIQUE(student_id, date, period)
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS faculty_subjects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                faculty_username TEXT NOT NULL,
                class_name TEXT NOT NULL,
                subject TEXT NOT NULL,
                UNIQUE(faculty_username, class_name, subject)
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS faculty_subject_groups (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                faculty_username TEXT NOT NULL,
                class_name TEXT NOT NULL,
                subject TEXT NOT NULL,
                student_id INTEGER NOT NULL,
                UNIQUE(faculty_username, class_name, subject, student_id)
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS subject_faculty_map (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                class_id INTEGER,
                subject TEXT,
                faculty_id INTEGER,
                UNIQUE(class_id, subject)
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS faculty_settings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                faculty_username TEXT NOT NULL,
                key TEXT NOT NULL,
                value TEXT,
                UNIQUE(faculty_username, key)
            )
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT
            )
            """
        )

        try:
            conn.exec_driver_sql("ALTER TABLE classes ADD COLUMN department_id INTEGER")
        except Exception:
            # Likely 'duplicate column name: department_id'
            pass

        # Add location column to timetable if it doesn't exist
        try:
            conn.exec_driver_sql("ALTER TABLE timetable ADD COLUMN location TEXT")
        except Exception:
            # Likely 'duplicate column name: location'
            pass

        # Add display_subject column to timetable if it doesn't exist
        try:
            conn.exec_driver_sql("ALTER TABLE timetable ADD COLUMN display_subject TEXT")
        except Exception:
            # Likely 'duplicate column name: display_subject'
            pass

        # Add email and phone_number columns to students table if they don't exist
        try:
            conn.exec_driver_sql("ALTER TABLE students ADD COLUMN email TEXT")
        except Exception:
            # Likely 'duplicate column name: email'
            pass

        try:
            conn.exec_driver_sql("ALTER TABLE students ADD COLUMN phone_number TEXT")
        except Exception:
            # Likely 'duplicate column name: phone_number'
            pass

        # Backfill + defaults/triggers
        conn.exec_driver_sql(
            """
            UPDATE classes
            SET department_id = (SELECT id FROM departments ORDER BY id LIMIT 1)
            WHERE department_id IS NULL
            """
        )

        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_classes_department_default
            AFTER INSERT ON classes
            WHEN NEW.department_id IS NULL
            BEGIN
                UPDATE classes
                SET department_id = (SELECT id FROM departments ORDER BY id LIMIT 1)
                WHERE id = NEW.id;
            END;
            """
        )

        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_classes_department_fk_ins
            BEFORE INSERT ON classes
            WHEN NEW.department_id IS NOT NULL
             AND (SELECT 1 FROM departments WHERE id = NEW.department_id) IS NULL
            BEGIN
                SELECT RAISE(ABORT, 'Invalid department_id');
            END;
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_classes_department_fk_upd
            BEFORE UPDATE OF department_id ON classes
            WHEN NEW.department_id IS NOT NULL
             AND (SELECT 1 FROM departments WHERE id = NEW.department_id) IS NULL
            BEGIN
                SELECT RAISE(ABORT, 'Invalid department_id');
            END;
            """
        )

        # Guards
        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_attendance_guard_ins
            BEFORE INSERT ON attendance
            WHEN NEW.status IS NULL
              OR NEW.status NOT IN ('P','A')
              OR NEW.period IS NULL
              OR NEW.period < 1
              OR NEW.date IS NULL
              OR length(trim(NEW.date)) = 0
              OR (NEW.student_id IS NOT NULL AND (SELECT 1 FROM students WHERE student_id = NEW.student_id) IS NULL)
              OR (NEW.class_id IS NOT NULL AND (SELECT 1 FROM classes WHERE id = NEW.class_id) IS NULL)
            BEGIN
                SELECT RAISE(ABORT, 'Invalid attendance record');
            END;
            """
        )
        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_attendance_guard_upd
            BEFORE UPDATE ON attendance
            WHEN NEW.status IS NULL
              OR NEW.status NOT IN ('P','A')
              OR NEW.period IS NULL
              OR NEW.period < 1
              OR NEW.date IS NULL
              OR length(trim(NEW.date)) = 0
              OR (NEW.student_id IS NOT NULL AND (SELECT 1 FROM students WHERE student_id = NEW.student_id) IS NULL)
              OR (NEW.class_id IS NOT NULL AND (SELECT 1 FROM classes WHERE id = NEW.class_id) IS NULL)
            BEGIN
                SELECT RAISE(ABORT, 'Invalid attendance record');
            END;
            """
        )

        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_timetable_guard_ins
            BEFORE INSERT ON timetable
            WHEN NEW.period IS NULL
              OR NEW.period < 1
              OR NEW.day IS NULL
              OR length(trim(NEW.day)) = 0
              OR NEW.subject IS NULL
              OR length(trim(NEW.subject)) = 0
              OR NEW.class IS NULL
              OR length(trim(NEW.class)) = 0
            BEGIN
                SELECT RAISE(ABORT, 'Invalid timetable record');
            END;
            """
        )

        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_faculty_subject_groups_guard_ins
            BEFORE INSERT ON faculty_subject_groups
            WHEN NEW.student_id IS NULL
              OR (SELECT 1 FROM students WHERE student_id = NEW.student_id) IS NULL
            BEGIN
                SELECT RAISE(ABORT, 'Invalid faculty_subject_groups record');
            END;
            """
        )

        conn.exec_driver_sql(
            """
            CREATE TRIGGER IF NOT EXISTS trg_subject_faculty_map_guard_ins
            BEFORE INSERT ON subject_faculty_map
            WHEN NEW.class_id IS NOT NULL
             AND (SELECT 1 FROM classes WHERE id = NEW.class_id) IS NULL
            BEGIN
                SELECT RAISE(ABORT, 'Invalid class_id');
            END;
            """
        )

        # Essential indexes
        conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS idx_attendance_date_period ON attendance(date, period)")
        conn.exec_driver_sql(
            "CREATE INDEX IF NOT EXISTS idx_attendance_class_date_period ON attendance(class_id, date, period)"
        )
        conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS idx_timetable_class_day_period ON timetable(class, day, period)")
        conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS idx_students_class ON students(class)")
        conn.exec_driver_sql("CREATE INDEX IF NOT EXISTS idx_classes_department_id ON classes(department_id)")

        # Best-effort UNIQUE index; ignore if existing duplicates.
        try:
            conn.exec_driver_sql("CREATE UNIQUE INDEX IF NOT EXISTS uq_students_regno_class ON students(reg_no, class)")
        except Exception:
            pass


def ensure_default_admin(engine: Engine) -> None:
    """Ensure the default admin user exists with correct password (admin/admin123)."""
    
    SessionLocal = sessionmaker(bind=engine)
    session = SessionLocal()
    
    try:
        # Check if admin user exists using SQLAlchemy 2.0 syntax
        admin = session.execute(select(Admin).where(Admin.username == "admin")).scalar_one_or_none()
        
        if admin is None:
            # Create default admin
            hashed_password = hash_password("admin123")
            admin = Admin(username="admin", password=hashed_password)
            session.add(admin)
            session.commit()
            logger.info("✓ Default admin user created (admin/admin123)")
        else:
            logger.info("✓ Default admin user already exists")
        
        session.close()
    except Exception as e:
        session.close()
        logger.warning(f"⚠ Failed to ensure default admin: {type(e).__name__}: {e}")
        # Do not crash startup - admin may already exist
