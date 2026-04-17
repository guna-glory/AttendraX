import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "attendance.db")


def normalize_subject(subject: str) -> str:
    return subject.strip().upper()


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    # Enforce FK constraints per-connection (SQLite default is OFF).
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _column_exists(cur: sqlite3.Cursor, table_name: str, column_name: str) -> bool:
    cur.execute(f"PRAGMA table_info({table_name});")
    return any(row[1] == column_name for row in cur.fetchall())


def _apply_integrity_migrations(conn: sqlite3.Connection) -> None:
    """Best-effort integrity upgrades.

    SQLite can't add NOT NULL/CHECK/FK constraints to existing tables without rebuild,
    so we use idempotent ALTERs + indexes + triggers to enforce invariants going forward.
    """
    cur = conn.cursor()
    cur.execute("PRAGMA foreign_keys = ON")

    # --- Departments + class.department_id (single-department default) ---
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS departments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL CHECK(length(trim(name)) > 0)
        )
        """
    )
    # Ensure at least one department exists; keep single-department behavior intact.
    cur.execute("INSERT OR IGNORE INTO departments (id, name) VALUES (1, 'GENERAL')")

    if not _column_exists(cur, "classes", "department_id"):
        cur.execute("ALTER TABLE classes ADD COLUMN department_id INTEGER")

    # Backfill existing rows.
    cur.execute(
        """
        UPDATE classes
        SET department_id = (SELECT id FROM departments ORDER BY id LIMIT 1)
        WHERE department_id IS NULL
        """
    )

    # Keep inserts compatible (code inserts only (name)).
    cur.execute(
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

    # Soft-FK enforcement for existing DBs (future writes).
    cur.execute(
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
    cur.execute(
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

    # --- Attendance guards (status/period/date + referential sanity) ---
    cur.execute(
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
    cur.execute(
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

    # --- Timetable guards ---
    cur.execute(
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

    # --- Faculty subject group guards (student_id should exist) ---
    cur.execute(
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

    # --- subject_faculty_map guards (class_id should exist when provided) ---
    cur.execute(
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

    # --- Timetable schema upgrades (display_subject and location columns) ---
    if not _column_exists(cur, "timetable", "display_subject"):
        cur.execute("ALTER TABLE timetable ADD COLUMN display_subject TEXT")
    
    if not _column_exists(cur, "timetable", "location"):
        cur.execute("ALTER TABLE timetable ADD COLUMN location TEXT")

    # --- Essential indexes only ---
    cur.execute("CREATE INDEX IF NOT EXISTS idx_attendance_date_period ON attendance(date, period)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_attendance_class_date_period ON attendance(class_id, date, period)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_timetable_class_day_period ON timetable(class, day, period)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_students_class ON students(class)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_classes_department_id ON classes(department_id)")

    # Optional UNIQUE constraints that may fail on existing dirty data.
    try:
        cur.execute("CREATE UNIQUE INDEX IF NOT EXISTS uq_students_regno_class ON students(reg_no, class)")
    except sqlite3.IntegrityError:
        # Existing duplicates; keep behavior but don't hard-fail app startup.
        pass

    conn.commit()


def get_or_create_class_id(class_name):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        "SELECT id FROM classes WHERE name = ?",
        (class_name,)
    )
    row = cur.fetchone()

    if row:
        class_id = row[0]
    else:
        cur.execute(
            "INSERT INTO classes (name) VALUES (?)",
            (class_name,)
        )
        class_id = cur.lastrowid
        conn.commit()

    conn.close()
    return class_id


def get_class_name_map():
    """
    Returns dict like:
    {1: 'CSE-A', 2: 'CSE-B'}
    """
    conn = get_connection()
    cur = conn.cursor()

    # OPTION 1: If you have a classes table
    try:
        cur.execute("SELECT id, name FROM classes")
        rows = cur.fetchall()
        conn.close()
        return {cid: cname for cid, cname in rows}
    except Exception:
        pass

    # OPTION 2: Fallback – infer from students table
    cur.execute("""
        SELECT DISTINCT class_id, class
        FROM students
        WHERE class_id IS NOT NULL
    """)
    rows = cur.fetchall()
    conn.close()
    return {cid: cname for cid, cname in rows}


def init_db():
    """Initialize all database tables"""
    create_tables()
    create_staff_table()
    create_admin_table()
    create_faculty_subjects_table()
    create_faculty_subject_groups_table()
    ensure_default_admin()


def create_tables():
    conn = get_connection()
    cur = conn.cursor()

    # Departments must exist before classes for new installs.
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS departments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL CHECK(length(trim(name)) > 0)
        )
        """
    )
    cur.execute("INSERT OR IGNORE INTO departments (id, name) VALUES (1, 'GENERAL')")

    cur.execute("""
        CREATE TABLE IF NOT EXISTS students (
            student_id INTEGER PRIMARY KEY AUTOINCREMENT,
            reg_no TEXT NOT NULL,
            name TEXT NOT NULL,
            class TEXT NOT NULL,
            class_id INTEGER
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS attendance (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id INTEGER,
            class_id INTEGER,
            subject TEXT,
            subject_faculty_id INTEGER,
            date TEXT NOT NULL,
            period INTEGER NOT NULL CHECK(period >= 1),
            status TEXT NOT NULL CHECK(status IN ('P','A')),
            UNIQUE(student_id, date, period)
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS timetable (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class TEXT NOT NULL,
            day TEXT NOT NULL,
            period INTEGER NOT NULL CHECK(period >= 1),
            subject TEXT NOT NULL,
            display_subject TEXT,
            location TEXT
        )
    """)
    cur.execute("""
        CREATE TABLE IF NOT EXISTS student_auth (
            reg_no TEXT PRIMARY KEY,
            dob TEXT NOT NULL
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS classes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            department_id INTEGER NOT NULL DEFAULT 1
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS subject_faculty_map (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            class_id INTEGER,
            subject TEXT,
            faculty_id INTEGER,
            UNIQUE(class_id, subject)
        )
    """)

    conn.commit()

    # Idempotent migration/guards for existing DBs.
    _apply_integrity_migrations(conn)
    conn.close()


