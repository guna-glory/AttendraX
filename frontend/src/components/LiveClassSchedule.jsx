import React, { useMemo } from 'react'
import { Calendar, MapPin, Clock, User } from 'lucide-react'

// Period time configuration (8:15 AM start, 50 min class + 10 min break)
const PERIOD_TIMES = [
  { period: 1, start: '08:15', end: '09:05' },
  { period: 2, start: '09:05', end: '09:55' },
  { period: 3, start: '10:05', end: '10:55' },
  { period: 4, start: '10:55', end: '11:45' },
  { period: 5, start: '12:45', end: '13:30' },
  { period: 6, start: '13:30', end: '14:15' },
  { period: 7, start: '14:25', end: '15:10' },
  { period: 8, start: '15:10', end: '15:55' },
]

function getStatusForTime(startTime, endTime) {
  const now = new Date()
  const [startHour, startMin] = startTime.split(':').map(Number)
  const [endHour, endMin] = endTime.split(':').map(Number)
  
  const startMinutes = startHour * 60 + startMin
  const endMinutes = endHour * 60 + endMin
  const currentMinutes = now.getHours() * 60 + now.getMinutes()
  
  if (currentMinutes >= startMinutes && currentMinutes < endMinutes) {
    return 'Currently Going'
  } else if (currentMinutes < startMinutes) {
    return 'Upcoming'
  } else {
    return 'Period Finished'
  }
}

function getStatusColor(status) {
  if (status === 'Currently Going') return 'text-emerald-100 bg-emerald-600 font-semibold'
  if (status === 'Upcoming') return 'text-blue-100 bg-blue-600 font-semibold'
  return 'text-gray-100 bg-slate-600 font-semibold'
}

