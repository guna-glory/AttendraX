import React, { useEffect, useState, useMemo } from 'react'
import { Search, Plus, Edit2, Trash2, Bell } from 'lucide-react'
import Modal from '../../components/Modal.jsx'
import ConfirmDialog from '../../components/ConfirmDialog.jsx'
import Spinner from '../../components/Spinner.jsx'
import { createStaff, deleteStaff, listStaff, updateStaff } from '../../api/admin.js'

function isBlank(value) {
  return !value || String(value).trim() === ''
}

// Helper to generate a realistic looking name from username
function formatName(username) {
  if (!username) return 'Unknown'
  const parts = username.replace(/[._\d]/g, ' ').trim().split(' ')
  const cap = parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ')
  return cap.length > 3 ? cap : `Dr. ${cap}`
}

function getInitials(name) {
  const parts = name.replace(/Dr\.\s*|Prof\.\s*/ig, '').split(' ')
  return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase()
}

// Generate consistent background color based on string
function getAvatarColor(str) {
  const colors = ['bg-blue-100 text-blue-700', 'bg-indigo-100 text-indigo-700', 'bg-purple-100 text-purple-700', 'bg-green-100 text-green-700', 'bg-orange-100 text-orange-700']
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

function getBadgeColor(str) {
  if (!str) return 'bg-gray-100 text-gray-700'
  const colors = ['bg-green-100 text-green-700', 'bg-blue-100 text-blue-700', 'bg-yellow-100 text-yellow-700', 'bg-purple-100 text-purple-700']
  let hash = 0
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash)
  return colors[Math.abs(hash) % colors.length]
}