def create_staff_table():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS staff (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT,
            class_name TEXT
        )
    """)
    conn.commit()
    conn.close()



def add_student(reg_no, name, class_name):
    conn = get_connection()
    cur = conn.cursor()

    # Prevent duplicate student (reg_no + class)
    cur.execute("""
        SELECT 1 FROM students
        WHERE reg_no = ? AND class = ?
    """, (reg_no, class_name))

    exists = cur.fetchone()

    if not exists:
        cur.execute("""
            INSERT INTO students (reg_no, name, class)
            VALUES (?, ?, ?)
        """, (reg_no, name, class_name))

    conn.commit()
    conn.close()


def add_staff(username, password, class_name):
    conn = get_connection()
    cur = conn.cursor()
    try:
        cur.execute(
            """
            INSERT INTO staff (username, password, class_name)
            VALUES (?, ?, ?)
            """,
            (
                username.strip().lower(),
                password,
                class_name.strip().upper() if class_name else None
            )
        )
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        # This happens ONLY if username already exists
        return False
    finally:
        conn.close()


def delete_staff(username):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "DELETE FROM staff WHERE username = ?",
        (username,)
    )
    conn.commit()
    conn.close()


def update_staff(username, new_password=None, new_class=None):
    conn = get_connection()
    cur = conn.cursor()

    if new_password and new_class:
        cur.execute("""
            UPDATE staff
            SET password = ?, class_name = ?
            WHERE username = ?
        """, (new_password, new_class, username))

    elif new_password:
        cur.execute("""
            UPDATE staff
            SET password = ?
            WHERE username = ?
        """, (new_password, username))

    elif new_class:
        cur.execute("""
            UPDATE staff
            SET class_name = ?
            WHERE username = ?
        """, (new_class, username))

    conn.commit()
    conn.close()


def get_all_staff():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT username, class_name
        FROM staff
        ORDER BY username
    """)
    rows = cur.fetchall()
    conn.close()
    return rows


def get_students_by_class(class_name):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT student_id, reg_no, name
        FROM students
        WHERE UPPER(TRIM(class)) = UPPER(TRIM(?))
        ORDER BY reg_no
    """, (class_name,))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_student_by_reg_no(reg_no):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT student_id, reg_no, name, class
        FROM students
        WHERE reg_no = ?
    """, (reg_no,))
    row = cur.fetchone()
    conn.close()
    return row


