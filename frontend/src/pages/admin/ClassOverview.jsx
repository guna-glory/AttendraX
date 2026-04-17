import React, { useEffect, useState, useMemo } from 'react'
import Spinner from '../../components/Spinner.jsx'
import Skeleton from '../../components/Skeleton.jsx'
import {
  listAdminClasses,
  getClassDrilldown,
  getAdminClassStudents,
  getAdminClassFacultySubjects,
  getAdminClassTodaySchedule,
} from '../../api/admin.js'

export default function AdminClassOverview() {
  const [classes, setClasses] = useState([])
  const [selectedClass, setSelectedClass] = useState(null)
  const [loadingClasses, setLoadingClasses] = useState(true)
  const [loadingDrilldown, setLoadingDrilldown] = useState(false)
  const [drilldown, setDrilldown] = useState(null)
  const [students, setStudents] = useState([])
  const [facultySubjects, setFacultySubjects] = useState([])
  const [todaySchedule, setTodaySchedule] = useState(null)
  const [showDefaultersOnly, setShowDefaultersOnly] = useState(false)
  const [error, setError] = useState('')

  // Load classes on mount
  useEffect(() => {
    setLoadingClasses(true)
    listAdminClasses()
      .then((data) => {
        if (data.rows && data.rows.length > 0) {
          setClasses(data.rows)
          setSelectedClass(data.rows[0].class_name)
        }
      })
      .catch((err) => {
        setError('Failed to load classes: ' + err.message)
      })
      .finally(() => setLoadingClasses(false))
  }, [])

  // Consolidate faculty subjects by grouping teachers per subject
  const consolidatedFacultySubjects = useMemo(() => {
    if (!facultySubjects || facultySubjects.length === 0) return []
    
    const subjectMap = {}
    facultySubjects.forEach((fs) => {
      const subject = fs.subject
      if (!subjectMap[subject]) {
        subjectMap[subject] = []
      }
      subjectMap[subject].push(fs.faculty_username)
    })
    
    // Convert to array and combine teacher names
    return Object.entries(subjectMap).map(([subject, teachers]) => ({
      subject,
      faculty_username: teachers.join(' / '),
      teacher_count: teachers.length,
    }))
  }, [facultySubjects])

  // Load class details when selectedClass changes
  useEffect(() => {
    if (!selectedClass) return

    setLoadingDrilldown(true)
    setError('')

    Promise.all([
      getClassDrilldown(selectedClass),
      getAdminClassStudents(selectedClass),
      getAdminClassFacultySubjects(selectedClass),
      getAdminClassTodaySchedule(selectedClass),
    ])
      .then(([drilldownData, studentsData, facultyData, scheduleData]) => {
        setDrilldown(drilldownData)
        setStudents(studentsData.students || [])
        setFacultySubjects(facultyData.faculty_subjects || [])
        setTodaySchedule(scheduleData)
      })
      .catch((err) => {
        setError('Failed to load class details: ' + err.message)
        console.error(err)
      })
      .finally(() => setLoadingDrilldown(false))
  }, [selectedClass])

  const filteredStudents = useMemo(() => {
    if (!showDefaultersOnly) return students
    return students.filter((s) => s.percentage < 75)
  }, [students, showDefaultersOnly])

  if (loadingClasses) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner />
      </div>
    )
  }

  if (classes.length === 0) {
    return (
      <div className="bg-blue-50 dark:bg-slate-800 border border-blue-200 dark:border-slate-600 rounded-lg p-6">
        <p className="text-blue-900 dark:text-blue-200">No classes available.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-4">Class Overview</h1>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">
          Select Class
        </label>
        <select
          value={selectedClass || ''}
          onChange={(e) => setSelectedClass(e.target.value)}
          className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-800 text-gray-900 dark:text-white shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        >
          {classes.map((cls) => (
            <option key={cls.class_name} value={cls.class_name}>
              {cls.class_name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900 rounded-lg p-4">
          <p className="text-red-900 dark:text-red-200">{error}</p>
        </div>
      )}

      {loadingDrilldown ? (
        <div className="space-y-6">
          <Skeleton height="100px" />
          <Skeleton height="300px" />
          <Skeleton height="300px" />
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          {drilldown && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
                <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">Faculty</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {drilldown.faculty || 'N/A'}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
                <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">Total Students</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {drilldown.total_students}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
                <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">Avg Attendance %</p>
                <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                  {drilldown.avg_attendance_pct.toFixed(2)}%
                </p>
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
                <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">Defaulters</p>
                <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">
                  {drilldown.defaulters}
                </p>
              </div>
            </div>
          )}

          {/* Today's Schedule and Faculty Subjects */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Today's Schedule */}
            {todaySchedule && (
              <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Today's Schedule</h2>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                  {todaySchedule.day}, {todaySchedule.date}
                </p>
                {todaySchedule.current_subject && (
                  <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-900 rounded">
                    <p className="text-sm text-blue-900 dark:text-blue-200">
                      <strong>Current Subject:</strong> {todaySchedule.current_subject}
                    </p>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 dark:border-slate-700">
                        <th className="text-left py-2 px-2 font-semibold text-gray-700 dark:text-gray-200">
                          Period
                        </th>
                        <th className="text-left py-2 px-2 font-semibold text-gray-700 dark:text-gray-200">
                          Time
                        </th>
                        <th className="text-left py-2 px-2 font-semibold text-gray-700 dark:text-gray-200">
                          Subject
                        </th>
                        <th className="text-left py-2 px-2 font-semibold text-gray-700 dark:text-gray-200">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {todaySchedule.rows.map((row) => (
                        <tr
                          key={row.period}
                          className={`border-b border-gray-100 dark:border-slate-700 ${
                            row.status === 'Current' ? 'bg-blue-50 dark:bg-blue-900/10' : ''
                          }`}
                        >
                          <td className="py-2 px-2 text-gray-900 dark:text-gray-100">{row.period}</td>
                          <td className="py-2 px-2 text-gray-700 dark:text-gray-300">
                            {row.time_range || '—'}
                          </td>
                          <td className="py-2 px-2 text-gray-700 dark:text-gray-300">{row.subject || '—'}</td>
                          <td className="py-2 px-2">
                            {row.status === 'Current' && (
                              <span className="inline-block bg-blue-500 text-white text-xs font-semibold px-2 py-1 rounded">
                                Current
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Faculty Subjects */}
            <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Subject Handling Teachers</h2>
              {consolidatedFacultySubjects.length === 0 ? (
                <p className="text-gray-500 dark:text-gray-400 text-sm">No subject assignments for this class.</p>
              ) : (
                <div className="space-y-3">
                  {consolidatedFacultySubjects.map((fs, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between items-center p-3 bg-gray-50 dark:bg-slate-900 rounded border border-gray-200 dark:border-slate-700"
                    >
                      <div className="flex-1">
                        <p className="font-semibold text-gray-900 dark:text-white">{fs.subject}</p>
                        <p className="text-xs text-gray-600 dark:text-gray-400">{fs.faculty_username}</p>
                      </div>
                      {fs.teacher_count > 1 && (
                        <span className="ml-2 px-2 py-1 text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded">
                          {fs.teacher_count} teachers
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Students Attendance Table */}
          <div className="bg-white dark:bg-slate-800 rounded-lg shadow p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Student Attendance</h2>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                <input
                  type="checkbox"
                  checked={showDefaultersOnly}
                  onChange={(e) => setShowDefaultersOnly(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 dark:border-slate-600"
                />
                Show Defaulters Only (&lt;75%)
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-slate-700">
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-200">
                      Reg. No
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-200">
                      Name
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-200">
                      Present
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-200">
                      Total
                    </th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-700 dark:text-gray-200">
                      Attendance %
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((student) => {
                    const isDefaulter = student.percentage < 75
                    return (
                      <tr
                        key={student.reg_no}
                        className={`border-b border-gray-100 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700/50 ${
                          isDefaulter ? 'bg-red-50 dark:bg-red-900/10' : ''
                        }`}
                      >
                        <td className="py-3 px-4 text-gray-900 dark:text-gray-100">{student.reg_no}</td>
                        <td className="py-3 px-4 text-gray-900 dark:text-gray-100">{student.name}</td>
                        <td className="py-3 px-4 text-gray-700 dark:text-gray-300">{student.present}</td>
                        <td className="py-3 px-4 text-gray-700 dark:text-gray-300">{student.total}</td>
                        <td
                          className={`py-3 px-4 font-semibold ${
                            isDefaulter
                              ? 'text-red-700 dark:text-red-400'
                              : student.percentage >= 75
                                ? 'text-green-700 dark:text-green-400'
                                : 'text-yellow-700 dark:text-yellow-400'
                          }`}
                        >
                          {student.percentage.toFixed(2)}%
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filteredStudents.length === 0 && (
                <div className="text-center py-6 text-gray-500 dark:text-gray-400">
                  <p>
                    {showDefaultersOnly
                      ? 'No defaulters in this class.'
                      : 'No students found for this class.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
