import React, { useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from '../components/Sidebar.jsx'
import Topbar from '../components/Topbar.jsx'
import { useAuth } from '../auth/AuthContext.jsx'

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const { principal } = useAuth()

  const nav = useMemo(
    () => [
      { label: 'Dashboard', to: '/admin/dashboard' },
      { label: 'Faculty Management', to: '/admin/faculty' },
      { label: 'Class Overview', to: '/admin/classes' },
      { label: 'Reports', to: '/admin/reports' },
    ],
    [],
  )

  const user = principal ? {
    name: principal.username || 'Admin User',
    email: 'admin@college.edu', // placeholder or get from principal
    role: principal.role || 'System Controller'
  } : { name: 'Admin User', email: 'admin@college.edu', role: 'System Controller' }

  return (
    <div className="min-h-screen flex bg-app">
      <Sidebar
        title="AttendraX"
        variant="dark"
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
