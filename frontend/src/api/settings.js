import { api } from './axios.js'

// Faculty-specific settings
export async function getFacultySettings() {
  const res = await api.get('/settings/faculty')
  return res.data
}

export async function updateFacultySettings(payload) {
  const res = await api.put('/settings/faculty', payload)
  return res.data
}

// Legacy system-wide settings (backward compatibility)
export async function getSettings() {
  const res = await api.get('/settings')
  return res.data
}

export async function updateSettings(payload) {
  const res = await api.put('/settings', payload)
  return res.data
}
