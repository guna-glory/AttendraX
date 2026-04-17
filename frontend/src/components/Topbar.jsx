import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { useTheme } from '../theme/ThemeContext.jsx'
import { Search, HelpCircle, Calendar as CalendarIcon, Sun, Moon } from 'lucide-react'

function Avatar({ name }) {
  const initials = name
    ? name.slice(0, 2).toUpperCase()
    : '?'
  return (
    <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary opacity-80 flex items-center justify-center shadow-sm border border-primary">
      <span className="text-sm font-bold text-primaryFg">{initials}</span>
    </div>
  )
}

export default function Topbar({ onMenuClick }) {
  const { principal } = useAuth()
  const { isDark, toggle: toggleTheme } = useTheme()
  const location = useLocation()
  
  const pathname = location.pathname
  let title = 'Portal'
  let subtitle = ''
  let showProfile = false
  let showSearch = false
  let showHelp = false
  let showCalendarIcon = false

  if (pathname.startsWith('/admin/dashboard')) {
    title = 'Admin Overview'
    subtitle = 'DASHBOARD / ANALYTICS'
    showProfile = true
  } else if (pathname.startsWith('/admin')) {
    title = 'Admin Portal'
    showProfile = true
  } else if (pathname.startsWith('/faculty/dashboard')) {
    title = 'Faculty Portal'
    showSearch = true
  } else if (pathname.startsWith('/faculty/mark-attendance')) {
    title = 'Record Attendance'
    showHelp = true
    showCalendarIcon = true
  } else if (pathname.startsWith('/student')) {
    title = pathname.includes('dashboard') ? 'Attendance Overview' : 'Student Portal'
    showProfile = true
  }

  const displayName = principal?.username || principal?.reg_no || 'Admin User'
  const roleLabel = principal?.role === 'admin' 
    ? 'System Controller' 
    : principal?.role === 'student' ? 'Student' : 'Faculty'
  
  const topRoleName = principal?.role === 'admin' ? 'Administrator' : displayName

  return (
    <header className="sticky top-0 z-30 flex h-20 items-center justify-between gap-3 border-b border-border bg-surface px-6 lg:px-10">
      {/* Left: hamburger (mobile) + Title */}
      <div className="flex items-center gap-4 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="md:hidden flex items-center justify-center w-10 h-10 rounded-xl border border-border bg-surface2 hover:bg-border transition text-muted"
          aria-label="Open navigation"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M3 12h18M3 6h18M3 18h18" />
          </svg>
        </button>

        <div className="flex items-center gap-3 cursor-default select-none">
          {showCalendarIcon && (
            <div className="text-primary">
              <CalendarIcon size={24} strokeWidth={2.5} />
            </div>
          )}
          <div className="flex flex-col">
            <h1 className="text-[22px] font-bold text-fg leading-tight tracking-tight">{title}</h1>
            {subtitle && <span className="text-[11px] font-bold text-muted uppercase tracking-widest mt-0.5">{subtitle}</span>}
          </div>
        </div>
      </div>

      {/* Right: icons + user */}
      <div className="flex items-center gap-5 flex-shrink-0">
        
        {/* Removed search student ID functionality */}

        <button 
          onClick={toggleTheme}
          className="text-muted hover:text-fg transition p-1.5 rounded-lg hover:bg-surface2"
          aria-label="Toggle dark mode"
        >
          {isDark ? <Sun size={20} strokeWidth={2.5} /> : <Moon size={20} strokeWidth={2.5} />}
        </button>

        {showHelp && (
          <button className="text-muted hover:text-fg transition">
            <HelpCircle size={22} strokeWidth={2.5} />
          </button>
        )}

        {showProfile && (
          <div className="hidden sm:flex items-center gap-3 pl-2">
            <div className="text-right leading-tight">
              <div className="text-sm font-bold text-fg truncate max-w-[10rem]">{topRoleName}</div>
              <div className="text-[12px] text-muted font-medium">{roleLabel}</div>
            </div>
            <Avatar name={displayName} />
          </div>
        )}
      </div>
    </header>
  )
}