export default function LiveClassSchedule({ data, isLoading, error }) {
  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' })

  if (isLoading) {
    return (
      <div className="bg-slate-900 dark:bg-slate-950 rounded-2xl border border-slate-700 p-8 shadow-lg">
        <h2 className="text-xl font-bold text-slate-50 mb-6 pb-4 border-b border-slate-700">Today's Schedule — {todayName}</h2>
        <div className="space-y-3">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-16 bg-slate-800 rounded-lg border border-slate-700 animate-pulse"></div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-slate-900 dark:bg-slate-950 rounded-2xl border border-red-900/50 p-8 shadow-lg">
        <h2 className="text-xl font-bold text-slate-50 mb-4">Today's Schedule — {todayName}</h2>
        <p className="text-sm text-red-400">{error}</p>
      </div>
    )
  }

  // Get today's schedule
  const todaySchedule = data?.rows?.filter(row => row.day === todayName) || []
  
  // Check if there are any actual classes (not all dashes/empty)
  const hasClasses = todaySchedule.some(row => {
    const subject = row.display_subject || row.subject
    return subject && subject !== '-'
  })

  // Build timetable with all periods
  const timetable = PERIOD_TIMES.map(timeSlot => {
    const classItem = todaySchedule.find(s => s.period === timeSlot.period)
    const status = getStatusForTime(timeSlot.start, timeSlot.end)
    
    return {
      ...timeSlot,
      display_subject: classItem?.display_subject || classItem?.subject || '-',
      subject: classItem?.subject || '-',
      faculty: classItem?.faculty || '-',
      location: classItem?.location || '-',
      status
    }
  })

  return (
    <div className="bg-slate-900 dark:bg-slate-950 rounded-2xl border border-slate-700 shadow-lg overflow-hidden">
      {/* Header */}
      <div className="px-8 py-6 border-b border-slate-700 bg-slate-800/50 dark:bg-slate-900/50">
        <h2 className="text-xl font-bold text-slate-50">Today's Schedule — {todayName}</h2>
      </div>

      {/* No Classes Message */}
      {!hasClasses && (
        <div className="px-8 py-16 text-center">
          <div className="text-6xl mb-4">📅</div>
          <h3 className="text-xl font-bold text-slate-200 mb-2">No Classes Scheduled Today</h3>
          <p className="text-slate-400 text-sm">Enjoy your free day! Check back tomorrow for your schedule.</p>
        </div>
      )}

      {/* Table */}
      {hasClasses && (
      <>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-slate-700 dark:bg-slate-800 border-b border-slate-600">
              <th className="px-6 py-4 text-left">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Period</span>
              </th>
              <th className="px-6 py-4 text-left">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Time</span>
              </th>
              <th className="px-6 py-4 text-left">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Subject(s)</span>
              </th>
              <th className="px-6 py-4 text-left">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Location(s)</span>
              </th>
              <th className="px-6 py-4 text-left">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Faculty</span>
              </th>
              <th className="px-6 py-4 text-right">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">Status</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-700">
            {timetable.map((row, idx) => {
              const statusColor = getStatusColor(row.status)
              const isCurrentPeriod = row.status === 'Currently Going'
              
              // Handle both new format (subject_location_pairs) and old format (subject/location strings)
              const pairs = row.subject_location_pairs || []
              
              return (
                <tr 
                  key={idx} 
                  className={`transition-colors ${
                    isCurrentPeriod 
                      ? 'bg-emerald-900/30 border-l-4 border-l-emerald-500 hover:bg-emerald-900/40' 
                      : 'bg-slate-800/50 hover:bg-slate-700/50 dark:bg-slate-800/70 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <td className="px-6 py-4">
                    <span className="text-sm font-bold text-slate-100">P{row.period}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-slate-300">{row.start}-{row.end}</span>
                  </td>
                  
                  {/* Subjects Column - Handles 1, 2, 3+ subjects */}
                  <td className="px-6 py-4">
                    {pairs.length > 0 ? (
                      <div className="space-y-1.5">
                        {pairs.map((pair, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 flex-shrink-0"></div>
                            <span className="text-sm font-semibold text-slate-50">{pair.subject}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <span className="text-sm font-bold text-blue-300">{row.display_subject}</span>
                        {row.subject && row.subject !== row.display_subject && row.subject !== '-' && (
                          <span className="text-xs text-slate-400">({row.subject})</span>
                        )}
                      </div>
                    )}
                  </td>
                  
                  {/* Locations Column - Handles 1, 2, 3+ locations */}
                  <td className="px-6 py-4">
                    {pairs.length > 0 ? (
                      <div className="space-y-1.5">
                        {pairs.map((pair, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <span className="text-xs text-slate-400 font-medium">📍</span>
                            <span className="text-sm text-slate-300 font-medium">{pair.location}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-sm text-slate-300">{row.location}</span>
                    )}
                  </td>
                  
                  {/* Faculty Column - Handles multiple faculties */}
                  <td className="px-6 py-4">
                    {pairs.length > 0 ? (
                      <div className="space-y-1.5">
                        {pairs.map((pair, i) => (
                          <div key={i} className="text-sm text-slate-300">
                            <span className="font-medium">{pair.faculty || '-'}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-sm text-slate-300">{row.faculty}</span>
                    )}
                  </td>
                  
                  <td className="px-6 py-4 text-right">
                    <span className={`inline-flex px-4 py-2 rounded-full text-xs ${statusColor}`}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Legend/Info */}
      <div className="px-8 py-4 bg-slate-700 dark:bg-slate-800 border-t border-slate-600">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-6 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-slate-400"></div>
              <span className="text-xs text-slate-300 font-medium">Period Finished</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse"></div>
              <span className="text-xs text-slate-300 font-medium">Currently Going</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-blue-400"></div>
              <span className="text-xs text-slate-300 font-medium">Upcoming</span>
            </div>
          </div>
          <div className="text-xs text-slate-400 border-t border-slate-600 pt-3 mt-2">
            💡 <span className="font-medium">Multi-Subject Periods:</span> When a period has multiple subjects (e.g., Electives), each subject is listed with its own location and faculty.
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  )
}
