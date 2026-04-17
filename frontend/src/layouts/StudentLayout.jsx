import React, { useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar.jsx'
import Topbar from '../components/Topbar.jsx'
import { useAuth } from '../auth/AuthContext.jsx'

export default function StudentLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { principal } = useAuth()

  const nav = useMemo(
    () => [
      { label: 'Dashboard', to: '/student/dashboard' },
      { label: 'Alerts', to: '/student/alerts' },
      { label: 'Subjects', to: '/student/subjects' },
      { label: 'History', to: '/student/history' },
    ],
    [],
  )

  const user = principal ? {
    name: principal.reg_no || 'Student User',
    role: principal.role || 'Student',
  } : { name: 'Student User', role: 'Student' }

  return (
    <div className="min-h-screen flex bg-app">
      <Sidebar
        title="AttendraX"
        subtitle="University Admin"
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
