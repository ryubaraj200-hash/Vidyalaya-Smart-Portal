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
import { Download, Edit3, Plus, Trash2, X } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { CASTE_OPTIONS, GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType, sanitizeDocId } from '../lib/firebase';
import { exportRowsToCsv, softDeleteToTrash } from '../lib/utils';
import { Student, StudentCaste, StudentDemographic } from '../types/portal';

export function StudentDemographicsModule() {
  const { schoolProfile, isStaff, user, notify } = usePortal();
  const [tab, setTab] = useState<'demographics' | 'individual'>('demographics');
  const [demos, setDemos] = useState<StudentDemographic[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [showDemoForm, setShowDemoForm] = useState(false);
  const [editingDemo, setEditingDemo] = useState<StudentDemographic | null>(null);
  const [showStuForm, setShowStuForm] = useState(false);
  const [editingStu, setEditingStu] = useState<Student | null>(null);
  const [gradeFilter, setGradeFilter] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'demo' | 'student'; item: StudentDemographic | Student } | null>(null);

  const [demoForm, setDemoForm] = useState({
    grade: 'Class 1',
    girls: 0,
    boys: 0,
    janajati: 0,
    dalit: 0,
    brahmin: 0,
    chhetri: 0,
    others: 0,
  });

  const [stuForm, setStuForm] = useState({
    studentCode: '',
    fullName: '',
    fullNameNp: '',
    grade: 'Class 8',
    rollNo: 1,
    gender: 'Boy' as 'Girl' | 'Boy' | 'Other',
    caste: 'Adibasi/Janajati' as StudentCaste,
    guardianName: '',
    guardianMobile: '',
  });

  useEffect(() => {
    const qDemo = query(collection(db, 'studentDemographics'), where('visibility', '==', 'school'), limit(30));
    const qStu = query(collection(db, 'students'), where('visibility', '==', 'school'), limit(250));

    const u1 = onSnapshot(
      qDemo,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentDemographic, 'id'>) }))
          .sort((a, b) => a.orderIndex - b.orderIndex);
        setDemos(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'studentDemographics')
    );
    const u2 = onSnapshot(
      qStu,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
          .sort((a, b) => a.grade.localeCompare(b.grade) || a.rollNo - b.rollNo);
        setStudents(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'students')
    );

    return () => {
      u1();
      u2();
    };
  }, []);

  const grand = demos.reduce(
    (acc, r) => ({
      girls: acc.girls + (r.girls || 0),
      boys: acc.boys + (r.boys || 0),
      janajati: acc.janajati + (r.janajati || 0),
      dalit: acc.dalit + (r.dalit || 0),
      brahmin: acc.brahmin + (r.brahmin || 0),
      chhetri: acc.chhetri + (r.chhetri || 0),
      others: acc.others + (r.others || 0),
    }),
    { girls: 0, boys: 0, janajati: 0, dalit: 0, brahmin: 0, chhetri: 0, others: 0 }
  );

  const saveDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const orderIndex = Math.max(0, GRADES.indexOf(demoForm.grade as (typeof GRADES)[number]));
    const payload = {
      grade: demoForm.grade,
      orderIndex,
      academicYearBs: schoolProfile.academicYearBs,
      girls: Number(demoForm.girls) || 0,
      boys: Number(demoForm.boys) || 0,
      janajati: Number(demoForm.janajati) || 0,
      dalit: Number(demoForm.dalit) || 0,
      brahmin: Number(demoForm.brahmin) || 0,
      chhetri: Number(demoForm.chhetri) || 0,
      others: Number(demoForm.others) || 0,
    };
    try {
      if (editingDemo) {
        await updateDoc(doc(db, 'studentDemographics', editingDemo.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Class demographics updated.', 'success');
      } else {
        const id = sanitizeDocId(`demo_${demoForm.grade.toLowerCase()}`);
        await setDoc(doc(db, 'studentDemographics', id), {
          ...payload,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Class demographics saved.', 'success');
      }
      setShowDemoForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'studentDemographics');
    }
  };

  const saveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const code =
      stuForm.studentCode.trim() ||
      `VSP-${schoolProfile.academicYearBs}-${stuForm.grade.replace(/\D/g, '') || '0'}${String(stuForm.rollNo).padStart(2, '0')}`;
    const payload = {
      studentCode: code,
      fullName: stuForm.fullName.trim(),
      fullNameNp: stuForm.fullNameNp.trim(),
      grade: stuForm.grade,
      rollNo: Number(stuForm.rollNo) || 1,
      gender: stuForm.gender,
      caste: stuForm.caste,
      guardianName: stuForm.guardianName.trim(),
      guardianMobile: stuForm.guardianMobile.trim(),
      academicYearBs: schoolProfile.academicYearBs,
    };
    try {
      if (editingStu) {
        await updateDoc(doc(db, 'students', editingStu.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Student record updated.', 'success');
      } else {
        const id = generateDocId('stu');
        await setDoc(doc(db, 'students', id), {
          ...payload,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Student added with unique QR ID code.', 'success');
      }
      setShowStuForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'demo') {
        const d = deleteTarget.item as StudentDemographic;
        await softDeleteToTrash({
          originalCollection: 'studentDemographics',
          originalDocId: d.id,
          moduleName: 'Module 8 · Student Demographics',
          recordLabel: `${d.grade} Summary (${d.girls + d.boys} students)`,
          snapshotData: d as unknown as Record<string, unknown>,
        });
      } else {
        const s = deleteTarget.item as Student;
        await softDeleteToTrash({
          originalCollection: 'students',
          originalDocId: s.id,
          moduleName: 'Module 8 · Student Record',
          recordLabel: `${s.fullName} (${s.studentCode})`,
          snapshotData: s as unknown as Record<string, unknown>,
        });
      }
      notify('Moved to Developer Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `Student_Demographics_${schoolProfile.academicYearBs}.csv`,
      ['Class', 'Girls', 'Boys', 'Total', 'Adibasi/Janajati', 'Dalit', 'Brahmin', 'Chhetri', 'Others'],
      [
        ...demos.map((r) => [
          r.grade,
          r.girls,
          r.boys,
          r.girls + r.boys,
          r.janajati,
          r.dalit,
          r.brahmin,
          r.chhetri,
          r.others,
        ]),
        [
          'GRAND TOTAL',
          grand.girls,
          grand.boys,
          grand.girls + grand.boys,
          grand.janajati,
          grand.dalit,
          grand.brahmin,
          grand.chhetri,
          grand.others,
        ],
      ]
    );
    notify('Demographics CSV exported.', 'success');
  };

  const filteredStudents = students.filter(
    (s) => gradeFilter === 'All' || s.grade === gradeFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 8 · विद्यार्थी अभिलेख (Auto-Calculate)</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Student Record & Demographics
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'demographics' && demos.length > 0 && (
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
          {isStaff && (
            <button
              onClick={() => {
                if (tab === 'demographics') {
                  setEditingDemo(null);
                  setDemoForm({ grade: 'Class 1', girls: 0, boys: 0, janajati: 0, dalit: 0, brahmin: 0, chhetri: 0, others: 0 });
                  setShowDemoForm(true);
                } else {
                  setEditingStu(null);
                  setStuForm({
                    studentCode: '',
                    fullName: '',
                    fullNameNp: '',
                    grade: gradeFilter === 'All' ? 'Class 8' : gradeFilter,
                    rollNo: students.length + 1,
                    gender: 'Boy',
                    caste: 'Adibasi/Janajati',
                    guardianName: '',
                    guardianMobile: '',
                  });
                  setShowStuForm(true);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {tab === 'demographics' ? 'Add / Update Class Row' : 'Add Individual Student'}
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          onClick={() => setTab('demographics')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            tab === 'demographics' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Demographics Summary ({demos.length} classes)
        </button>
        <button
          onClick={() => setTab('individual')}
          className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
            tab === 'individual' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Individual QR Students ({students.length})
        </button>
      </div>

      {tab === 'demographics' ? (
        <>
          {showDemoForm && (
            <form onSubmit={(e) => void saveDemo(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  {editingDemo ? `Edit ${editingDemo.grade} Demographics` : 'Add Class Demographics'}
                </h2>
                <button type="button" onClick={() => setShowDemoForm(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
                  <select value={demoForm.grade} onChange={(e) => setDemoForm({ ...demoForm, grade: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                    {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                {[
                  ['girls', 'Girls (छात्रा)'],
                  ['boys', 'Boys (छात्र)'],
                  ['janajati', 'Adibasi/Janajati (आदिवासी/जनजाति)'],
                  ['dalit', 'Dalit (दलित)'],
                  ['brahmin', 'Brahmin (ब्राह्मण)'],
                  ['chhetri', 'Chhetri (क्षेत्री)'],
                  ['others', 'Others (अन्य)'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs font-medium text-slate-700 mb-1 font-devanagari">{label}</label>
                    <input
                      type="number"
                      min={0}
                      value={demoForm[key as keyof typeof demoForm]}
                      onChange={(e) => setDemoForm({ ...demoForm, [key]: Math.max(0, Number(e.target.value)) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowDemoForm(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg">Save Class Row</button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 text-left font-semibold">Class</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Girls (छात्रा)</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Boys (छात्र)</th>
                    <th className="px-3 py-3 font-bold text-slate-900">Class Total</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Janajati</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Dalit</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Brahmin</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Chhetri</th>
                    <th className="px-3 py-3 font-semibold font-devanagari">Others</th>
                    {isStaff && <th className="px-4 py-3 font-semibold">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {demos.map((r) => {
                    const total = (r.girls || 0) + (r.boys || 0);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-left font-sans font-semibold text-slate-900 whitespace-nowrap">{r.grade}</td>
                        <td className="px-3 py-3 text-slate-700">{r.girls}</td>
                        <td className="px-3 py-3 text-slate-700">{r.boys}</td>
                        <td className="px-3 py-3 font-bold text-[#0f2744] bg-slate-50/70">{total}</td>
                        <td className="px-3 py-3 text-slate-600">{r.janajati}</td>
                        <td className="px-3 py-3 text-slate-600">{r.dalit}</td>
                        <td className="px-3 py-3 text-slate-600">{r.brahmin}</td>
                        <td className="px-3 py-3 text-slate-600">{r.chhetri}</td>
                        <td className="px-3 py-3 text-slate-600">{r.others}</td>
                        {isStaff && (
                          <td className="px-4 py-3 whitespace-nowrap font-sans">
                            <button
                              onClick={() => {
                                setEditingDemo(r);
                                setDemoForm({
                                  grade: r.grade,
                                  girls: r.girls,
                                  boys: r.boys,
                                  janajati: r.janajati,
                                  dalit: r.dalit,
                                  brahmin: r.brahmin,
                                  chhetri: r.chhetri,
                                  others: r.others,
                                });
                                setShowDemoForm(true);
                              }}
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget({ kind: 'demo', item: r })}
                              className="p-1.5 text-slate-500 hover:text-rose-700 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  <tr className="bg-[#0f2744] text-white font-bold">
                    <td className="px-4 py-3.5 text-left font-sans">School Grand Total</td>
                    <td className="px-3 py-3.5">{grand.girls}</td>
                    <td className="px-3 py-3.5">{grand.boys}</td>
                    <td className="px-3 py-3.5 text-rose-200">{grand.girls + grand.boys}</td>
                    <td className="px-3 py-3.5">{grand.janajati}</td>
                    <td className="px-3 py-3.5">{grand.dalit}</td>
                    <td className="px-3 py-3.5">{grand.brahmin}</td>
                    <td className="px-3 py-3.5">{grand.chhetri}</td>
                    <td className="px-3 py-3.5">{grand.others}</td>
                    {isStaff && <td className="px-4 py-3.5"></td>}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="All">All Classes</option>
              {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <span className="text-xs text-slate-500 tabular-nums">{filteredStudents.length} students</span>
          </div>

          {showStuForm && (
            <form onSubmit={(e) => void saveStudent(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  {editingStu ? 'Edit Student Record' : 'Add Individual Student (Auto QR ID)'}
                </h2>
                <button type="button" onClick={() => setShowStuForm(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input required placeholder="Full Name (English)" value={stuForm.fullName} onChange={(e) => setStuForm({ ...stuForm, fullName: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input placeholder="Full Name (Nepali)" value={stuForm.fullNameNp} onChange={(e) => setStuForm({ ...stuForm, fullNameNp: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
                <input placeholder="Student Code (auto if blank)" value={stuForm.studentCode} onChange={(e) => setStuForm({ ...stuForm, studentCode: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
                <select value={stuForm.grade} onChange={(e) => setStuForm({ ...stuForm, grade: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
                <input type="number" min={1} placeholder="Roll No." value={stuForm.rollNo} onChange={(e) => setStuForm({ ...stuForm, rollNo: Number(e.target.value) })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
                <select value={stuForm.gender} onChange={(e) => setStuForm({ ...stuForm, gender: e.target.value as 'Girl' | 'Boy' | 'Other' })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="Girl">Girl (छात्रा)</option>
                  <option value="Boy">Boy (छात्र)</option>
                  <option value="Other">Other</option>
                </select>
                <select value={stuForm.caste} onChange={(e) => setStuForm({ ...stuForm, caste: e.target.value as StudentCaste })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {CASTE_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input placeholder="Guardian Name" value={stuForm.guardianName} onChange={(e) => setStuForm({ ...stuForm, guardianName: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
                <input placeholder="Guardian Mobile" value={stuForm.guardianMobile} onChange={(e) => setStuForm({ ...stuForm, guardianMobile: e.target.value })} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowStuForm(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg">Save Student</button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">QR Student ID</th>
                    <th className="px-4 py-3 font-semibold">Name</th>
                    <th className="px-4 py-3 font-semibold">Class / Roll</th>
                    <th className="px-4 py-3 font-semibold">Gender / Caste</th>
                    <th className="px-4 py-3 font-semibold">Guardian</th>
                    {isStaff && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-[#0f2744] font-semibold">{s.studentCode}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{s.fullName}</p>
                        {s.fullNameNp && <p className="text-xs text-slate-500 font-devanagari">{s.fullNameNp}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-700 tabular-nums">{s.grade} · Roll {s.rollNo}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{s.gender} · {s.caste}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{s.guardianName || '—'} · {s.guardianMobile || '—'}</td>
                      {isStaff && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            onClick={() => {
                              setEditingStu(s);
                              setStuForm({
                                studentCode: s.studentCode,
                                fullName: s.fullName,
                                fullNameNp: s.fullNameNp || '',
                                grade: s.grade,
                                rollNo: s.rollNo,
                                gender: s.gender,
                                caste: s.caste,
                                guardianName: s.guardianName || '',
                                guardianMobile: s.guardianMobile || '',
                              });
                              setShowStuForm(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget({ kind: 'student', item: s })}
                            className="p-1.5 text-slate-500 hover:text-rose-700 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Record to Trash Bin?"
        description="This record will be soft-deleted to Layer 1 Trash Bin and can be restored anytime."
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
