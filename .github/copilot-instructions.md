# Smart Attendance System - AI Coding Agent Instructions

Smart Attendance is a Streamlit-based web application for managing student attendance across multiple classes and faculties. The system supports three roles: **Students** (view personal attendance), **Faculty** (view dashboards/reports; can mark attendance only when they have explicit subject assignments), and **Admins** (manage staff/students and subject assignments).
Smart Attendance is a Streamlit-based web application for managing student attendance across multiple classes and faculties. The system supports three roles: **Students** (view personal attendance), **Subject Faculty** (mark attendance for assigned subjects), and **Class Faculty/Coordinators** (manage class-level data, view overall attendance). **Admins** manage all system users and subject assignments.

## Architecture & Data Flow

### Core Components
- **database.py** - SQLite wrapper (single source of truth). All data persists here; never bypass it.
- `faculty_subjects` (faculty_id, subject, class_name) - Subject assignments (used for marking permission)
- `subject_faculty_map` (class_id, subject, faculty_id) - Subject assignments (legacy/alternate mapping used by some reports)
- **auth.py** - Simple login UI (name + role selection, no password validation yet).
- **attendance.py** - Faculty attendance marking page (supports same-day edits, period-wise locking).
2. **Faculty Login** → Load faculty assignments into `st.session_state.faculty_assignments`
3. **Attendance Marking Permission (Critical)** → A faculty can mark attendance **only** if they have an explicit subject assignment for a class.
4. **Mark Attendance (Spec)** → Login → System auto-detects current date/day/period → Finds matching timetable slot → Ensures it matches one of the faculty’s assignments → Mark attendance.
5. **Faculty Oversight** → Dashboard/Class Overview/Reports show overall attendance compiled from subject-wise markings.
6. **Student Workflow** → Login → View personal attendance summary & alerts for their class
7. **Admin Workflow** → Manage staff/students → Assign subjects to faculty → View system-wide dashboards
### Database Schema
- **Marking permission is assignment-based (only source of truth).**
  - If a faculty has no subject assignments, they must not be able to mark attendance.
  - If a faculty is a “class coordinator” (has a `staff.class_name`), they can still only mark attendance if they also have subject assignments.
- **Mark Attendance UX (spec-compliant):**
  - Faculty must NOT manually pick class/subject.
  - System must auto-detect the current (day, period, date) using current time.
  - System must match timetable slot to one of the faculty’s assigned (class, subject) pairs.
  - If no match: show “No scheduled class at this time.”
   - **Has subjects** → `faculty_type = "subject_faculty"` (can mark attendance)
   - **No subjects** → `faculty_type = "class_faculty"` (class coordinator, views only)
3. **Subject Faculty Workflow** → Login → Select subject → Select date/period → Mark attendance by subject
- Faculty assignments cached at login: `st.session_state.faculty_assignments` as `[(class_name, subject), ...]`.
5. **Student Workflow** → Login → View personal attendance summary & alerts for their class
- Mark attendance should not require storing manual subject/class selection.

- Subject assignments are used to determine **marking permission**.
- Prefer `get_faculty_assignments(faculty_username)` → list of `(class_name, normalized_subject)`.
- Some reports may still use `subject_faculty_map`; keep subject normalization consistent.
- **Subject Faculty** (has subject assignments from admin):
  - Can **mark attendance** by their assigned subjects
  - Sidebar navigation: Mark Attendance, Reports, Logout
  - Mark Attendance page: Select subject → select date/period → mark attendance for that subject
4. Authorization should be based on role + assignments (not `faculty_type`). Example: if page requires marking rights, require `len(st.session_state.faculty_assignments) > 0`.
### Marking Attendance (Assignment-based + Auto-detect)
1. Get faculty assignments: `get_faculty_assignments(username)`
2. Determine current day + current period from current time
3. Look up timetable slot for (class, day, period) and verify subject matches one of the faculty’s assignments
4. Get students for that class: `get_students_by_class(class_name)`
5. Query existing attendance for `(class_id, date, period)` and ensure subject matches (don’t overwrite other subjects)
  - Dashboard shows class metrics and today's schedule
  - Class Overview shows aggregated subject-wise attendance data

### Session State Management
- **Never use temporary variables**; always store UI state in `st.session_state` (survives reruns).
- Settings loaded once into `st.session_state.settings` at app startup.
- Faculty type determined at login: `st.session_state.faculty_type` ("subject_faculty" if has subject assignments, else "class_faculty").
- Faculty class assignment: `st.session_state.staff_class` (set during login).
- Mark attendance state: `st.session_state.mark_att_subject`, `st.session_state.mark_att_period`.

### Attendance Locking Rules (Enforced in Mark Attendance)
- **Hard Lock**: Attendance for past dates cannot be edited once marked (unless same-day).
- **Same-Day Rule**: If marked today, can edit until midnight (controlled by `allow_same_day_edit` setting).
- **Auto-Advance**: Automatically moves to next period after marking (if enabled).
- Check `is_date_within_deadline(att_date)` before allowing edits (4-day window from today).

