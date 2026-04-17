import React, { useEffect, useState } from 'react'
import { Download, RefreshCw, Users, Activity, AlertCircle, Shield, Calendar, Bell } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import { downloadCsv } from '../../api/download.js'
import {
  getClassOverviewDateRange,
  getClassOverviewDefaulters,
  getClassOverviewMonthly,
  getClassOverviewOverall,
} from '../../api/faculty.js'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(2)}%`
}

function todayIso() {
  const d = new Date()
  return d.toISOString().split('T')[0]
}

export default function ClassOverview() {
  const [view, setView] = useState('overall')
  const [defMode, setDefMode] = useState('overall')

  const [start, setStart] = useState(todayIso())
  const [end, setEnd] = useState(todayIso())
  const [month, setMonth] = useState(new Date().getMonth() + 1)
  const [year, setYear] = useState(new Date().getFullYear())

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState(null)

  // Auto-load on component mount
  useEffect(() => {
    run()
  }, [])

  async function run() {
    setLoading(true)
    setError('')
    setData(null)
    try {
      let res
      if (view === 'overall') {
        res = await getClassOverviewOverall({ page: 1, page_size: 500 })
      } else if (view === 'date_range') {
        res = await getClassOverviewDateRange({ start, end, page: 1, page_size: 500 })
      } else if (view === 'monthly') {
        res = await getClassOverviewMonthly({ month: Number(month), year: Number(year), page: 1, page_size: 500 })
      } else {
        const mode = defMode
        res = await getClassOverviewDefaulters({
          mode,
          start: mode === 'date_range' ? start : undefined,
          end: mode === 'date_range' ? end : undefined,
          month: mode === 'monthly' ? Number(month) : undefined,
          year: mode === 'monthly' ? Number(year) : undefined,
          page: 1,
          page_size: 500,
        })
      }
      setData(res)
    } catch (e) {
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to load class overview'))
      console.error('Error loading class overview:', e)
    } finally {
      setLoading(false)
    }
  }

  function exportCsv() {
    if (view === 'overall') {
      downloadCsv({ url: '/faculty/class-overview/export.csv', filename: 'class_overview_overall.csv', params: { mode: 'overall' } })
      return
    }
    if (view === 'date_range') {
      downloadCsv({ url: '/faculty/class-overview/export.csv', filename: 'class_overview_date_range.csv', params: { mode: 'date_range', start, end } })
      return
    }
    if (view === 'monthly') {
      downloadCsv({ url: '/faculty/class-overview/export.csv', filename: 'class_overview_monthly.csv', params: { mode: 'monthly', month: Number(month), year: Number(year) } })
      return
    }
    const mode = defMode
    const params = { mode, defaulters_only: true }
    if (mode === 'date_range') {
      params.start = start
      params.end = end
    }
    if (mode === 'monthly') {
      params.month = Number(month)
      params.year = Number(year)
    }
    downloadCsv({ url: '/faculty/class-overview/export.csv', filename: `class_overview_defaulters_${mode}.csv`, params })
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-fg tracking-tight">📊 Class Attendance Overview</h1>
          <p className="text-sm text-muted mt-2">View overall class attendance percentage across all subjects</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
             onClick={exportCsv}
             disabled={!data}
             className="flex items-center gap-2 bg-surface border border-border px-4 py-2 rounded-lg text-xs font-semibold text-muted hover:bg-surface2 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
             <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      {/* Report Type Selector - Radio Buttons */}
      <div className="bg-surface rounded-lg border border-border p-6 shadow-sm">
        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold text-fg uppercase tracking-wide mb-3 block">Select Report Type</label>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-3 cursor-pointer p-3 rounded-lg hover:bg-surface2 transition-colors">
                <input 
                  type="radio" 
                  name="report-type" 
                  value="overall"
                  checked={view === 'overall'}
                  onChange={(e) => {
                    setView(e.target.value)
                    setData(null)
                  }}
                  className="w-4 h-4 cursor-pointer"
                />
                <span className="text-sm font-medium text-fg">Overall Report</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer p-3 rounded-lg hover:bg-surface2 transition-colors">
                <input 
                  type="radio" 
                  name="report-type" 
                  value="date_range"
                  checked={view === 'date_range'}
                  onChange={(e) => {
                    setView(e.target.value)
                    setData(null)
                  }}
                  className="w-4 h-4 cursor-pointer"
                />
                <span className="text-sm font-medium text-fg">Date Range Report</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer p-3 rounded-lg hover:bg-surface2 transition-colors">
                <input 
                  type="radio" 
                  name="report-type" 
                  value="monthly"
                  checked={view === 'monthly'}
                  onChange={(e) => {
                    setView(e.target.value)
                    setData(null)
                  }}
                  className="w-4 h-4 cursor-pointer"
                />
                <span className="text-sm font-medium text-fg">Monthly Report</span>
              </label>
            </div>
          </div>

          {/* Conditional Filters */}
          {(view === 'date_range') && (
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted uppercase tracking-wide">Start Date</label>
                <input 
                   type="date" 
                   value={start} 
                   onChange={(e) => setStart(e.target.value)}
                   className="field"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted uppercase tracking-wide">End Date</label>
                <input 
                   type="date" 
                   value={end} 
                   onChange={(e) => setEnd(e.target.value)}
                   className="field"
                />
              </div>
            </div>
          )}

          {(view === 'monthly') && (
            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted uppercase tracking-wide">Month</label>
                <input 
                   type="number" 
                   min={1} 
                   max={12} 
                   value={month} 
                   onChange={(e) => setMonth(e.target.value)}
                   className="field"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-muted uppercase tracking-wide">Year</label>
                <input 
                   type="number" 
                   value={year} 
                   onChange={(e) => setYear(e.target.value)}
                   className="field"
                />
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-4">
            <button 
              onClick={run}
              disabled={loading}
              className="bg-primary hover:bg-primaryHover text-primaryFg font-semibold py-2 px-6 rounded-lg transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? <Spinner size="sm" color="white" /> : <><RefreshCw size={16} /> Load Report</>}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 dark:border-red-500/50 bg-red-50 dark:bg-red-950/20 px-4 py-3 text-sm text-red-700 dark:text-red-400 font-medium">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="bg-surface rounded-lg border border-border shadow-sm p-12 flex flex-col items-center justify-center gap-3">
          <Spinner size="md" color="blue" />
          <p className="text-sm text-muted font-medium">Loading report data...</p>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-surface rounded-lg border border-border p-5 shadow-sm">
               <div className="flex items-start justify-between">
                 <div>
                   <p className="text-xs font-bold text-muted uppercase tracking-wide">Total Students</p>
                   <p className="text-2xl font-black text-fg mt-2">{data?.metrics?.students ?? '—'}</p>
                 </div>
                 <div className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg"><Users size={20} /></div>
               </div>
            </div>
            <div className="bg-surface rounded-lg border border-border p-5 shadow-sm">
               <div className="flex items-start justify-between">
                 <div>
                   <p className="text-xs font-bold text-muted uppercase tracking-wide">Class Avg Attendance %</p>
                   <p className="text-2xl font-black text-fg mt-2">{data?.metrics?.avg_attendance_pct != null ? pct(data.metrics.avg_attendance_pct) : '—'}</p>
                 </div>
                 <div className="p-2 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-lg"><Activity size={20} /></div>
               </div>
            </div>
            <div className="bg-surface rounded-lg border border-border p-5 shadow-sm">
               <div className="flex items-start justify-between">
                 <div>
                   <p className="text-xs font-bold text-muted uppercase tracking-wide">Defaulters (&lt;75%)</p>
                   <p className="text-2xl font-black text-fg mt-2">{data?.metrics?.defaulters ?? '—'}</p>
                 </div>
                 <div className="p-2 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-lg"><AlertCircle size={20} /></div>
               </div>
            </div>
            <div className="bg-surface rounded-lg border border-border p-5 shadow-sm">
               <div className="flex items-start justify-between">
                 <div>
                   <p className="text-xs font-bold text-muted uppercase tracking-wide">Min Attendance Threshold</p>
                   <p className="text-2xl font-black text-fg mt-2">{data?.metrics?.threshold != null ? `${data.metrics.threshold}%` : '—'}</p>
                 </div>
                 <div className="p-2 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-lg"><Shield size={20} /></div>
               </div>
            </div>
          </div>

          {/* Data Table */}
          <div className="bg-surface rounded-lg border border-border shadow-sm overflow-hidden">
             <div className="overflow-x-auto">
                <table className="w-full text-left">
                   <thead>
                      <tr className="bg-surface2 border-b border-border">
                         <th className="py-3 px-6 text-xs font-bold text-muted uppercase tracking-wide">Reg No</th>
                         <th className="py-3 px-6 text-xs font-bold text-muted uppercase tracking-wide">Name</th>
                         <th className="py-3 px-6 text-xs font-bold text-muted uppercase tracking-wide text-center">Present</th>
                         <th className="py-3 px-6 text-xs font-bold text-muted uppercase tracking-wide text-center">Total</th>
                         <th className="py-3 px-6 text-xs font-bold text-muted uppercase tracking-wide text-right">Percentage</th>
                      </tr>
                   </thead>
                   <tbody className="divide-y divide-border">
                      {(Array.isArray(data?.rows) ? data.rows : []).length > 0 ? (
                        data.rows.map((r, i) => {
                          const isDef = Number(r.percentage) < (data?.metrics?.threshold || 75)
                          return (
                            <tr key={i} className={`hover:bg-surface2 transition-colors ${isDef ? 'dark:bg-red-900/20 bg-red-50/30' : ''}`}>
                               <td className="py-3 px-6 text-sm font-bold text-fg">{r.reg_no}</td>
                               <td className="py-3 px-6 text-sm font-medium text-fg">{r.name}</td>
                               <td className="py-3 px-6 text-sm font-semibold text-center text-emerald-600 dark:text-emerald-400">{r.present}</td>
                               <td className="py-3 px-6 text-sm font-semibold text-center text-muted">{r.total}</td>
                               <td className="py-3 px-6 text-right">
                                  <div className="flex items-center justify-end gap-3">
                                     <span className={`text-sm font-bold ${isDef ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                       {pct(r.percentage)}
                                     </span>
                                     <div className="w-20 h-2 bg-border rounded-full overflow-hidden">
                                        <div 
                                          className={`h-full rounded-full transition-all ${isDef ? 'bg-red-500' : 'bg-emerald-600'}`}
                                          style={{ width: `${Math.min(100, Number(r.percentage) || 0)}%` }}
                                        ></div>
                                     </div>
                                  </div>
                               </td>
                            </tr>
                          )
                        })
                      ) : (
                        <tr>
                          <td colSpan="5" className="py-8 px-6 text-center text-sm text-muted">
                            No student data available for the selected filters
                          </td>
                        </tr>
                      )}
                   </tbody>
                </table>
             </div>
          </div>
        </div>
      ) : (
        <div className="py-16 bg-surface rounded-lg border border-border border-dashed flex flex-col items-center justify-center text-muted space-y-3 shadow-sm">
           <div className="p-4 bg-surface2 rounded-full text-muted">
             <Calendar size={40} />
           </div>
           <p className="text-sm font-semibold uppercase tracking-wide">Select a report type and click "Load Report"</p>
        </div>
      )}
    </div>
  )
}