def add_timetable_entry(class_name, day, period, subject):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT INTO timetable (class, day, period, subject)
        VALUES (?, ?, ?, ?)
    """, (class_name, day, period, normalize_subject(subject)))

    conn.commit()
    conn.close()


def get_timetable_for_class(class_name):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT day, period, subject
        FROM timetable
        WHERE UPPER(TRIM(class)) = UPPER(TRIM(?))
    """, (class_name,))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_subjects_for_class(class_name):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT DISTINCT subject
        FROM timetable
        WHERE UPPER(TRIM(class)) = UPPER(TRIM(?))
        ORDER BY subject
    """, (class_name,))

    subjects = [row[0] for row in cur.fetchall()]
    conn.close()
    return subjects


def is_class_activated(class_name):
    conn = get_connection()
    cur = conn.cursor()

    # Check students
    cur.execute(
        "SELECT COUNT(*) FROM students WHERE UPPER(TRIM(class)) = UPPER(TRIM(?))",
        (class_name,)
    )
    student_count = cur.fetchone()[0]

    # Check timetable
    cur.execute(
        "SELECT COUNT(*) FROM timetable WHERE UPPER(TRIM(class)) = UPPER(TRIM(?))",
        (class_name,)
    )
    timetable_count = cur.fetchone()[0]

    conn.close()

    return student_count > 0 and timetable_count > 0


def get_all_classes_union():
    conn = get_connection()
    cur = conn.cursor()

    parts = []

    # students table
    col = get_class_column("students")
    if col:
        parts.append(f"SELECT {col} AS class_val FROM students")

    # timetable table
    col = get_class_column("timetable")
    if col:
        parts.append(f"SELECT {col} AS class_val FROM timetable")

    # staff table
    col = get_class_column("staff")
    if col:
        parts.append(
            f"SELECT {col} AS class_val FROM staff WHERE {col} IS NOT NULL"
        )

    if not parts:
        conn.close()
        return []

    query = " UNION ".join(parts) + " ORDER BY class_val"

    cur.execute(query)
    classes = [row[0] for row in cur.fetchall()]

    conn.close()
    return classes


def get_class_column(table_name):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(f"PRAGMA table_info({table_name});")
    columns = [row[1] for row in cur.fetchall()]
    conn.close()

    if "class_name" in columns:
        return "class_name"
    elif "class" in columns:
        return "class"
    else:
        return None


def save_attendance(records):
    conn = get_connection()
    cur = conn.cursor()

    for r in records:
        try:
            student_id, class_id, subject, subject_faculty_id, date, period, status = r
            if status not in ("P", "A"):
                raise ValueError("Invalid attendance status")
            subject = normalize_subject(subject)
            cur.execute("""
                INSERT INTO attendance
                (student_id, class_id, subject, subject_faculty_id, date, period, status)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (student_id, class_id, subject, subject_faculty_id, date, period, status))
        except sqlite3.IntegrityError:
            # Conflict is triggered by UNIQUE(student_id, date, period).
            # Only allow an update if the existing row matches the same class_id + subject.
            cur.execute(
                """
                SELECT class_id, subject
                FROM attendance
                WHERE student_id = ? AND date = ? AND period = ?
                """,
                (student_id, date, period),
            )
            existing = cur.fetchone()

            if existing is None:
                raise

            existing_class_id, existing_subject = existing
            if existing_class_id != class_id or normalize_subject(existing_subject) != subject:
                raise ValueError(
                    f"Attendance already exists for student_id={student_id} on {date} period={period} "
                    f"for a different class/subject ({existing_class_id}, {existing_subject})."
                )

            cur.execute(
                """
                UPDATE attendance
                SET status = ?, subject_faculty_id = ?, class_id = ?, subject = ?
                WHERE student_id = ? AND date = ? AND period = ?
                """,
                (status, subject_faculty_id, class_id, subject, student_id, date, period),
            )

    conn.commit()
    conn.close()


