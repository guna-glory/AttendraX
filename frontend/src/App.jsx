import React from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Login from './pages/auth/Login.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import AdminLayout from './layouts/AdminLayout.jsx'
import FacultyLayout from './layouts/FacultyLayout.jsx'
import StudentLayout from './layouts/StudentLayout.jsx'

import AdminDashboard from './pages/admin/Dashboard.jsx'
import FacultyManagement from './pages/admin/FacultyManagement.jsx'
import AdminReports from './pages/admin/Reports.jsx'
import AdminClassOverview from './pages/admin/ClassOverview.jsx'

import FacultyDashboard from './pages/faculty/Dashboard.jsx'
import MarkAttendance from './pages/faculty/MarkAttendance.jsx'
import FacultyReports from './pages/faculty/Reports.jsx'
import ClassOverview from './pages/faculty/ClassOverview.jsx'
import SubjectAssignment from './pages/faculty/SubjectAssignment.jsx'
import FacultySettings from './pages/faculty/Settings.jsx'

import StudentDashboard from './pages/student/Dashboard.jsx'
import StudentAlerts from './pages/student/Alerts.jsx'
import StudentSubjects from './pages/student/Subjects.jsx'
import StudentHistory from './pages/student/History.jsx'

function Forbidden() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-3xl border border-border bg-surface p-6 shadow-sm">
        <div className="text-lg font-semibold">403 — Forbidden</div>
        <div className="mt-2 text-sm text-muted">
          You do not have permission to view this page.
        </div>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forbidden" element={<Forbidden />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute allow={['admin']}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="faculty" element={<FacultyManagement />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="classes" element={<AdminClassOverview />} />
        <Route index element={<Navigate to="dashboard" replace />} />
      </Route>

      <Route
        path="/faculty"
        element={
          <ProtectedRoute allow={['faculty']}>
            <FacultyLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<FacultyDashboard />} />
        <Route path="mark-attendance" element={<MarkAttendance />} />
        <Route path="reports" element={<FacultyReports />} />
        <Route path="class-overview" element={<ClassOverview />} />
        <Route path="subject-assignment" element={<SubjectAssignment />} />
        <Route path="settings" element={<FacultySettings />} />
        <Route index element={<Navigate to="dashboard" replace />} />
      </Route>

      <Route
        path="/student"
        element={
          <ProtectedRoute allow={['student']}>
            <StudentLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<StudentDashboard />} />
        <Route path="alerts" element={<StudentAlerts />} />
        <Route path="subjects" element={<StudentSubjects />} />
        <Route path="history" element={<StudentHistory />} />
        <Route index element={<Navigate to="dashboard" replace />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
