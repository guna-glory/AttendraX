import React, { useEffect, useState, useMemo } from 'react'
import { BookOpen, Briefcase, Users, AlertCircle, ChevronDown, Eye } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts'
import Chart from '../../components/Chart.jsx'
import Spinner from '../../components/Spinner.jsx'
import Modal from '../../components/Modal.jsx'
import {
  getAdminKpis,
  getAdminTrend,
  listAdminClasses,
  getAdminDefaulters
} from '../../api/admin.js'
import { downloadCsv } from '../../api/download.js'
import { useToast } from '../../toast/ToastContext.jsx'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(2)}%`
}

export default function Dashboard() {
  const toast = useToast()
  const [loading, setLoading] = useState(true)
  const [defaultersLoading, setDefaultersLoading] = useState(false)
  const [error, setError] = useState('')
  const [kpis, setKpis] = useState(null)
  const [trend, setTrend] = useState([])
  const [classes, setClasses] = useState([])
  const [defaulters, setDefaulters] = useState([])
  const [minAttendance, setMinAttendance] = useState(75)

  // Filter state
  const [filterClass, setFilterClass] = useState('')
  const [filterThreshold, setFilterThreshold] = useState(75)

  // Saved filters state
  const [savedFilters, setSavedFilters] = useState(() => {
    const stored = localStorage.getItem('admin-saved-filters')
    return stored ? JSON.parse(stored) : []
  })

  // Detail modal state
  const [selectedStudent, setSelectedStudent] = useState(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [k, t, c] = await Promise.all([
          getAdminKpis(),
          getAdminTrend(),
          listAdminClasses(),
        ])
        if (cancelled) return
        setKpis(k)
        setTrend(Array.isArray(t?.trend) ? t.trend : [])
        
        const classRows = Array.isArray(c?.rows) ? c.rows : []
        setClasses(classRows)
        setMinAttendance(k?.min_attendance ?? 75)
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load admin dashboard'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  // Load global defaulters separately
  useEffect(() => {
    let cancelled = false
    async function loadDefaulters() {
      setDefaultersLoading(true)
      try {
        const res = await getAdminDefaulters({ minAttendance })
        if (cancelled) return
        const defaulterRows = Array.isArray(res?.rows) ? res.rows : []
        setDefaulters(defaulterRows.slice(0, 10)) // Show top 10
      } catch (e) {
        if (cancelled) return
        console.error('Failed to load defaulters:', e)
      } finally {
        if (!cancelled) setDefaultersLoading(false)
      }
    }
    loadDefaulters()
    return () => { cancelled = true }
  }, [minAttendance])

  const classPercentageData = useMemo(() => {
    return classes.map(cls => ({
      name: cls.class_name,
      value: Number(cls.avg_attendance_pct) || 0
    }))
  }, [classes])

  // Filter defaulters by class and threshold
  const filteredDefaulters = useMemo(() => {
    return defaulters.filter(d => {
      const classMatch = !filterClass || d.class_name === filterClass
      const thresholdMatch = d.attendance_pct < filterThreshold
      return classMatch && thresholdMatch
    })
  }, [defaulters, filterClass, filterThreshold])

  const activeFilters = (filterClass ? 1 : 0) + (filterThreshold !== 75 ? 1 : 0)
  const classOptions = ['All Classes', ...Array.from(new Set(classes.map(c => c.class_name)))]

  // Save current filter
  const saveCurrentFilter = () => {
    const currentFilter = {
      id: Date.now(),
      name: `${filterClass || 'All'} - ${filterThreshold}%`,
      class: filterClass,
      threshold: filterThreshold,
      createdAt: new Date().toISOString()
    }
    const updated = [...savedFilters.slice(-9), currentFilter] // Keep max 10
    setSavedFilters(updated)
    localStorage.setItem('admin-saved-filters', JSON.stringify(updated))
    toast({ type: 'success', title: 'Filter saved', message: currentFilter.name })
  }

  // Apply saved filter
  const applySavedFilter = (filter) => {
    setFilterClass(filter.class)
    setFilterThreshold(filter.threshold)
    toast({ type: 'info', title: 'Filter applied', message: filter.name })
  }

  // Delete saved filter
  const deleteSavedFilter = (id) => {
    const updated = savedFilters.filter(f => f.id !== id)
    setSavedFilters(updated)
    localStorage.setItem('admin-saved-filters', JSON.stringify(updated))
  }

  // Export data helper
  const exportStudentRecord = (student) => {
    const csv = ['NAME,REG_NO,CLASS,ATTENDANCE_%'].concat(
      [[student.name, student.reg_no, student.class_name, student.attendance_pct].join(',')]
    ).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${student.reg_no}-attendance.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const classCols = useMemo(() => [
    { 
      key: 'class_name', 
      header: 'CLASS NAME',
      render: (r) => (
        <div>
          <div className="font-semibold text-gray-900">{r.class_name}</div>
          <div className="text-xs text-gray-500 font-normal mt-0.5">{r.faculty !== 'Not Assigned' ? `${r.faculty}` : 'Unassigned'}</div>
        </div>
      )
    },
    { key: 'total_students', header: 'TOTAL STUDENTS', render: (r) => <span className="text-gray-900 font-medium">{r.total_students} Students</span> },
    { 
      key: 'avg_attendance_pct', 
      header: 'AVG ATTENDANCE %',
      render: (r) => {
        const p = Number(r.avg_attendance_pct)
        let barColor = 'bg-blue-500'
        if (p >= 75) barColor = 'bg-green-500'
        else if (p >= 50) barColor = 'bg-amber-500'
        else barColor = 'bg-red-500'

        return (
          <div className="flex items-center gap-3">
            <span className="font-bold text-gray-900 w-12 text-right">{pct(r.avg_attendance_pct)}</span>
            <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full ${barColor} rounded-full`} style={{ width: `${Math.min(100, Math.max(0, p))}%` }} />
            </div>
          </div>
        )
      }
    },
    { 
      key: 'defaulters', 
      header: 'DEFAULTERS',
      render: (r) => (
        <span className={`inline-flex items-center justify-center min-w-[32px] h-7 px-2 rounded-full text-xs font-bold ${r.defaulters > 0 ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-600'}`}>
          {r.defaulters}
        </span>
      )
    }
  ], [])

  const defaulterCols = useMemo(() => [
    { 
      key: 'reg_no', 
      header: 'REGISTER NO',
      render: (r) => <span className="font-medium text-fg">{r.reg_no}</span>
    },
    { 
      key: 'name', 
      header: 'NAME',
      render: (r) => <span className="text-fg">{r.name}</span>
    },
    { 
      key: 'class_name', 
      header: 'CLASS',
      render: (r) => <span className="text-muted font-medium">{r.class_name}</span>
    },
    { 
      key: 'attendance_pct', 
      header: 'ATTENDANCE %',
      render: (r) => {
        const p = Number(r.attendance_pct)
        let color = 'text-red-600'
        if (p >= 60) color = 'text-orange-600'
        return <span className={`font-semibold ${color}`}>{pct(r.attendance_pct)}</span>
      }
    }
  ], [])

  return (
    <div className="space-y-8 pb-10 px-2 bg-app min-h-screen">
      {/* Header Section */}
      <div className="border-b border-border bg-surface px-6 pt-6 pb-6 -mx-2">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-muted uppercase tracking-widest mb-2">DASHBOARD / ANALYTICS</p>
            <h1 className="text-3xl font-bold text-fg tracking-tight">Admin Overview</h1>
          </div>
        </div>
      </div>

      {error && <div className="mx-auto max-w-7xl rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 px-4 py-3 text-sm text-red-700 dark:text-red-200">{error}</div>}

      {/* KPI Cards */}
      <div className="mx-auto max-w-7xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Total Classes */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow group">
          <div className="flex justify-between items-start mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-lg">
                <BookOpen size={20} strokeWidth={2} />
              </div>
              <div>
                <p className="text-xs text-muted font-semibold">Total Classes</p>
                <p className="text-2xl font-bold text-fg mt-0.5">{kpis?.total_classes ?? '—'}</p>
              </div>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400">+4%</span>
          </div>
        </div>

        {/* Faculty */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow group">
          <div className="flex justify-between items-start mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 rounded-lg">
                <Briefcase size={20} strokeWidth={2} />
              </div>
              <div>
                <p className="text-xs text-muted font-semibold">Faculty</p>
                <p className="text-2xl font-bold text-fg mt-0.5">{kpis?.total_faculty ?? '—'}</p>
              </div>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-surface2 text-muted">No change</span>
          </div>
        </div>

        {/* Students */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow group">
          <div className="flex justify-between items-start mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-lg">
                <Users size={20} strokeWidth={2} />
              </div>
              <div>
                <p className="text-xs text-muted font-semibold">Students</p>
                <p className="text-2xl font-bold text-fg mt-0.5">{kpis?.total_students ?? '—'}</p>
              </div>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400">+12%</span>
          </div>
        </div>

        {/* Defaulters */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm hover:shadow-md transition-shadow group">
          <div className="flex justify-between items-start mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg">
                <AlertCircle size={20} strokeWidth={2} />
              </div>
              <div>
                <p className="text-xs text-muted font-semibold">Defaulters (&lt;75%)</p>
                <p className="text-2xl font-bold text-fg mt-0.5">{kpis?.defaulters ?? '—'}</p>
              </div>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400">-2%</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Attendance Trend Chart */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-lg font-bold text-fg tracking-tight">Attendance Trend</h2>
              <p className="text-sm text-muted mt-1">Average student attendance across all classes for the last 7 days</p>
            </div>
          </div>
          {loading && <div className="h-80 flex items-center justify-center"><Spinner size="md"/></div>}
          {!loading && (
            <>
              {trend.length === 0 && <div className="h-80 flex items-center justify-center text-muted"><p className="text-sm">No trend data available (fetched {trend.length} items)</p></div>}
              {trend.length > 0 && (
                <ResponsiveContainer width="100%" height={320}>
                  <AreaChart data={trend} margin={{ top: 10, right: 12, bottom: 8, left: 0 }}>
                    <defs>
                      <linearGradient id="colorArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
                    <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} axisLine={false} tickLine={false} stroke="#9CA3AF" />
                    <YAxis domain={[60, 100]} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Area type="monotone" dataKey="attendance_pct" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorArea)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </>
          )}
        </div>

        {/* Attendance Comparison Pie Chart */}
        <div className="bg-surface rounded-xl border border-border p-6 shadow-sm">
          <h2 className="text-lg font-bold text-fg tracking-tight mb-6">Attendance Comparison Across Classes</h2>
          {loading && <div className="h-80 flex items-center justify-center"><Spinner size="md"/></div>}
          {!loading && classes.length > 0 && (
            <ResponsiveContainer width="100%" height={400}>
              <PieChart margin={{ top: 0, right: 100, bottom: 0, left: 100 }}>
                <Tooltip />
                <Legend wrapperStyle={{ paddingTop: '20px', color: '#9CA3AF' }} />
                <Pie
                  data={classPercentageData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={110}
                  paddingAngle={2}
                  label={({ name, percent }) => `${name} ${Math.round(percent * 100)}%`}
                  labelLine={false}
                >
                  {classPercentageData.map((_, idx) => (
                    <Cell key={`cell_${idx}`} fill={idx === 0 ? '#3b82f6' : idx === 1 ? '#8b5cf6' : '#ec4899'} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )}
          {!loading && classes.length === 0 && (
            <div className="h-80 flex items-center justify-center text-gray-400 dark:text-gray-500">
              <p className="text-sm">No class data available</p>
            </div>
          )}
        </div>
      </div>

      {/* Class Overview Table */}
      <div className="mx-auto max-w-7xl bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">Class Overview</h2>
          <button className="text-sm text-blue-600 dark:text-blue-400 font-bold hover:text-blue-800 dark:hover:text-blue-300 transition-colors">View All Classes</button>
        </div>
        {loading && <div className="h-64 flex items-center justify-center"><Spinner size="md"/></div>}
        {!loading && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  {classCols.map(c => (
                    <th key={c.key} className="pb-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{c.header}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                {classes.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-gray-400 dark:text-gray-500 text-sm">No class data found</td></tr>
                ) : (
                  classes.map((row, idx) => (
                    <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      {classCols.map(c => (
                        <td key={c.key} className="py-4 align-middle text-gray-900 dark:text-gray-100">
                          {c.render ? c.render(row) : row[c.key]}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Global Defaulters Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 shadow-sm">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">Global Defaulters (All Classes)</h2>
            {activeFilters > 0 && (
              <span className="px-2 py-1 bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200 text-xs font-semibold rounded-full">
                {activeFilters} filter{activeFilters !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          <span className="text-xs text-gray-500 dark:text-gray-400">Min Attendance: {minAttendance}%</span>
        </div>

        {/* Saved Filters Panel */}
        {savedFilters.length > 0 && (
          <div className="mb-6 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold text-amber-900 dark:text-amber-200 uppercase tracking-widest">Quick Filters</label>
              <span className="text-xs text-amber-700 dark:text-amber-300">{savedFilters.length} saved</span>
            </div>
            <div className="flex flex-wrap gap-2">
            </div>
          </div>
        )}

        {/* Filter Controls */}
        <div className="mb-6 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-100 dark:border-gray-600">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-widest">Class</label>
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">All Classes</option>
                {classOptions.slice(1).map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-2 uppercase tracking-widest">Attendance Below</label>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={filterThreshold}
                  onChange={(e) => setFilterThreshold(Number(e.target.value))}
                  className="flex-1"
                />
                <span className="text-sm font-semibold text-gray-900 dark:text-white min-w-[3rem]">{filterThreshold}%</span>
              </div>
            </div>
            <div className="flex items-end gap-2">
              <button
                onClick={() => {
                  setFilterClass('')
                  setFilterThreshold(75)
                }}
                className="flex-1 px-4 py-2 bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-lg font-medium text-sm hover:bg-gray-300 dark:hover:bg-gray-500 transition-colors"
              >
                Reset Filters
              </button>
            </div>
          </div>
        </div>

        {defaultersLoading && <div className="h-64 flex items-center justify-center"><Spinner size="md"/></div>}
        {!defaultersLoading && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700">
                  {defaulterCols.map(c => (
                    <th key={c.key} className="pb-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">{c.header}</th>
                  ))}
                  <th className="pb-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">QUICK ACCESS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                {filteredDefaulters.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-gray-400 dark:text-gray-500 text-sm">
                    {defaulters.length === 0 ? 'No defaulters found' : 'No defaulters match the selected filters'}
                  </td></tr>
                ) : (
                  filteredDefaulters.map((row, idx) => (
                    <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors group">
                      {defaulterCols.map(c => (
                        <td key={c.key} className="py-4 align-middle text-gray-900 dark:text-gray-100">
                          {c.render ? c.render(row) : row[c.key]}
                        </td>
                      ))}
                      <td className="py-4 align-middle">
                        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => {
                              setSelectedStudent(row)
                              setDetailModalOpen(true)
                            }}
                            className="p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded transition-colors"
                            title="View details"
                          >
                            <Eye size={16} />
                          </button>

                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={detailModalOpen} title="Student Details" onClose={() => setDetailModalOpen(false)}>
        {selectedStudent && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Registration No.</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">{selectedStudent.reg_no}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Name</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">{selectedStudent.name}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Class</p>
                <p className="text-lg font-bold text-gray-900 dark:text-white mt-1">{selectedStudent.class_name}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Attendance %</p>
                <p className="text-lg font-bold text-red-600 dark:text-red-400 mt-1">{selectedStudent.attendance_pct.toFixed(2)}%</p>
              </div>
            </div>
            <div className="flex gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setDetailModalOpen(false)}
                className="flex-1 px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg font-medium text-sm transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

    </div>
  )
}