def get_attendance_by_student(student_id):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT date, period, subject, status
        FROM attendance
        WHERE student_id = ?
    """, (student_id,))

    rows = cur.fetchall()
    conn.close()
    return rows
# -------------------------------
# STUDENT AUTH
# -------------------------------
def add_student_auth(reg_no, dob):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT OR REPLACE INTO student_auth (reg_no, dob)
        VALUES (?, ?)
    """, (reg_no, dob))

    conn.commit()
    conn.close()


def validate_student_login(reg_no, dob):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT reg_no FROM student_auth
        WHERE reg_no = ? AND dob = ?
    """, (reg_no, dob))

    row = cur.fetchone()
    conn.close()
    return row is not None


def authenticate_staff(username, password):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT id, class_name
        FROM staff
        WHERE username = ? AND password = ?
    """, (username, password))
    row = cur.fetchone()
    conn.close()
    return row  # (staff_id, class_name) or None


def authenticate_admin(username, password):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT id
        FROM admin
        WHERE username = ? AND password = ?
    """, (username, password))
    row = cur.fetchone()
    conn.close()
    return row  # (admin_id,) or None


# -------------------------------
# SETTINGS (GLOBAL – OPTION A)
# -------------------------------

def get_setting(key, default=None):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        "SELECT value FROM app_settings WHERE key = ?",
        (key,)
    )
    row = cur.fetchone()
    conn.close()

    return row[0] if row else default


def set_setting(key, value):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT INTO app_settings (key, value)
        VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
    """, (key, str(value)))

    conn.commit()
    conn.close()


def load_all_settings():
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT
        )
    """)

    cur.execute("SELECT key, value FROM app_settings")
    rows = cur.fetchall()
    conn.close()

    return {k: v for k, v in rows}


def create_admin_table():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS admin (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE,
            password TEXT
        )
    """)
    conn.commit()
    conn.close()


def add_admin(username, password):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute(
        "INSERT OR IGNORE INTO admin (username, password) VALUES (?, ?)",
        (username, password)
    )
    conn.commit()
    conn.close()


def ensure_default_admin():
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("SELECT COUNT(*) FROM admin")
    count = cur.fetchone()[0]

    if count == 0:
        cur.execute(
            "INSERT INTO admin (username, password) VALUES (?, ?)",
            ("admin", "admin123")
        )
        conn.commit()

    conn.close()


def create_faculty_subjects_table():
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS faculty_subjects (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            faculty_username TEXT NOT NULL,
            class_name TEXT NOT NULL,
            subject TEXT NOT NULL,
            UNIQUE (faculty_username, class_name, subject)
        )
    """)

    conn.commit()
    conn.close()


def create_faculty_subject_groups_table():
    """
    Maps faculty -> class -> subject -> list of students they manage
    Allows multiple faculties for same subject with different student groups
    """
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS faculty_subject_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            faculty_username TEXT NOT NULL,
            class_name TEXT NOT NULL,
            subject TEXT NOT NULL,
            student_id INTEGER NOT NULL,
            UNIQUE(faculty_username, class_name, subject, student_id)
        )
    """)

    conn.commit()
    conn.close()


def add_faculty_subject(faculty_username, class_name, subject):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT OR IGNORE INTO faculty_subjects
        (faculty_username, class_name, subject)
        VALUES (?, ?, ?)
    """, (
        faculty_username.strip().lower(),
        class_name.strip().upper(),
        normalize_subject(subject)
    ))

    conn.commit()
    conn.close()


def remove_faculty_subject(faculty_username, class_name, subject):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        DELETE FROM faculty_subjects
        WHERE faculty_username = ?
          AND class_name = ?
          AND subject = ?
    """, (
        faculty_username.strip().lower(),
        class_name.strip().upper(),
        normalize_subject(subject)
    ))

    conn.commit()
    conn.close()


