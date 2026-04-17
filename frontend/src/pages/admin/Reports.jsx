import React, { useEffect, useState } from 'react'
import Card from '../../components/Card.jsx'
import Button from '../../components/Button.jsx'
import { downloadCsv } from '../../api/download.js'
import { listAdminClasses } from '../../api/admin.js'

export default function Reports() {
  const [minAttendance, setMinAttendance] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [dlAll, setDlAll] = useState(false)
  const [dlDef, setDlDef] = useState(false)

  const [classes, setClasses] = useState([])
  const [selectedClass, setSelectedClass] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const cls = await listAdminClasses()
        const rows = Array.isArray(cls?.rows) ? cls.rows : []
        if (cancelled) return
        setClasses(rows)
        if (!selectedClass && rows.length > 0 && rows[0]?.class_name) {
          setSelectedClass(rows[0].class_name)
        }
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load classes'))
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [selectedClass])

  function safeFilenamePart(value) {
    return String(value || '')
      .trim()
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
  }

  function todayStamp() {
    // YYYY-MM-DD
    return new Date().toISOString().slice(0, 10)
  }

  return (
    <div className="space-y-6">
      <div className="text-lg font-semibold">Admin Reports</div>
      <Card title="CSV Downloads">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-border bg-surface shadow-card p-4">
            <div className="text-sm font-semibold">Class-wise Students Summary</div>
            <div className="mt-1 text-sm text-muted">Downloads attendance summary for students in the selected class.</div>

            <div className="mt-3">
              <label className="block text-sm font-medium text-fg">Class</label>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="field mt-1"
              >
                {classes.map((c) => (
                  <option key={c.class_name} value={c.class_name}>
                    {c.class_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-3">
              <Button
                onClick={async () => {
                  setError('')
                  setStatus('Downloading…')
                  setDlAll(true)
                  try {
                    if (!selectedClass) throw new Error('Please select a class')
                    await downloadCsv({
                      url: '/admin/reports/class-students.csv',
                      filename: `students_${safeFilenamePart(selectedClass)}_${todayStamp()}.csv`,
                      params: { class_name: selectedClass },
                    })
                    setStatus('Downloaded')
                  } catch (e) {
                    setError(String(e?.response?.data?.detail || e?.message || 'Download failed'))
                    setStatus('')
                  } finally {
                    setDlAll(false)
                  }
                }}
                loading={dlAll}
                disabled={dlDef}
              >
                Download CSV
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface shadow-card p-4">
            <div className="text-sm font-semibold">Global Defaulters</div>
            <div className="mt-1 text-sm text-muted">Downloads defaulters list (optional threshold).</div>

            <div className="mt-3">
              <label className="block text-sm font-medium text-fg">Min Attendance (optional)</label>
              <input
                value={minAttendance}
                onChange={(e) => setMinAttendance(e.target.value)}
                className="field mt-1"
                placeholder="e.g., 75"
              />
            </div>

            <div className="mt-3">
              <Button
                onClick={async () => {
                  setError('')
                  setStatus('Downloading…')
                  setDlDef(true)
                  try {
                    const min = minAttendance.trim() === '' ? null : Number(minAttendance)
                    await downloadCsv({
                      url: '/admin/reports/defaulters.csv',
                      filename: 'defaulters.csv',
                      params: min != null && Number.isFinite(min) ? { min_attendance: min } : undefined,
                    })
                    setStatus('Downloaded')
                  } catch (e) {
                    setError(String(e?.response?.data?.detail || e?.message || 'Download failed'))
                    setStatus('')
                  } finally {
                    setDlDef(false)
                  }
                }}
                loading={dlDef}
                disabled={dlAll}
              >
                Download CSV
              </Button>
            </div>
          </div>
        </div>

        {status ? <div className="mt-4 text-sm text-muted">{status}</div> : null}
        {error ? <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div> : null}
      </Card>
    </div>
  )
}
