# Smart Attendance System - Database Users & Credentials

## Overview

The Smart Attendance system uses SQLite (`attendance.db`) and has the following user management approach:
- **Admin users** are stored in the `admin` table
- **Faculty users** are stored in the `staff` table  
- **Students** are stored in the `students` table with authentication via `student_auth` table

---

## Default Users

### 1. Default Admin User

**Auto-created on first startup**

| Field | Value |
|-------|-------|
| Username | `admin` |
| Password | `admin123` |
| Storage | `admin` table in `attendance.db` |
| Created By | `ensure_default_admin()` function in [migrations.py](backend/app/migrations.py) |

**Login Endpoint:** `POST /auth/admin/login`

```json
{
  "username": "admin",
  "password": "admin123"
}
```

---

## Test Users (from smoke tests)

These users are created dynamically during testing. They are NOT hard-coded defaults but are created via the `/admin/staff` API endpoint.

### 2. Coordinator Faculty

**Created in smoke tests for testing coordinator-level features**

| Field | Value |
|-------|-------|
| Username | `coord_smoke` |
| Password | `pass123` |
| Class Assignment | `CSE-A` (class coordinator) |
| Storage | `staff` table |
| Usage | [smoke_e2e.py](backend/smoke_e2e.py), [smoke_rbac.py](backend/smoke_rbac.py) |

**Capabilities:**
- Access faculty dashboard
- Mark attendance (if has subject assignments)
- Import CSV files (timetable, students, student auth)
- View dashboard reports

**Login Endpoint:** `POST /auth/faculty/login`

```json
{
  "username": "coord_smoke",
  "password": "pass123"
}
```

---

### 3. Plain Faculty (No Class Assignment)

**Created in smoke tests for testing role-based access control**

| Field | Value |
|-------|-------|
| Username | `fac_plain` |
| Password | `pass123` |
| Class Assignment | `None` (no class) |
| Storage | `staff` table |
| Usage | [smoke_rbac.py](backend/smoke_rbac.py) |

**Capabilities:**
- Access faculty dashboard
- View reports
- Cannot import CSV files (requires class assignment/coordinator role)
- Cannot mark attendance (requires subject assignments)

**Login Endpoint:** `POST /auth/faculty/login`

```json
{
  "username": "fac_plain",
  "password": "pass123"
}
```

---

### 4. Test Student

**Assumed to exist from seed data or manual import**

| Field | Value |
|-------|-------|
| Registration Number | `S001` |
| Access Key (DOB) | `01012000` |
| Name | Student One (typically) |
| Storage | `students` & `student_auth` tables |
| Usage | [smoke_rbac.py](backend/smoke_rbac.py) |

**Capabilities:**
- Login to student dashboard
- View personal attendance summary
- View attendance history
- View alerts

**Login Endpoint:** `POST /auth/student/login`

```json
{
  "reg_no": "S001",
  "dob": "01012000"
}
```

**Note:** Students authenticate using registration number + date of birth (from `student_auth` table). No password required.

---

## Database Schema Overview

### Admin Table
```sql
CREATE TABLE admin (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT  -- bcrypt hash
);
```

### Staff (Faculty) Table
```sql
CREATE TABLE staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,  -- bcrypt hash
    class_name TEXT  -- NULL for non-coordinator faculty
);
```

### Students Table
```sql
CREATE TABLE students (
    student_id INTEGER PRIMARY KEY AUTOINCREMENT,
    reg_no TEXT NOT NULL,
    name TEXT NOT NULL,
    class TEXT NOT NULL,  -- class name (e.g., "CSE-A")
    class_id INTEGER
);
```

### Student Auth Table
```sql
CREATE TABLE student_auth (
    reg_no TEXT PRIMARY KEY,
    dob TEXT NOT NULL  -- date of birth, used as "access key"
);
```

---

## Faculty Subject Assignments

