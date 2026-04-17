import React, { useEffect, useMemo, useState } from 'react'
import { Users, BookOpen, Trash2, Plus, RefreshCw, Search, X, Check, ArrowRight, Bell } from 'lucide-react'
import Modal from '../../components/Modal.jsx'
import Spinner from '../../components/Spinner.jsx'
import {
  createSubjectAssignment,
  deleteSubjectAssignment,
  getClassStudents,
  getClassSubjects,
  getFacultyDashboardSummary,
  getGroupStudentIds,
  getSubjectAssignments,
  listFacultyStaff,
  updateGroupStudentIds,
} from '../../api/faculty.js'

function normalizeText(v) {
  return (v ?? '').toString().trim().toLowerCase()
}

export default function SubjectAssignment() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [className, setClassName] = useState('')
  const [eligible, setEligible] = useState(true)

  const [staff, setStaff] = useState([])
  const [subjects, setSubjects] = useState([])
  const [assignments, setAssignments] = useState([])

  const [facultyUsername, setFacultyUsername] = useState('')
  const [subject, setSubject] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [groupOpen, setGroupOpen] = useState(false)
  const [groupLoading, setGroupLoading] = useState(false)
  const [groupError, setGroupError] = useState('')
  const [groupOk, setGroupOk] = useState('')
  const [groupTarget, setGroupTarget] = useState(null)

  const [groupAllStudents, setGroupAllStudents] = useState([])
  const [groupSelectedIds, setGroupSelectedIds] = useState([])
  const [groupQuery, setGroupQuery] = useState('')

  const selectedIdSet = useMemo(() => new Set(groupSelectedIds), [groupSelectedIds])
  const filteredGroupStudents = useMemo(() => {
    const q = normalizeText(groupQuery)
    if (!q) return groupAllStudents
    return groupAllStudents.filter((s) => normalizeText(s.reg_no).includes(q) || normalizeText(s.name).includes(q))
  }, [groupAllStudents, groupQuery])
  
  const selectedStudents = useMemo(
    () => groupAllStudents.filter((s) => selectedIdSet.has(s.student_id)),
    [groupAllStudents, selectedIdSet],
  )

  const allFilteredSelected = useMemo(
    () => {
      const assignableStudents = filteredGroupStudents.filter((s) => !s.assigned_to_other)
      return assignableStudents.length > 0 && assignableStudents.every((s) => selectedIdSet.has(s.student_id))
    },
    [filteredGroupStudents, selectedIdSet],
  )

  function toggleGroupStudent(studentId) {
    setGroupSelectedIds((prev) => {
      if (prev.includes(studentId)) return prev.filter((id) => id !== studentId)
      return [...prev, studentId]
    })
  }

  function toggleAllFiltered() {
    setGroupSelectedIds((prev) => {
      const next = new Set(prev)
      if (allFilteredSelected) {
        filteredGroupStudents.forEach((s) => {
          if (!s.assigned_to_other) next.delete(s.student_id)
        })
      } else {
        filteredGroupStudents.forEach((s) => {
          if (!s.assigned_to_other) next.add(s.student_id)
        })
      }
      return Array.from(next)
    })
  }

  async function reloadAll({ cn } = {}) {
    const useClass = cn || className
    if (!useClass) return
    try {
        const [st, sub, asg] = await Promise.all([listFacultyStaff(), getClassSubjects(useClass), getSubjectAssignments(useClass)])
        setStaff(Array.isArray(st?.rows) ? st.rows : Array.isArray(st?.staff) ? st.staff : Array.isArray(st) ? st : [])
        setSubjects(Array.isArray(sub?.subjects) ? sub.subjects : [])
        setAssignments(Array.isArray(asg?.assignments) ? asg.assignments : [])
    } catch (e) {
        console.error(e)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function bootstrap() {
      setLoading(true)
      setError('')
      try {
        const summary = await getFacultyDashboardSummary()
        if (cancelled) return
        const cn = summary?.class_name || ''
        setClassName(cn)
        setEligible(true)
        await reloadAll({ cn })
      } catch (e) {
        if (cancelled) return
        setEligible(false)
        setClassName('')
        setError(String(e?.response?.data?.detail || e?.message || 'Subject assignment is unavailable.'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    bootstrap()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!facultyUsername && staff.length) {
      const first = staff[0]
      const u = first?.username || first?.faculty_username
      if (u) setFacultyUsername(u)
    }
    if (!subject && subjects.length) setSubject(subjects[0])
  }, [staff, subjects])

  async function openGroupManager(r) {
    setGroupOpen(true)
    setGroupLoading(true)
    setGroupError('')
    setGroupOk('')
    setGroupTarget({ faculty_username: r.faculty_username, subject: r.subject })
    try {
      const data = await getGroupStudentIds(className, {
        faculty_username: r.faculty_username,
        subject: r.subject,
      })
      
      // Get unassigned and assigned-to-other-faculty students
      const unassignedStudents = Array.isArray(data?.unassigned_students) ? data.unassigned_students : []
      const assignedOtherStudents = Array.isArray(data?.assigned_to_other_faculty) ? data.assigned_to_other_faculty : []
      
      // Combine both lists and mark assigned-to-other students with a flag
      const allStudents = [
        ...unassignedStudents,
        ...assignedOtherStudents.map(s => ({ ...s, assigned_to_other: true }))
      ]
      
      setGroupAllStudents(allStudents)
      setGroupSelectedIds(Array.isArray(data?.student_ids) ? data.student_ids : [])
    } catch (e) {
      setGroupAllStudents([])
      setGroupSelectedIds([])
      setGroupError(String(e?.response?.data?.detail || e?.message || 'Failed to load group students'))
    } finally {
      setGroupLoading(false)
    }
  }

  async function handleCreateAssignment() {
    setSaveError('')
    if (!facultyUsername || !subject) {
      setSaveError('Select faculty and subject.')
      return
    }
    setSaving(true)
    try {
      await createSubjectAssignment(className, { faculty_username: facultyUsername, subject })
      await reloadAll()
      setSubject('')
    } catch (e) {
      setSaveError(String(e?.response?.data?.detail || e?.message || 'Failed to create assignment'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteAssignment(r) {
    if (!window.confirm('Remove this subject assignment?')) return
    try {
      await deleteSubjectAssignment(className, {
        faculty_username: r.faculty_username,
        subject: r.subject,
      })
      await reloadAll()
    } catch (e) {
      setError(String(e?.response?.data?.detail || e?.message || 'Failed to delete assignment'))
    }
  }

  async function saveGroupAssignment() {
    if (!groupTarget) return
    setGroupError('')
    setGroupOk('')
    setGroupLoading(true)
    try {
      const ids = Array.from(new Set(groupSelectedIds)).filter((n) => Number.isFinite(Number(n)))
      const res = await updateGroupStudentIds(className, {
        faculty_username: groupTarget.faculty_username,
        subject: groupTarget.subject,
        student_ids: ids,
      })
      setGroupOk(`Saved. Assigned ${res?.assigned ?? ids.length} students.`)
      setTimeout(() => setGroupOk(''), 3000)
    } catch (e) {
      setGroupError(String(e?.response?.data?.detail || e?.message || 'Failed to save student group'))
    } finally {
      setGroupLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10 px-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">Subject Assignment</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage class subjects and teacher allocations for <strong>{className || '...'}</strong></p>
        </div>
        <button className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
          <Bell size={20} />
        </button>
      </div>

      {!eligible && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center gap-2">
          <AlertTriangle size={16} /> {error || 'Coordinator class not assigned. Management disabled.'}
        </div>
      )}

      {eligible && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Creation Form */}
          <div className="lg:col-span-1">
             <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 p-8 shadow-sm dark:shadow-none space-y-6">
                <div className="flex items-center gap-3 mb-2">
                   <div className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl">
                      <Plus size={20} />
                   </div>
                   <h2 className="text-lg font-bold text-gray-900 dark:text-white">New Allocation</h2>
                </div>
                
                <div className="space-y-4">
                   <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Faculty Member</label>
                      <select 
                        value={facultyUsername}
                        onChange={(e) => setFacultyUsername(e.target.value)}
                        className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 text-gray-900 dark:text-white rounded-2xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-500/30 focus:border-blue-500 transition-all appearance-none"
                      >
                        {staff.map((s) => {
                          const u = s?.username || s?.faculty_username
                          return <option key={u} value={u}>{u}</option>
                        })}
                      </select>
                   </div>
                   
                   <div className="space-y-2">
                      <label className="text-[10px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest block pl-1">Target Subject</label>
                      <select 
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 text-gray-900 dark:text-white rounded-2xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-blue-500/30 focus:border-blue-500 transition-all appearance-none"
                      >
                        <option value="">Select Subject</option>
                        {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                   </div>

                   <button 
                     disabled={saving}
                     onClick={handleCreateAssignment}
                     className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 group disabled:opacity-50"
                   >
                     {saving ? <Spinner size="sm" color="white" /> : <><Plus size={18} /> Create Allocation</>}
                   </button>
                   
                   {saveError && <p className="text-xs text-red-500 dark:text-red-400 font-medium pl-1">{saveError}</p>}
                </div>
             </div>
          </div>

          {/* List Section */}
          <div className="lg:col-span-2 space-y-4">
             <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm dark:shadow-none overflow-hidden">
                <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
                   <h3 className="text-sm font-black text-gray-400 dark:text-gray-500 uppercase tracking-tighter">Current Allocations</h3>
                   <button onClick={() => reloadAll()} className="text-gray-400 dark:text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">
                      <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
                   </button>
                </div>
                
                <div className="overflow-x-auto">
                   <table className="w-full text-left border-collapse">
                      <thead>
                         <tr className="bg-gray-50/30 dark:bg-gray-900/30">
                            <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Faculty</th>
                            <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest">Subject</th>
                            <th className="py-4 px-8 text-[11px] font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest text-right">Actions</th>
                         </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                         {assignments.length === 0 ? (
                            <tr>
                               <td colSpan={3} className="py-10 text-center text-sm text-gray-400 dark:text-gray-500 italic">No assignments created for this class.</td>
                            </tr>
                         ) : assignments.map((asg, i) => (
                            <tr key={i} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors group">
                               <td className="py-4 px-8">
                                  <div className="flex items-center gap-3">
                                     <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center text-[10px] font-black text-gray-500 dark:text-gray-400">{asg.faculty_username?.slice(0, 2).toUpperCase()}</div>
                                     <span className="text-sm font-bold text-gray-900 dark:text-white">{asg.faculty_username}</span>
                                  </div>
                               </td>
                               <td className="py-4 px-8">
                                  <span className="text-xs font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wide bg-blue-50 dark:bg-blue-900/30 px-3 py-1 rounded-full">{asg.subject}</span>
                               </td>
                               <td className="py-4 px-8 text-right">
                                  <div className="flex items-center justify-end gap-2">
                                     <button 
                                       onClick={() => openGroupManager(asg)}
                                       className="p-2 text-gray-400 dark:text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-xl transition-all" 
                                       title="Manage Students"
                                     >
                                        <Users size={18} />
                                     </button>
                                     <button 
                                       onClick={() => handleDeleteAssignment(asg)}
                                       className="p-2 text-gray-400 dark:text-gray-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-xl transition-all"
                                       title="Remove Allocation"
                                     >
                                        <Trash2 size={18} />
                                     </button>
                                  </div>
                               </td>
                            </tr>
                         ))}
                      </tbody>
                   </table>
                </div>
             </div>
          </div>
        </div>
      )}

      {/* Management Modal */}
      <Modal
        open={groupOpen}
        maxWidthClass="max-w-4xl"
        onClose={() => setGroupOpen(false)}
      >
        <div className="flex flex-col h-[80vh] bg-white dark:bg-gray-900">
          {/* Modal Header */}
          <div className="p-8 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shrink-0">
             <div className="flex items-center justify-between">
                <div>
                   <h2 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">Student Roster</h2>
                   <p className="text-sm text-gray-600 dark:text-gray-400 mt-2 uppercase tracking-widest font-bold text-[11px]">
                      {groupTarget?.subject} — {groupTarget?.faculty_username}
                   </p>
                </div>
                <button onClick={() => setGroupOpen(false)} className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full text-gray-400 dark:text-gray-500 transition-colors">
                   <X size={20} />
                </button>
             </div>
          </div>

          <div className="flex-1 overflow-y-auto p-8 space-y-8 bg-white dark:bg-gray-900">
             <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="relative flex-1 w-full">
                   <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 dark:text-gray-400" size={18} />
                   <input 
                      type="text" 
                      placeholder="Search by name or reg no..."
                      value={groupQuery}
                      onChange={(e) => setGroupQuery(e.target.value)}
                      className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-2xl text-sm text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                   />
                </div>
                <div className="flex items-center gap-3 bg-white dark:bg-gray-800 p-1 rounded-2xl border border-gray-300 dark:border-gray-600 shrink-0">
                    <button onClick={toggleAllFiltered} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-gray-700 dark:text-gray-200 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors">
                       {allFilteredSelected ? 'Deselect All' : 'Select Filtered'}
                    </button>
                    <div className="w-px h-6 bg-gray-300 dark:bg-gray-600"></div>
                     <button onClick={() => setGroupSelectedIds([])} className="px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors">
                       Clear
                    </button>
                </div>
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredGroupStudents.map((s) => {
                   const isActive = selectedIdSet.has(s.student_id)
                   const isAssignedToOther = s.assigned_to_other
                   
                   return (
                      <button 
                         key={s.student_id}
                         onClick={() => !isAssignedToOther && toggleGroupStudent(s.student_id)}
                         disabled={isAssignedToOther}
                         className={`p-4 rounded-3xl border text-left transition-all flex items-center justify-between group ${
                           isAssignedToOther 
                             ? 'bg-gray-100 dark:bg-gray-700/30 border-gray-200 dark:border-gray-600 opacity-60 cursor-not-allowed' 
                             : isActive 
                             ? 'bg-blue-600 border-blue-600 shadow-lg shadow-blue-500/20' 
                             : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600 hover:shadow-sm'
                         }`}
                      >
                         <div className="min-w-0">
                            <div className={`text-xs font-black uppercase tracking-tighter mb-0.5 ${
                              isAssignedToOther 
                                ? 'text-gray-400 dark:text-gray-500' 
                                : isActive 
                                ? 'text-blue-100' 
                                : 'text-gray-400 dark:text-gray-500'
                            }`}>
                              {s.reg_no}
                            </div>
                            <div className={`text-sm font-bold truncate ${
                              isAssignedToOther 
                                ? 'text-gray-600 dark:text-gray-400' 
                                : isActive 
                                ? 'text-white' 
                                : 'text-gray-900 dark:text-white'
                            }`}>
                              {s.name}
                            </div>
                            {isAssignedToOther && (
                              <div className="text-[10px] font-bold text-orange-600 dark:text-orange-400 mt-1">Assigned to {s.assigned_faculty}</div>
                            )}
                         </div>
                         {isAssignedToOther ? (
                           <div className="text-gray-400 dark:text-gray-500">🔒</div>
                         ) : (
                           <div className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${isActive ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-700 text-transparent group-hover:text-gray-300'}`}>
                             <Check size={14} strokeWidth={4} />
                           </div>
                         )}
                      </button>
                   )
                })}
             </div>
             
             {filteredGroupStudents.length === 0 && (
                <div className="py-20 text-center">
                   <div className="text-sm font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">No matching students</div>
                </div>
             )}
          </div>

          <div className="p-8 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between bg-white dark:bg-gray-800 shrink-0">
             <div className="text-sm font-bold text-gray-700 dark:text-gray-300 uppercase tracking-widest">
                <span className="text-blue-600 dark:text-blue-400 font-black text-lg">{groupSelectedIds.length}</span> Students Selected
             </div>
             
             <div className="flex gap-4 items-center">
                {groupOk && <p className="text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-1 uppercase tracking-widest"><Check size={14} /> {groupOk}</p>}
                {groupError && <p className="text-red-600 dark:text-red-400 text-xs font-bold uppercase tracking-widest">{groupError}</p>}
                
                <button 
                  disabled={groupLoading}
                  onClick={saveGroupAssignment}
                  className="bg-gray-900 dark:bg-blue-600 hover:bg-black dark:hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-2xl transition-all shadow-md flex items-center gap-2 group disabled:opacity-50"
                >
                  {groupLoading ? <Spinner size="sm" color="white" /> : <><ArrowRight size={18} /> Save Allocation</>}
                </button>
             </div>
          </div>
        </div>
      </Modal>
    </div>
  )
}

