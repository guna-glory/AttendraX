import { api } from './axios.js'

async function uploadFile(url, file) {
  const form = new FormData()
  form.append('file', file)
  const res = await api.post(url, form)
  return res.data
}

export async function uploadStudentsCsv(file) {
  return uploadFile('/imports/students-csv', file)
}

export async function uploadTimetableCsv(file) {
  return uploadFile('/imports/timetable-csv', file)
}

export async function uploadStudentAuthCsv(file) {
  return uploadFile('/imports/student-auth-csv', file)
}

export async function deleteClassStudents() {
  const res = await api.delete('/imports/delete-students')
  return res.data
}

export async function deleteClassTimetable() {
  const res = await api.delete('/imports/delete-timetable')
  return res.data
}

export async function uploadTimetableJson(data) {
  const res = await api.post('/imports/timetable-json', { rows: data })
  return res.data
}

export async function downloadTemplate(kind) {
  const res = await api.get(`/imports/template/${kind}`, { responseType: 'blob' })
  const url = window.URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `${kind}_template.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

export async function exportStudentsCsv() {
  const res = await api.get('/imports/export-students', { responseType: 'blob' })
  const url = window.URL.createObjectURL(res.data)
  const contentDisposition = res.headers['content-disposition']
  let filename = 'students.csv'
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?([^"]+)"?/)
    if (filenameMatch && filenameMatch.length === 2) {
      filename = filenameMatch[1]
    }
  }
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

export async function exportTimetableCsv() {
  const res = await api.get('/imports/export-timetable', { responseType: 'blob' })
  const url = window.URL.createObjectURL(res.data)
  const contentDisposition = res.headers['content-disposition']
  let filename = 'timetable.csv'
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename="?([^"]+)"?/)
    if (filenameMatch && filenameMatch.length === 2) {
      filename = filenameMatch[1]
    }
  }
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}
