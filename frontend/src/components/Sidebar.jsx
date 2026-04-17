import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, BookOpen, BarChart3, Settings, ClipboardList, AlertTriangle, Clock, HelpCircle, LogOut } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { useTheme } from '../theme/ThemeContext'

// Icon mapping based on labels
const iconMap = {
  'Dashboard': LayoutDashboard,
  'Faculty Management': Users,
  'Reports': BarChart3,
  'Settings': Settings,
  'Mark Attendance': ClipboardList,
  'Class Overview': BookOpen,
  'Subject Assignment': ClipboardList,
  'Alerts': AlertTriangle,
  'Subjects': BookOpen,
  'History': Clock,
}

export default function Sidebar({
  title,
  subtitle,
  variant = 'light',
  items,
  collapsed,
  onToggle,
  mobileOpen = false,
  onMobileClose,
  user
}) {
  const isDark = variant === 'dark'
  const navigate = useNavigate()
  const { logout } = useAuth()
  const { isDark: isThemeDark } = useTheme()

  const handleLogout = () => {
    logout()
    navigate('/auth/login')
  }

  // Use CSS theme variables for colors
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm md:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={[
          'fixed md:sticky top-0 left-0 z-50 md:z-20 h-screen flex flex-col',
          'bg-sidebar border-sidebarBorder border-r shadow-sm',
          'transition-[width,transform] duration-200 ease-out',
          collapsed ? 'md:w-[80px] w-64' : 'md:w-64 w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        ].join(' ')}
      >
        {/* ── Logo / Brand ─────────────────────────────────────── */}
        <div
          className="flex items-center gap-3 px-6 h-20 flex-shrink-0 border-b border-sidebarBorder"
        >
          {/* Brand icon */}
          <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-md">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
              <path d="M6 12v5c3 3 9 3 12 0v-5"/>
            </svg>
          </div>

          {!collapsed && (
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <div className="font-bold text-lg text-sidebarFg truncate tracking-tight">
                {title}
              </div>
              {subtitle && (
                <div className="text-[11px] text-sidebarMuted truncate leading-tight">
                  {subtitle}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Navigation ───────────────────────────────────────── */}
        <nav className="flex-1 overflow-y-auto px-4 py-6">
          <ul className="space-y-2">
            {items.map((item) => {
              const IconComponent = iconMap[item.label] || LayoutDashboard

              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={() => typeof onMobileClose === 'function' && onMobileClose()}
                    className={({ isActive }) =>
                      [
                        'flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-black uppercase tracking-widest transition-all duration-300 group',
                        isActive
                          ? 'bg-primary text-primaryFg shadow-xl translate-x-1'
                          : 'text-sidebarMuted hover:bg-sidebarBorder hover:text-sidebarFg hover:translate-x-1',
                      ].join(' ')
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <IconComponent size={18} strokeWidth={isActive ? 3 : 2} className={isActive ? 'text-primaryFg' : 'group-hover:text-primary transition-colors'} />
                        {!collapsed && (
                          <span className="truncate">
                            {item.label}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              )
            })}
          </ul>
        </nav>

        {/* ── User Profile & Logout at Bottom ──────────────────────────────────────── */}
        <div className="flex-shrink-0 border-t border-sidebarBorder p-4 flex flex-col gap-3">
          {!collapsed && user && (
            <>
              <div className="flex items-center gap-3 rounded-2xl bg-surface2 p-3 shadow-inner">
                <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary font-bold">
                  {user.name?.[0]?.toUpperCase() || 'A'}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-sidebarFg truncate">{user.name}</div>
                  <div className="text-[11px] text-sidebarMuted truncate">{user.email || user.role}</div>
                </div>
              </div>
            </>
          )}
          
          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-black uppercase tracking-widest transition-all duration-300 w-full bg-red-50/20 text-red-600 dark:text-red-400 hover:bg-red-100/30 hover:text-red-700 dark:hover:text-red-300 border border-red-200/30 dark:border-red-900/30"
            title="Logout from your account"
          >
            <LogOut size={18} strokeWidth={2} />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
        
        {/* Support Link */}
        {!collapsed && !user && (
           <div className="p-4 flex-shrink-0 mt-auto">
             <div className="text-[10px] font-bold text-sidebarMuted uppercase tracking-widest pl-2 mb-2">Support</div>
             <a href="#" className="flex items-center gap-2 text-sm text-sidebarMuted hover:text-sidebarFg px-2 py-2">
                <HelpCircle size={16} /> Help Center
             </a>
           </div>
        )}
      </aside>
    </>
  )
}

