import React, { useCallback, useEffect, useState } from 'react'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { Save, Layout, Check, AlertCircle, Lightbulb, Clock, Zap, BarChart3, Bell, Palette, Calendar, Shield, Users, Download, Upload, LogIn, Trash2 } from 'lucide-react'
import Spinner from '../../components/Spinner.jsx'
import FileDropZone from '../../components/FileDropZone.jsx'
import PreviewTable from '../../components/PreviewTable.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import { getFacultySettings, updateFacultySettings } from '../../api/settings.js'
import {
  uploadStudentsCsv,
  uploadTimetableCsv,
  uploadStudentAuthCsv,
  uploadTimetableJson,
  downloadTemplate,
  deleteClassStudents,
  deleteClassTimetable,
  exportStudentsCsv,
  exportTimetableCsv,
} from '../../api/imports.js'

const csvAccept = ".csv,.xlsx"

function parseFileLocally(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      const data = e.target.result
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        try {
          const wb = XLSX.read(new Uint8Array(data), { type: 'array' })
          const ws = wb.Sheets[wb.SheetNames[0]]
          const json = XLSX.utils.sheet_to_json(ws, { defval: '' })
          if (!json.length) return resolve({ columns: [], rows: [] })
          const columns = Object.keys(json[0]).map((c) => c.trim().toLowerCase())
          const rows = json.map((r) => {
            const row = {}
            for (const [k, v] of Object.entries(r)) {
              row[k.trim().toLowerCase()] = String(v ?? '').trim()
            }
            return row
          })
          resolve({ columns, rows })
        } catch (err) { reject(err) }
      } else {
        Papa.parse(data, {
          header: true,
          skipEmptyLines: true,
          complete: (result) => {
            const columns = (result.meta.fields || []).map((f) => f.trim().toLowerCase())
            const rows = result.data.map((r) => {
              const row = {}
              for (const [k, v] of Object.entries(r)) {
                row[k.trim().toLowerCase()] = String(v ?? '').trim()
              }
              return row
            })
            resolve({ columns, rows })
          },
          error: reject,
        })
      }
    }
    if (file.name.toLowerCase().endsWith('.xlsx')) reader.readAsArrayBuffer(file)
    else reader.readAsText(file)
  })
}

function ImportCard({ title, icon: Icon, description, accept, templateKind, onUpload, isPdf = false, statusBadge = null }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const onFileSelected = useCallback(async (f) => {
    setFile(f)
    setResult(null)
    setError('')
    if (isPdf) { setPreview(null); return }
    try {
      const parsed = await parseFileLocally(f)
      setPreview(parsed)
    } catch { setError('Preview failed. You can still upload.') }
  }, [isPdf])

  const handleConfirm = useCallback(async () => {
    if (!file) return
    setUploading(true); setError(''); setResult(null)
    try {
      const res = await onUpload(file)
      
      if (isPdf && res.columns && res.rows) {
        setPreview(res)
      } else {
        setResult(res)
        setPreview(null)
      }
    } catch (e) { setError(String(e?.response?.data?.detail || e?.message || 'Upload failed')) }
    finally { setUploading(false) }
  }, [file, onUpload, isPdf])

  const handleFinalSave = useCallback(async (editedData) => {
    setUploading(true); setError(''); setResult(null)
    try {
      const res = await uploadTimetableJson(editedData)
      setResult(res)
      setPreview(null)
      setFile(null)
    } catch (e) { 
      setError(String(e?.response?.data?.detail || e?.message || 'Save failed'))
    } finally { setUploading(false) }
  }, [])

  return (
    <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none flex flex-col space-y-4 group hover:border-blue-500/20 dark:hover:border-blue-500/30 transition-all">
       <div className="flex items-center gap-4">
          <div className="p-3 bg-gray-50 dark:bg-gray-900 text-gray-400 dark:text-gray-500 group-hover:bg-blue-50 dark:group-hover:bg-blue-900/30 group-hover:text-blue-600 dark:group-hover:text-blue-400 rounded-2xl transition-all">
             <Icon size={24} />
          </div>
          <div>
             <h4 className="text-sm font-bold text-gray-900 dark:text-white">{title}</h4>
             <p className="text-xs text-gray-500 dark:text-gray-400">{description}</p>
          </div>
       </div>

       <div className="flex-1">
          <FileDropZone 
            onFileSelected={onFileSelected} 
            accept={accept} 
            disabled={uploading}
            className="!rounded-2xl !p-6"
          />
       </div>

       <div className="flex items-center justify-between pt-2">
          {templateKind && !preview && (
             <button onClick={() => downloadTemplate(templateKind)} className="text-[10px] font-black uppercase tracking-widest text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1.5 transition-colors">
                <Download size={14} /> Sample Template
             </button>
          )}
          {file && !preview && !result && (
             <button onClick={handleConfirm} disabled={uploading} className="bg-blue-600 text-white text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-xl flex items-center gap-1.5 hover:bg-blue-700 transition-all">
                {uploading ? <Spinner size="sm" color="white" /> : <><Upload size={14} /> Import File</>}
             </button>
          )}
       </div>

       {preview && isPdf && (
         <PreviewTable 
           columns={preview.columns} 
           rows={preview.rows} 
           onConfirm={handleFinalSave} 
           onCancel={() => { setFile(null); setPreview(null); setError('') }} 
           loading={uploading}
           editable={true}
         />
       )}

       {preview && !isPdf && (
         <PreviewTable 
           columns={preview.columns} 
           rows={preview.rows} 
           onConfirm={handleConfirm} 
           onCancel={() => { setFile(null); setPreview(null) }} 
           loading={uploading}
           editable={false}
         />
       )}

       {result && (
         <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-2xl border border-emerald-100 dark:border-emerald-800/50 flex items-center gap-2">
            <Check size={16} className="text-emerald-500 dark:text-emerald-400" />
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-widest">Success</span>
         </div>
       )}
       {error && <p className="text-[10px] font-bold text-red-500 dark:text-red-400 uppercase tracking-widest pl-1">{error}</p>}
    </div>
  )
}

