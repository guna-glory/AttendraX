import { api } from './axios.js'

export async function getFacultyAssignments() {
  const res = await api.get('/faculty/assignments')
  return res.data
}

// ---- Marking ----

export async function getFacultyMarkingSubjects() {
  const res = await api.get('/faculty/marking/subjects')
  return res.data
}

export async function getFacultyMarkingSlots({ subject, date }) {
  const res = await api.get('/faculty/marking/slots', {
    params: { subject, date },
  })
  return res.data
}

export async function getFacultyMarkingRoster({ subject, date, class_name, period }) {
  const res = await api.get('/faculty/marking/roster', {
    params: { subject, date, class_name, period },
  })
  return res.data
}

export async function submitFacultyMarking({ class_name, date, period, subject, statuses }) {
  const res = await api.post('/faculty/marking/submit', {
    class_name,
    date,
    period,
    subject,
    statuses,
  })
  return res.data
}

// ---- Dashboard ----

export async function getFacultyDashboardSummary() {
  const res = await api.get('/faculty/dashboard/summary')
  return res.data
}

export async function getFacultyTodaySchedule() {
  const res = await api.get('/faculty/dashboard/today-schedule')
  return res.data
}

export async function getFacultyAbsenteesByPeriod() {
  const res = await api.get('/faculty/dashboard/today-absentees-by-period')
  return res.data
}

export async function getFacultyDashboardSubjectSummary() {
  const res = await api.get('/faculty/dashboard/subject-summary')
  return res.data
}

export async function getFacultyTopStudents({ limit } = {}) {
  const res = await api.get('/faculty/dashboard/top-students', {
    params: limit != null ? { limit } : undefined,
  })
  return res.data
}

export async function getFacultyAtRisk({ threshold, limit } = {}) {
  const params = {}
  if (threshold != null) params.threshold = threshold
  if (limit != null) params.limit = limit
  const res = await api.get('/faculty/dashboard/at-risk', {
    params: Object.keys(params).length ? params : undefined,
  })
  return res.data
}

export async function getFacultyAllDefaulters({ threshold } = {}) {
  const params = { limit: 1000 }
  if (threshold != null) params.threshold = threshold
  const res = await api.get('/faculty/dashboard/at-risk', {
    params,
  })
  return res.data
}

// ---- Coordinator tools (Subject Assignment) ----

export async function listFacultyStaff() {
  const res = await api.get('/faculty/staff')
  return res.data
}

export async function getClassSubjects(className) {
  const res = await api.get(`/faculty/classes/${encodeURIComponent(className)}/subjects`)
  return res.data
}

export async function getClassStudents(className) {
  const res = await api.get(`/faculty/classes/${encodeURIComponent(className)}/students`)
  return res.data
}

export async function getSubjectAssignments(className) {
  const res = await api.get(`/faculty/classes/${encodeURIComponent(className)}/subject-assignments`)
  return res.data
}

export async function createSubjectAssignment(className, { faculty_username, subject }) {
  const res = await api.post(`/faculty/classes/${encodeURIComponent(className)}/subject-assignments`, {
    faculty_username,
    subject,
  })
  return res.data
}

export async function deleteSubjectAssignment(className, { faculty_username, subject }) {
  const res = await api.delete(`/faculty/classes/${encodeURIComponent(className)}/subject-assignments`, {
    data: { faculty_username, subject },
  })
  return res.data
}

export async function getGroupStudentIds(className, { faculty_username, subject }) {
  const res = await api.get(`/faculty/classes/${encodeURIComponent(className)}/subject-assignments/students`, {
    params: { faculty_username, subject },
  })
  return res.data
}

export async function updateGroupStudentIds(className, { faculty_username, subject, student_ids }) {
  const res = await api.put(
    `/faculty/classes/${encodeURIComponent(className)}/subject-assignments/students`,
    { student_ids },
    { params: { faculty_username, subject } },
  )
  return res.data
}

// ---- Reports ----

export async function getFacultyClassReportDateRange({ start, end, page = 1, page_size = 50 }) {
  const res = await api.get('/faculty/reports/class/date-range', {
    params: { start, end, page, page_size },
  })
  return res.data
}

export async function getFacultyClassReportMonthly({ month, year, page = 1, page_size = 50 }) {
  const res = await api.get('/faculty/reports/class/monthly', {
    params: { month, year, page, page_size },
  })
  return res.data
}

export async function getFacultySubjectReportDateRange({ subject, start, end, class_name, page = 1, page_size = 50 }) {
  const params = { subject, start, end, page, page_size }
  if (class_name) params.class_name = class_name
  const res = await api.get('/faculty/reports/subject/date-range', { params })
  return res.data
}

export async function getFacultySubjectReportMonthly({ subject, month, year, class_name, page = 1, page_size = 50 }) {
  const params = { subject, month, year, page, page_size }
  if (class_name) params.class_name = class_name
  const res = await api.get('/faculty/reports/subject/monthly', { params })
  return res.data
}

// ---- Class Overview ----

export async function getClassOverviewOverall({ page = 1, page_size = 50 }) {
  const res = await api.get('/faculty/class-overview/overall', { params: { page, page_size } })
  return res.data
}

export async function getClassOverviewDateRange({ start, end, page = 1, page_size = 50 }) {
  const res = await api.get('/faculty/class-overview/date-range', {
    params: { start, end, page, page_size },
  })
  return res.data
}

export async function getClassOverviewMonthly({ month, year, page = 1, page_size = 50 }) {
  const res = await api.get('/faculty/class-overview/monthly', {
    params: { month, year, page, page_size },
  })
  return res.data
}

export async function getClassOverviewDefaulters({ mode = 'overall', start, end, month, year, page = 1, page_size = 50 }) {
  const params = { mode, page, page_size }
  if (start) params.start = start
  if (end) params.end = end
  if (month != null) params.month = month
  if (year != null) params.year = year
  const res = await api.get('/faculty/class-overview/defaulters', { params })
  return res.data
}
