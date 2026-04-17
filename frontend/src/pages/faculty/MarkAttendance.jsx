import React, { useEffect, useState, useMemo, useRef } from 'react'
import { AlertCircle, Send, Calendar as CalendarIcon, CheckCircle, Search, X, Calendar, Copy } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import {
  getFacultyMarkingSubjects,
  getFacultyMarkingSlots,
  getFacultyMarkingRoster,
  submitFacultyMarking,
} from '../../api/faculty.js'

function todayIso() {
  const d = new Date()
  return d.toISOString().split('T')[0]
}

function formatDateToDay(dateStr) {
  const date = new Date(dateStr + 'T00:00:00')
  return date.toLocaleDateString('en-US', { weekday: 'long' })
}

export default function MarkAttendancePage() {
  const [subjects, setSubjects] = useState([])
  const [selectedSubject, setSelectedSubject] = useState('')
  const [selectedDate, setSelectedDate] = useState(todayIso())

  const [slots, setSlots] = useState(null)
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(-1)

  const [roster, setRoster] = useState(null)
  const [absentIds, setAbsentIds] = useState(new Set())
  const [searchQuery, setSearchQuery] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const searchContainerRef = useRef(null)

  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submitOk, setSubmitOk] = useState('')
  const [showCopyDialog, setShowCopyDialog] = useState(false)
  const [selectedCopyPeriod, setSelectedCopyPeriod] = useState(null)

  // Click outside to close dropdown
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setShowSuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Load subjects on mount
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await getFacultyMarkingSubjects()
        if (cancelled) return
        const list = Array.isArray(res?.subjects) ? res.subjects : []
        setSubjects(list)
        if (list.length > 0) setSelectedSubject(list[0])
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load subjects'))
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  // Auto-load slots when subject or date changes
  useEffect(() => {
    if (!selectedSubject || !selectedDate) return
    loadSlots()
  }, [selectedSubject, selectedDate])

  // Auto-load roster when slots are available and we have a single slot
  useEffect(() => {
    const matchingPeriods = Array.isArray(slots?.matching_periods) ? slots.matching_periods : []
    if (matchingPeriods.length === 1 && selectedSlotIdx === -1) {
      loadRoster(0)
    }
  }, [slots])

  async function loadSlots() {
    if (!selectedSubject || !selectedDate) return
    setLoading(true); setError(''); setSlots(null); setRoster(null); setSelectedSlotIdx(-1); setSubmitOk(''); setSearchQuery('')
    try {
      const res = await getFacultyMarkingSlots({ subject: selectedSubject, date: selectedDate })
      setSlots(res)
    } catch (e) { setError(String(e?.response?.data?.detail || e?.message || 'No slots found')) }
    finally { setLoading(false) }
  }

  const matchingPeriods = Array.isArray(slots?.matching_periods) ? slots.matching_periods : []

  async function loadRoster(slotIdx) {
    const slot = matchingPeriods[slotIdx]
    if (!slot) return
    setSelectedSlotIdx(slotIdx); setLoading(true); setError(''); setRoster(null); setAbsentIds(new Set()); setSubmitOk(''); setSearchQuery(''); setShowSuggestions(false)
    try {
      const res = await getFacultyMarkingRoster({
        subject: selectedSubject, date: selectedDate, class_name: slot.class_name, period: slot.period,
      })
      setRoster(res)
      const existing = res?.existing || {}
      const abSet = new Set()
      Object.entries(existing).forEach(([sid, status]) => { if (status === 'A') abSet.add(Number(sid)) })
      setAbsentIds(abSet)
    } catch (e) { setError(String(e?.response?.data?.detail || e?.message || 'Failed to load roster')) }
    finally { setLoading(false) }
  }

  async function handleSubmit() {
    if (!roster || roster.locked) return
    setSubmitting(true); setError(''); setSubmitOk('')
    const students = Array.isArray(roster?.students) ? roster.students : []
    const statuses = students.map((s) => ({ student_id: s.student_id, status: absentIds.has(s.student_id) ? 'A' : 'P' }))
    try {
      await submitFacultyMarking({ class_name: roster.class_name, date: roster.date, period: roster.period, subject: roster.subject || selectedSubject, statuses })
      setSubmitOk('Attendance preserved.')
      setSearchQuery('')
      setTimeout(() => setSubmitOk(''), 3000)
    } catch (e) { setError(String(e?.response?.data?.detail || e?.message || 'Submit failed')) }
    finally { setSubmitting(false) }
  }

  function toggleAbsent(studentId) {
    setAbsentIds((prev) => {
      const next = new Set(prev)
      if (next.has(studentId)) next.delete(studentId)
      else next.add(studentId)
      return next
    })
  }

  function handleCopyFromPeriod(period) {
    if (!roster) return
    const prevPeriodData = roster.previous_periods?.find(p => p.period === period)
    if (!prevPeriodData) return

    const newAbsentSet = new Set()
    Object.entries(prevPeriodData.attendance).forEach(([sid, status]) => {
      if (status === 'A') newAbsentSet.add(Number(sid))
    })
    setAbsentIds(newAbsentSet)
    setShowCopyDialog(false)
    setSelectedCopyPeriod(null)
  }

  const rosterStudents = Array.isArray(roster?.students) ? roster.students : []
  const currentSlot = selectedSlotIdx >= 0 && selectedSlotIdx < matchingPeriods.length ? matchingPeriods[selectedSlotIdx] : null

  const actualAbsentsCount = rosterStudents.filter(s => absentIds.has(s.student_id)).length;
  const presentCount = rosterStudents.length - actualAbsentsCount;

  // Filtered students based on search query (show all if empty but focused)
  const filteredStudents = useMemo(() => {
    const query = searchQuery.toLowerCase().trim()
    if (!query) return rosterStudents // Show all students when empty but focused
    return rosterStudents.filter(s =>
      s.name.toLowerCase().includes(query) || s.reg_no.toLowerCase().includes(query)
    )
  }, [searchQuery, rosterStudents])

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-20 px-4 bg-gray-50 dark:bg-gray-900 min-h-screen">
      {/* Header */}
      <div className="pt-6">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight flex items-center gap-3">
          <CheckCircle size={32} className="text-blue-600" />
          Mark Attendance
        </h1>
        <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-2">
          Attendance marking permission is based only on subject assignment. (No previous day limit)
        </p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-lg p-4 text-sm font-medium text-red-700 dark:text-red-300 flex items-start gap-3">
          <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {/* Assigned Subject & Date Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Subject Dropdown */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 shadow-sm">
          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-2">
            Select Subject
          </label>
          {subjects.length > 0 ? (
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm font-medium"
              title=""
            >
              <option value="" disabled title="">
                -- Choose a subject --
              </option>
              {subjects.map((subj, idx) => (
                <option key={idx} value={subj} title={subj}>
                  {subj}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-sm text-gray-500">No subjects assigned</p>
          )}
        </div>

        {/* Date Selection */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 shadow-sm">
          <label className="block text-xs font-semibold text-gray-600 dark:text-gray-400 uppercase tracking-wide mb-2">
            Select Date
          </label>
          <div className="relative">
            <CalendarIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="date"
              max={new Date().toLocaleDateString('en-CA')}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full pl-9 pr-4 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-sm"
            />
          </div>
        </div>
      </div>

      {/* Loading Indicator */}
      {loading && !roster && (
        <div className="flex items-center justify-center p-8 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <Spinner size="md" />
          <span className="ml-3 text-gray-600 dark:text-gray-300">Loading schedule...</span>
        </div>
      )}

      {/* Selected Slot Info */}
      {currentSlot && roster && (
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border border-green-200 dark:border-green-900 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <CheckCircle size={20} className="text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm font-semibold text-green-700 dark:text-green-300">
              <div><strong>Class:</strong> {currentSlot.class_name}</div>
              <div><strong>Day:</strong> {formatDateToDay(selectedDate)} ({selectedDate})</div>
              <div><strong>Period:</strong> {currentSlot.period} | <strong>Subject:</strong> {selectedSubject}</div>
            </div>
          </div>
        </div>
      )}

      {/* Period Selection (Multiple Periods or Switch Periods) */}
      {slots && matchingPeriods.length > 1 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 shadow-sm">
          <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-4">
            Select Period for this subject on this day
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {matchingPeriods.map((slot, idx) => (
              <button
                key={idx}
                onClick={() => loadRoster(idx)}
                disabled={loading}
                className={`p-3 text-left border-2 rounded-lg transition-all disabled:opacity-50 font-medium text-sm ${
                  selectedSlotIdx === idx
                    ? 'bg-blue-100 dark:bg-blue-900/40 border-blue-400 dark:border-blue-500 text-blue-900 dark:text-blue-100'
                    : 'bg-gray-50 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20'
                }`}
              >
                <div className="font-bold">Period {slot.period}</div>
                <div className="text-xs opacity-75">{slot.class_name}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Attendance Marking */}
      {roster && (
        <div className="space-y-6">
          {/* Copy from Previous Period Button */}
          {Array.isArray(roster.previous_periods) && roster.previous_periods.length > 0 && (
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-900 p-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Copy size={18} className="text-blue-600 dark:text-blue-400" />
                  <div>
                    <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">
                      Carry Forward from Previous Period
                    </p>
                    <p className="text-xs text-blue-700 dark:text-blue-400 mt-1">
                      This subject is scheduled multiple times today. Copy attendance from an earlier period to make marking faster.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2 max-w-full overflow-x-auto">
                  {roster.previous_periods.map((prevPeriod) => (
                    <button
                      key={prevPeriod.period}
                      onClick={() => handleCopyFromPeriod(prevPeriod.period)}
                      className="flex-shrink-0 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors text-sm"
                    >
                      Copy from P{prevPeriod.period}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Marked Absent Students (Always Visible) */}
          {absentIds.size > 0 && (
            <div className="bg-red-50 dark:bg-red-900/10 rounded-lg border border-red-200 dark:border-red-900 p-4">
              <p className="text-xs font-semibold text-red-700 dark:text-red-400 uppercase tracking-wide mb-3">
                Marked Absent ({absentIds.size})
              </p>
              <div className="flex flex-wrap gap-2">
                {rosterStudents
                  .filter(s => absentIds.has(s.student_id))
                  .map(student => (
                    <div
                      key={student.student_id}
                      className="inline-flex items-center gap-2 px-3 py-2 bg-red-100 dark:bg-red-900/30 border border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 rounded-full text-xs font-medium"
                    >
                      <span>{student.reg_no} - {student.name}</span>
                      <button
                        onClick={() => toggleAbsent(student.student_id)}
                        className="hover:text-red-900 dark:hover:text-red-100"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Search & Quick Mark */}
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6 shadow-sm">
            <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Mark Absent Students (Search by name or reg number)
            </label>

            {/* Search Input */}
            <div ref={searchContainerRef} className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="text"
                placeholder="Search by name or registration number..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setShowSuggestions(true) }}
                onFocus={() => setShowSuggestions(true)}
                className="w-full pl-10 pr-10 py-3 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-900 dark:text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 placeholder-gray-400 dark:placeholder-gray-500 text-sm"
              />
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setShowSuggestions(false) }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                >
                  <X size={18} />
                </button>
              )}

              {/* Suggestions Dropdown */}
              {showSuggestions && filteredStudents.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg z-50 max-h-64 overflow-y-auto">
                  <div className="sticky top-0 bg-gray-100 dark:bg-gray-600 px-4 py-2 border-b border-gray-300 dark:border-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-300">
                    {rosterStudents.length} students
                  </div>
                  {filteredStudents.map(student => (
                    <button
                      key={student.student_id}
                      onClick={(e) => {
                        e.preventDefault()
                        toggleAbsent(student.student_id)
                      }}
                      className={`w-full text-left px-4 py-3 border-b border-gray-200 dark:border-gray-600 last:border-b-0 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors text-sm ${
                        absentIds.has(student.student_id)
                          ? 'bg-red-50 dark:bg-red-900/20'
                          : ''
                      }`}
                    >
                      <div className="font-medium text-gray-900 dark:text-white">
                        {student.reg_no}
                      </div>
                      <div className="text-xs text-gray-600 dark:text-gray-400">
                        {student.name}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {showSuggestions && filteredStudents.length === 0 && searchQuery && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg p-4 text-center text-sm text-gray-500 dark:text-gray-400">
                  No students found
                </div>
              )}
            </div>
          </div>

          {/* Attendance Preview Table */}
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden shadow-sm">
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">Attendance Summary</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700">
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">#</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Reg No</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Name</th>
                    <th className="text-center py-3 px-4 font-semibold text-gray-700 dark:text-gray-300">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rosterStudents.map((student, idx) => {
                    const isAbsent = absentIds.has(student.student_id)
                    return (
                      <tr
                        key={student.student_id}
                        className={`border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer ${
                          isAbsent ? 'bg-red-50 dark:bg-red-900/5' : ''
                        }`}
                        onClick={() => toggleAbsent(student.student_id)}
                      >
                        <td className="py-3 px-4 text-gray-600 dark:text-gray-400 text-xs font-medium">{idx + 1}</td>
                        <td className="py-3 px-4 text-gray-900 dark:text-white font-medium">{student.reg_no}</td>
                        <td className="py-3 px-4 text-gray-900 dark:text-white">{student.name}</td>
                        <td className="py-3 px-4 text-center">
                          <span className={`inline-flex items-center justify-center w-24 px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                            isAbsent
                              ? 'bg-red-200 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                              : 'bg-green-200 dark:bg-green-900/40 text-green-700 dark:text-green-300'
                          }`}>
                            {isAbsent ? '❌ Absent' : '✓ Present'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

              {/* Stats Footer */}
            <div className="p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="text-center p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-600">
                  <div className="text-2xl font-bold text-gray-900 dark:text-white">{rosterStudents.length}</div>
                  <div className="text-xs text-gray-600 dark:text-gray-400 uppercase tracking-wide font-semibold">Total</div>
                </div>
                <div className="text-center p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-900">
                  <div className="text-2xl font-bold text-green-700 dark:text-green-300">{presentCount}</div>
                  <div className="text-xs text-green-600 dark:text-green-400 uppercase tracking-wide font-semibold">Present</div>
                </div>
                <div className="text-center p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-900">
                  <div className="text-2xl font-bold text-red-700 dark:text-red-300">{actualAbsentsCount}</div>
                  <div className="text-xs text-red-600 dark:text-red-400 uppercase tracking-wide font-semibold">Absent</div>
                </div>
              </div>

              {/* Submit Button */}
              <button
                onClick={handleSubmit}
                disabled={submitting || roster.locked}
                className={`w-full px-6 py-4 rounded-lg transition-all font-semibold flex items-center justify-center gap-2 text-white ${
                  roster.locked
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 active:scale-95'
                }`}
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send size={20} />
                    Submit & Save Attendance
                  </>
                )}
              </button>

              {submitOk && (
                <div className="mt-4 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-900 text-green-700 dark:text-green-300 text-sm font-medium flex items-center gap-2 rounded-lg">
                  <CheckCircle size={18} />
                  {submitOk}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!roster && !loading && slots === null && (
        <div className="py-20 text-center">
          <div className="text-gray-400 dark:text-gray-500 mb-2">
            <Calendar size={48} className="mx-auto opacity-50" />
          </div>
          <p className="text-sm font-medium text-gray-600 dark:text-gray-400">
            Attendance page ready. Select a date to load available periods.
          </p>
        </div>
      )}
    </div>
  )
}