def get_faculty_subjects(faculty_username, class_name):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT subject
        FROM faculty_subjects
        WHERE faculty_username = ?
          AND class_name = ?
    """, (faculty_username, class_name))

    subjects = [row[0] for row in cur.fetchall()]
    conn.close()
    return subjects


def get_faculty_assignments(faculty_username):
    """Return list of (class_name, subject) assignments for a faculty user."""
    conn = get_connection()
    cur = conn.cursor()

    cur.execute(
        """
        SELECT class_name, subject
        FROM faculty_subjects
        WHERE faculty_username = ?
        ORDER BY class_name, subject
        """,
        (faculty_username.strip().lower(),),
    )

    rows = cur.fetchall()
    conn.close()
    return [(cls, normalize_subject(sub)) for cls, sub in rows]


def get_all_faculty_subjects():
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT faculty_username, class_name, subject
        FROM faculty_subjects
        ORDER BY faculty_username, class_name, subject
    """)

    rows = cur.fetchall()
    conn.close()
    return rows


def assign_students_to_faculty_subject(faculty_username, class_name, subject, student_ids):
    """
    Assign a list of students to a faculty-subject combination
    Allows multiple faculties to handle same subject with different students
    """
    conn = get_connection()
    cur = conn.cursor()
    
    # First, remove old assignments for this faculty-subject combo
    cur.execute("""
        DELETE FROM faculty_subject_groups
        WHERE faculty_username = ? AND class_name = ? AND subject = ?
    """, (faculty_username.strip().lower(), class_name.strip().upper(), normalize_subject(subject)))
    
    # Then insert new student assignments
    for student_id in student_ids:
        cur.execute("""
            INSERT OR IGNORE INTO faculty_subject_groups
            (faculty_username, class_name, subject, student_id)
            VALUES (?, ?, ?, ?)
        """, (faculty_username.strip().lower(), class_name.strip().upper(), normalize_subject(subject), student_id))
    
    conn.commit()
    conn.close()


def get_students_for_faculty_subject(faculty_username, class_name, subject):
    """Get list of students assigned to this faculty-subject combo"""
    conn = get_connection()
    cur = conn.cursor()
    
    cur.execute("""
        SELECT DISTINCT fsg.student_id
        FROM faculty_subject_groups fsg
        WHERE fsg.faculty_username = ?
          AND fsg.class_name = ?
          AND fsg.subject = ?
        ORDER BY fsg.student_id
    """, (faculty_username.strip().lower(), class_name.strip().upper(), normalize_subject(subject)))
    
    student_ids = [row[0] for row in cur.fetchall()]
    conn.close()
    return student_ids


def get_faculties_for_subject(class_name, subject):
    """Get all faculties teaching a subject in a class with student counts"""
    conn = get_connection()
    cur = conn.cursor()
    
    cur.execute("""
        SELECT DISTINCT fs.faculty_username, COUNT(fsg.student_id) as student_count
        FROM faculty_subjects fs
        LEFT JOIN faculty_subject_groups fsg 
            ON fs.faculty_username = fsg.faculty_username
            AND fs.class_name = fsg.class_name
            AND fs.subject = fsg.subject
        WHERE UPPER(TRIM(fs.class_name)) = UPPER(TRIM(?)) AND UPPER(TRIM(fs.subject)) = UPPER(TRIM(?))
        GROUP BY fs.faculty_username
        ORDER BY fs.faculty_username
    """, (class_name, normalize_subject(subject)))
    
    faculties = cur.fetchall()
    conn.close()
    return faculties


def get_assigned_subjects_for_class(class_name):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT subject
        FROM faculty_subjects
        WHERE UPPER(TRIM(class_name)) = UPPER(TRIM(?))
    """, (class_name,))

    subjects = [row[0] for row in cur.fetchall()]
    conn.close()
    return subjects


def get_subject_attendance(class_id, subject):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            s.reg_no,
            s.name,
            SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS present,
            COUNT(a.id) AS total,
            ROUND(
                (SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) * 100.0) /
                NULLIF(COUNT(a.id), 0),
                2
            ) AS percentage
        FROM students s
        LEFT JOIN attendance a
            ON s.student_id = a.student_id
            AND a.subject = ?
            AND a.class_id = ?
        WHERE s.class_id = ?
        GROUP BY s.student_id
        ORDER BY s.reg_no
    """, (subject, class_id, class_id))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_attendance_by_subject_faculty(subject_faculty_id):
    """Get all attendance records owned by a subject faculty member"""
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT *
        FROM attendance
        WHERE subject_faculty_id = ?
        ORDER BY date DESC, period
    """, (subject_faculty_id,))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_subject_faculty_id(class_id, subject):
    norm_subject = normalize_subject(subject)

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT faculty_id
        FROM subject_faculty_map
        WHERE class_id = ?
          AND subject = ?
    """, (class_id, norm_subject))

    row = cur.fetchone()
    conn.close()
    return row[0] if row else None


