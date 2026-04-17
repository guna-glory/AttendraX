from __future__ import annotations

from sqlalchemy import Integer, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


# IMPORTANT: These models are mapped to an existing SQLite database.
# They must mirror the current schema of attendance.db exactly.
# Do not add foreign keys or new constraints that change behavior.


class Admin(Base):
    __tablename__ = "admin"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str | None] = mapped_column(Text, unique=True)
    password: Mapped[str | None] = mapped_column(Text)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(Text, primary_key=True)
    value: Mapped[str | None] = mapped_column(Text)


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (
        UniqueConstraint("student_id", "date", "period", name="sqlite_autoindex_attendance_1"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_id: Mapped[int | None] = mapped_column(Integer)
    class_id: Mapped[int | None] = mapped_column(Integer)
    subject: Mapped[str | None] = mapped_column(Text)
    subject_faculty_id: Mapped[int | None] = mapped_column(Integer)
    date: Mapped[str | None] = mapped_column(Text)
    period: Mapped[int | None] = mapped_column(Integer)
    status: Mapped[str | None] = mapped_column(Text)


class Class(Base):
    __tablename__ = "classes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)


class FacultySubjectGroup(Base):
    __tablename__ = "faculty_subject_groups"
    __table_args__ = (
        UniqueConstraint(
            "faculty_username",
            "class_name",
            "subject",
            "student_id",
            name="sqlite_autoindex_faculty_subject_groups_1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    faculty_username: Mapped[str] = mapped_column(Text, nullable=False)
    class_name: Mapped[str] = mapped_column(Text, nullable=False)
    subject: Mapped[str] = mapped_column(Text, nullable=False)
    student_id: Mapped[int] = mapped_column(Integer, nullable=False)


class FacultySubject(Base):
    __tablename__ = "faculty_subjects"
    __table_args__ = (
        UniqueConstraint(
            "faculty_username",
            "class_name",
            "subject",
            name="sqlite_autoindex_faculty_subjects_1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    faculty_username: Mapped[str] = mapped_column(Text, nullable=False)
    class_name: Mapped[str] = mapped_column(Text, nullable=False)
    subject: Mapped[str] = mapped_column(Text, nullable=False)


class FacultySetting(Base):
    __tablename__ = "faculty_settings"
    __table_args__ = (
        UniqueConstraint(
            "faculty_username",
            "key",
            name="sqlite_autoindex_faculty_settings_1",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    faculty_username: Mapped[str] = mapped_column(Text, nullable=False)
    key: Mapped[str] = mapped_column(Text, nullable=False)
    value: Mapped[str | None] = mapped_column(Text)


class Staff(Base):
    __tablename__ = "staff"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str | None] = mapped_column(Text, unique=True)
    password: Mapped[str | None] = mapped_column(Text)
    class_name: Mapped[str | None] = mapped_column(Text)


class StudentAuth(Base):
    __tablename__ = "student_auth"

    reg_no: Mapped[str] = mapped_column(Text, primary_key=True)
    dob: Mapped[str] = mapped_column(Text, nullable=False)


class Student(Base):
    __tablename__ = "students"

    student_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    reg_no: Mapped[str] = mapped_column(Text, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    class_name: Mapped[str] = mapped_column("class", Text, nullable=False)
    class_id: Mapped[int | None] = mapped_column(Integer)
    email: Mapped[str | None] = mapped_column(Text)
    phone_number: Mapped[str | None] = mapped_column(Text)


class SubjectFacultyMap(Base):
    __tablename__ = "subject_faculty_map"
    __table_args__ = (
        UniqueConstraint("class_id", "subject", name="sqlite_autoindex_subject_faculty_map_1"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    class_id: Mapped[int | None] = mapped_column(Integer)
    subject: Mapped[str | None] = mapped_column(Text)
    faculty_id: Mapped[int | None] = mapped_column(Integer)


class Timetable(Base):
    __tablename__ = "timetable"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    class_name: Mapped[str | None] = mapped_column("class", Text)
    day: Mapped[str | None] = mapped_column(Text)
    period: Mapped[int | None] = mapped_column(Integer)
    subject: Mapped[str | None] = mapped_column(Text)
    display_subject: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(Text)
