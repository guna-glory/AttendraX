import React, { useEffect, useState } from 'react'
import { History as HistoryIcon, Search, Calendar, Bell, ChevronLeft, ChevronRight, LayoutGrid, List } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import Modal from '../../components/Modal.jsx'
import { getStudentHistory } from '../../api/students.js'

// Helper to format date as YYYY-MM-DD local
function toLocalISOString(d) {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function History() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState('calendar')
  
  // Calendar states
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [selectedDateDetails, setSelectedDateDetails] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const data = await getStudentHistory()
        if (cancelled) return
        setRows(Array.isArray(data?.rows) ? data.rows : [])
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load history'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const filteredRows = rows.filter(r => 
    r.subject?.toLowerCase().includes(search.toLowerCase()) ||
    r.date?.includes(search)
  )

  // -- Calendar Logic --
  const groupedByDate = React.useMemo(() => {
    const groups = {}
    rows.forEach(r => {
      if (!r.date) return
      if (!groups[r.date]) groups[r.date] = []
      groups[r.date].push(r)
    })
    return groups
  }, [rows])

  const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate()
  const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay()

  const currentYear = currentDate.getFullYear()
  const currentMonth = currentDate.getMonth()

  const daysInMonth = getDaysInMonth(currentYear, currentMonth)
  const firstDay = getFirstDayOfMonth(currentYear, currentMonth)

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

  const generateCalendarDays = () => {
    const days = []
    for (let i = 0; i < firstDay; i++) {
       days.push({ empty: true, key: `empty-${i}` })
    }
    for (let d = 1; d <= daysInMonth; d++) {
       const dateObj = new Date(currentYear, currentMonth, d)
       const dateStr = toLocalISOString(dateObj)
       const dayLogs = groupedByDate[dateStr] || []
       
       let status = 'none'
       if (dayLogs.length > 0) {
          const allPresent = dayLogs.every(l => l.status === 'P')
          const allAbsent = dayLogs.every(l => l.status === 'A')
          if (allPresent) status = 'present'
          else if (allAbsent) status = 'absent'
          else status = 'partial'
       }
       days.push({ empty: false, day: d, dateStr, logs: dayLogs, status, key: `day-${d}` })
    }
    return days
  }

  const calendarDays = generateCalendarDays()

  const prevMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth - 1, 1))
  }

  const nextMonth = () => {
    setCurrentDate(new Date(currentYear, currentMonth + 1, 1))
  }

  const handleDayClick = (dayData) => {
     if (dayData.empty) return
     setSelectedDateDetails({ date: dayData.dateStr, logs: dayData.logs })
     setIsModalOpen(true)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Attendance Ledger</h1>
          <p className="text-sm text-gray-500 mt-1">Complete chronological history of your attendance.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="bg-[#1e293b] p-1 flex rounded-xl border border-slate-700/50">
            <button
               onClick={() => setViewMode('calendar')}
               className={`flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition-all ${viewMode === 'calendar' ? 'bg-[#0f172a] shadow-sm text-white border border-slate-700/50' : 'text-slate-400 hover:text-white'}`}
            >
               <Calendar size={16} /> Calendar
            </button>
            <button
               onClick={() => setViewMode('list')}
               className={`flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-lg transition-all ${viewMode === 'list' ? 'bg-[#0f172a] shadow-sm text-white border border-slate-700/50' : 'text-slate-400 hover:text-white'}`}
            >
               <List size={16} /> List
            </button>
          </div>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="bg-[#1e293b] rounded-3xl border border-slate-700/50 shadow-sm overflow-hidden min-h-[400px] relative">
         {loading && (
            <div className="absolute inset-0 bg-[#1e293b]/50 z-10 flex items-center justify-center">
              <Spinner size="md" />
            </div>
         )}
         
         {viewMode === 'list' ? (
           <>
            <div className="p-6 border-b border-slate-700/50 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="relative w-full sm:w-96">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="text" 
                  placeholder="Filter by subject or date..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-12 pr-4 py-2.5 bg-[#0f172a] border border-slate-700/50 rounded-2xl text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                />
              </div>
            </div>

            <div className="overflow-x-auto relative">
              <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0f172a]/50">
                <th className="py-4 px-8 text-[11px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-700/50">Date / Day</th>
                <th className="py-4 px-8 text-[11px] font-bold text-slate-400 uppercase tracking-widest w-24 text-center border-b border-slate-700/50">Period</th>
                <th className="py-4 px-8 text-[11px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-700/50">Subject</th>
                <th className="py-4 px-8 text-[11px] font-bold text-slate-400 uppercase tracking-widest text-right border-b border-slate-700/50">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-20 text-center">
                    <HistoryIcon size={48} className="mx-auto text-slate-500 mb-4" />
                    <p className="text-sm font-medium text-slate-400">No matching logs found.</p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-800/50 transition-colors group">
                    <td className="py-4 px-8">
                       <div className="text-sm font-bold text-white">{r.date || '—'}</div>
                       <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">{r.day || '—'}</div>
                    </td>
                    <td className="py-4 px-8 text-center">
                       <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-800 text-xs font-black text-slate-300">{r.period || '0'}</span>
                    </td>
                    <td className="py-4 px-8">
                       <span className="text-sm font-medium text-slate-400 group-hover:text-slate-200 transition-colors uppercase truncate block max-w-xs">{r.subject || '—'}</span>
                    </td>
                    <td className="py-4 px-8 text-right">
                       <div className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${r.status === 'P' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                          <div className={`w-1.5 h-1.5 rounded-full ${r.status === 'P' ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                          {r.status === 'P' ? 'Present' : 'Absent'}
                       </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-slate-700/50 flex items-center justify-between text-xs font-bold text-slate-400 bg-[#0f172a]/50 uppercase tracking-widest">
           <div>Total Entries: {filteredRows.length}</div>
           <div className="flex gap-4">
              <div className="flex items-center gap-1.5">
                 <div className="w-2 h-2 rounded-full bg-emerald-500"></div> Present: {filteredRows.filter(x => x.status === 'P').length}
              </div>
              <div className="flex items-center gap-1.5">
                 <div className="w-2 h-2 rounded-full bg-red-500"></div> Absent: {filteredRows.filter(x => x.status === 'A').length}
              </div>
           </div>
        </div>
        </>
         ) : (
           <div className="p-6">
              <div className="flex items-center justify-between mb-8">
                 <h2 className="text-lg font-black text-white flex items-center gap-3">
                    <Calendar className="text-blue-500" size={24} />
                    {monthNames[currentMonth]} {currentYear}
                 </h2>
                 <div className="flex gap-2">
                    <button onClick={prevMonth} className="p-2 border border-slate-700/50 rounded-xl hover:bg-slate-800 transition-colors text-slate-400">
                       <ChevronLeft size={20} />
                    </button>
                    <button onClick={nextMonth} className="p-2 border border-slate-700/50 rounded-xl hover:bg-slate-800 transition-colors text-slate-400">
                       <ChevronRight size={20} />
                    </button>
                 </div>
              </div>

              <div className="grid grid-cols-7 gap-4 mb-4">
                 {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="text-center text-[10px] font-black uppercase tracking-widest text-slate-500">
                       {day}
                    </div>
                 ))}
              </div>

              <div className="grid grid-cols-7 gap-3 sm:gap-4">
                 {calendarDays.map((d) => {
                    if (d.empty) {
                       return <div key={d.key} className="aspect-square bg-slate-800/30 rounded-2xl border border-transparent"></div>
                    }

                    let baseColor = 'bg-[#0f172a] border-slate-700/50 hover:border-slate-600 text-white group'
                    let indicator = null

                    if (d.status === 'present') {
                       baseColor = 'bg-emerald-950/30 border-emerald-900/50 hover:border-emerald-700/50 text-emerald-400 cursor-pointer shadow-sm'
                       indicator = <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-emerald-500 shadow-sm"></div>
                    } else if (d.status === 'absent') {
                       baseColor = 'bg-red-950/30 border-red-900/50 hover:border-red-700/50 text-red-400 cursor-pointer shadow-sm'
                       indicator = <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-red-500 shadow-sm"></div>
                    } else if (d.status === 'partial') {
                       baseColor = 'bg-amber-950/30 border-amber-900/50 hover:border-amber-700/50 text-amber-400 cursor-pointer shadow-sm'
                       indicator = <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-amber-500 shadow-sm"></div>
                    } else {
                       baseColor = 'bg-[#0f172a] border-slate-800 hover:border-slate-700 text-slate-500 cursor-pointer'
                    }

                    const isToday = d.dateStr === toLocalISOString(new Date())

                    return (
                       <div 
                          key={d.key} 
                          onClick={() => handleDayClick(d)}
                          className={`relative aspect-square rounded-2xl border-2 flex flex-col items-center justify-center transition-all ${baseColor} hover:shadow-md hover:-translate-y-1`}
                       >
                          <span className={`text-sm sm:text-lg font-bold ${isToday ? 'bg-blue-600 text-white w-9 h-9 flex items-center justify-center rounded-full shadow-md' : ''}`}>
                             {d.day}
                          </span>
                          {indicator}
                          {d.logs.length > 0 && (
                             <div className="absolute top-2 right-2 text-[10px] font-black text-current opacity-40">
                                {d.logs.length}
                             </div>
                          )}
                       </div>
                    )
                 })}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-6 border-t border-slate-700/50 pt-6">
                 <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest"><div className="w-3 h-3 rounded-full bg-emerald-500 shadow-sm border border-emerald-900/50"></div> All Present</div>
                 <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest"><div className="w-3 h-3 rounded-full bg-amber-500 shadow-sm border border-amber-900/50"></div> Partial</div>
                 <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest"><div className="w-3 h-3 rounded-full bg-red-500 shadow-sm border border-red-900/50"></div> All Absent</div>
                 <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest"><div className="w-3 h-3 rounded-full bg-slate-700 shadow-sm border border-slate-600/50"></div> No Classes</div>
              </div>
           </div>
         )}
      </div>

      <Modal open={isModalOpen} onClose={() => setIsModalOpen(false)} title="Daily Attendance Pattern">
         <div className="p-1">
            {selectedDateDetails ? (
               selectedDateDetails.logs.length > 0 ? (
                  <div className="space-y-4">
                     <div className="flex items-center gap-2 mb-6">
                        <Calendar size={18} className="text-blue-500" />
                        <span className="text-sm font-bold text-gray-900">{selectedDateDetails.date}</span>
                     </div>
                     <div className="grid gap-3">
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(periodNum => {
                           const log = selectedDateDetails.logs.find(l => l.period === periodNum)
                           return (
                              <div key={periodNum} className={`flex items-center justify-between p-4 rounded-2xl border ${log ? 'bg-gray-50/50 border-gray-100' : 'bg-gray-50/30 border-gray-50 border-dashed opacity-75'}`}>
                                 <div className="flex items-center gap-4">
                                    <span className="w-10 h-10 flex items-center justify-center bg-white rounded-xl shadow-sm border border-gray-100 text-xs font-black text-gray-900">
                                       P{periodNum}
                                    </span>
                                    <div>
                                       <div className={`text-sm font-bold uppercase ${log ? 'text-gray-900' : 'text-gray-400'}`}>
                                          {log ? log.subject : '—'}
                                       </div>
                                       <div className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                                          {log ? log.day : '—'}
                                       </div>
                                    </div>
                                 </div>
                                 {log ? (
                                    <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest ${log.status === 'P' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-red-50 text-red-600 border border-red-100'}`}>
                                       <div className={`w-1.5 h-1.5 rounded-full ${log.status === 'P' ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                       {log.status === 'P' ? 'Present' : 'Absent'}
                                    </div>
                                 ) : (
                                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest bg-gray-100 text-gray-400 border border-gray-200">
                                       <div className="w-1.5 h-1.5 rounded-full bg-gray-300"></div>
                                       Not Marked
                                    </div>
                                 )}
                              </div>
                           )
                        })}
                     </div>
                  </div>
               ) : (
                  <div className="py-10 text-center text-gray-500 text-sm font-medium">
                     No attendance logs found for this date.
                  </div>
               )
            ) : null}
         </div>
      </Modal>
    </div>
  )
}

