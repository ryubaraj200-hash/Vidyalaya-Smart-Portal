import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Edit3, Plus, Trash2, Users, X } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import {
  CASTE_OPTIONS,
  GRADES,
  POST_TYPES,
  TEACHER_LEVELS,
} from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { softDeleteToTrash } from '../lib/utils';
import { StaffCategory, StaffRecord } from '../types/portal';

export function StaffDirectoryModule() {
  const { allSubjects, isStaff, user, notify } = usePortal();
  const [records, setRecords] = useState<StaffRecord[]>([]);
  const [tab, setTab] = useState<StaffCategory>('teacher');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<StaffRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffRecord | null>(null);
  const [customSubjectInput, setCustomSubjectInput] = useState('');

  const [form, setForm] = useState({
    category: 'teacher' as StaffCategory,
    fullName: '',
    fullNameNp: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    caste: 'Adibasi/Janajati',
    mobile: '',
    email: '',
    designation: '',
    level: TEACHER_LEVELS[2] as string,
    postType: POST_TYPES[0] as string,
    sheetrollNo: '',
    licenseNo: '',
    qualification: '',
    tpdTraining: '',
    assignedClassTeacher: 'None',
    teachingClasses: [] as string[],
    teachingSubjects: [] as string[],
  });

  useEffect(() => {
    const q = query(
      collection(db, 'staff'),
      where('visibility', '==', 'school'),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StaffRecord, 'id'>),
        }));
        setRecords(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
    );
  }, []);

  const openAdd = () => {
    setEditing(null);
    setForm({
      category: tab,
      fullName: '',
      fullNameNp: '',
      gender: 'Male',
      caste: 'Adibasi/Janajati',
      mobile: '',
      email: '',
      designation: tab === 'teacher' ? 'Subject Teacher' : tab === 'smc' ? 'Member' : 'PTA Member',
      level: TEACHER_LEVELS[2],
      postType: POST_TYPES[0],
      sheetrollNo: '',
      licenseNo: '',
      qualification: '',
      tpdTraining: '',
      assignedClassTeacher: 'None',
      teachingClasses: [],
      teachingSubjects: [],
    });
    setShowForm(true);
  };

  const openEdit = (r: StaffRecord) => {
    setEditing(r);
    setForm({
      category: r.category,
      fullName: r.fullName,
      fullNameNp: r.fullNameNp || '',
      gender: r.gender,
      caste: r.caste,
      mobile: r.mobile,
      email: r.email || '',
      designation: r.designation || '',
      level: r.level || TEACHER_LEVELS[2],
      postType: r.postType || POST_TYPES[0],
      sheetrollNo: r.sheetrollNo || '',
      licenseNo: r.licenseNo || '',
      qualification: r.qualification || '',
      tpdTraining: r.tpdTraining || '',
      assignedClassTeacher: r.assignedClassTeacher || 'None',
      teachingClasses: r.teachingClasses || [],
      teachingSubjects: r.teachingSubjects || [],
    });
    setShowForm(true);
  };

  const toggleMulti = (field: 'teachingClasses' | 'teachingSubjects', val: string) => {
    setForm((prev) => {
      const exists = prev[field].includes(val);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== val) : [...prev[field], val],
      };
    });
  };

  const handleAddCustomSubject = async () => {
    const clean = customSubjectInput.trim();
    if (!clean || !user) return;
    const id = generateDocId('subj');
    try {
      await setDoc(doc(db, 'customSubjects', id), {
        name: clean,
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
      });
      setForm((prev) => ({
        ...prev,
        teachingSubjects: prev.teachingSubjects.includes(clean)
          ? prev.teachingSubjects
          : [...prev.teachingSubjects, clean],
      }));
      setCustomSubjectInput('');
      notify(`Custom subject "${clean}" added.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `customSubjects/${id}`);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const payload = {
      category: form.category,
      fullName: form.fullName.trim(),
      fullNameNp: form.fullNameNp.trim(),
      gender: form.gender,
      caste: form.caste,
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      designation: form.designation.trim(),
      level: form.level,
      postType: form.postType,
      sheetrollNo: form.sheetrollNo.trim(),
      licenseNo: form.licenseNo.trim(),
      qualification: form.qualification.trim(),
      tpdTraining: form.tpdTraining.trim(),
      assignedClassTeacher: form.assignedClassTeacher,
      teachingClasses: form.teachingClasses.slice(0, 20),
      teachingSubjects: form.teachingSubjects.slice(0, 30),
    };
    try {
      if (editing) {
        await updateDoc(doc(db, 'staff', editing.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Record updated successfully.', 'success');
      } else {
        const id = generateDocId('staff');
        await setDoc(doc(db, 'staff', id), {
          ...payload,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('New member added to directory.', 'success');
      }
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'staff');
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'staff',
        originalDocId: deleteTarget.id,
        moduleName: 'Module 7 · Staff & SMC/PTA',
        recordLabel: `${deleteTarget.fullName} (${deleteTarget.category.toUpperCase()})`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Moved to Developer Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const teachers = records.filter((r) => r.category === 'teacher');
  const smc = records.filter((r) => r.category === 'smc');
  const pta = records.filter((r) => r.category === 'pta');
  const currentList = tab === 'teacher' ? teachers : tab === 'smc' ? smc : pta;

  const teacherStats = {
    total: teachers.length,
    female: teachers.filter((t) => t.gender === 'Female').length,
    permanent: teachers.filter((t) => (t.postType || '').includes('Permanent')).length,
    rahatGrant: teachers.filter(
      (t) => (t.postType || '').includes('Rahat') || (t.postType || '').includes('Grant')
    ).length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 7 · शिक्षक, वि.व्य.स. र शि.अ.सं. अभिलेख</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Teacher & SMC/PTA Directory
          </h1>
        </div>
        {isStaff && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add {tab === 'teacher' ? 'Teacher' : tab === 'smc' ? 'SMC Member' : 'PTA Member'}
          </button>
        )}
      </div>

      {/* Auto-calculated Teacher Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Teachers</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{teacherStats.total}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Female Teachers</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{teacherStats.female}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Permanent (स्थायी)</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{teacherStats.permanent}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Rahat / Grant · SMC/PTA</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {teacherStats.rahatGrant} · {smc.length + pta.length}
          </p>
        </div>
      </div>

      {/* Directory Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {[
          { id: 'teacher' as StaffCategory, label: `Teachers (${teachers.length})` },
          { id: 'smc' as StaffCategory, label: `SMC Members (${smc.length})` },
          { id: 'pta' as StaffCategory, label: `PTA Members (${pta.length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              {editing ? 'Edit Member Profile' : `Add New ${form.category.toUpperCase()} Record`}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name (English)</label>
              <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name (Nepali)</label>
              <input value={form.fullNameNp} onChange={(e) => setForm({ ...form, fullNameNp: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Designation / Role</label>
              <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'Male' | 'Female' | 'Other' })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Caste / Ethnicity</label>
              <select value={form.caste} onChange={(e) => setForm({ ...form, caste: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {CASTE_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
              <input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email (for auto class pre-filtering)</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Qualification</label>
              <input value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>

            {form.category === 'teacher' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Level</label>
                  <select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {TEACHER_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Post Type</label>
                  <select value={form.postType} onChange={(e) => setForm({ ...form, postType: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {POST_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sheetroll / PIS No.</label>
                  <input value={form.sheetrollNo} onChange={(e) => setForm({ ...form, sheetrollNo: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Teaching License No.</label>
                  <input value={form.licenseNo} onChange={(e) => setForm({ ...form, licenseNo: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">TPD Training Status</label>
                  <input value={form.tpdTraining} onChange={(e) => setForm({ ...form, tpdTraining: e.target.value })} placeholder="e.g. Completed (30 Days)" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Class Teacher (कक्षा शिक्षक — Leave Routing)
                  </label>
                  <select
                    value={form.assignedClassTeacher}
                    onChange={(e) => setForm({ ...form, assignedClassTeacher: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="None">None</option>
                    {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
              </>
            )}
          </div>

          {form.category === 'teacher' && (
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div>
                <p className="text-xs font-semibold text-slate-800 mb-2">
                  Teaching Classes (पढाउने कक्षाहरू — Multi-Select)
                </p>
                <div className="flex flex-wrap gap-2">
                  {GRADES.map((g) => {
                    const checked = form.teachingClasses.includes(g);
                    return (
                      <label
                        key={g}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#0f2744] text-white border-[#0f2744]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMulti('teachingClasses', g)}
                          className="sr-only"
                        />
                        {g}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-xs font-semibold text-slate-800">
                    Teaching Subjects (अध्यापन विषयहरू — Multi-Select)
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      value={customSubjectInput}
                      onChange={(e) => setCustomSubjectInput(e.target.value)}
                      placeholder="New subject name..."
                      className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddCustomSubject()}
                      className="px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg whitespace-nowrap"
                    >
                      + Add Custom Subject
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allSubjects.map((s) => {
                    const checked = form.teachingSubjects.includes(s);
                    return (
                      <label
                        key={s}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer font-devanagari transition-colors ${
                          checked
                            ? 'bg-[#9f1239] text-white border-[#9f1239]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMulti('teachingSubjects', s)}
                          className="sr-only"
                        />
                        {s}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg">
              {editing ? 'Save Changes' : 'Add Member'}
            </button>
          </div>
        </form>
      )}

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {currentList.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">No {tab} records added yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Gender / Caste</th>
                  <th className="px-4 py-3 font-semibold">Mobile</th>
                  {tab === 'teacher' ? (
                    <>
                      <th className="px-4 py-3 font-semibold">Post / Level</th>
                      <th className="px-4 py-3 font-semibold">PIS / License</th>
                      <th className="px-4 py-3 font-semibold">Class Teacher & Subjects</th>
                    </>
                  ) : (
                    <>
                      <th className="px-4 py-3 font-semibold">Designation</th>
                      <th className="px-4 py-3 font-semibold">Qualification</th>
                    </>
                  )}
                  {isStaff && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {currentList.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 align-top">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{r.fullName}</p>
                      {r.fullNameNp && <p className="text-xs text-slate-500 font-devanagari">{r.fullNameNp}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600 text-xs">
                      <p>{r.gender}</p>
                      <p>{r.caste}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">{r.mobile}</td>
                    {tab === 'teacher' ? (
                      <>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-medium">{r.postType || '—'}</p>
                          <p className="text-slate-500">{r.level || '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-slate-700">
                          <p>{r.sheetrollNo || '—'}</p>
                          <p className="text-slate-500">{r.licenseNo || '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                          <p className="font-medium text-[#0f2744]">
                            Class Teacher: {r.assignedClassTeacher || 'None'}
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            Classes: {(r.teachingClasses || []).join(', ') || '—'}
                          </p>
                          <p className="text-slate-500 font-devanagari mt-0.5">
                            Subjects: {(r.teachingSubjects || []).join(', ') || '—'}
                          </p>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-3 text-slate-700">{r.designation || '—'}</td>
                        <td className="px-4 py-3 text-slate-600">{r.qualification || '—'}</td>
                      </>
                    )}
                    {isStaff && (
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button onClick={() => openEdit(r)} className="p-1.5 text-slate-500 hover:text-slate-900 rounded" title="Edit">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setDeleteTarget(r)} className="p-1.5 text-slate-500 hover:text-rose-700 rounded" title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Record to Trash Bin?"
        description={`"${deleteTarget?.fullName}" will be moved to the Developer Trash Bin and can be restored anytime.`}
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleSoftDelete()}
      />
    </div>
  );
}
