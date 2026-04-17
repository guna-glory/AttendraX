import React, { useEffect, useMemo, useState } from 'react'
import { FileText, Download, BarChart2, Calendar, Filter, RefreshCw, Users, Activity, AlertCircle, Shield, Bell } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import { downloadCsv } from '../../api/download.js'
import {
  getFacultyMarkingSubjects,
  getFacultySubjectReportDateRange,
  getFacultySubjectReportMonthly,
} from '../../api/faculty.js'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(1)}%`
}

function todayIso() {
  const d = new Date()
  return d.toISOString().split('T')[0]
}

export default function Reports() {
  const [subjects, setSubjects] = useState([])
  const [subjectsLoading, setSubjectsLoading] = useState(true)

  // Subject report controls
  const [subSubject, setSubSubject] = useState('')
  const [subMode, setSubMode] = useState('date_range')
  const [subStart, setSubStart] = useState(todayIso())
  const [subEnd, setSubEnd] = useState(todayIso())
  const [subMonth, setSubMonth] = useState(new Date().getMonth() + 1)
  const [subYear, setSubYear] = useState(new Date().getFullYear())
  const [subClassFilter, setSubClassFilter] = useState('')

  const [subLoading, setSubLoading] = useState(false)
  const [subError, setSubError] = useState('')
  const [subData, setSubData] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function bootstrap() {
      setSubjectsLoading(true)
      try {
        const subjRes = await getFacultyMarkingSubjects()
        if (cancelled) return
        const list = Array.isArray(subjRes?.subjects) ? subjRes.subjects : []
        setSubjects(list)
        setSubSubject((prev) => (prev ? prev : list[0] || ''))
      } finally {
        if (!cancelled) setSubjectsLoading(false)
      }
    }
    bootstrap()
    return () => { cancelled = true }
  }, [])

  async function runSubjectReport() {
    setSubError('')
    setSubData(null)
    if (!subSubject) {
      setSubError('Select a subject.')
      return
    }
    setSubLoading(true)
    try {
      const data = subMode === 'monthly'
          ? await getFacultySubjectReportMonthly({
              subject: subSubject,
              month: Number(subMonth),
              year: Number(subYear),
              class_name: subClassFilter || undefined,
            })
          : await getFacultySubjectReportDateRange({
              subject: subSubject,
              start: subStart,
              end: subEnd,
              class_name: subClassFilter || undefined,
            })
      setSubData(data)
    } catch (e) {
      setSubError(String(e?.response?.data?.detail || e?.message || 'Failed to load subject report'))
    } finally {
      setSubLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4 bg-gray-50 dark:bg-gray-900 min-h-screen">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Analytics & Reports</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Generate detailed attendance reports for your subjects.</p>
        </div>
        <button className="text-gray-400 dark:text-gray-600 hover:text-gray-600 dark:hover:text-gray-400 transition-colors">
          <Bell size={20} />
        </button>
      </div>

      {/* Generation Control */}
      <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none">
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 items-end">
            <div className="space-y-2">
               <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Target Subject</label>
               <select 
                 value={subSubject}
                 onChange={(e) => setSubSubject(e.target.value)}
                 className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-600 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 appearance-none transition-all"
               >
                 {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
               </select>
            </div>

            <div className="space-y-2">
               <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Report Mode</label>
               <select 
                 value={subMode}
                 onChange={(e) => setSubMode(e.target.value)}
                 className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-600 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none appearance-none transition-all"
               >
                 <option value="date_range">Date Range</option>
                 <option value="monthly">Monthly Snapshot</option>
               </select>
            </div>

            {subMode === 'monthly' ? (
              <>
                <div className="space-y-2">
                   <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Month</label>
                   <input type="number" min={1} max={12} value={subMonth} onChange={(e) => setSubMonth(e.target.value)} className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-600 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none" />
                </div>
                <div className="space-y-2">
                   <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Year</label>
                   <input type="number" value={subYear} onChange={(e) => setSubYear(e.target.value)} className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-600 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none" />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-2">
                   <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Start Date</label>
                   <input type="date" value={subStart} onChange={(e) => setSubStart(e.target.value)} className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-600 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none" />
                </div>
                <div className="space-y-2">
                   <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">End Date</label>
                   <input type="date" value={subEnd} onChange={(e) => setSubEnd(e.target.value)} className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-100 dark:border-gray-600 rounded-2xl text-sm font-bold text-gray-900 dark:text-white focus:outline-none" />
                </div>
              </>
            )}

            <div>
               <button 
                 onClick={runSubjectReport}
                 disabled={subLoading || !subSubject}
                 className="w-full bg-blue-600 dark:bg-blue-700 hover:bg-blue-700 dark:hover:bg-blue-600 text-white font-bold py-3.5 px-6 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 group disabled:opacity-50"
               >
                 {subLoading ? <Spinner size="sm" color="white" /> : <><RefreshCw size={18} /> Generate</>}
               </button>
            </div>
         </div>
         {subError && <p className="text-xs text-red-500 dark:text-red-400 font-medium mt-3 pl-1">{subError}</p>}
      </div>

      {subData ? (
        <div className="space-y-8">
           {/* Metric Cards */}
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm dark:shadow-none flex items-center gap-4">
                 <div className="p-3 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-2xl"><Users size={24} /></div>
                 <div>
                    <div className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Students</div>
                    <div className="text-xl font-black text-gray-900 dark:text-white">{subData?.metrics?.students ?? '—'}</div>
                 </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm dark:shadow-none flex items-center gap-4">
                 <div className="p-3 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-2xl"><Activity size={24} /></div>
                 <div>
                    <div className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Avg Attendance</div>
                    <div className="text-xl font-black text-gray-900 dark:text-white">{subData?.metrics?.avg_attendance_pct != null ? pct(subData.metrics.avg_attendance_pct) : '—'}</div>
                 </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm dark:shadow-none flex items-center gap-4">
                 <div className="p-3 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-2xl"><AlertCircle size={24} /></div>
                 <div>
                    <div className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Defaulters</div>
                    <div className="text-xl font-black text-gray-900 dark:text-white">{subData?.metrics?.defaulters ?? '—'}</div>
                 </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-6 shadow-sm dark:shadow-none flex items-center gap-4">
                 <div className="p-3 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-2xl"><Shield size={24} /></div>
                 <div>
                    <div className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Threshold</div>
                    <div className="text-xl font-black text-gray-900 dark:text-white">{subData?.metrics?.threshold != null ? `${subData.metrics.threshold}%` : '—'}</div>
                 </div>
              </div>
           </div>

           {/* Table Section */}
           <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm dark:shadow-none overflow-hidden">
              <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
                 <div className="flex items-center gap-4">
                    <h3 className="text-sm font-black text-gray-400 dark:text-gray-500 uppercase tracking-tighter">Student Performance</h3>
                    <select 
                      value={subClassFilter}
                      onChange={(e) => setSubClassFilter(e.target.value)}
                      className="bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-900 dark:text-white text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-500/30"
                    >
                      <option value="">All Classes</option>
                      {(Array.isArray(subData?.classes) ? subData.classes : []).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                 </div>
                 <button 
                   onClick={() => downloadCsv({
                      url: subMode === 'monthly' ? '/faculty/reports/subject/monthly.csv' : '/faculty/reports/subject/date-range.csv',
                      filename: `subject_report_${subSubject}_${subMode}.csv`,
                      params: subMode === 'monthly'
                        ? { subject: subSubject, month: Number(subMonth), year: Number(subYear), class_name: subClassFilter || undefined }
                        : { subject: subSubject, start: subStart, end: subEnd, class_name: subClassFilter || undefined },
                   })}
                   className="flex items-center gap-2 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 text-xs font-black uppercase tracking-widest transition-colors"
                 >
                   <Download size={14} /> Download CSV
                 </button>
              </div>

              <div className="overflow-x-auto">
                 <table className="w-full text-left border-collapse">
                    <thead>
                       <tr className="bg-gray-50/30 dark:bg-gray-900/30">
                          <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Reg No</th>
                          <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Name</th>
                          <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Class</th>
                          <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-center">P / T</th>
                          <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-right">Attendance</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                       {(Array.isArray(subData?.rows) ? subData.rows : []).map((r, i) => {
                          const isLow = Number(r.percentage) < (subData?.metrics?.threshold || 75)
                          return (
                             <tr key={i} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors group">
                                <td className="py-4 px-8 text-sm font-bold text-gray-900 dark:text-white">{r.reg_no}</td>
                                <td className="py-4 px-8 text-sm font-medium text-gray-600 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white transition-colors">{r.name}</td>
                                <td className="py-4 px-8 text-xs font-bold text-gray-400 dark:text-gray-500 uppercase">{r.class_name || '—'}</td>
                                <td className="py-4 px-8 text-center text-xs font-black text-gray-400 dark:text-gray-500">
                                   <span className="text-emerald-600 dark:text-emerald-400">{r.present}</span> / {r.total}
                                </td>
                                <td className="py-4 px-8 text-right">
                                   <div className="flex flex-col items-end gap-1.5">
                                      <span className={`text-sm font-black ${isLow ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'}`}>{pct(r.percentage)}</span>
                                      <div className="w-20 h-1 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                         <div 
                                           className={`h-full rounded-full ${isLow ? 'bg-red-500 dark:bg-red-500' : 'bg-blue-600 dark:bg-blue-500'}`}
                                           style={{ width: `${Math.min(100, Number(r.percentage) || 0)}%` }}
                                         ></div>
                                      </div>
                                   </div>
                                </td>
                             </tr>
                          )
                       })}
                    </tbody>
                 </table>
              </div>
           </div>
        </div>
      ) : (
        <div className="py-32 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 border-dashed flex flex-col items-center justify-center text-gray-400 dark:text-gray-600 space-y-4 shadow-sm dark:shadow-none">
           <div className="p-6 bg-gray-50 dark:bg-gray-900 rounded-full text-gray-200 dark:text-gray-700">
             <BarChart2 size={48} />
           </div>
           <p className="text-sm font-bold uppercase tracking-widest animate-pulse">Configure report parameters to begin</p>
        </div>
      )}
    </div>
  )
}