### Faculty Subjects Table
```sql
CREATE TABLE faculty_subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    faculty_username TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    UNIQUE(faculty_username, class_name, subject)
);
```

Faculty members must have entries in this table to mark attendance. This is how permissions are controlled.

---

## Creating New Users

### Admin User
```python
from sqlalchemy.orm import Session
from app.models.tables import Admin
from app.core.security import hash_password

def create_admin(db: Session, username: str, password: str):
    hashed = hash_password(password)
    admin = Admin(username=username, password=hashed)
    db.add(admin)
    db.commit()

# Usage
create_admin(db, "newadmin", "password123")
```

### Faculty/Staff User
```bash
# Via API (admin only)
curl -X POST http://localhost:8001/admin/staff \
  -H "Authorization: Bearer <admin_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "newfaculty",
    "password": "pass123",
    "class_name": "CSE-A"  # optional; NULL if not a coordinator
  }'
```

### Student User
```bash
# Via CSV import (admin/coordinator only)
# Create CSV with columns: reg_no, name, class
# POST to /imports/students-csv with file

# Student auth (login credentials)
# Create CSV with columns: reg_no, dob
# POST to /imports/student-auth-csv with file
```

---

## Important Notes

1. **Password Security:**
   - All user passwords are hashed using bcrypt (see `hash_password()` in [core/security.py](backend/app/core/security.py))
   - Legacy plaintext passwords are auto-upgraded to bcrypt on first login
   - Passwords are NOT stored in plain text in `attendance.db`

2. **Authentication:**
   - Admin: username + password
   - Faculty: username + password
   - Student: registration number + date of birth (no password)

3. **Authorization Roles:**
   - **ADMIN**: Full system access (user management, settings, dashboards, imports)
   - **FACULTY**: Faculty dashboard, attendance marking (if has subject assignments), imports (if coordinator)
   - **STUDENT**: View own attendance and alerts only

4. **Faculty Types (from RBAC):**
   - **Class Coordinator**: Has `staff.class_name` set; can import CSVs and manage class data
   - **Subject Faculty**: Has entries in `faculty_subjects` table; can mark attendance for assigned subjects
   - **Both**: Coordinator + subject faculty (can do both)

5. **Sample Data Seeded by Tests:**
   - Smoke tests (`smoke_e2e.py`, `smoke_rbac.py`) create test users dynamically
   - They also load sample timetable, student, and auth data via CSV imports
   - These are NOT hard-coded defaults; they exist only after test execution

6. **Migrations:**
   - Use [migrations.py](backend/app/migrations.py) for idempotent DB upgrades
   - Integrity constraints and triggers are applied on every startup
   - Default admin is created if it doesn't exist

---

## Testing the Credentials

### Admin Login Test
```bash
curl -X POST http://localhost:8001/auth/admin/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'
```

### Faculty Login Test
```bash
curl -X POST http://localhost:8001/auth/faculty/login \
  -H "Content-Type: application/json" \
  -d '{"username":"coord_smoke","password":"pass123"}'
```

### Student Login Test
```bash
curl -X POST http://localhost:8001/auth/student/login \
  -H "Content-Type: application/json" \
  -d '{"reg_no":"S001","dob":"01012000"}'
```

---

## File References

- **Database schema & ORM models**: [backend/app/models/tables.py](backend/app/models/tables.py)
- **Default user creation**: [backend/app/migrations.py](backend/app/migrations.py) (`ensure_default_admin()`)
- **Authentication logic**: [backend/app/services/auth_service.py](backend/app/services/auth_service.py)
- **Password hashing**: [backend/app/core/security.py](backend/app/core/security.py)
- **Admin API endpoints**: [backend/app/routes/admin.py](backend/app/routes/admin.py)
- **Smoke test data**: [backend/smoke_e2e.py](backend/smoke_e2e.py), [backend/smoke_rbac.py](backend/smoke_rbac.py)