def assign_subject_to_faculty(class_id, subject, faculty_id):
    subject = normalize_subject(subject)

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        INSERT OR REPLACE INTO subject_faculty_map
        (class_id, subject, faculty_id)
        VALUES (?, ?, ?)
    """, (class_id, subject, faculty_id))

    conn.commit()
    conn.close()


def get_subjects_for_faculty(faculty_username):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT DISTINCT subject
        FROM faculty_subjects
        WHERE faculty_username = ?
    """, (faculty_username,))

    subjects = [row[0] for row in cur.fetchall()]
    conn.close()
    return subjects


def get_subjects_assigned_to_class(class_id):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT DISTINCT subject
        FROM subject_faculty_map
        WHERE class_id = ?
        ORDER BY subject
    """, (class_id,))

    rows = cur.fetchall()
    conn.close()
    return [r[0] for r in rows]


def get_attendance_for_subject_faculty(faculty_id):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            a.date,
            a.period,
            a.class_id,
            a.subject,
            s.reg_no,
            s.name,
            a.status
        FROM attendance a
        JOIN students s ON a.student_id = s.student_id
        WHERE a.subject_faculty_id = ?
        ORDER BY a.date DESC, a.period, s.reg_no
    """, (faculty_id,))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_attendance_for_subject(faculty_id, subject):
    subject = normalize_subject(subject)

    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT 
            a.date,
            a.period,
            a.class_id,
            s.reg_no,
            s.name,
            a.status
        FROM attendance a
        JOIN students s ON a.student_id = s.student_id
        WHERE a.subject_faculty_id = ?
          AND a.subject = ?
        ORDER BY a.date DESC, a.period, s.reg_no
    """, (faculty_id, subject))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_subject_report_strict(faculty_id, subject):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT
            s.reg_no,
            s.name,
            SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN a.status = 'A' THEN 1 ELSE 0 END) AS absent,
            COUNT(a.id) AS total
        FROM students s
        JOIN attendance a
            ON s.student_id = a.student_id
        WHERE LOWER(TRIM(a.subject)) = LOWER(TRIM(?))
        GROUP BY s.student_id
        ORDER BY s.reg_no
    """, (subject,))

    rows = cur.fetchall()
    conn.close()
    return rows


def get_subject_attendance_by_date(class_name, subject, start_date, end_date):
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        SELECT s.reg_no, s.name,
               SUM(CASE WHEN a.status = 'P' THEN 1 ELSE 0 END) AS present,
               COUNT(*) AS total
        FROM attendance a
        JOIN students s ON a.student_id = s.student_id
        WHERE a.subject = ?
          AND s.class = ?
          AND a.date BETWEEN ? AND ?
        GROUP BY s.student_id
        ORDER BY s.reg_no
    """, (
        subject.upper(),
        class_name.upper(),
        str(start_date),
        str(end_date)
    ))

    rows = cur.fetchall()
    conn.close()

    results = []
    for reg_no, name, present, total in rows:
        percent = round((present / total) * 100, 2) if total else 0.0
        results.append((reg_no, name, present, total, percent))

    return results


def get_subject_attendance_by_month(class_name, subject, year, month):
    from datetime import date
    import calendar

    # Calculate start and end date of the month
    _, last_day = calendar.monthrange(year, month)
    start_date = date(year, month, 1)
    end_date = date(year, month, last_day)

    # Reuse the date range function
    return get_subject_attendance_by_date(class_name, subject, start_date, end_date)


def get_subjects_from_timetable(class_name):
    conn = get_connection()
    cur = conn.cursor()
    cur.execute("""
        SELECT DISTINCT subject FROM timetable
        WHERE class = ?
        ORDER BY subject
    """, (class_name.upper(),))
    rows = cur.fetchall()
    conn.close()
    return [row[0] for row in rows]

