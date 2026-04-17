# Timetable CSV Import Format Guide

## Overview
The Smart Attendance system now supports **flexible multi-subject periods** where a single time slot can have 2, 3, or more subjects taught simultaneously to different groups of students (common for electives, lab rotations, etc.).

---

## CSV Format

### Single Subject Period (Basic)
When a period has only **ONE subject** for the entire class:

| class | day | period | subject | location |
|-------|-----|--------|---------|----------|
| MC1 | Monday | 1 | MANAGEMENT ELECTIVE | A203 |

### Multi-Subject Period (Electives/Batches)
When a period has **2 or more subjects** for different student groups:

| class | day | period | subject | location |
|-------|-----|--------|---------|----------|
| MC1 | Monday | 5 | GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE | A203 / A204 / A205 |

---

## Key Rules

1. **Subject Separator**: Use ` / ` (space-slash-space) to separate multiple subjects
   - ✅ `SUBJECT1 / SUBJECT2 / SUBJECT3`
   - ❌ `SUBJECT1/SUBJECT2` (missing spaces)
   - ❌ `SUBJECT1 | SUBJECT2` (wrong separator)

2. **Location Separator**: Use ` / ` (space-slash-space) to separate multiple locations
   - ✅ `A203 / A204 / A205`
   - ❌ `A203/A204` (missing spaces)

3. **Must Match Count**: The number of locations **must equal** the number of subjects
   - ✅ 3 subjects + 3 locations = Valid
   - ❌ 3 subjects + 2 locations = Invalid

4. **Order Matters**: Subjects and locations are paired LEFT-TO-RIGHT
   ```
   Subject: GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE
   Location: A203 / A204 / A205
   
   Results in:
   - GENDER STUDIES → A203
   - INDUSTRIAL PSYCHOLOGY → A204
   - ELEMENTS OF LITERATURE → A205
   ```

---

## Examples

### Example 1: Standard Schedule (Single Subject per Period)
```csv
class,day,period,subject,location
CSE-A,Monday,1,DATA STRUCTURES,LAB-01
CSE-A,Monday,2,ALGORITHMS,LAB-01
CSE-A,Monday,3,WEB DEVELOPMENT,LAB-02
```

### Example 2: Elective Periods (Multi-Subject)
```csv
class,day,period,subject,location
CSE-A,Monday,5,MACHINE LEARNING / BLOCKCHAIN / GAME DEVELOPMENT,LAB-03 / LAB-04 / LAB-05
CSE-A,Tuesday,4,AR/VR / CLOUD COMPUTING,LAB-01 / LAB-02
```

### Example 3: Mixed Schedule (Some single, some multi)
```csv
class,day,period,subject,location
MC1,Monday,1,MANAGEMENT ELECTIVE,A203
MC1,Monday,2,MANAGEMENT ELECTIVE,A203
MC1,Monday,3,PROFESSIONAL COMMUNICATION LABORATORY,A304
MC1,Monday,4,PROFESSIONAL COMMUNICATION LABORATORY,A304
MC1,Monday,5,GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE,A203 / A204 / A205
MC1,Monday,6,MULTIMEDIA AND ANIMATION / COGNITIVE SCIENCE,A303 / A305
MC1,Monday,7,MANDATORY COURSE-I,A208
MC1,Monday,8,MULTIMEDIA AND ANIMATION / COGNITIVE SCIENCE,A303 / A305
```

---

## How the System Displays This

### Frontend Display Example
When a student views **Monday Period 5** for MC1:

**Single Subject Period:**
```
Period | Time     | Subject(s)              | Location(s) | Faculty | Status
-------|----------|-------------------------|-------------|---------|--------
P5     | 12:45-13:30 | MANAGEMENT ELECTIVE | A203        | Dr. Sharma | Period...
```

**Multi-Subject Period (Electives):**
```
Period | Time        | Subject(s)                           | Location(s)        | Faculty | Status
-------|-------------|-------------------------------------|-------------------|---------|--------
P5     | 12:45-13:30 | • GENDER STUDIES                  | • A203            | Dr. Patel | Period...
       |             | • INDUSTRIAL PSYCHOLOGY            | • A204            | Dr. Kumar | Finished
       |             | • ELEMENTS OF LITERATURE           | • A205            | Dr. Sinha |
```

Each subject is shown with a bullet point (•) and its corresponding location and faculty.

---

## Database Storage

The `timetable` table stores multi-subject data in a single row:

```sql
INSERT INTO timetable (class, day, period, subject, location) VALUES
(
  'MC1',
  'Monday',
  5,
  'GENDER STUDIES / INDUSTRIAL PSYCHOLOGY / ELEMENTS OF LITERATURE',
  'A203 / A204 / A205'
);
```

When queried:
- **Backend** receives the raw string and splits by `/` to parse pairs
- **API** returns structured data with `subject_location_pairs` array
- **Frontend** displays each pair cleanly with icons and formatting

---

## Troubleshooting

### Issue: Locations not showing correctly
**Cause**: Mismatch in subject vs location count
**Solution**: Ensure subjects count = locations count, and use the same order

### Issue: Weird formatting in display
**Cause**: Extra spaces or inconsistent separators
**Solution**: Use exactly ` / ` (space-slash-space) as separator

### Issue: Faculty showing as null for some subjects
**Cause**: Faculty assignments not in database for that subject
**Solution**: Make sure faculty are assigned to each subject in Admin → Subject Assignment

---

## API Response Format

When fetching `/students/me/live-schedule`, multi-subject periods return:

```json
{
  "period": 5,
  "day": "Monday",
  "status": "Currently Going",
  "subject_location_pairs": [
    {
      "subject": "GENDER STUDIES",
      "location": "A203",
      "faculty": "Dr. Patel"
    },
    {
      "subject": "INDUSTRIAL PSYCHOLOGY",
      "location": "A204",
      "faculty": "Dr. Kumar"
    },
    {
      "subject": "ELEMENTS OF LITERATURE",
      "location": "A205",
      "faculty": "Dr. Sinha"
    }
  ]
}
```

---

## Migration Steps

1. **Update your Excel/CSV** file with the new format (see examples above)
2. **Delete existing database**: `attendance.db`
3. **Re-import timetable** CSV through Admin dashboard
4. **Assign faculty** to subjects through Admin → Subject Assignment
5. **View in student portal** - Multi-subject periods now display with all details

---

## Notes
- System supports **unlimited number of subjects** per period (tested with 2-10+)
- All whitespace is automatically trimmed
- Case-insensitive matching for subjects
- Location is optional (defaults to "-" if not provided)
- Backwards compatible with single-subject entries
