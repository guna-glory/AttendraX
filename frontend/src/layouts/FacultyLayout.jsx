import React, { useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar.jsx'
import Topbar from '../components/Topbar.jsx'
import { useAuth } from '../auth/AuthContext.jsx'
import { useTheme } from '../theme/ThemeContext.jsx'

export default function FacultyLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { principal } = useAuth()
  const { isDark } = useTheme()

  const nav = useMemo(
    () => [
      { label: 'Dashboard', to: '/faculty/dashboard' },
      { label: 'Mark Attendance', to: '/faculty/mark-attendance' },
      { label: 'Class Overview', to: '/faculty/class-overview' },
      { label: 'Subject Assignment', to: '/faculty/subject-assignment' },
      { label: 'Reports', to: '/faculty/reports' },
      { label: 'Settings', to: '/faculty/settings' },
    ],
    [],
  )

  const user = principal ? {
    name: principal.username || 'Dr. Julian Vance',
    role: principal.role === 'faculty' ? 'Senior Professor' : principal.role,
  } : { name: 'Dr. Julian Vance', role: 'Senior Professor' }

  return (
    <div className="min-h-screen flex bg-app">
      <Sidebar
        title="AttendraX"
        variant="light"
        items={nav}
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
        user={user}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar onMenuClick={() => setMobileOpen(true)} />
        <main className="flex-1 p-6 lg:p-10 overflow-x-hidden bg-app">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
