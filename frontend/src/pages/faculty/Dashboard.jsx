import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle, TrendingUp, Users, X } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import Chart from '../../components/Chart.jsx'
import {
  getFacultyDashboardSummary,
  getFacultyTodaySchedule,
  getFacultyTopStudents,
  getFacultyAtRisk,
  getFacultyAllDefaulters,
  getFacultyDashboardSubjectSummary,
} from '../../api/faculty.js'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(1)}%`
}

function getTimeInMinutes(timeStr) {
  if (!timeStr) return null
  const [time] = timeStr.split('-')
  if (!time) return null
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + (minutes || 0)
}

function getPeriodStatus(timeRange) {
  if (!timeRange) return { status: 'Upcoming', color: 'blue', label: 'Upcoming' }
  
  const [startStr, endStr] = timeRange.split('-')
  if (!startStr || !endStr) return { status: 'Upcoming', color: 'blue', label: 'Upcoming' }
  
  const startTime = getTimeInMinutes(startStr)
  const endTime = getTimeInMinutes(endStr)
  const currentTime = new Date()
  const currentMinutes = currentTime.getHours() * 60 + currentTime.getMinutes()
  
  if (startTime === null || endTime === null) {
    return { status: 'Upcoming', color: 'blue', label: 'Upcoming' }
  }
  
  if (currentMinutes < startTime) {
    return { status: 'Upcoming', color: 'blue', label: 'Upcoming' }
  } else if (currentMinutes >= startTime && currentMinutes <= endTime) {
    return { status: 'Currently Going', color: 'green', label: 'Currently Going' }
  } else {
    return { status: 'Period Finished', color: 'gray', label: 'Period Finished' }
  }
}

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null)
  const [schedule, setSchedule] = useState(null)
  const [top, setTop] = useState([])
  const [risk, setRisk] = useState([])
  const [subjectSummary, setSubjectSummary] = useState(null)
  const [showAllDefaultersModal, setShowAllDefaultersModal] = useState(false)
  const [allDefaulters, setAllDefaulters] = useState([])
  const [loadingDefaulters, setLoadingDefaulters] = useState(false)
  const [defaultersError, setDefaultersError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [s, sch, t, r, subj] = await Promise.all([
          getFacultyDashboardSummary(),
          getFacultyTodaySchedule(),
          getFacultyTopStudents({ limit: 5 }),
          getFacultyAtRisk({ limit: 5 }),
          getFacultyDashboardSubjectSummary(),
        ])
        if (cancelled) return
        setSummary(s)
        setSchedule(sch)
        setTop(Array.isArray(t?.rows) ? t.rows : [])
        setRisk(Array.isArray(r?.rows) ? r.rows : [])
        setSubjectSummary(subj)
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load faculty dashboard'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const handleViewAllDefaulters = async () => {
    setShowAllDefaultersModal(true)
    setLoadingDefaulters(true)
    setDefaultersError('')
    try {
      const data = await getFacultyAllDefaulters({ threshold: 75 })
      setAllDefaulters(Array.isArray(data?.rows) ? data.rows : [])
    } catch (e) {
      setDefaultersError(String(e?.response?.data?.detail || e?.message || 'Failed to load defaulters'))
    } finally {
      setLoadingDefaulters(false)
    }
  }

  const scheduleRows = Array.isArray(schedule?.rows) ? schedule.rows : []
  const todayDate = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  
  // Prepare chart data for overall attendance - ensure it has data
  const overallChartData = summary && (summary.avg_attendance_pct !== null && summary.avg_attendance_pct !== undefined) ? [
    { name: 'Present', value: Math.round(Number(summary.avg_attendance_pct) || 0) },
    { name: 'Absent', value: Math.round(100 - (Number(summary.avg_attendance_pct) || 0)) }
  ] : []

  // Prepare chart data for subject-wise attendance
  const subjectChartData = Array.isArray(subjectSummary) && subjectSummary.length > 0
    ? subjectSummary
        .filter(s => s.subject && s.percentage !== null && s.percentage !== undefined)
        .map(s => ({
          name: s.subject.length > 15 ? s.subject.substring(0, 12) + '...' : s.subject,
          fullName: s.subject,
          value: Math.round(Number(s.percentage) || 0)
        }))
        .sort((a, b) => b.value - a.value) // Sort by percentage descending for better visualization
    : []

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner />
      </div>
    )
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-20 px-4 bg-app min-h-screen">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-6 pb-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold text-fg tracking-tight">Faculty Dashboard</h1>
          <p className="text-sm font-medium text-muted">{todayDate}</p>
        </div>
        <Link to="/faculty/mark-attendance" className="bg-primary hover:bg-primaryHover text-primaryFg font-semibold py-3 px-6 rounded-lg flex items-center gap-2 transition-colors w-fit">
          <CheckCircle size={18} />
          Mark Attendance
        </Link>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-4 text-sm font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      
      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Class Name */}
        <div className="bg-surface rounded-lg border border-border p-6 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg">
              <Users size={20} />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted uppercase tracking-wide">Class</p>
            <p className="text-3xl font-bold text-fg">{summary?.class_name || '—'}</p>
          </div>
        </div>

        {/* Total Students */}
        <div className="bg-surface rounded-lg border border-border p-6 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-lg">
              <Users size={20} />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted uppercase tracking-wide">Total Students</p>
            <p className="text-3xl font-bold text-fg">{summary?.total_students || 0}</p>
          </div>
        </div>

        {/* Average Attendance */}
        <div className="bg-surface rounded-lg border border-border p-6 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-lg">
              <TrendingUp size={20} />
            </div>
            {summary?.avg_attendance_pct >= 75 && (
              <span className="text-xs font-semibold text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-2 py-1 rounded">Good</span>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted uppercase tracking-wide">Average Attendance %</p>
            <p className="text-3xl font-bold text-fg">{summary?.avg_attendance_pct != null ? pct(summary.avg_attendance_pct) : '—'}</p>
          </div>
        </div>

        {/* Defaulters */}
        <div className="bg-surface rounded-lg border border-border p-6 shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg">
              <AlertTriangle size={20} />
            </div>
            {(summary?.defaulters || 0) > 0 && (
              <span className="text-xs font-semibold text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/20 px-2 py-1 rounded">Warning</span>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted uppercase tracking-wide">Defaulters (&lt;75%)</p>
            <p className="text-3xl font-bold text-fg">{summary?.defaulters || 0}</p>
          </div>
        </div>
      </div>

      {/* Today's Schedule */}
      <div className="bg-surface rounded-lg border border-border p-6 shadow-sm">
        <h2 className="text-lg font-bold text-fg mb-6 flex items-center gap-3">
          <div className="w-1 h-6 bg-primary rounded"></div>
          Today's Schedule — {new Date().toLocaleDateString('en-US', { weekday: 'long' })}
        </h2>

        {scheduleRows.length === 0 ? (
          <div className="py-12 text-center text-muted">
            <p className="text-sm font-medium">No scheduled classes today</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 font-semibold text-muted">Period</th>
                  <th className="text-left py-3 px-4 font-semibold text-muted">Time</th>
                  <th className="text-left py-3 px-4 font-semibold text-muted">Subject</th>
                  <th className="text-center py-3 px-4 font-semibold text-muted">Status</th>
                </tr>
              </thead>
              <tbody>
                {scheduleRows.map((row, idx) => {
                  const periodStatus = getPeriodStatus(row.time_range)
                  const statusColorMap = {
                    blue: { text: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/20' },
                    green: { text: 'text-green-600 dark:text-green-400', bg: 'bg-green-50 dark:bg-green-900/20' },
                    gray: { text: 'text-muted', bg: 'bg-surface2' }
                  }
                  const colors = statusColorMap[periodStatus.color] || statusColorMap.blue
                  
                  return (
                    <tr key={idx} className="border-b border-border hover:bg-surface2 transition-colors">
                      <td className="py-4 px-4 text-fg font-medium">P{row.period}</td>
                      <td className="py-4 px-4 text-muted">{row.time_range || '—'}</td>
                      <td className="py-4 px-4 text-fg font-medium">
                        {row.display_subject || row.subject || '—'}
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className={`text-xs font-semibold ${colors.text} ${colors.bg} px-3 py-1 rounded-full`}>
                          {periodStatus.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Overall Attendance Distribution */}
        <div className="bg-gradient-to-br from-slate-50 to-white dark:from-slate-800 dark:to-slate-750 rounded-lg border border-gray-200 dark:border-slate-700 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-1 h-6 bg-blue-600 rounded"></div>
            Overall Attendance Distribution
          </h2>
          {overallChartData && overallChartData.length > 0 ? (
            <Chart kind="pie" data={overallChartData} xKey="name" yKey="value" height={280} forceShow={true} />
          ) : (
            <div className="h-72 flex items-center justify-center text-gray-500 dark:text-gray-400">
              <p className="text-sm font-medium">No attendance data available</p>
            </div>
          )}
        </div>

        {/* Subject-wise Attendance */}
        <div className="bg-gradient-to-br from-slate-50 to-white dark:from-slate-800 dark:to-slate-750 rounded-lg border border-gray-200 dark:border-slate-700 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-1 h-6 bg-blue-600 rounded"></div>
            Subject-wise Attendance
          </h2>
          {subjectChartData && subjectChartData.length > 0 ? (
            <Chart kind="bar" data={subjectChartData} xKey="name" yKey="value" height={320} yDomain={[0, 100]} xTickAngle={-45} forceShow={true} />
          ) : (
            <div className="h-72 flex items-center justify-center text-gray-500 dark:text-gray-400">
              <p className="text-sm font-medium">No subject data available</p>
            </div>
          )}
        </div>
      </div>

      {/* Performance Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Students */}
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-slate-800 dark:to-slate-750 rounded-lg border border-green-200 dark:border-slate-700 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-3">
            <div className="w-1 h-6 bg-green-600 rounded"></div>
            Top Performers
          </h2>

          {top.length === 0 ? (
            <div className="py-12 text-center text-gray-500 dark:text-gray-400">
              <p className="text-sm font-medium">No data available</p>
            </div>
          ) : (
            <div className="space-y-3">
              {top.map((student, idx) => (
                <div key={idx} className="flex items-center justify-between p-4 bg-green-50 dark:bg-green-900/10 rounded-lg border border-green-100 dark:border-green-900/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-200 dark:bg-green-900/40 rounded-lg flex items-center justify-center text-green-700 dark:text-green-300 text-sm font-bold">
                      {idx + 1}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{student.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{student.reg_no}</p>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-green-600 dark:text-green-400">{pct(student.percentage)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* At Risk Students */}
        <div className="bg-gradient-to-br from-red-50 to-orange-50 dark:from-slate-800 dark:to-slate-750 rounded-lg border border-red-200 dark:border-slate-700 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-3">
              <div className="w-1 h-6 bg-red-600 rounded"></div>
              At Risk Students (Below 75%)
            </h2>
            {(summary?.defaulters || 0) > 0 && (
              <button
                onClick={handleViewAllDefaulters}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                View All ({summary?.defaulters})
              </button>
            )}
          </div>

          {risk.length === 0 ? (
            <div className="py-12 text-center text-gray-500 dark:text-gray-400">
              <p className="text-sm font-medium">All students above threshold</p>
            </div>
          ) : (
            <div className="space-y-3">
              {risk.map((student, idx) => (
                <div key={idx} className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-900/10 rounded-lg border border-red-100 dark:border-red-900/30">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-red-200 dark:bg-red-900/40 rounded-lg flex items-center justify-center text-red-700 dark:text-red-300 text-sm font-bold">
                      {idx + 1}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">{student.name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{student.reg_no}</p>
                    </div>
                  </div>
                  <p className="text-sm font-bold text-red-600 dark:text-red-400">{pct(student.percentage)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* All Defaulters Modal */}
      {showAllDefaultersModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-gray-200 dark:border-slate-700">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-slate-700 bg-gradient-to-r from-red-50 to-orange-50 dark:from-slate-700 dark:to-slate-750">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white">All Defaulters (Below 75%)</h3>
              <button
                onClick={() => setShowAllDefaultersModal(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-300 dark:hover:text-white transition-colors p-1"
              >
                <X size={24} />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 bg-white dark:bg-slate-800">
              {defaultersError && (
                <div className="mb-4 p-4 bg-red-100 dark:bg-red-900/40 border border-red-300 dark:border-red-700 rounded-lg text-red-800 dark:text-red-200 text-sm font-medium">
                  {defaultersError}
                </div>
              )}

              {loadingDefaulters ? (
                <div className="flex items-center justify-center py-12">
                  <Spinner />
                </div>
              ) : allDefaulters.length === 0 ? (
                <div className="py-12 text-center text-gray-500 dark:text-gray-400">
                  <p className="text-sm font-medium">No defaulters found</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-gray-300 dark:border-slate-600 bg-gray-50 dark:bg-slate-700">
                        <th className="text-left py-4 px-4 font-semibold text-gray-700 dark:text-gray-200">Rank</th>
                        <th className="text-left py-4 px-4 font-semibold text-gray-700 dark:text-gray-200">Name</th>
                        <th className="text-left py-4 px-4 font-semibold text-gray-700 dark:text-gray-200">Reg. No</th>
                        <th className="text-right py-4 px-4 font-semibold text-gray-700 dark:text-gray-200">Attendance %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allDefaulters.map((student, idx) => (
                        <tr key={idx} className="border-b border-gray-200 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors">
                          <td className="py-4 px-4">
                            <span className="inline-flex items-center justify-center w-8 h-8 bg-red-200 dark:bg-red-900/50 text-red-700 dark:text-red-300 font-semibold rounded-full text-sm">
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-4 px-4 font-semibold text-gray-900 dark:text-white">{student.name}</td>
                          <td className="py-4 px-4 text-gray-700 dark:text-gray-300">{student.reg_no}</td>
                          <td className="py-4 px-4 text-right font-bold text-red-700 dark:text-red-400">{pct(student.percentage)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="border-t border-gray-200 dark:border-slate-700 p-6 bg-gray-50 dark:bg-slate-700 flex justify-end gap-3">
              <button
                onClick={() => setShowAllDefaultersModal(false)}
                className="px-4 py-2 bg-gray-300 dark:bg-slate-600 hover:bg-gray-400 dark:hover:bg-slate-500 text-gray-900 dark:text-white font-semibold rounded-lg transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