export default function Settings() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [deleteStudentsDialogOpen, setDeleteStudentsDialogOpen] = useState(false)
  const [deleteTimetableDialogOpen, setDeleteTimetableDialogOpen] = useState(false)
  const [activeTab, setActiveTab] = useState('preferences')

  const [deleting, setDeleting] = useState(false)

  const [form, setForm] = useState({
    semester: '',
    academic_year: '',
    default_landing_page: false,
    enrolled_students: 0,
    mapped_periods: 0,
    auth_mappings: 0,
    class_name: '',
  })

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      setOk('')
      try {
        const data = await getFacultySettings()
        if (cancelled) return
        setForm({
          semester: data?.semester || '',
          academic_year: data?.academic_year || '',
          default_landing_page: Boolean(data?.default_landing_page),
          enrolled_students: data?.enrolled_students || 0,
          mapped_periods: data?.mapped_periods || 0,
          auth_mappings: data?.auth_mappings || 0,
          class_name: data?.class_name || '',
        })
      } catch (e) {
        if (cancelled) return
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to load settings'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  async function save() {
    setSaving(true)
    setError('')
    setOk('')
    try {
      await updateFacultySettings({
        semester: form.semester || null,
        academic_year: form.academic_year || null,
        default_landing_page: Boolean(form.default_landing_page),
      })
      setOk('Preferences saved successfully.')
      setTimeout(() => setOk(''), 3000)
    } catch (e) {
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to save settings'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteStudents() {
    setDeleting(true)
    setError('')
    try {
      const res = await deleteClassStudents()
      setOk(`Successfully deleted ${res.deleted} students from your class.`)
      setDeleteStudentsDialogOpen(false)
      setTimeout(() => setOk(''), 3000)
    } catch (e) {
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to delete students'))
    } finally {
      setDeleting(false)
    }
  }

  async function handleDeleteTimetable() {
    setDeleting(true)
    setError('')
    try {
      const res = await deleteClassTimetable()
      setOk(`Successfully deleted ${res.deleted} timetable entries from your class.`)
      setDeleteTimetableDialogOpen(false)
      setTimeout(() => setOk(''), 3000)
    } catch (e) {
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to delete timetable'))
    } finally {
      setDeleting(false)
    }
  }

    async function handleExportStudents() {
      setError('')
      try {
        await exportStudentsCsv()
        setOk('Students exported successfully.')
        setTimeout(() => setOk(''), 3000)
      } catch (e) {
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to export students'))
      }
    }

    async function handleExportTimetable() {
      setError('')
      try {
        await exportTimetableCsv()
        setOk('Timetable exported successfully.')
        setTimeout(() => setOk(''), 3000)
      } catch (e) {
        setError(String(e?.response?.data?.detail || e?.message || 'Failed to export timetable'))
      }
    }

  if (loading) {
    return (
      <div className="min-h-[400px] flex flex-col items-center justify-center p-8 bg-gray-50/50 dark:bg-gray-900/50 rounded-3xl border border-gray-100 dark:border-gray-800">
        <Spinner size="lg" className="text-blue-500" />
        <p className="text-sm font-bold text-gray-500 dark:text-gray-400 mt-4 animate-pulse">Loading preferences...</p>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8 space-y-8">
      {/* Tabs Navigation */}
      <div className="flex border-b border-gray-200 dark:border-gray-700 mb-6">
        <button
          onClick={() => setActiveTab('preferences')}
          className={`px-4 py-3 text-sm font-bold uppercase tracking-widest transition-all border-b-2 ${
            activeTab === 'preferences'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
          }`}
        >
          Preferences
        </button>
        <button
          onClick={() => setActiveTab('audit')}
          className={`px-4 py-3 text-sm font-bold uppercase tracking-widest transition-all border-b-2 ${
            activeTab === 'audit'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
          }`}
        >
          Audit Indicators
        </button>
      </div>
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">My Preferences</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">Customize attendance marking and class-specific settings.</p>
      </div>

      {/* Settings Card */}
      {activeTab === 'preferences' && <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-8">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl">
            <Layout size={20} />
          </div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Class Settings</h2>
        </div>

        {/* Academic Config */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">
              Semester
            </label>
            <input
              value={form.semester}
              onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
              placeholder="e.g., 5"
              className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-500/30 transition-all"
            />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">
              Academic Year
            </label>
            <input
              value={form.academic_year}
              onChange={(e) => setForm((p) => ({ ...p, academic_year: e.target.value }))}
              placeholder="e.g., 2024-25"
              className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-500/30 transition-all"
            />
          </div>
        </div>

        {/* Default Landing Page Toggle */}
        <div className="border-t border-gray-100 dark:border-gray-700 pt-6">
          <label className="flex items-center gap-4 p-4 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 rounded-2xl cursor-pointer hover:bg-white dark:hover:bg-gray-800 hover:border-blue-500/20 dark:hover:border-blue-500/20 transition-all">
            <input
              type="checkbox"
              checked={form.default_landing_page}
              onChange={(e) => setForm((p) => ({ ...p, default_landing_page: e.target.checked }))}
              className="w-5 h-5 rounded-lg border-gray-300 dark:border-gray-600 dark:bg-gray-900 text-blue-600 focus:ring-blue-500/20 transition-all"
            />
            <div>
              <p className="text-sm font-bold text-gray-900 dark:text-white">Mark Attendance as Default</p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {form.default_landing_page
                  ? 'You will start directly on Mark Attendance page'
                  : 'You will start on Dashboard'}
              </p>
            </div>
          </label>
        </div>

        {/* Alerts */}
        {error && (
          <div className="flex items-center gap-3 p-4 bg-red-50 dark:bg-red-900/20 rounded-2xl border border-red-100 dark:border-red-800/50">
            <AlertCircle size={18} className="text-red-500 dark:text-red-400 flex-shrink-0" />
            <p className="text-xs font-semibold text-red-700 dark:text-red-300">{error}</p>
          </div>
        )}

        {ok && (
          <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-2xl border border-emerald-100 dark:border-emerald-800/50">
            <Check size={18} className="text-emerald-500 dark:text-emerald-400 flex-shrink-0" />
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{ok}</p>
          </div>
        )}

        {/* Save Button */}
        <div className="flex items-center justify-end border-t border-gray-100 dark:border-gray-700 pt-6">
          <button
            onClick={save}
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3 px-8 rounded-2xl transition-all shadow-md flex items-center gap-2"
          >
            {saving ? <Spinner size="sm" color="white" /> : <><Save size={18} /> Save Preferences</>}
          </button>
        </div>
      </div>
      }

      {/* Smart Imports Section */}
      {activeTab === 'preferences' && <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl"><Shield size={20} /></div>
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Data Imports</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Upload student details, timetable, and credentials</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <ImportCard title="Students List" icon={Users} description="Enroll students with email, phone, and credentials all at once." accept={csvAccept} templateKind="students" onUpload={uploadStudentsCsv} />
          <ImportCard title="Class Timetable" icon={Calendar} description="Define daily period schedules." accept={csvAccept} templateKind="timetable" onUpload={uploadTimetableCsv} />
          <ImportCard title="Auth Mappings" icon={LogIn} description="Import student login credentials." accept={csvAccept} templateKind="student-auth" onUpload={uploadStudentAuthCsv} />
        </div>
      </div>}

      {/* Class Data Exports */}
      {activeTab === 'preferences' && <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl"><Download size={20} /></div>
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Export Class Data</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Download your current class database records as CSVs</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-2xl">
                <Users size={24} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">Current Roster</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">Export the currently enrolled students list</p>
              </div>
            </div>
            <button
              onClick={handleExportStudents}
              className="w-full bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-bold py-3 px-4 rounded-2xl transition-all flex items-center justify-center gap-2"
            >
              <Download size={18} /> Export Students
            </button>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-2xl">
                <Calendar size={24} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">Current Timetable</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">Export the scheduled timetable entries</p>
              </div>
            </div>
            <button
              onClick={handleExportTimetable}
              className="w-full bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-bold py-3 px-4 rounded-2xl transition-all flex items-center justify-center gap-2"
            >
              <Download size={18} /> Export Timetable
            </button>
          </div>
        </div>
      </div>}

      {/* Data Management Section */}
      {activeTab === 'preferences' && <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl"><Trash2 size={20} /></div>
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Data Management</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Delete class data if imported incorrectly</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Delete Students Card */}
          <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-2xl">
                <Users size={24} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">Delete All Students</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">Remove all enrolled students from your class</p>
              </div>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 bg-red-50 dark:bg-red-900/20 p-3 rounded-xl border border-red-100 dark:border-red-800/50">
              ⚠️ This action is <strong>permanent</strong> and will delete all student records. Use only if data was imported incorrectly.
            </p>
            <button
              onClick={() => setDeleteStudentsDialogOpen(true)}
              disabled={deleting}
              className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-2xl transition-all flex items-center justify-center gap-2"
            >
              {deleting ? <Spinner size="sm" color="white" /> : <><Trash2 size={18} /> Delete All Students</>}
            </button>
          </div>

          {/* Delete Timetable Card */}
          <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-2xl">
                <Calendar size={24} />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">Delete Timetable</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">Remove all timetable entries for your class</p>
              </div>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 bg-red-50 dark:bg-red-900/20 p-3 rounded-xl border border-red-100 dark:border-red-800/50">
              ⚠️ This action is <strong>permanent</strong> and will delete all timetable periods. Use only if data was imported incorrectly.
            </p>
            <button
              onClick={() => setDeleteTimetableDialogOpen(true)}
              disabled={deleting}
              className="w-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-2xl transition-all flex items-center justify-center gap-2"
            >
              {deleting ? <Spinner size="sm" color="white" /> : <><Trash2 size={18} /> Delete Timetable</>}
            </button>
          </div>
        </div>
      </div>}

      {/* Confirmation Dialogs */}
      {activeTab === 'preferences' && <>
      <ConfirmDialog
        isOpen={deleteStudentsDialogOpen}
        title="Delete All Students?"
        message="Are you sure you want to delete all students from your class? This action cannot be undone."
        confirmText="Yes, Delete Students"
        cancelText="Cancel"
        isDestructive={true}
        expectedInput={form.class_name}
        onConfirm={handleDeleteStudents}
        onCancel={() => setDeleteStudentsDialogOpen(false)}
        isLoading={deleting}
      />

      <ConfirmDialog
        isOpen={deleteTimetableDialogOpen}
        title="Delete Timetable?"
        message="Are you sure you want to delete all timetable entries for your class? This action cannot be undone."
        confirmText="Yes, Delete Timetable"
        cancelText="Cancel"
        isDestructive={true}
        expectedInput={form.class_name}
        onConfirm={handleDeleteTimetable}
        onCancel={() => setDeleteTimetableDialogOpen(false)}
        isLoading={deleting}
      />
      </>}
      
      {/* Audit Indicators Tab */}
      {activeTab === 'audit' && (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-8">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-xl">
              <BarChart3 size={20} />
            </div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Audit Indicators</h2>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-gray-50 dark:bg-gray-900/50 rounded-2xl p-6 border border-gray-100 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Enrolled Students</p>
                  <p className="text-3xl font-black text-gray-900 dark:text-white mt-2">{form.enrolled_students}</p>
                </div>
                <Users size={40} className="text-blue-500 dark:text-blue-400 opacity-20" />
              </div>
            </div>
            
            <div className="bg-gray-50 dark:bg-gray-900/50 rounded-2xl p-6 border border-gray-100 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Mapped Periods</p>
                  <p className="text-3xl font-black text-gray-900 dark:text-white mt-2">{form.mapped_periods}</p>
                </div>
                <Clock size={40} className="text-emerald-500 dark:text-emerald-400 opacity-20" />
              </div>
            </div>
            
            <div className="bg-gray-50 dark:bg-gray-900/50 rounded-2xl p-6 border border-gray-100 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Auth Mappings</p>
                  <p className="text-3xl font-black text-gray-900 dark:text-white mt-2">{form.auth_mappings}</p>
                </div>
                <Shield size={40} className="text-purple-500 dark:text-purple-400 opacity-20" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

