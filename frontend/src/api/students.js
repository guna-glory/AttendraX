import { api } from './axios.js'

export async function getStudentSummary() {
  const res = await api.get('/students/me/summary')
  return res.data
}

export async function getStudentSubjects() {
  const res = await api.get('/students/me/subjects')
  return res.data
}

export async function getStudentHistory() {
  const res = await api.get('/students/me/history')
  return res.data
}

export async function getStudentRecentGrid() {
  const res = await api.get('/students/me/recent-grid')
  return res.data
}

export async function getStudentAlerts() {
  const res = await api.get('/students/me/alerts')
  return res.data
}

export async function getStudentLiveSchedule() {
  const res = await api.get('/students/me/live-schedule')
  return res.data
}
