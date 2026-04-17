import React, { useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Info, Bell, Activity, ShieldCheck, Download, FileText } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import { getStudentAlerts, getStudentHistory } from '../../api/students.js'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(1)}%`
}

export default function Alerts() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [data, setData] = useState(null)
  
  const [requiresFormatC, setRequiresFormatC] = useState(false)
  const [prevMonthName, setPrevMonthName] = useState('')
  const [prevMonthPct, setPrevMonthPct] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [res, history] = await Promise.all([
          getStudentAlerts(),
          getStudentHistory()
        ])
        if (cancelled) return
        setData(res)
        
        // Format C Logic: Check first 7 days for previous month's attendance
        const now = new Date()
        if (now.getDate() <= 7 && history?.rows?.length > 0) {
           const prevMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1
           const prevYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
           
           const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
           setPrevMonthName(monthNames[prevMonth])

           const pastLogs = history.rows.filter(log => {
              const d = new Date(log.date)
              return d.getMonth() === prevMonth && d.getFullYear() === prevYear
           })

           if (pastLogs.length > 0) {
              const present = pastLogs.filter(L => L.status === 'P').length
              const pctObj = (present / pastLogs.length) * 100
              setPrevMonthPct(pctObj)
              if (pctObj < 75) {
                 setRequiresFormatC(true)
              }
           }
        }
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load alerts'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const alerts = Array.isArray(data?.alerts) ? data.alerts : []

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fg tracking-tight">System Alerts</h1>
          <p className="text-sm text-muted mt-1">Notifications and attendance health signals.</p>
        </div>
        <button className="text-muted hover:text-fg transition-colors">
          <Bell size={20} />
        </button>
      </div>

      {error && <div className="rounded-xl border border-red-500/30 dark:border-red-500/50 bg-red-50 dark:bg-red-950/20 px-4 py-3 text-sm text-red-700 dark:text-red-400">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface rounded-3xl border border-border p-8 shadow-sm relative overflow-hidden">
           <div className="absolute top-0 right-0 p-4 opacity-5">
             <Activity size={80} />
           </div>
           <h3 className="text-xs font-bold text-muted uppercase tracking-widest mb-2">Aggregate Status</h3>
           <div className="flex items-end gap-3">
             <div className="text-4xl font-black text-fg tracking-tighter">{data?.total_percentage != null ? pct(data.total_percentage) : '—'}</div>
             <div className="text-xs font-bold text-green-600 dark:text-green-400 mb-1.5 flex items-center gap-1"><ShieldCheck size={14} /> Healthy</div>
           </div>
           <p className="text-sm text-muted mt-4 leading-relaxed">Your overall attendance reflects your academic standing across all subjects.</p>
        </div>

        <div className="bg-surface dark:bg-surface2 rounded-3xl p-8 shadow-lg text-fg dark:text-fg relative overflow-hidden border border-border">
           <div className="absolute top-0 right-0 p-4 opacity-5">
             <AlertTriangle size={80} />
           </div>
           <h3 className="text-xs font-bold text-muted uppercase tracking-widest mb-2">Short-term Vibe</h3>
           <div className="flex items-end gap-3">
             <div className="text-4xl font-black text-fg tracking-tighter">{data?.recent_percentage != null ? pct(data.recent_percentage) : '—'}</div>
             <div className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1.5">This Month</div>
           </div>
           <p className="text-sm text-muted mt-4 leading-relaxed">Recent performance is a strong indicator of your current momentum.</p>
        </div>
      </div>

      <div className="bg-surface rounded-3xl border border-border p-8 shadow-sm">
         <h2 className="text-lg font-bold text-fg mb-6">Downloads & Applications</h2>
         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <a href="/leave-application.pdf" target="_blank" rel="nore noreferrer" className="flex items-center gap-4 bg-surface2 border border-border p-4 rounded-2xl hover:border-primary/50 hover:bg-primary/5 transition-all group">
               <div className="p-3 bg-blue-500/10 text-blue-500 rounded-xl group-hover:bg-blue-500 group-hover:text-white transition-colors">
                  <FileText size={24} />
               </div>
               <div>
                  <h3 className="text-sm font-bold text-fg">Leave Application</h3>
                  <p className="text-xs text-muted mt-0.5">Standard form for requested leaves</p>
               </div>
               <div className="ml-auto text-muted group-hover:text-fg transition-colors">
                  <Download size={18} />
               </div>
            </a>

            <div className="relative">
               {requiresFormatC && (
                  <div className="absolute -top-3 -right-2 bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full z-10 animate-pulse shadow-md border-2 border-surface shadow-red-500/50">
                     Required
                  </div>
               )}
               <a href="/format-c.pdf" target="_blank" rel="nore noreferrer" className={`flex items-center gap-4 bg-surface2 border ${requiresFormatC ? 'border-red-500/50 bg-red-500/5' : 'border-border hover:border-primary/50 hover:bg-primary/5'} p-4 rounded-2xl transition-all group h-full`}>
                  <div className={`p-3 rounded-xl transition-colors ${requiresFormatC ? 'bg-red-500/20 text-red-500' : 'bg-orange-500/10 text-orange-500 group-hover:bg-orange-500 group-hover:text-white'}`}>
                     <AlertTriangle size={24} />
                  </div>
                  <div>
                     <h3 className="text-sm font-bold text-fg">Format C (Below 75%)</h3>
                     <p className="text-xs text-muted mt-0.5">Excuses form for low attendance</p>
                  </div>
                  <div className="ml-auto text-muted group-hover:text-fg transition-colors">
                     <Download size={18} />
                  </div>
               </a>
            </div>
         </div>
         
         {requiresFormatC && (
            <div className="mt-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex gap-3 items-start">
               <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
               <div>
                  <h4 className="text-sm font-bold text-red-500">Attendance Warning ({prevMonthName})</h4>
                  <p className="text-xs text-red-400/80 mt-1 leading-relaxed">Your attendance for {prevMonthName} was <strong>{pct(prevMonthPct)}</strong>, which is below the 75% threshold. Please download and submit <strong>Format C</strong> to your Class Advisor before the 7th of this month to provide a valid excuse.</p>
               </div>
            </div>
         )}
      </div>

      <div className="bg-surface rounded-3xl border border-border shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border bg-surface2">
           <h2 className="text-lg font-bold text-fg flex items-center gap-2">
             <Bell size={18} className="text-primary" /> Recent Notifications
           </h2>
        </div>
        
        <div className="p-6">
          {loading ? (
            <div className="flex justify-center py-10"><Spinner size="md" /></div>
          ) : alerts.length === 0 ? (
            <div className="py-20 text-center">
              <div className="bg-emerald-50 dark:bg-emerald-900/20 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600 dark:text-emerald-400">
                <ShieldCheck size={32} />
              </div>
              <h3 className="text-base font-bold text-fg">All Clear!</h3>
              <p className="text-sm text-muted mt-1">No warnings or critical alerts at this moment.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {alerts.map((a, idx) => {
                const isCritical = a?.severity === 'critical'
                const isWarning = a?.severity === 'warning'
                
                return (
                  <div key={idx} className={`p-5 rounded-2xl border transition-all hover:shadow-md flex gap-4 ${isCritical ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-500/30' : isWarning ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-500/30' : 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-500/30'}`}>
                    <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center ${isCritical ? 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400' : isWarning ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400' : 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400'}`}>
                      {isCritical ? <AlertCircle size={24} strokeWidth={2.5} /> : isWarning ? <AlertTriangle size={24} strokeWidth={2.5} /> : <Info size={24} strokeWidth={2.5} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="text-sm font-black text-fg uppercase tracking-widest">{a?.type || 'System Alert'}</h4>
                        <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded ${isCritical ? 'bg-red-600 dark:bg-red-700 text-white' : isWarning ? 'bg-amber-600 dark:bg-amber-700 text-white' : 'bg-blue-600 dark:bg-blue-700 text-white'}`}>
                          {a?.severity || 'Info'}
                        </span>
                      </div>
                      <p className="text-sm text-muted leading-relaxed font-medium">{a?.message || 'No description provided.'}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

