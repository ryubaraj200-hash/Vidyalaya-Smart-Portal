import React, { useEffect, useState } from 'react';
import { getDocs, limit, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  Download,
  Lock,
  Save,
  Unlock,
} from 'lucide-react';
import { GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { handleFirestoreError, OperationType, sanitizeDocId, schoolCol, schoolDoc } from '../lib/firebase';
import { exportRowsToCsv } from '../lib/utils';
import {
  ExamTerm,
  MarkSheetRecord,
  StaffRecord,
  Student,
  StudentMarkEntry,
} from '../types/portal';

const TERMS: ExamTerm[] = ['First Term', 'Second Term', 'Final Term'];

function calcNepalGrade(total: number): { grade: string; gpa: number; casLevel: string } {
  if (total >= 90) return { grade: 'A+', gpa: 4.0, casLevel: 'क (सर्वोत्कृष्ट)' };
  if (total >= 80) return { grade: 'A', gpa: 3.6, casLevel: 'ख (उत्कृष्ट)' };
  if (total >= 70) return { grade: 'B+', gpa: 3.2, casLevel: 'ख (राम्रो)' };
  if (total >= 60) return { grade: 'B', gpa: 2.8, casLevel: 'ग (सन्तोषजनक)' };
  if (total >= 50) return { grade: 'C+', gpa: 2.4, casLevel: 'ग (सुधारोन्मुख)' };
  if (total >= 40) return { grade: 'C', gpa: 2.0, casLevel: 'घ (सामान्य)' };
  if (total >= 35) return { grade: 'D', gpa: 1.6, casLevel: 'घ (आधारभूत)' };
  return { grade: 'NG', gpa: 0.0, casLevel: 'ङ (पुनः अभ्यास)' };
}

export function MarksEntryModule() {
  const { user, userProfile, isDeveloper, isAdminOrHead, allSubjects, schoolProfile, notify } = usePortal();
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [sheets, setSheets] = useState<MarkSheetRecord[]>([]);

  const [selectedGrade, setSelectedGrade] = useState('Class 8');
  const [selectedSubject, setSelectedSubject] = useState(allSubjects[2] || 'गणित (Mathematics)');
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>('First Term');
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

  const gradeNum = parseInt(selectedGrade.replace(/\D/g, '') || '0', 10);
  const mode: 'cas' | 'theory_practical' = gradeNum >= 1 && gradeNum <= 5 ? 'cas' : 'theory_practical';

  const sheetId = sanitizeDocId(
    `${selectedGrade}_${selectedSubject.slice(0, 18)}_${selectedTerm}_${schoolProfile.academicYearBs}`
  );
  const existingSheet = sheets.find((s) => s.id === sheetId);
  const classStudents = students.filter((s) => s.grade === selectedGrade);

  // Sync draft entries when sheet or class changes
  useEffect(() => {
    const next: Record<string, StudentMarkEntry> = {};
    for (const stu of classStudents) {
      const prev = existingSheet?.entries?.[stu.id];
      if (prev) {
        next[stu.id] = prev;
      } else {
        const res = calcNepalGrade(0);
        next[stu.id] = {
          studentId: stu.id,
          studentCode: stu.studentCode,
          studentName: stu.fullName,
          rollNo: stu.rollNo,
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
  }, [sheetId, existingSheet?.id, classStudents.length]);

  const isAssignedTeacher =
    !myTeacherRecord ||
    ((myTeacherRecord.teachingClasses || []).includes(selectedGrade) &&
      (myTeacherRecord.teachingSubjects || []).includes(selectedSubject));

  const canEdit =
    isDeveloper ||
    (!existingSheet?.isLocked && (isAdminOrHead || (Boolean(myTeacherRecord) && isAssignedTeacher)));

  const updateMark = (stuId: string, field: 'casScore' | 'theory' | 'practical', rawVal: number) => {
    if (!canEdit) return;
    const maxVal = field === 'casScore' ? 100 : 50;
    const val = Math.min(maxVal, Math.max(0, Number.isNaN(rawVal) ? 0 : rawVal));
    setDraftEntries((prev) => {
      const cur = prev[stuId];
      if (!cur) return prev;
      const updated = { ...cur, [field]: val };
      const total = mode === 'cas' ? (updated.casScore || 0) : (updated.theory || 0) + (updated.practical || 0);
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
      notify(lockAfter ? 'Marks submitted and locked permanently (Developer can unlock).' : 'Marks draft saved.', 'success');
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
          ? ['School IEMIS', 'Class', 'Subject', 'Term', 'Roll', 'Student Code', 'Student IEMIS', 'Registration No.', 'Symbol No.', 'Student Name', 'CAS Score', 'CAS Level', 'Grade', 'GPA']
          : ['School IEMIS', 'Class', 'Subject', 'Term', 'Roll', 'Student Code', 'Student IEMIS', 'Registration No.', 'Symbol No.', 'Student Name', 'Theory(50)', 'Practical(50)', 'Total(100)', 'Grade', 'GPA'];
      const rows = Object.values(draftEntries)
        .sort((a, b) => a.rollNo - b.rollNo)
        .map((e) => {
          const st = students.find((s) => s.id === e.studentId);
          return mode === 'cas'
            ? [schoolProfile.iemisCode, selectedGrade, selectedSubject, selectedTerm, e.rollNo, e.studentCode, st?.iemisStudentNo || '', st?.registrationNo || '', st?.symbolNo || '', e.studentName, e.casScore ?? 0, e.casLevel ?? '', e.gradeLetter, e.gpa]
            : [schoolProfile.iemisCode, selectedGrade, selectedSubject, selectedTerm, e.rollNo, e.studentCode, st?.iemisStudentNo || '', st?.registrationNo || '', st?.symbolNo || '', e.studentName, e.theory ?? 0, e.practical ?? 0, e.total, e.gradeLetter, e.gpa];
        });
      exportRowsToCsv(`IEMIS_Marks_${selectedGrade}_${selectedTerm}.csv`.replace(/\s+/g, '_'), headers, rows);
      notify('IEMIS Marks CSV exported.', 'success');
      return;
    }

    if (kind === 'students') {
      const rows = students.map((s) => [
        schoolProfile.iemisCode, s.studentCode, s.iemisStudentNo || '', s.registrationNo || '', s.symbolNo || '', s.fullName, s.fullNameNp || '', s.grade, s.rollNo, s.gender, s.caste, s.guardianName || '', s.guardianMobile || '',
      ]);
      exportRowsToCsv(`IEMIS_Students_${schoolProfile.academicYearBs}.csv`, ['School IEMIS', 'Code', 'Student IEMIS', 'Registration No.', 'Symbol No.', 'Name', 'Name (Nepali)', 'Grade', 'Roll', 'Gender', 'Caste', 'Guardian', 'Mobile'], rows);
      notify('IEMIS Student Records CSV exported.', 'success');
      return;
    }

    if (kind === 'teachers') {
      const rows = staffList
        .filter((s) => s.category === 'teacher')
        .map((t) => [
          schoolProfile.iemisCode, t.fullName, t.gender, t.caste, t.mobile, t.level || '', t.postType || '', t.sheetrollNo || '', t.licenseNo || '', t.qualification || '', (t.teachingClasses || []).join(';'), (t.teachingSubjects || []).join(';'),
        ]);
      exportRowsToCsv(`IEMIS_Teachers_${schoolProfile.academicYearBs}.csv`, ['IEMIS', 'Name', 'Gender', 'Caste', 'Mobile', 'Level', 'Post', 'PIS', 'License', 'Qualification', 'Classes', 'Subjects'], rows);
      notify('IEMIS Teacher Summary CSV exported.', 'success');
      return;
    }

    const demoSnap = await getDocs(query(schoolCol('studentDemographics'), where('visibility', '==', 'school'), limit(20)));
    const inf = schoolProfile.infrastructure;
    exportRowsToCsv(
      `IEMIS_Infrastructure_${schoolProfile.academicYearBs}.csv`,
      ['IEMIS', 'School', 'AY', 'FY', 'RCC Buildings', 'Semi Buildings', 'Classrooms', 'Computers', 'SmartBoards', 'Boys Toilets', 'Girls Toilets', 'Library', 'ScienceLab', 'ComputerLab', 'Internet', 'DisabilityFriendly', 'DemographicsRows'],
      [[schoolProfile.iemisCode, schoolProfile.schoolNameEn, schoolProfile.academicYearBs, schoolProfile.fiscalYearBs, inf.rccBuildings, inf.semiPermanentBuildings, inf.totalClassrooms, inf.workingComputers, inf.smartBoardProjector, inf.boysToilets, inf.girlsToilets, inf.hasLibrary ? 'Yes' : 'No', inf.hasScienceLab ? 'Yes' : 'No', inf.hasComputerLab ? 'Yes' : 'No', inf.hasInternet ? 'Yes' : 'No', inf.disabilityFriendly ? 'Yes' : 'No', demoSnap.size]]
    );
    notify('IEMIS Infrastructure CSV exported.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 11 · विषय शिक्षक अनलाइन अंक प्रविष्टि र IEMIS एक्सपोर्ट</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Marks Entry & Role-Based Result Lock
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

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
          <select value={selectedGrade} onChange={(e) => setSelectedGrade(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
            {availableGrades.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
          <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari">
            {availableSubjects.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Exam Term</label>
          <select value={selectedTerm} onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
            {TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>
        <div className="text-xs text-slate-600 pb-2">
          Mode: <strong className="text-[#0f2744]">{mode === 'cas' ? 'CAS (Class 1–5)' : 'Theory 50 + Practical 50'}</strong>
          {existingSheet?.isLocked && (
            <span className="ml-2 text-rose-700 font-semibold inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> LOCKED
            </span>
          )}
        </div>
      </div>

      {/* Sheet Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            {canEdit
              ? `Editable by ${userProfile?.displayName || 'Authorized Teacher'}`
              : 'Read-Only Lock: Only the assigned Subject Teacher or Developer can edit.'}
          </p>
          <div className="flex items-center gap-2">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> Save Draft
                </button>
                <button
                  disabled={saving}
                  onClick={() => void handleSave(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" /> Submit & Lock Marks
                </button>
              </>
            )}
          </div>
        </div>

        {classStudents.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            No students found in {selectedGrade}. Add students in Module 8.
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
                      <th className="px-4 py-3 font-semibold text-right">CAS Score (100)</th>
                      <th className="px-4 py-3 font-semibold">CAS Level</th>
                    </>
                  ) : (
                    <>
                      <th className="px-4 py-3 font-semibold text-right">Theory (50)</th>
                      <th className="px-4 py-3 font-semibold text-right">Practical (50)</th>
                    </>
                  )}
                  <th className="px-4 py-3 font-semibold text-right">Total (100)</th>
                  <th className="px-4 py-3 font-semibold text-center">Grade</th>
                  <th className="px-4 py-3 font-semibold text-right">GPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classStudents.map((stu) => {
                  const row = draftEntries[stu.id];
                  if (!row) return null;
                  return (
                    <tr key={stu.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">{stu.rollNo}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {stu.fullName}
                        <span className="block text-[11px] font-mono text-slate-400 font-normal">{stu.studentCode}</span>
                      </td>
                      {mode === 'cas' ? (
                        <>
                          <td className="px-4 py-2.5 text-right">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              disabled={!canEdit}
                              value={row.casScore ?? 0}
                              onChange={(e) => updateMark(stu.id, 'casScore', Number(e.target.value))}
                              className="w-20 px-2 py-1 text-right border border-slate-300 rounded font-mono tabular-nums disabled:bg-slate-100"
                            />
                          </td>
                          <td className="px-4 py-2.5 text-xs font-devanagari text-slate-700">{row.casLevel}</td>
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
                        </>
                      )}
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-[#0f2744]">{row.total}</td>
                      <td className="px-4 py-2.5 text-center font-mono font-bold text-[#9f1239]">{row.gradeLetter}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">{row.gpa.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
