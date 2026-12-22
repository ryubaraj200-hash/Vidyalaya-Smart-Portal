import React, { useEffect, useMemo, useState } from 'react';
import { limit, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  ClipboardList,
  Download,
  FileSpreadsheet,
  Lock,
  Save,
  Unlock,
} from 'lucide-react';
import { ClassMarkLedger } from '../components/ClassMarkLedger';
import { GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { fastFetchDocs, handleFirestoreError, OperationType, sanitizeDocId, schoolCol, schoolDoc } from '../lib/firebase';
import {
  calcCasFromLearning,
  calcNepalGrade,
  formatNum,
  getEntryCasLearning,
  isCasGrade,
} from '../lib/grading';
import { exportRowsToCsv } from '../lib/utils';
import {
  ExamTerm,
  MarkSheetRecord,
  StaffRecord,
  Student,
  StudentMarkEntry,
} from '../types/portal';

const TERMS: ExamTerm[] = ['First Term', 'Second Term', 'Final Term'];

export function MarksEntryModule() {
  const { user, userProfile, isDeveloper, isAdminOrHead, allSubjects, schoolProfile, notify } = usePortal();
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [sheets, setSheets] = useState<MarkSheetRecord[]>([]);

  const [activeTab, setActiveTab] = useState<'entry' | 'ledger'>('entry');
  const [selectedGrade, setSelectedGrade] = useState('Class 1');
  const [selectedSubject, setSelectedSubject] = useState(allSubjects[0] || 'नेपाली (Nepali)');
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>('First Term');
  const [bulkLearningTotal, setBulkLearningTotal] = useState<number>(20);
  const [draftEntries, setDraftEntries] = useState<Record<string, StudentMarkEntry>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const u1 = onSnapshot(
      query(schoolCol('staff'), where('visibility', '==', 'school'), limit(100)),
      (snap) => setStaffList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) }))),
      (err) => console.warn(err.message)
    );
    const u2 = onSnapshot(
      query(schoolCol('students'), where('visibility', '==', 'school'), limit(250)),
      (snap) => setStudents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })).sort((a, b) => a.rollNo - b.rollNo)),
      (err) => console.warn(err.message)
    );
    const u3 = onSnapshot(
      query(schoolCol('markSheets'), where('visibility', '==', 'school'), limit(200)),
      (snap) => setSheets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarkSheetRecord, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'markSheets')
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const myTeacherRecord = staffList.find(
    (s) => s.category === 'teacher' && s.email && user?.email && s.email.toLowerCase() === user.email.toLowerCase()
  );

  // Filter strictly by teacher's multi-selected Teaching Classes & Subjects (Developer/Head Teacher see all)
  const availableGrades =
    isDeveloper || isAdminOrHead || !myTeacherRecord?.teachingClasses?.length
      ? [...GRADES]
      : myTeacherRecord.teachingClasses;

  const availableSubjects =
    isDeveloper || isAdminOrHead || !myTeacherRecord?.teachingSubjects?.length
      ? allSubjects
      : myTeacherRecord.teachingSubjects;

  useEffect(() => {
    if (!availableGrades.includes(selectedGrade) && availableGrades.length > 0) {
      setSelectedGrade(availableGrades[0]);
    }
    if (!availableSubjects.includes(selectedSubject) && availableSubjects.length > 0) {
      setSelectedSubject(availableSubjects[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTeacherRecord?.id, isDeveloper, isAdminOrHead]);

  const mode: 'cas' | 'theory_practical' = isCasGrade(selectedGrade) ? 'cas' : 'theory_practical';

  const sheetId = sanitizeDocId(
    `${selectedGrade}_${selectedSubject.slice(0, 18)}_${selectedTerm}_${schoolProfile.academicYearBs}`
  );
  const existingSheet = sheets.find((s) => s.id === sheetId);
  const classStudents = students.filter((s) => s.grade === selectedGrade);

  const savedClassTermSheets = useMemo(
    () =>
      sheets
        .filter((s) => s.grade === selectedGrade && s.term === selectedTerm)
        .sort((a, b) => a.subject.localeCompare(b.subject)),
    [sheets, selectedGrade, selectedTerm]
  );

  // Sync draft entries & default bulk Total Learning Achievement when sheet or class changes
  useEffect(() => {
    const existingEntries = Object.values(existingSheet?.entries || {});
    const detectedTotal =
      existingEntries.find((e) => typeof e.learningTotal === 'number' && e.learningTotal > 0)?.learningTotal ??
      (existingSheet ? 100 : 20);
    if (mode === 'cas') {
      setBulkLearningTotal(detectedTotal);
    }

    const next: Record<string, StudentMarkEntry> = {};
    for (const stu of classStudents) {
      const prev = existingSheet?.entries?.[stu.id];
      if (prev) {
        if (mode === 'cas') {
          const { learningTotal, learningObtained, pct } = getEntryCasLearning(prev);
          const calc = calcCasFromLearning(learningObtained, learningTotal);
          next[stu.id] = {
            ...prev,
            learningTotal,
            learningObtained,
            casPercentage: pct,
            casScore: pct,
            total: pct,
            gradeLetter: calc.grade,
            gpa: calc.gpa,
            casLevel: calc.casLevel,
          };
        } else {
          next[stu.id] = prev;
        }
      } else {
        const res = calcNepalGrade(0);
        next[stu.id] = {
          studentId: stu.id,
          studentCode: stu.studentCode,
          studentName: stu.fullName,
          rollNo: stu.rollNo,
          learningTotal: detectedTotal,
          learningObtained: 0,
          casPercentage: 0,
          casScore: 0,
          casLevel: res.casLevel,
          theory: 0,
          practical: 0,
          total: 0,
          gradeLetter: res.grade,
          gpa: res.gpa,
        };
      }
    }
    setDraftEntries(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetId, existingSheet?.id, classStudents.length, mode]);

  const isAssignedTeacher =
    !myTeacherRecord ||
    ((myTeacherRecord.teachingClasses || []).includes(selectedGrade) &&
      (myTeacherRecord.teachingSubjects || []).includes(selectedSubject));

  const canEdit =
    isDeveloper ||
    (!existingSheet?.isLocked && (isAdminOrHead || (Boolean(myTeacherRecord) && isAssignedTeacher)));

  const updateCasField = (stuId: string, field: 'learningTotal' | 'learningObtained', rawVal: number) => {
    if (!canEdit) return;
    setDraftEntries((prev) => {
      const cur = prev[stuId];
      if (!cur) return prev;
      const curTotal = typeof cur.learningTotal === 'number' && cur.learningTotal > 0 ? cur.learningTotal : bulkLearningTotal || 100;
      const curObt = cur.learningObtained ?? 0;

      const nextTotal =
        field === 'learningTotal'
          ? Math.min(1000, Math.max(0, Number.isNaN(rawVal) ? 0 : rawVal))
          : curTotal;
      const nextObt =
        field === 'learningObtained'
          ? Math.max(0, Number.isNaN(rawVal) ? 0 : rawVal)
          : curObt;

      const calc = calcCasFromLearning(nextObt, nextTotal);
      return {
        ...prev,
        [stuId]: {
          ...cur,
          learningTotal: nextTotal,
          learningObtained: nextTotal > 0 ? calc.learningObtained : nextObt,
          casPercentage: calc.pct,
          casScore: calc.pct,
          total: calc.pct,
          gradeLetter: calc.grade,
          gpa: calc.gpa,
          casLevel: calc.casLevel,
        },
      };
    });
  };

  const applyBulkLearningTotal = () => {
    if (!canEdit) return;
    const target = Number(bulkLearningTotal);
    if (!Number.isFinite(target) || target <= 0 || target > 1000) {
      notify('Enter a valid Total Learning Achievement (1–1000).', 'error');
      return;
    }
    setDraftEntries((prev) => {
      const next: Record<string, StudentMarkEntry> = {};
      for (const [id, cur] of Object.entries(prev)) {
        const calc = calcCasFromLearning(cur.learningObtained ?? 0, target);
        next[id] = {
          ...cur,
          learningTotal: target,
          learningObtained: calc.learningObtained,
          casPercentage: calc.pct,
          casScore: calc.pct,
          total: calc.pct,
          gradeLetter: calc.grade,
          gpa: calc.gpa,
          casLevel: calc.casLevel,
        };
      }
      return next;
    });
    notify(`Total Learning Achievement set to ${formatNum(target)} for all students.`, 'info');
  };

  const updateMark = (stuId: string, field: 'theory' | 'practical', rawVal: number) => {
    if (!canEdit) return;
    const val = Math.min(50, Math.max(0, Number.isNaN(rawVal) ? 0 : rawVal));
    setDraftEntries((prev) => {
      const cur = prev[stuId];
      if (!cur) return prev;
      const updated = { ...cur, [field]: val };
      const total = (updated.theory || 0) + (updated.practical || 0);
      const calc = calcNepalGrade(total);
      return {
        ...prev,
        [stuId]: {
          ...updated,
          total,
          gradeLetter: calc.grade,
          gpa: calc.gpa,
          casLevel: calc.casLevel,
        },
      };
    });
  };

  const handleSave = async (lockAfter: boolean) => {
    if (!user || !canEdit) return;
    if (mode === 'cas') {
      const invalid = Object.values(draftEntries).find((e) => (e.learningTotal ?? 0) <= 0);
      if (invalid) {
        notify('Total Learning Achievement must be greater than 0 for every student.', 'error');
        return;
      }
    }
    setSaving(true);
    try {
      const payload = {
        grade: selectedGrade,
        subject: selectedSubject,
        academicYearBs: schoolProfile.academicYearBs,
        term: selectedTerm,
        mode,
        entries: draftEntries,
        assignedTeacherUid: existingSheet?.assignedTeacherUid || user.uid,
        assignedTeacherEmail: existingSheet?.assignedTeacherEmail || user.email || '',
        assignedTeacherName:
          existingSheet?.assignedTeacherName || myTeacherRecord?.fullName || userProfile?.displayName || 'Teacher',
        isLocked: lockAfter,
        visibility: 'school' as const,
      };
      if (existingSheet) {
        await updateDoc(schoolDoc('markSheets', sheetId), {
          entries: draftEntries,
          isLocked: lockAfter,
          assignedTeacherUid: payload.assignedTeacherUid,
          assignedTeacherEmail: payload.assignedTeacherEmail,
          assignedTeacherName: payload.assignedTeacherName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(schoolDoc('markSheets', sheetId), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify(
        lockAfter
          ? 'Marks submitted, locked, and synced to Mark Ledger & Parent Portal.'
          : 'Marks saved and synced to Mark Ledger & Parent Portal.',
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `markSheets/${sheetId}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUnlock = async () => {
    if (!isDeveloper || !existingSheet) return;
    await updateDoc(schoolDoc('markSheets', sheetId), {
      isLocked: false,
      updatedAt: serverTimestamp(),
    });
    notify('Mark sheet unlocked by Developer.', 'info');
  };

  // One-click IEMIS Export (Excel/CSV)
  const handleExportIemis = async (kind: 'students' | 'teachers' | 'infrastructure' | 'marks') => {
    if (kind === 'marks') {
      const headers =
        mode === 'cas'
          ? [
              'School IEMIS',
              'Class',
              'Subject',
              'Term',
              'Roll',
              'Student Code',
              'Student IEMIS',
              'Registration No.',
              'Symbol No.',
              'Student Name',
              'Total Learning Achievement',
              'Obtained Learning Achievement',
              'Percentage (%)',
              'CAS Level',
              'Grade',
              'GPA',
            ]
          : [
              'School IEMIS',
              'Class',
              'Subject',
              'Term',
              'Roll',
              'Student Code',
              'Student IEMIS',
              'Registration No.',
              'Symbol No.',
              'Student Name',
              'Theory(50)',
              'Practical(50)',
              'Total(100)',
              'Grade',
              'GPA',
            ];
      const rows = Object.values(draftEntries)
        .sort((a, b) => a.rollNo - b.rollNo)
        .map((e) => {
          const st = students.find((s) => s.id === e.studentId);
          if (mode === 'cas') {
            const c = getEntryCasLearning(e);
            return [
              schoolProfile.iemisCode,
              selectedGrade,
              selectedSubject,
              selectedTerm,
              e.rollNo,
              e.studentCode,
              st?.iemisStudentNo || '',
              st?.registrationNo || '',
              st?.symbolNo || '',
              e.studentName,
              c.learningTotal,
              c.learningObtained,
              c.pct,
              e.casLevel ?? '',
              e.gradeLetter,
              e.gpa,
            ];
          }
          return [
            schoolProfile.iemisCode,
            selectedGrade,
            selectedSubject,
            selectedTerm,
            e.rollNo,
            e.studentCode,
            st?.iemisStudentNo || '',
            st?.registrationNo || '',
            st?.symbolNo || '',
            e.studentName,
            e.theory ?? 0,
            e.practical ?? 0,
            e.total,
            e.gradeLetter,
            e.gpa,
          ];
        });
      exportRowsToCsv(`IEMIS_Marks_${selectedGrade}_${selectedTerm}.csv`.replace(/\s+/g, '_'), headers, rows);
      notify('IEMIS Marks CSV exported.', 'success');
      return;
    }

    if (kind === 'students') {
      const rows = students.map((s) => [
        schoolProfile.iemisCode,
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
      ]);
      exportRowsToCsv(
        `IEMIS_Students_${schoolProfile.academicYearBs}.csv`,
        ['School IEMIS', 'Code', 'Student IEMIS', 'Registration No.', 'Symbol No.', 'Name', 'Name (Nepali)', 'Grade', 'Roll', 'Gender', 'Caste', 'Guardian', 'Mobile'],
        rows
      );
      notify('IEMIS Student Records CSV exported.', 'success');
      return;
    }

    if (kind === 'teachers') {
      const rows = staffList
        .filter((s) => s.category === 'teacher')
        .map((t) => [
          schoolProfile.iemisCode,
          t.fullName,
          t.gender,
          t.caste,
          t.mobile,
          t.level || '',
          t.postType || '',
          t.sheetrollNo || '',
          t.licenseNo || '',
          t.qualification || '',
          (t.teachingClasses || []).join(';'),
          (t.teachingSubjects || []).join(';'),
        ]);
      exportRowsToCsv(
        `IEMIS_Teachers_${schoolProfile.academicYearBs}.csv`,
        ['IEMIS', 'Name', 'Gender', 'Caste', 'Mobile', 'Level', 'Post', 'PIS', 'License', 'Qualification', 'Classes', 'Subjects'],
        rows
      );
      notify('IEMIS Teacher Summary CSV exported.', 'success');
      return;
    }

    const demoSnap = await fastFetchDocs(query(schoolCol('studentDemographics'), where('visibility', '==', 'school'), limit(20)));
    const inf = schoolProfile.infrastructure;
    exportRowsToCsv(
      `IEMIS_Infrastructure_${schoolProfile.academicYearBs}.csv`,
      ['IEMIS', 'School', 'AY', 'FY', 'RCC Buildings', 'Semi Buildings', 'Classrooms', 'Computers', 'SmartBoards', 'Boys Toilets', 'Girls Toilets', 'Library', 'ScienceLab', 'ComputerLab', 'Internet', 'DisabilityFriendly', 'DemographicsRows'],
      [[schoolProfile.iemisCode, schoolProfile.schoolNameEn, schoolProfile.academicYearBs, schoolProfile.fiscalYearBs, inf.rccBuildings, inf.semiPermanentBuildings, inf.totalClassrooms, inf.workingComputers, inf.smartBoardProjector, inf.boysToilets, inf.girlsToilets, inf.hasLibrary ? 'Yes' : 'No', inf.hasScienceLab ? 'Yes' : 'No', inf.hasComputerLab ? 'Yes' : 'No', inf.hasInternet ? 'Yes' : 'No', inf.disabilityFriendly ? 'Yes' : 'No', demoSnap.size]]
    );
    notify('IEMIS Infrastructure CSV exported.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs text-slate-500 font-devanagari">
            Module 11 · निरन्तर मूल्याङ्कन (CAS), अंक प्रविष्टि, GPA मार्क लेजर र IEMIS
          </p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Marks Entry, CAS & Mark Ledger
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['marks', 'students', 'teachers', 'infrastructure'] as const).map((k) => (
            <button
              key={k}
              onClick={() => void handleExportIemis(k)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg capitalize cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> IEMIS {k}
            </button>
          ))}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 no-print">
        <button
          type="button"
          onClick={() => setActiveTab('entry')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            activeTab === 'entry'
              ? 'bg-[#0f2744] text-white'
              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          Marks / CAS Entry
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
            activeTab === 'ledger'
              ? 'bg-[#9f1239] text-white'
              : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Mark Ledger & GPA ({savedClassTermSheets.length})
        </button>
      </div>

      {/* Shared Class & Term Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end no-print">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
          <select
            value={selectedGrade}
            onChange={(e) => setSelectedGrade(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {availableGrades.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        {activeTab === 'entry' ? (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
            >
              {availableSubjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="text-xs text-slate-600 pb-2">
            Academic Year: <strong className="font-mono text-slate-900">{schoolProfile.academicYearBs}</strong>
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Exam Term</label>
          <select
            value={selectedTerm}
            onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {TERMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="text-xs text-slate-600 pb-2">
          Mode:{' '}
          <strong className="text-[#0f2744] font-devanagari">
            {mode === 'cas' ? 'निरन्तर मूल्याङ्कन / CAS (Class 1–5)' : 'Theory 50 + Practical 50'}
          </strong>
          {activeTab === 'entry' && existingSheet?.isLocked && (
            <span className="ml-2 text-rose-700 font-semibold inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> LOCKED
            </span>
          )}
        </div>
      </div>

      {activeTab === 'ledger' ? (
        <ClassMarkLedger
          grade={selectedGrade}
          term={selectedTerm}
          students={students}
          sheets={sheets}
          schoolProfile={schoolProfile}
          onEditSubject={(subj) => {
            setSelectedSubject(subj);
            setActiveTab('entry');
          }}
          onNotify={notify}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Class 1-5 CAS Learning Achievement Setup Bar */}
          {mode === 'cas' && (
            <div className="px-5 py-3.5 bg-sky-50/70 border-b border-sky-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#0f2744] font-devanagari">
                  निरन्तर मूल्याङ्कन (CAS) — कुल सिकाइ उपलब्धि (Total Learning Achievement)
                </p>
                <p className="text-[11px] text-slate-600 font-devanagari">
                  कुल सिकाइ उपलब्धि र प्राप्त सिकाइ उपलब्धि हाल्दा %, स्तर (CAS Level), ग्रेड र GPA स्वतः गणना हुन्छ र Mark Ledger सँग लिङ्क हुन्छ।
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={1000}
                  step="any"
                  disabled={!canEdit}
                  value={bulkLearningTotal}
                  onChange={(e) => setBulkLearningTotal(Number(e.target.value))}
                  className="w-24 px-2.5 py-1.5 text-sm font-mono tabular-nums text-right border border-sky-300 rounded-lg bg-white disabled:bg-slate-100"
                  aria-label="Total Learning Achievement"
                />
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={applyBulkLearningTotal}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer disabled:opacity-50 font-devanagari"
                >
                  सबै विद्यार्थीमा लागू
                </button>
              </div>
            </div>
          )}

          {/* Header Actions */}
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-slate-600">
                {canEdit
                  ? `Editable by ${userProfile?.displayName || 'Authorized Teacher'}`
                  : 'Read-Only Lock: Only the assigned Subject Teacher or Developer can edit.'}
              </p>
              {savedClassTermSheets.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <span>Saved in Ledger:</span>
                  {savedClassTermSheets.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setSelectedSubject(sh.subject)}
                      className={`px-2 py-0.5 rounded border font-devanagari cursor-pointer ${
                        sh.subject === selectedSubject
                          ? 'bg-[#0f2744] text-white border-[#0f2744]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {sh.subject}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('ledger')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-[#0f2744] rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> View Mark Ledger
              </button>
              {existingSheet?.isLocked && isDeveloper && (
                <button
                  onClick={() => void handleUnlock()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-amber-400 bg-amber-50 text-amber-900 rounded-lg cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" /> Unlock (Developer)
                </button>
              )}
              {canEdit && (
                <>
                  <button
                    disabled={saving}
                    onClick={() => void handleSave(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" /> Save & Sync Ledger
                  </button>
                  <button
                    disabled={saving}
                    onClick={() => void handleSave(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Lock className="w-3.5 h-3.5" /> Submit & Lock
                  </button>
                </>
              )}
            </div>
          </div>

          {classStudents.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">
              No students found in {selectedGrade}. Add students in Student Record.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Roll</th>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    {mode === 'cas' ? (
                      <>
                        <th className="px-3 py-3 font-semibold text-right font-devanagari">
                          कुल सिकाइ उपलब्धि
                          <span className="block text-[10px] font-normal text-slate-400">Total Learning</span>
                        </th>
                        <th className="px-3 py-3 font-semibold text-right font-devanagari">
                          प्राप्त सिकाइ उपलब्धि
                          <span className="block text-[10px] font-normal text-slate-400">Obtained Learning</span>
                        </th>
                        <th className="px-3 py-3 font-semibold text-right">
                          %
                        </th>
                        <th className="px-3 py-3 font-semibold font-devanagari">
                          CAS Level
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="px-4 py-3 font-semibold text-right">Theory (50)</th>
                        <th className="px-4 py-3 font-semibold text-right">Practical (50)</th>
                        <th className="px-4 py-3 font-semibold text-right">Total (100)</th>
                      </>
                    )}
                    <th className="px-4 py-3 font-semibold text-center">Grade</th>
                    <th className="px-4 py-3 font-semibold text-right">GPA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classStudents.map((stu) => {
                    const row = draftEntries[stu.id];
                    if (!row) return null;
                    const casPct =
                      mode === 'cas'
                        ? typeof row.casPercentage === 'number'
                          ? row.casPercentage
                          : row.total
                        : row.total;
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">{stu.rollNo}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {stu.fullName}
                          <span className="block text-[11px] font-mono text-slate-400 font-normal">
                            {stu.studentCode}
                            {stu.symbolNo ? ` · Sym: ${stu.symbolNo}` : ''}
                            {stu.registrationNo ? ` · Reg: ${stu.registrationNo}` : ''}
                          </span>
                        </td>
                        {mode === 'cas' ? (
                          <>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={1}
                                max={1000}
                                step="any"
                                disabled={!canEdit}
                                value={row.learningTotal ?? bulkLearningTotal}
                                onChange={(e) =>
                                  updateCasField(stu.id, 'learningTotal', Number(e.target.value))
                                }
                                className="w-20 px-2 py-1 text-right border border-slate-300 rounded font-mono tabular-nums disabled:bg-slate-100"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                max={row.learningTotal || 1000}
                                step="any"
                                disabled={!canEdit}
                                value={row.learningObtained ?? 0}
                                onChange={(e) =>
                                  updateCasField(stu.id, 'learningObtained', Number(e.target.value))
                                }
                                className="w-20 px-2 py-1 text-right border border-sky-300 bg-sky-50/40 rounded font-mono tabular-nums font-semibold disabled:bg-slate-100"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-[#0f2744]">
                              {casPct.toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5 text-xs font-devanagari text-slate-700">
                              {row.casLevel}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                disabled={!canEdit}
                                value={row.theory ?? 0}
                                onChange={(e) => updateMark(stu.id, 'theory', Number(e.target.value))}
                                className="w-20 px-2 py-1 text-right border border-slate-300 rounded font-mono tabular-nums disabled:bg-slate-100"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                disabled={!canEdit}
                                value={row.practical ?? 0}
                                onChange={(e) => updateMark(stu.id, 'practical', Number(e.target.value))}
                                className="w-20 px-2 py-1 text-right border border-slate-300 rounded font-mono tabular-nums disabled:bg-slate-100"
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#0f2744]">
                              {row.total}
                            </td>
                          </>
                        )}
                        <td className="px-4 py-2.5 text-center font-mono font-bold text-[#9f1239]">
                          {row.gradeLetter}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                          {row.gpa.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
