import { api } from './axios.js'

export async function getAdminKpis() {
  const res = await api.get('/admin/dashboard/kpis')
  return res.data
}

export async function getAdminTrend({ className } = {}) {
  const res = await api.get('/admin/dashboard/trend', {
    params: className ? { class_name: className } : undefined,
  })
  return res.data
}

export async function getAdminDefaulters({ minAttendance } = {}) {
  const res = await api.get('/admin/dashboard/defaulters', {
    params: minAttendance != null ? { min_attendance: minAttendance } : undefined,
  })
  return res.data
}

export async function getClassAverageAttendance() {
  const res = await api.get('/admin/dashboard/class-average-attendance')
  return res.data
}

export async function listAdminClasses() {
  const res = await api.get('/admin/classes')
  return res.data
}

export async function getClassDrilldown(className) {
  const res = await api.get(`/admin/classes/${encodeURIComponent(className)}/drilldown`)
  return res.data
}

export async function getAdminClassStudents(className) {
  const res = await api.get(`/admin/classes/${encodeURIComponent(className)}/students-attendance`)
  return res.data
}

export async function getAdminClassFacultySubjects(className) {
  const res = await api.get(`/admin/classes/${encodeURIComponent(className)}/faculty-subjects`)
  return res.data
}

export async function getAdminClassTodaySchedule(className) {
  const res = await api.get(`/admin/classes/${encodeURIComponent(className)}/today-schedule`)
  return res.data
}

export async function listStaff() {
  const res = await api.get('/admin/staff')
  return res.data
}

export async function createStaff({ username, password, class_name }) {
  const res = await api.post('/admin/staff', { username, password, class_name: class_name || null })
  return res.data
}

export async function updateStaff(username, { new_password, new_class }) {
  const res = await api.put(`/admin/staff/${encodeURIComponent(username)}`, {
    new_password: new_password || null,
    new_class: new_class === '' ? null : new_class ?? null,
  })
  return res.data
}

export async function deleteStaff(username) {
  const res = await api.delete(`/admin/staff/${encodeURIComponent(username)}`)
  return res.data
}
