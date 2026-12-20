import React, { useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { GraduationCap, Printer, Search } from 'lucide-react';
import { GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db } from '../lib/firebase';
import { AttendanceMonth, MarkSheetRecord, Student } from '../types/portal';

export function ParentResultPortalModule() {
  const { schoolProfile, notify } = usePortal();
  const [grade, setGrade] = useState('Class 8');
  const [rollOrCode, setRollOrCode] = useState('');
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);

  const [result, setResult] = useState<{
    student: Student;
    subjects: Array<{
      subject: string;
      term: string;
      mode: string;
      theory?: number;
      practical?: number;
      casScore?: number;
      casLevel?: string;
      total: number;
      gradeLetter: string;
      gpa: number;
    }>;
    attendance: { present: number; absent: number; leave: number; pct: number };
  } | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    try {
      const [stuSnap, sheetSnap, attSnap] = await Promise.all([
        getDocs(query(collection(db, 'students'), where('visibility', '==', 'school'), limit(250))),
        getDocs(query(collection(db, 'markSheets'), where('visibility', '==', 'school'), limit(200))),
        getDocs(query(collection(db, 'attendance'), where('visibility', '==', 'school'), limit(300))),
      ]);

      const key = rollOrCode.trim().toLowerCase();
      const mob = mobile.trim();

      const stu = stuSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
        .find(
          (s) =>
            s.grade === grade &&
            (s.studentCode.toLowerCase() === key || String(s.rollNo) === key) &&
            (!s.guardianMobile || s.guardianMobile.replace(/\s+/g, '') === mob.replace(/\s+/g, ''))
        );

      if (!stu) {
        notify('No matching student found. Verify Class, Roll/ID, and registered parent mobile.', 'error');
        return;
      }

      const subjectRows = sheetSnap.docs
        .map((d) => d.data() as MarkSheetRecord)
        .filter((ms) => ms.grade === stu.grade && ms.entries && ms.entries[stu.id])
        .map((ms) => {
          const entry = ms.entries[stu.id];
          return {
            subject: ms.subject,
            term: ms.term,
            mode: ms.mode,
            theory: entry.theory,
            practical: entry.practical,
            casScore: entry.casScore,
            casLevel: entry.casLevel,
            total: entry.total,
            gradeLetter: entry.gradeLetter,
            gpa: entry.gpa,
          };
        });

      const attDocs = attSnap.docs
        .map((d) => d.data() as AttendanceMonth)
        .filter((a) => a.studentId === stu.id);
      let present = 0, absent = 0, leave = 0;
      for (const a of attDocs) {
        for (const v of Object.values(a.days || {})) {
          if (v === 'P') present++;
          if (v === 'A') absent++;
          if (v === 'L') leave++;
        }
      }
      const denom = present + absent + leave;
      setResult({
        student: stu,
        subjects: subjectRows,
        attendance: {
          present,
          absent,
          leave,
          pct: denom > 0 ? Math.round((present / denom) * 100) : 0,
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Lookup failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const avgGpa =
    result && result.subjects.length > 0
      ? result.subjects.reduce((acc, s) => acc + s.gpa, 0) / result.subjects.length
      : 0;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <p className="text-xs text-slate-500">Module 12 · Read-Only Parent Result Portal</p>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Online Result Check (नतिजा हेर्नुहोस्)
        </h1>
      </div>

      {/* Verification Form */}
      <form
        onSubmit={(e) => void handleLookup(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end no-print"
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
          <select value={grade} onChange={(e) => setGrade(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Roll No. or Student ID</label>
          <input
            required
            value={rollOrCode}
            onChange={(e) => setRollOrCode(e.target.value)}
            placeholder="e.g. 1 or HSS-2083-801"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Registered Parent Mobile</label>
          <input
            required
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="e.g. 9841223301"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0f2744] hover:bg-[#16365c] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50"
        >
          <Search className="w-4 h-4" />
          {loading ? 'Checking...' : 'Check Result'}
        </button>
      </form>

      {/* Read-Only Printable Grade Sheet */}
      {result ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 print-sheet space-y-6">
          <div className="flex items-start justify-between gap-4 border-b-2 border-[#0f2744] pb-5">
            <div>
              <p className="text-xs font-devanagari text-[#9f1239]">{schoolProfile.schoolNameNp}</p>
              <h2 className="text-xl font-bold text-slate-900">{schoolProfile.schoolNameEn}</h2>
              <p className="text-xs text-slate-600">
                Grade Sheet / CAS Progress Report (Read-Only) · Academic Year {schoolProfile.academicYearBs}
              </p>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#9f1239] text-white rounded-lg no-print cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-xs text-slate-500">Student Name</p>
              <p className="font-bold text-slate-900">{result.student.fullName}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Class / Roll No.</p>
              <p className="font-semibold text-slate-900 tabular-nums">{result.student.grade} · Roll {result.student.rollNo}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Student ID</p>
              <p className="font-mono font-semibold text-[#0f2744]">{result.student.studentCode}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Overall GPA</p>
              <p className="font-mono font-bold text-[#9f1239] text-lg tabular-nums">{result.subjects.length ? avgGpa.toFixed(2) : '—'}</p>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Term</th>
                  <th className="px-4 py-3 font-semibold text-right">Details</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold text-center">Grade</th>
                  <th className="px-4 py-3 font-semibold text-right">GPA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.subjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                      No subject marks have been entered for this student yet.
                    </td>
                  </tr>
                ) : (
                  result.subjects.map((row, idx) => (
                    <tr key={`${row.subject}_${idx}`}>
                      <td className="px-4 py-3 font-medium font-devanagari text-slate-900">{row.subject}</td>
                      <td className="px-4 py-3 text-slate-600 text-xs">{row.term}</td>
                      <td className="px-4 py-3 text-right text-xs font-mono text-slate-600">
                        {row.mode === 'cas'
                          ? `CAS ${row.casScore ?? 0} (${row.casLevel ?? ''})`
                          : `TH ${row.theory ?? 0} + PR ${row.practical ?? 0}`}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">{row.total}</td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-[#9f1239]">{row.gradeLetter}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.gpa.toFixed(1)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div>
              <p className="text-xs text-slate-500">Days Present (P)</p>
              <p className="text-lg font-bold text-emerald-700 font-mono tabular-nums">{result.attendance.present}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Days Absent (A)</p>
              <p className="text-lg font-bold text-rose-700 font-mono tabular-nums">{result.attendance.absent}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Approved Leave (L)</p>
              <p className="text-lg font-bold text-amber-700 font-mono tabular-nums">{result.attendance.leave}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Attendance Rate</p>
              <p className="text-lg font-bold text-[#0f2744] font-mono tabular-nums">{result.attendance.pct}%</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <GraduationCap className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">Enter student details above to view verified Read-Only Grade Sheet</p>
        </div>
      )}
    </div>
  );
}
