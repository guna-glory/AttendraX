import React, { useEffect, useState } from 'react'
import { BookOpen, CheckCircle, AlertCircle, TrendingUp, Bell } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import { getStudentSubjects } from '../../api/students.js'

function pct(n) {
  const num = Number(n)
  if (!Number.isFinite(num)) return '—'
  return `${num.toFixed(1)}%`
}

export default function Subjects() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const data = await getStudentSubjects()
        if (cancelled) return
        setRows(Array.isArray(data?.rows) ? data.rows : [])
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load subjects'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fg tracking-tight">Subject Analysis</h1>
          <p className="text-sm text-muted mt-1">Detailed breakdown of attendance per subject.</p>
        </div>
        <button className="text-muted hover:text-fg transition-colors">
          <Bell size={20} />
        </button>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      
      {loading ? (
        <div className="flex justify-center py-20"><Spinner size="lg" /></div>
      ) : rows.length === 0 ? (
        <div className="bg-surface rounded-3xl border border-dashed border-border p-20 text-center">
            <BookOpen size={48} className="mx-auto text-muted/30 mb-4" />
            <p className="text-muted font-medium">No subjects allocated yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {rows.map((r, i) => {
            const isLow = Number(r.percentage) < 75
            return (
              <div key={i} className="bg-surface rounded-3xl border border-border p-6 shadow-sm hover:shadow-md transition-all group overflow-hidden relative">
                <div className={`absolute top-0 right-0 w-32 h-32 -mr-16 -mt-16 rounded-full opacity-[0.03] transition-transform group-hover:scale-110 ${isLow ? 'bg-red-600' : 'bg-primary'}`}></div>
                
                <div className="flex justify-between items-start mb-6">
                  <div className={`p-3 rounded-2xl ${isLow ? 'bg-red-50 text-red-600' : 'bg-primary/10 text-primary'}`}>
                    <BookOpen size={20} />
                  </div>
                  <div className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${isLow ? 'bg-red-100 text-red-700' : 'bg-primary/20 text-primary'}`}>
                    {isLow ? 'Critical' : 'Safe'}
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-muted uppercase tracking-widest leading-none mb-2">Subject Name</h3>
                    <p className="text-lg font-black text-fg line-clamp-1 uppercase whitespace-nowrap overflow-hidden text-ellipsis">{r.subject}</p>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="text-center">
                         <div className="text-[10px] font-bold text-muted uppercase tracking-tighter">Present</div>
                         <div className="text-lg font-black text-fg leading-tight">{r.present}</div>
                      </div>
                      <div className="w-px h-6 bg-border"></div>
                      <div className="text-center">
                         <div className="text-[10px] font-bold text-muted uppercase tracking-tighter">Total</div>
                         <div className="text-lg font-black text-fg leading-tight">{r.total}</div>
                      </div>
                    </div>
                    
                    <div className="text-right">
                       <div className="text-[10px] font-bold text-muted uppercase tracking-tighter mb-1">Attendance</div>
                       <div className={`text-2xl font-black ${isLow ? 'text-red-600' : 'text-primary'}`}>{pct(r.percentage)}</div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="h-2 w-full bg-gray-50 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-1000 ${isLow ? 'bg-red-500' : 'bg-blue-600'}`} 
                        style={{ width: `${r.percentage}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

