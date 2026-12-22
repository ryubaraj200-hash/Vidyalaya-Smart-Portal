import React, { useEffect, useState } from 'react';
import { limit, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { Camera, Download, Edit3, FileSpreadsheet, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModuleAccessToggleBar } from '../components/ModuleAccessToggleBar';
import { StudentIemisImportModal } from '../components/StudentIemisImportModal';
import { StudentNumberGeneratorModal } from '../components/StudentNumberGeneratorModal';
import { CASTE_OPTIONS, GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { generateDocId, handleFirestoreError, OperationType, sanitizeDocId, schoolCol, schoolDoc } from '../lib/firebase';
import {
  generateRegistrationNo,
  generateStudentCode,
  generateStudentIemisNo,
  generateSymbolNo,
  IEMIS_TEMPLATE_HEADERS,
} from '../lib/studentCodes';
import { compressImageFile, exportRowsToCsv, softDeleteToTrash } from '../lib/utils';
import { Student, StudentCaste, StudentDemographic } from '../types/portal';

export function StudentDemographicsModule() {
  const { schoolProfile, isStaff, canViewStudents, user, notify } = usePortal();
  const [tab, setTab] = useState<'demographics' | 'individual'>('demographics');
  const [demos, setDemos] = useState<StudentDemographic[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [showDemoForm, setShowDemoForm] = useState(false);
  const [editingDemo, setEditingDemo] = useState<StudentDemographic | null>(null);
  const [showStuForm, setShowStuForm] = useState(false);
  const [editingStu, setEditingStu] = useState<Student | null>(null);
  const [gradeFilter, setGradeFilter] = useState('All');
  const [importOpen, setImportOpen] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [quickTypeMode, setQuickTypeMode] = useState(false);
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
    registrationNo: '',
    symbolNo: '',
    iemisStudentNo: '',
    photoDataUrl: '',
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handlePhotoUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFile(file, 260, 0.72);
      if (dataUrl.length > 140000) {
        notify('तस्बिर अलि ठूलो भयो। कृपया सानो साइजको फोटो छान्नुहोस्।', 'error');
        return;
      }
      setStuForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
      notify('विद्यार्थीको फोटो तयार भयो!', 'success');
    } catch {
      notify('फोटो लोड गर्न सकिएन। JPG वा PNG छान्नुहोस्।', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  useEffect(() => {
    if (!canViewStudents) {
      setDemos([]);
      setStudents([]);
      return;
    }
    const qDemo = query(schoolCol('studentDemographics'), where('visibility', '==', 'school'), limit(30));
    const qStu = query(schoolCol('students'), where('visibility', '==', 'school'), limit(250));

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
  }, [canViewStudents]);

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
        await updateDoc(schoolDoc('studentDemographics', editingDemo.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Class demographics updated.', 'success');
      } else {
        const id = sanitizeDocId(`demo_${demoForm.grade.toLowerCase()}`);
        await setDoc(schoolDoc('studentDemographics', id), {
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
      registrationNo: stuForm.registrationNo.trim().slice(0, 60),
      symbolNo: stuForm.symbolNo.trim().slice(0, 60),
      iemisStudentNo: stuForm.iemisStudentNo.trim().slice(0, 60),
      photoDataUrl: stuForm.photoDataUrl || '',
      academicYearBs: schoolProfile.academicYearBs,
    };
    try {
      if (editingStu) {
        await updateDoc(schoolDoc('students', editingStu.id), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Student record updated.', 'success');
      } else {
        const id = generateDocId('stu');
        await setDoc(schoolDoc('students', id), {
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

  const handleExportStudentsIemisCsv = () => {
    const list = filteredStudents;
    exportRowsToCsv(
      `IEMIS_Students_${gradeFilter === 'All' ? 'All' : gradeFilter.replace(/\s+/g, '')}_${schoolProfile.academicYearBs}.csv`,
      ['School IEMIS', ...IEMIS_TEMPLATE_HEADERS],
      list.map((s) => [
        schoolProfile.iemisCode || '',
        s.studentCode,
        s.iemisStudentNo || '',
        s.registrationNo || '',
        s.symbolNo || '',
        s.fullName,
        s.fullNameNp || '',
        s.grade,
        s.rollNo,
        s.gender,
        s.caste,
        s.guardianName || '',
        s.guardianMobile || '',
      ])
    );
    notify(`${list.length} जना विद्यार्थीको IEMIS CSV डाउनलोड भयो।`, 'success');
  };

  const handleQuickFieldSave = async (
    student: Student,
    field: 'registrationNo' | 'symbolNo' | 'iemisStudentNo',
    rawVal: string
  ) => {
    const nextVal = rawVal.trim().slice(0, 60);
    if ((student[field] || '') === nextVal) return;
    try {
      await updateDoc(schoolDoc('students', student.id), {
        [field]: nextVal,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `students/${student.id}`);
    }
  };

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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
          {tab === 'individual' && filteredStudents.length > 0 && (
            <button
              type="button"
              onClick={handleExportStudentsIemisCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export IEMIS
            </button>
          )}
          {isStaff && tab === 'individual' && (
            <>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                IEMIS Import
              </button>
              <button
                type="button"
                onClick={() => setGeneratorOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-Generate
              </button>
            </>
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
                    registrationNo: '',
                    symbolNo: '',
                    iemisStudentNo: '',
                    photoDataUrl: '',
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

      <ModuleAccessToggleBar moduleKey="students" />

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
          <div className="flex flex-wrap items-center justify-between gap-3">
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
            {isStaff && filteredStudents.length > 0 && (
              <button
                type="button"
                onClick={() => setQuickTypeMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  quickTypeMode
                    ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                {quickTypeMode ? 'Quick Type Mode: ON (Auto-Save)' : 'Quick Type Reg / Symbol / IEMIS'}
              </button>
            )}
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

              {/* Dedicated Registration No., Symbol No., and Student IEMIS No. with Auto-Generate */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-slate-700 font-devanagari">
                      Registration No. (रजिस्ट्रेसन नं.)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setStuForm((prev) => ({
                          ...prev,
                          registrationNo: generateRegistrationNo(
                            schoolProfile.iemisCode || '',
                            schoolProfile.academicYearBs || '2083',
                            prev.grade,
                            prev.rollNo
                          ),
                        }))
                      }
                      className="text-[10px] font-bold text-[#0f2744] hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <input
                    placeholder="e.g. 140120045-83-08-001"
                    maxLength={60}
                    value={stuForm.registrationNo}
                    onChange={(e) => setStuForm({ ...stuForm, registrationNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-slate-700 font-devanagari">
                      Symbol No. (सिम्बोल नं.)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setStuForm((prev) => ({
                          ...prev,
                          symbolNo: generateSymbolNo(
                            schoolProfile.academicYearBs || '2083',
                            prev.grade,
                            prev.rollNo
                          ),
                        }))
                      }
                      className="text-[10px] font-bold text-[#0f2744] hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <input
                    placeholder="e.g. 8308001"
                    maxLength={60}
                    value={stuForm.symbolNo}
                    onChange={(e) => setStuForm({ ...stuForm, symbolNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-xs font-semibold text-slate-700 font-devanagari">
                      Student IEMIS No. (विद्यार्थी IEMIS)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setStuForm((prev) => ({
                          ...prev,
                          iemisStudentNo: generateStudentIemisNo(
                            schoolProfile.iemisCode || '',
                            schoolProfile.academicYearBs || '2083',
                            prev.grade,
                            prev.rollNo
                          ),
                          studentCode:
                            prev.studentCode.trim() ||
                            generateStudentCode(
                              schoolProfile.academicYearBs || '2083',
                              prev.grade,
                              prev.rollNo
                            ),
                        }))
                      }
                      className="text-[10px] font-bold text-[#0f2744] hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <input
                    placeholder="e.g. 1401200458308001"
                    maxLength={60}
                    value={stuForm.iemisStudentNo}
                    onChange={(e) => setStuForm({ ...stuForm, iemisStudentNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
                <div className="w-16 h-20 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                  {stuForm.photoDataUrl ? (
                    <img src={stuForm.photoDataUrl} alt="Student portrait preview" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-6 h-6 text-slate-400" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 font-devanagari">
                    विद्यार्थीको पासपोर्ट फोटो (ID Card को लागि)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                      <Camera className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'अपलोड हुँदैछ...' : stuForm.photoDataUrl ? 'फोटो बदल्नुहोस्' : 'फोटो अपलोड गर्नुहोस्'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingPhoto}
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          e.target.value = '';
                          void handlePhotoUpload(f);
                        }}
                      />
                    </label>
                    {stuForm.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setStuForm((prev) => ({ ...prev, photoDataUrl: '' }))}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                      >
                        हटाउनुहोस्
                      </button>
                    )}
                  </div>
                </div>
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
                    <th className="px-4 py-3 font-semibold">Reg / Symbol / IEMIS</th>
                    <th className="px-4 py-3 font-semibold">Guardian</th>
                    {isStaff && <th className="px-4 py-3 font-semibold text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-[#0f2744] font-semibold whitespace-nowrap">{s.studentCode}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {s.photoDataUrl ? (
                            <img src={s.photoDataUrl} alt={s.fullName} className="w-9 h-10 rounded object-cover border border-slate-200 shrink-0" />
                          ) : (
                            <div className="w-9 h-10 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-400 shrink-0">
                              {s.fullName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-slate-900">{s.fullName}</p>
                            {s.fullNameNp && <p className="text-xs text-slate-500 font-devanagari">{s.fullNameNp}</p>}
                            <p className="text-[10px] text-slate-500">{s.gender} · {s.caste}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 tabular-nums whitespace-nowrap">{s.grade} · Roll {s.rollNo}</td>
                      <td className="px-4 py-2.5 text-xs min-w-[210px]">
                        {quickTypeMode && isStaff ? (
                          <div className="space-y-1">
                            <input
                              key={`${s.id}_reg_${s.registrationNo || ''}`}
                              defaultValue={s.registrationNo || ''}
                              maxLength={60}
                              placeholder="Registration No."
                              onBlur={(e) => void handleQuickFieldSave(s, 'registrationNo', e.target.value)}
                              className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 rounded bg-white"
                            />
                            <input
                              key={`${s.id}_sym_${s.symbolNo || ''}`}
                              defaultValue={s.symbolNo || ''}
                              maxLength={60}
                              placeholder="Symbol No."
                              onBlur={(e) => void handleQuickFieldSave(s, 'symbolNo', e.target.value)}
                              className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 rounded bg-white"
                            />
                            <input
                              key={`${s.id}_iemis_${s.iemisStudentNo || ''}`}
                              defaultValue={s.iemisStudentNo || ''}
                              maxLength={60}
                              placeholder="Student IEMIS No."
                              onBlur={(e) => void handleQuickFieldSave(s, 'iemisStudentNo', e.target.value)}
                              className="w-full px-2 py-1 text-[11px] font-mono border border-slate-300 rounded bg-white"
                            />
                          </div>
                        ) : (
                          <div className="font-mono text-[11px] space-y-0.5 text-slate-600">
                            <p><span className="text-slate-400">Reg:</span> {s.registrationNo || '—'}</p>
                            <p><span className="text-slate-400">Sym:</span> {s.symbolNo || '—'}</p>
                            <p><span className="text-slate-400">IEMIS:</span> {s.iemisStudentNo || '—'}</p>
                          </div>
                        )}
                      </td>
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
                                registrationNo: s.registrationNo || '',
                                symbolNo: s.symbolNo || '',
                                iemisStudentNo: s.iemisStudentNo || '',
                                photoDataUrl: s.photoDataUrl || '',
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

      <StudentIemisImportModal
        open={importOpen}
        existingStudents={students}
        defaultGrade={gradeFilter}
        onClose={() => setImportOpen(false)}
      />

      <StudentNumberGeneratorModal
        open={generatorOpen}
        students={students}
        defaultGrade={gradeFilter}
        onClose={() => setGeneratorOpen(false)}
      />
    </div>
  );
}