### Subject Normalization
- Always use `normalize_subject(subject: str)` from database.py (`.strip().upper()`).
- Ensures "CSE", "cse", " CSE " all map to same subject in reports.

### Date/Time Handling
- Dates stored as `YYYY-MM-DD` strings in database.
- Day names stored as full weekday ("Monday", not "Mon").
- Use `datetime.strptime()` for conversions; always handle timezone-naive dates.

### Staff-Class Binding
- Faculty can manage **one assigned class only** (from `staff.class_name`).
- Class lookup: `get_students_by_class()` → filters by class name (string), not ID.
- Class IDs auto-generated/retrieved via `get_or_create_class_id()` for cross-table consistency.

### Subject-Faculty Mapping
- Subject assignments stored in `subject_faculty_map` table (class_id, subject, faculty_id).
- Check faculty subjects: `get_subjects_for_faculty(username)` → list of assigned subjects.
- Subject faculty can only mark attendance for their assigned subjects.

### Default Admin & Initialization
- `ensure_default_admin()` creates admin user if none exists (hardcoded credentials in database.py).
- `init_db()` must be called before any DB operations (line 49 in app.py).

## Development Workflow

### Running the App
```bash
.\venv\Scripts\Activate.ps1  # Activate virtual environment (Windows)
streamlit run app.py          # Starts dev server (http://localhost:8501)
```

### Database Access
- All DB operations go through `get_connection()` (SQLite).
- Always `.close()` connections after use; wrap in try/finally if querying.
- No ORM; all SQL is raw (for audit clarity and control).

### Testing Patterns
- **Manual**: Login as different roles, navigate pages, mark attendance, verify locking behavior.
- **Subject Faculty**: Verify can only mark for assigned subjects.
- **Class Faculty**: Verify cannot see Mark Attendance option, can view Class Overview.
- **Data Integrity**: Check UNIQUE constraints on (student_id, date, period) are enforced.
- **Edge Cases**: Same-day edits, past-date locks, missing timetable entries, empty classes.

## Common Tasks & Implementation Patterns

### Adding a New UI Page
1. Create function `render_<page_name>_page()` in new module (e.g., `analytics.py`).
2. Import in app.py and call from main navigation/routing logic (around line 150+).
3. Use `st.session_state.settings` for global config; store page state in `st.session_state.<page_name_*>`.
4. Add appropriate authorization check: `if st.session_state.faculty_type != "expected_type": st.error(...); st.stop()`

### Marking Attendance (Subject Faculty)
1. Get assigned subjects: `get_subjects_for_faculty(username)`
2. Let faculty select subject
3. Get students for class: `get_students_by_class(st.session_state.staff_class)`
4. Query existing attendance: check `(student_id, date, period, subject)` combination
5. Build records and save: `save_attendance(records)` with normalized subject

### Querying Attendance by Period/Date/Subject
```python
from database import get_connection, normalize_subject
conn = get_connection()
cur = conn.cursor()
cur.execute("""
    SELECT * FROM attendance
    WHERE student_id = ? AND date = ? AND period = ? AND subject = ?
""", (student_id, date_str, period, normalize_subject(subject)))
result = cur.fetchone()
conn.close()
```

### Updating Attendance
- Use `save_attendance(records)` - handles upsert (UPDATE if exists, INSERT if new).
- Always normalize subject before saving.
- Provide complete record tuple: (student_id, class_id, subject, subject_faculty_id, date, period, status)

### Displaying Alerts & Metrics
- Use `get_student_attendance_summary(student_id)` → returns (total, present, percentage).
- Use `get_attendance_alerts(student_id, class_name, percentage)` → returns list of alert strings.
- Color-code: 🟢 Safe (≥75%), 🟡 Warning (60–74%), 🔴 Critical (<60%).

## Integration Points & External Dependencies
- **Streamlit** - UI framework (widgets, session state, reruns).
- **SQLite3** - Database (built-in, file-based at `attendance.db`).
- **Pandas** - Data manipulation (reports, pivoting attendance data).
- **Plotly/Matplotlib** - Charts (admin dashboards).
- **Python datetime** - Date/time operations (stored as strings, converted on use).

## Important Notes
- **No async operations** – Streamlit is synchronous; use `st.rerun()` to trigger re-renders.
- **Settings are immutable in session** – Changes to settings must explicitly call `set_setting()` to persist.
- **Student login is role-based, not account-based** – Currently no password verification (placeholder only).
- **Subject-to-Faculty mapping** – Admin assigns subjects to faculty via "Subject Assignment" page; faculty must have subjects to mark attendance.
- **Class Faculty Cannot Mark** – Class coordinators with no subject assignments can only view overall class attendance, not mark it.
- **Subject Normalization is Critical** – Always use `normalize_subject()` when storing or querying to ensure case-insensitive matching.