export default function FacultyManagement() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [selected, setSelected] = useState(null)

  const [formUsername, setFormUsername] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [formClass, setFormClass] = useState('')

  const [editPassword, setEditPassword] = useState('')
  const [editClass, setEditClass] = useState('')

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      const data = await listStaff()
      setRows(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to load staff'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const filteredRows = useMemo(() => {
    if (!search) return rows
    const term = search.toLowerCase()
    return rows.filter(r => 
      r.username?.toLowerCase().includes(term) || 
      r.class_name?.toLowerCase().includes(term)
    )
  }, [rows, search])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 bg-gray-50 dark:bg-gray-900 min-h-screen px-4 py-6 -m-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Faculty Management</h1>
        <div className="flex items-center gap-6">
          <button className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400 transition-colors relative">
            <Bell size={20} />
          </button>
          <div className="text-sm font-medium text-gray-500 dark:text-gray-400">Academic Year 2023-24</div>
        </div>
      </div>

      {error ? <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 px-4 py-3 text-sm text-red-700 dark:text-red-200">{error}</div> : null}

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" size={18} />
            <input
              type="text"
              placeholder="Search faculty by name or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50/50 dark:bg-gray-700/50 border border-gray-200 dark:border-gray-600 rounded-xl text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 focus:border-blue-500 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
            />
          </div>
          <button
            onClick={() => {
              setFormUsername('')
              setFormPassword('')
              setFormClass('')
              setCreateOpen(true)
            }}
            className="bg-blue-600 dark:bg-blue-700 hover:bg-blue-700 dark:hover:bg-blue-600 text-white font-medium py-2.5 px-5 rounded-xl flex items-center gap-2 transition-colors shadow-sm"
          >
            <Plus size={18} /> Add Faculty
          </button>
        </div>

        <div className="overflow-x-auto relative">
          {loading && (
            <div className="absolute inset-0 bg-white/50 dark:bg-gray-800/50 z-10 flex items-center justify-center">
              <Spinner size="md" />
            </div>
          )}
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/30 dark:bg-gray-700/30">
                <th className="py-4 px-6 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Faculty Details</th>
                <th className="py-4 px-6 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Username</th>
                <th className="py-4 px-6 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Allocated Class</th>
                <th className="py-4 px-6 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                    {search ? 'No faculty matches your search.' : 'No faculty found.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((r, i) => {
                  const displayName = formatName(r.username)
                  return (
                    <tr key={r.username} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors">
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-4">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${getAvatarColor(r.username)}`}>
                            {getInitials(displayName)}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-900 dark:text-white">{displayName}</div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Faculty Member, General Dept</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-6 text-sm text-gray-600 dark:text-gray-400">{r.username}</td>
                      <td className="py-4 px-6">
                        {r.class_name ? (
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${getBadgeColor(r.class_name)}`}>
                            {r.class_name}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">
                            not a class coordinator
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right">
                        <div className="flex justify-end gap-3">
                          <button
                            onClick={() => {
                              setSelected(r)
                              setEditPassword('')
                              setEditClass(r.class_name || '')
                              setEditOpen(true)
                            }}
                            className="text-gray-400 dark:text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors p-1"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            onClick={() => {
                              setSelected(r)
                              setDeleteOpen(true)
                            }}
                            className="text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 transition-colors p-1"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={createOpen} title="Add Faculty" onClose={() => setCreateOpen(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            setError('')
            if (isBlank(formUsername) || isBlank(formPassword)) {
              setError('Username and password are required')
              return
            }
            try {
              await createStaff({
                username: formUsername.trim(),
                password: formPassword,
                class_name: isBlank(formClass) ? null : formClass.trim().toUpperCase(),
              })
              setCreateOpen(false)
              await refresh()
            } catch (e2) {
              setError(String(e2?.response?.data?.detail || e2?.message || 'Failed to create faculty'))
            }
          }}
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Username</label>
            <input
              value={formUsername}
              onChange={(e) => setFormUsername(e.target.value)}
              className="w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 focus:border-blue-500 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
              placeholder="e.g. janesmith"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Password</label>
            <input
              type="password"
              value={formPassword}
              onChange={(e) => setFormPassword(e.target.value)}
              className="w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 focus:border-blue-500 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Class (optional)</label>
            <input
              value={formClass}
              onChange={(e) => setFormClass(e.target.value)}
              className="w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 focus:border-blue-500 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
              placeholder="e.g. CS-A"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700 mt-6">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300 transition-colors">
              Cancel
            </button>
            <button type="submit" className="bg-blue-600 dark:bg-blue-700 hover:bg-blue-700 dark:hover:bg-blue-600 text-white font-medium py-2 px-5 rounded-xl transition-colors">
              Create Faculty
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={editOpen} title={selected ? `Edit Faculty — ${selected.username}` : 'Edit Faculty'} onClose={() => setEditOpen(false)}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!selected?.username) return
            setError('')
            try {
              await updateStaff(selected.username, {
                new_password: isBlank(editPassword) ? null : editPassword,
                new_class: isBlank(editClass) ? null : editClass.trim().toUpperCase(),
              })
              setEditOpen(false)
              await refresh()
            } catch (e2) {
              setError(String(e2?.response?.data?.detail || e2?.message || 'Failed to update faculty'))
            }
          }}
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">New Password</label>
            <input
              type="password"
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
              className="w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 focus:border-blue-500 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
              placeholder="Leave blank to keep unchanged"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Class (optional)</label>
            <input
              value={editClass}
              onChange={(e) => setEditClass(e.target.value)}
              className="w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-400/20 focus:border-blue-500 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-500"
              placeholder="e.g. CS-A"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700 mt-6">
            <button type="button" onClick={() => setEditOpen(false)} className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-300 transition-colors">
              Cancel
            </button>
            <button type="submit" className="bg-blue-600 dark:bg-blue-700 hover:bg-blue-700 dark:hover:bg-blue-600 text-white font-medium py-2 px-5 rounded-xl transition-colors">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Faculty"
        message={selected ? `Are you sure you want to delete '${selected.username}'? This cannot be undone.` : 'Delete faculty?'}
        confirmText="Delete Faculty"
        confirmVariant="danger"
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          if (!selected?.username) return
          setError('')
          try {
            await deleteStaff(selected.username)
            setDeleteOpen(false)
            await refresh()
          } catch (e2) {
            setError(String(e2?.response?.data?.detail || e2?.message || 'Failed to delete faculty'))
          }
        }}
      />
    </div>
  )
}

