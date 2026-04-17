import React, { useEffect, useState } from 'react'
import { Activity, Book, Clock, AlertTriangle, Bell, User } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import Chart from '../../components/Chart.jsx'
import LiveClassSchedule from '../../components/LiveClassSchedule.jsx'
import { getStudentSummary, getStudentSubjects, getStudentRecentGrid, getStudentLiveSchedule } from '../../api/students.js'
import { useNavigate } from 'react-router-dom'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(1)}%`
}

export default function Dashboard() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null)
  const [subjects, setSubjects] = useState([])
  const [recentGrid, setRecentGrid] = useState(null)
  const [liveSchedule, setLiveSchedule] = useState(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [s, subj, g] = await Promise.all([
          getStudentSummary(),
          getStudentSubjects(),
          getStudentRecentGrid()
        ])
        if (cancelled) return
        setSummary(s)
        setSubjects(Array.isArray(subj?.rows) ? subj.rows : [])
        setRecentGrid(g)
        
        loadSchedule()
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load student dashboard'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  async function loadSchedule() {
    setScheduleLoading(true)
    try {
      const data = await getStudentLiveSchedule()
      setLiveSchedule(data)
      setScheduleError('')
    } catch (e) {
      setScheduleError(String(e?.response?.data?.detail || e?.message || 'Failed to load schedule'))
    } finally {
      setScheduleLoading(false)
    }
  }

  const recentRows = recentGrid?.grid ? Object.entries(recentGrid.grid).flatMap(([date, periods]) =>
    Object.entries(periods).map(([period, cell]) => ({
      date,
      period,
      status: cell.status,
      subject: cell.subject
    }))
  ).sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 20) : []

  // Mock data for the trend chart
  const chartData = subjects.map(s => ({
    name: s.subject.length > 8 ? s.subject.slice(0, 8) + '..' : s.subject,
    value: Number(s.percentage) || 0
  }))

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fg tracking-tight">Student Dashboard</h1>
          <p className="text-sm text-muted mt-1">Track your academic progress and attendance.</p>
        </div>
        <div className="flex items-center gap-4">
          <button className="text-muted hover:text-fg transition-colors relative">
            <Bell size={20} />
            <span className="absolute top-0 right-0 w-2 h-2 bg-primary rounded-full border-2 border-surface"></span>
          </button>
          <div className="flex items-center gap-3 bg-surface px-3 py-1.5 rounded-full border border-border shadow-sm">
            <div className="w-8 h-8 rounded-full bg-primary opacity-20 flex items-center justify-center text-primary">
               <User size={16} />
            </div>
            <span className="text-sm font-bold text-fg">Student Profile</span>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {loading && <div className="flex justify-center my-8"><Spinner size="md" /></div>}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-surface rounded-3xl border border-border p-6 shadow-sm flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-2">
            <div className="text-muted text-xs font-bold uppercase tracking-widest">Attendance</div>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
              <Activity size={18} />
            </div>
          </div>
          <div>
            <div className="text-3xl font-bold text-fg tracking-tight">{summary?.percentage != null ? pct(summary.percentage) : '—'}</div>
            <div className="text-[11px] font-medium text-green-600 mt-2">Satisfactory (Above 75%)</div>
          </div>
        </div>

        <div className="bg-surface rounded-3xl border border-border p-6 shadow-sm flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-2">
            <div className="text-muted text-xs font-bold uppercase tracking-widest">Total Present</div>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Clock size={18} />
            </div>
          </div>
          <div>
            <div className="text-3xl font-bold text-fg tracking-tight">{summary?.present ?? '—'}</div>
            <div className="text-[11px] font-medium text-muted mt-2">Out of {summary?.total ?? '—'} sessions</div>
          </div>
        </div>

        <div className="bg-surface rounded-3xl border border-border p-6 shadow-sm flex flex-col justify-between h-40">
          <div className="flex justify-between items-start mb-2">
            <div className="text-muted text-xs font-bold uppercase tracking-widest">Subjects</div>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-xl">
              <Book size={18} />
            </div>
          </div>
          <div>
            <div className="text-3xl font-bold text-fg tracking-tight">{subjects.length}</div>
            <div className="text-[11px] font-medium text-muted mt-2">Active curriculum</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Attendance Summary Bar Chart */}
        <div className="lg:col-span-2 bg-surface rounded-3xl border border-border p-8 shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <h2 className="text-lg font-bold text-fg">Subject-wise Performance</h2>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-primary"></div>
                <span className="text-xs text-muted font-medium whitespace-nowrap">Current %</span>
              </div>
            </div>
          </div>
          <div className="h-64 w-full">
             {chartData.length > 0 ? (
               <Chart 
                 title=""
                 kind="bar"
                 data={chartData}
                 xKey="name"
                 yKey="value"
                 yDomain={[0, 100]}
                 height="100%"
                 forceShow={true}
               />
             ) : (
               <div className="w-full h-full flex items-center justify-center text-muted">No data available</div>
             )}
          </div>
        </div>

        {/* Upcoming or Reminders */}
        <div className="bg-surface2 rounded-3xl p-8 shadow-lg">
          <h2 className="text-lg font-bold mb-6 text-fg">Subject Progress</h2>
          <div className="space-y-6">
            {subjects.slice(0, 4).map((s, i) => (
              <div key={i} className="space-y-2">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-muted truncate w-32 uppercase tracking-widest">{s.subject}</span>
                  <span className={Number(s.percentage) < 75 ? 'text-red-500' : 'text-primary'}>{pct(s.percentage)}</span>
                </div>
                <div className="h-1.5 w-full bg-border rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${Number(s.percentage) < 75 ? 'bg-red-500' : 'bg-primary'}`} style={{ width: `${s.percentage}%` }}></div>
                </div>
              </div>
            ))}
          </div>
          <button 
             onClick={() => navigate('/student/subjects')}
             className="w-full mt-8 py-3 bg-border hover:bg-border text-fg rounded-2xl text-xs font-bold uppercase tracking-widest transition-colors border border-border"
          >
             View All Subjects
          </button>
        </div>
      </div>

      {/* Live Class Schedule */}
      <LiveClassSchedule 
        data={liveSchedule} 
        isLoading={scheduleLoading} 
        error={scheduleError}
      />
    </div>
  )
}

