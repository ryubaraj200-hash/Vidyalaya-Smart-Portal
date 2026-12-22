import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Lock,
  Pencil,
  Printer,
  X,
} from 'lucide-react';
import {
  buildClassLedger,
  formatNum,
  getEntryCasLearning,
  LedgerStudentRow,
} from '../lib/grading';
import { exportRowsToCsv } from '../lib/utils';
import { ExamTerm, MarkSheetRecord, SchoolProfile, Student } from '../types/portal';

interface ClassMarkLedgerProps {
  grade: string;
  term: ExamTerm;
  students: Student[];
  sheets: MarkSheetRecord[];
  schoolProfile: SchoolProfile;
  onEditSubject: (subject: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function ClassMarkLedger({
  grade,
  term,
  students,
  sheets,
  schoolProfile,
  onEditSubject,
  onNotify,
}: ClassMarkLedgerProps) {
  const [compactView, setCompactView] = useState(false);
  const [activeStudentRow, setActiveStudentRow] = useState<LedgerStudentRow | null>(null);

  const ledger = useMemo(
    () => buildClassLedger(students, sheets, grade, term),
    [students, sheets, grade, term]
  );

  const isCas = ledger.mode === 'cas';

  const handleExportLedgerCsv = () => {
    const headers: string[] = [
      'Rank',
      'Roll',
      'Student Code',
      'Student IEMIS',
      'Registration No.',
      'Symbol No.',
      'Student Name',
      'Name (Nepali)',
    ];

    for (const sub of ledger.subjects) {
      if (isCas) {
        headers.push(
          `${sub.subject} (Tot)`,
          `${sub.subject} (Obt)`,
          `${sub.subject} (%)`,
          `${sub.subject} (Grade)`,
          `${sub.subject} (GPA)`
        );
      } else {
        headers.push(
          `${sub.subject} (TH)`,
          `${sub.subject} (PR)`,
          `${sub.subject} (Total)`,
          `${sub.subject} (Grade)`,
          `${sub.subject} (GPA)`
        );
      }
    }

    if (isCas) {
      headers.push('Total Learning', 'Obtained Learning', 'Overall %', 'Final GPA', 'Final Grade', 'CAS Level');
    } else {
      headers.push('Grand Total', 'Full Marks', 'Overall %', 'Final GPA', 'Final Grade');
    }

    const rows = ledger.rows.map((row) => {
      const cols: (string | number)[] = [
        row.rank ?? '',
        row.student.rollNo,
        row.student.studentCode,
        row.student.iemisStudentNo || '',
        row.student.registrationNo || '',
        row.student.symbolNo || '',
        row.student.fullName,
        row.student.fullNameNp || '',
      ];
      for (const sub of ledger.subjects) {
        const entry = row.bySubject[sub.subject];
        if (!entry) {
          cols.push('', '', '', '', '');
          continue;
        }
        if (isCas) {
          const c = getEntryCasLearning(entry);
          cols.push(c.learningTotal, c.learningObtained, c.pct, entry.gradeLetter, entry.gpa);
        } else {
          cols.push(entry.theory ?? 0, entry.practical ?? 0, entry.total, entry.gradeLetter, entry.gpa);
        }
      }
      if (isCas) {
        cols.push(
          formatNum(row.learningTotalSum),
          formatNum(row.learningObtainedSum),
          row.overallPct,
          row.subjectsRecorded ? row.overallGpa.toFixed(2) : '',
          row.overallGrade,
          row.overallCasLevel
        );
      } else {
        cols.push(
          row.marksTotalSum,
          row.marksFullSum,
          row.overallPct,
          row.subjectsRecorded ? row.overallGpa.toFixed(2) : '',
          row.overallGrade
        );
      }
      return cols;
    });

    exportRowsToCsv(
      `MarkLedger_${grade}_${term}_${schoolProfile.academicYearBs}.csv`.replace(/\s+/g, '_'),
      headers,
      rows
    );
    onNotify('Mark Ledger CSV exported (ready for Excel).', 'success');
  };

  return (
    <div className="space-y-4">
      {/* Main Ledger Wrapper (hidden during print if individual grade sheet modal is open) */}
      <div className={activeStudentRow ? 'no-print space-y-4' : 'space-y-4'}>
        {/* Action Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0f2744]">
              <FileSpreadsheet className="w-4 h-4 text-[#9f1239]" />
              {grade} · {term} ({isCas ? 'CAS निरन्तर मूल्याङ्कन लेजर' : 'Theory + Practical लेजर'})
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={compactView}
                onChange={(e) => setCompactView(e.target.checked)}
                className="rounded border-slate-300"
              />
              Compact view
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportLedgerCsv}
              disabled={ledger.rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Ledger CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={ledger.rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" /> Print Ledger (Landscape)
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 no-print">
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Students</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">{ledger.stats.studentCount}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Subjects Saved</p>
            <p className="text-lg font-bold text-[#0f2744] font-mono tabular-nums">{ledger.stats.subjectCount}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Class Avg GPA</p>
            <p className="text-lg font-bold text-emerald-700 font-mono tabular-nums">
              {ledger.stats.evaluatedStudents ? ledger.stats.classAvgGpa.toFixed(2) : '—'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Highest GPA</p>
            <p className="text-lg font-bold text-[#9f1239] font-mono tabular-nums">
              {ledger.stats.evaluatedStudents ? ledger.stats.highestGpa.toFixed(2) : '—'}
            </p>
            <p className="text-[10px] text-slate-500 truncate">{ledger.stats.topperName}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
            <p className="text-[11px] text-slate-500">Passed / NG</p>
            <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
              <span className="text-emerald-700">{ledger.stats.passedCount}</span>
              <span className="text-slate-300 mx-1">/</span>
              <span className="text-rose-700">{ledger.stats.ngCount}</span>
            </p>
          </div>
        </div>

        {/* Printable Ledger Sheet */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden karya-a4-sheet">
          {/* Print Header */}
          <div className="hidden print:block px-4 pt-3 pb-2 border-b-2 border-[#0f2744] text-center">
            <p className="text-xs font-devanagari text-[#9f1239]">{schoolProfile.schoolNameNp}</p>
            <h2 className="text-lg font-bold text-slate-900">{schoolProfile.schoolNameEn}</h2>
            <p className="text-[11px] text-slate-700 font-devanagari">
              {schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS: {schoolProfile.iemisCode}
            </p>
            <p className="text-xs font-bold text-[#0f2744] mt-1 font-devanagari">
              {isCas
                ? `निरन्तर मूल्याङ्कन (CAS) मार्क लेजर — ${grade} · ${term} (${schoolProfile.academicYearBs})`
                : `परीक्षा मार्क लेजर (Mark Ledger) — ${grade} · ${term} (${schoolProfile.academicYearBs})`}
            </p>
          </div>

          {ledger.rows.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">
              No students found in {grade}. Add students in Student Record first.
            </p>
          ) : ledger.subjects.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">
                No saved marks found for {grade} ({term}) yet.
              </p>
              <p className="text-xs text-slate-500 font-devanagari">
                पहिले “Marks / CAS Entry” ट्याबमा गएर विषयअनुसार अंक सुरक्षित गर्नुहोस्, त्यसपछि यहाँ स्वतः GPA सहित मार्क लेजर बन्नेछ।
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="px-2.5 py-2.5 font-semibold border-r border-slate-200 sticky left-0 bg-slate-50 z-10 w-10">
                      Roll
                    </th>
                    <th className="px-3 py-2.5 font-semibold border-r border-slate-200 sticky left-10 bg-slate-50 z-10 min-w-[140px]">
                      Student Name
                    </th>
                    {ledger.subjects.map((sub) => (
                      <th
                        key={sub.subject}
                        className="px-2 py-2 font-semibold text-center border-r border-slate-200 min-w-[96px]"
                      >
                        <button
                          type="button"
                          onClick={() => onEditSubject(sub.subject)}
                          className="group inline-flex flex-col items-center gap-0.5 hover:text-[#9f1239] cursor-pointer font-devanagari"
                          title={`Click to edit ${sub.subject}`}
                        >
                          <span className="inline-flex items-center gap-1 leading-tight">
                            {sub.subject}
                            {sub.isLocked ? (
                              <Lock className="w-2.5 h-2.5 text-rose-600 no-print" />
                            ) : (
                              <Pencil className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 text-[#9f1239] no-print" />
                            )}
                          </span>
                          {isCas && (
                            <span className="text-[10px] font-normal text-slate-500 font-mono">
                              Tot: {formatNum(sub.defaultLearningTotal)}
                            </span>
                          )}
                        </button>
                      </th>
                    ))}
                    <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-200 bg-slate-100/70 min-w-[80px]">
                      {isCas ? 'Obt / Tot' : 'Total'}
                    </th>
                    <th className="px-2.5 py-2.5 font-semibold text-right border-r border-slate-200 bg-slate-100/70">
                      %
                    </th>
                    <th className="px-2.5 py-2.5 font-semibold text-right border-r border-slate-200 bg-slate-100/70">
                      GPA
                    </th>
                    <th className="px-2.5 py-2.5 font-semibold text-center border-r border-slate-200 bg-slate-100/70">
                      Grade
                    </th>
                    <th className="px-2 py-2.5 font-semibold text-center border-r border-slate-200 bg-slate-100/70">
                      Rank
                    </th>
                    <th className="px-2.5 py-2.5 font-semibold text-center no-print min-w-[90px]">
                      Sheet
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledger.rows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50">
                      <td className="px-2.5 py-2 font-mono tabular-nums text-slate-500 border-r border-slate-100 sticky left-0 bg-white">
                        {row.student.rollNo}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-100 sticky left-10 bg-white">
                        <p className="font-semibold text-slate-900 leading-tight">
                          {row.student.fullName}
                        </p>
                        {(row.student.symbolNo || row.student.registrationNo) && (
                          <p className="text-[10px] font-mono text-slate-400">
                            {row.student.symbolNo ? `Sym: ${row.student.symbolNo}` : ''}
                            {row.student.symbolNo && row.student.registrationNo ? ' · ' : ''}
                            {row.student.registrationNo ? `Reg: ${row.student.registrationNo}` : ''}
                          </p>
                        )}
                      </td>
                      {ledger.subjects.map((sub) => {
                        const entry = row.bySubject[sub.subject];
                        if (!entry) {
                          return (
                            <td key={sub.subject} className="px-2 py-2 text-center text-slate-300 border-r border-slate-100">
                              —
                            </td>
                          );
                        }
                        if (isCas) {
                          const c = getEntryCasLearning(entry);
                          return (
                            <td key={sub.subject} className="px-2 py-1.5 text-center border-r border-slate-100">
                              <div className="font-mono tabular-nums font-semibold text-slate-900">
                                {formatNum(c.learningObtained)}/{formatNum(c.learningTotal)}
                              </div>
                              {!compactView && (
                                <div className="text-[10px] font-mono tabular-nums text-slate-500">
                                  {c.pct.toFixed(1)}% · <span className="font-bold text-[#9f1239]">{entry.gradeLetter}</span> ({entry.gpa.toFixed(1)})
                                </div>
                              )}
                              {compactView && (
                                <div className="text-[10px] font-mono font-bold text-[#9f1239]">
                                  {entry.gradeLetter} · {entry.gpa.toFixed(1)}
                                </div>
                              )}
                            </td>
                          );
                        }
                        return (
                          <td key={sub.subject} className="px-2 py-1.5 text-center border-r border-slate-100">
                            <div className="font-mono tabular-nums font-semibold text-slate-900">
                              {entry.total}
                            </div>
                            {!compactView && (
                              <div className="text-[10px] font-mono tabular-nums text-slate-500">
                                {entry.theory ?? 0}+{entry.practical ?? 0} · <span className="font-bold text-[#9f1239]">{entry.gradeLetter}</span> ({entry.gpa.toFixed(1)})
                              </div>
                            )}
                            {compactView && (
                              <div className="text-[10px] font-mono font-bold text-[#9f1239]">
                                {entry.gradeLetter} · {entry.gpa.toFixed(1)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-2.5 py-2 text-center font-mono tabular-nums font-semibold text-[#0f2744] border-r border-slate-200 bg-slate-50/70">
                        {row.subjectsRecorded
                          ? isCas
                            ? `${formatNum(row.learningObtainedSum)}/${formatNum(row.learningTotalSum)}`
                            : `${formatNum(row.marksTotalSum)}/${row.marksFullSum}`
                          : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200 bg-slate-50/70">
                        {row.subjectsRecorded ? `${row.overallPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-[#0f2744] border-r border-slate-200 bg-slate-50/70">
                        {row.subjectsRecorded ? row.overallGpa.toFixed(2) : '—'}
                      </td>
                      <td
                        className={`px-2.5 py-2 text-center font-mono font-bold border-r border-slate-200 bg-slate-50/70 ${
                          row.overallGrade === 'NG' || row.hasNg ? 'text-rose-700' : 'text-[#9f1239]'
                        }`}
                      >
                        {row.overallGrade}
                      </td>
                      <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-slate-700 border-r border-slate-200 bg-slate-50/70">
                        {row.rank ?? '—'}
                      </td>
                      <td className="px-2.5 py-2 text-center no-print">
                        <button
                          type="button"
                          disabled={row.subjectsRecorded === 0}
                          onClick={() => setActiveStudentRow(row)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-slate-300 bg-white hover:bg-[#0f2744] hover:text-white rounded cursor-pointer disabled:opacity-40"
                        >
                          <Printer className="w-3 h-3" /> Grade Sheet
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Print Signature Footer */}
          <div className="hidden print:grid grid-cols-3 gap-8 pt-10 pb-3 px-6 text-center text-xs text-slate-700 font-devanagari">
            <div>
              <div className="border-t border-slate-500 pt-1">तयार गर्ने (Class Teacher)</div>
            </div>
            <div>
              <div className="border-t border-slate-500 pt-1">परीक्षा संयोजक (Exam Coordinator)</div>
            </div>
            <div>
              <div className="border-t border-slate-500 pt-1">प्रधानाध्यापक (Head Teacher)</div>
            </div>
          </div>
        </div>
      </div>

      {/* Individual Student Printable Grade Sheet Modal */}
      {activeStudentRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl p-6 sm:p-8 space-y-5 shadow-2xl print-sheet my-auto">
            <div className="flex items-start justify-between gap-4 no-print">
              <p className="text-xs font-semibold text-slate-500">
                Individual {isCas ? 'CAS Progress Report / Grade Sheet' : 'Grade Sheet'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStudentRow(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Official School Header */}
            <div className="flex items-center justify-center gap-4 border-b-2 border-[#0f2744] pb-4 text-center">
              {schoolProfile.logoDataUrl && (
                <img
                  src={schoolProfile.logoDataUrl}
                  alt="School Logo"
                  className="w-14 h-14 object-contain"
                />
              )}
              <div>
                <p className="text-xs font-devanagari font-semibold text-[#9f1239]">
                  {schoolProfile.schoolNameNp}
                </p>
                <h2 className="text-xl font-bold text-slate-900">{schoolProfile.schoolNameEn}</h2>
                <p className="text-xs text-slate-600 font-devanagari">
                  {schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS: {schoolProfile.iemisCode}
                </p>
                <p className="text-xs font-bold text-[#0f2744] mt-1 font-devanagari">
                  {isCas
                    ? `निरन्तर मूल्याङ्कन (CAS) प्रगति विवरण / Grade Sheet · ${term} (${schoolProfile.academicYearBs})`
                    : `ग्रेडसिट (Grade Sheet) · ${term} (${schoolProfile.academicYearBs})`}
                </p>
              </div>
            </div>

            {/* Student Metadata */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5">
              <div>
                <p className="text-slate-500">Student Name</p>
                <p className="font-bold text-slate-900">{activeStudentRow.student.fullName}</p>
                {activeStudentRow.student.fullNameNp && (
                  <p className="font-devanagari text-slate-600">{activeStudentRow.student.fullNameNp}</p>
                )}
              </div>
              <div>
                <p className="text-slate-500">Class / Roll No.</p>
                <p className="font-semibold text-slate-900 tabular-nums">
                  {grade} · Roll {activeStudentRow.student.rollNo}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Student ID / IEMIS</p>
                <p className="font-mono font-semibold text-[#0f2744]">
                  {activeStudentRow.student.studentCode}
                </p>
                {activeStudentRow.student.iemisStudentNo && (
                  <p className="font-mono text-[11px] text-slate-600">
                    IEMIS: {activeStudentRow.student.iemisStudentNo}
                  </p>
                )}
              </div>
              <div>
                <p className="text-slate-500">Reg. / Symbol No.</p>
                <p className="font-mono font-semibold text-slate-900">
                  {activeStudentRow.student.registrationNo || '—'}
                </p>
                <p className="font-mono text-[11px] text-slate-600">
                  Sym: {activeStudentRow.student.symbolNo || '—'}
                </p>
              </div>
            </div>

            {/* Subject Table */}
            <div className="overflow-x-auto border border-slate-300 rounded-lg">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-300">
                  <tr>
                    <th className="px-3 py-2 font-semibold border-r border-slate-200 w-10">S.N.</th>
                    <th className="px-3 py-2 font-semibold border-r border-slate-200">Subject (विषय)</th>
                    {isCas ? (
                      <>
                        <th className="px-3 py-2 font-semibold text-right border-r border-slate-200">
                          Total Learning
                        </th>
                        <th className="px-3 py-2 font-semibold text-right border-r border-slate-200">
                          Obtained
                        </th>
                        <th className="px-3 py-2 font-semibold text-right border-r border-slate-200">
                          %
                        </th>
                        <th className="px-3 py-2 font-semibold border-r border-slate-200">
                          CAS Level
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2 font-semibold text-right border-r border-slate-200">TH (50)</th>
                        <th className="px-3 py-2 font-semibold text-right border-r border-slate-200">PR (50)</th>
                        <th className="px-3 py-2 font-semibold text-right border-r border-slate-200">Total</th>
                      </>
                    )}
                    <th className="px-3 py-2 font-semibold text-center border-r border-slate-200">Grade</th>
                    <th className="px-3 py-2 font-semibold text-right">GPA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ledger.subjects.map((sub, idx) => {
                    const entry = activeStudentRow.bySubject[sub.subject];
                    if (!entry) return null;
                    const c = isCas ? getEntryCasLearning(entry) : null;
                    return (
                      <tr key={sub.subject}>
                        <td className="px-3 py-2 font-mono text-slate-500 border-r border-slate-200">
                          {idx + 1}
                        </td>
                        <td className="px-3 py-2 font-medium font-devanagari text-slate-900 border-r border-slate-200">
                          {sub.subject}
                        </td>
                        {isCas && c ? (
                          <>
                            <td className="px-3 py-2 text-right font-mono tabular-nums border-r border-slate-200">
                              {formatNum(c.learningTotal)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold border-r border-slate-200">
                              {formatNum(c.learningObtained)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums border-r border-slate-200">
                              {c.pct.toFixed(1)}%
                            </td>
                            <td className="px-3 py-2 font-devanagari border-r border-slate-200">
                              {entry.casLevel}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-2 text-right font-mono tabular-nums border-r border-slate-200">
                              {entry.theory ?? 0}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums border-r border-slate-200">
                              {entry.practical ?? 0}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold border-r border-slate-200">
                              {entry.total}
                            </td>
                          </>
                        )}
                        <td className="px-3 py-2 text-center font-mono font-bold text-[#9f1239] border-r border-slate-200">
                          {entry.gradeLetter}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold">
                          {entry.gpa.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-slate-300 font-bold text-slate-900">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5 text-right border-r border-slate-200">
                      Overall / Summary
                    </td>
                    {isCas ? (
                      <>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums border-r border-slate-200">
                          {formatNum(activeStudentRow.learningTotalSum)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums border-r border-slate-200">
                          {formatNum(activeStudentRow.learningObtainedSum)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums border-r border-slate-200">
                          {activeStudentRow.overallPct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 font-devanagari text-[11px] border-r border-slate-200">
                          {activeStudentRow.overallCasLevel}
                        </td>
                      </>
                    ) : (
                      <>
                        <td colSpan={2} className="px-3 py-2.5 text-right font-mono text-slate-500 border-r border-slate-200">
                          Full: {activeStudentRow.marksFullSum}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums border-r border-slate-200">
                          {formatNum(activeStudentRow.marksTotalSum)} ({activeStudentRow.overallPct.toFixed(1)}%)
                        </td>
                      </>
                    )}
                    <td className="px-3 py-2.5 text-center font-mono text-[#9f1239] border-r border-slate-200">
                      {activeStudentRow.overallGrade}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#0f2744]">
                      {activeStudentRow.overallGpa.toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Position / Rank:{' '}
                <strong className="font-mono text-slate-900">
                  {activeStudentRow.rank ?? '—'}
                </strong>{' '}
                of {ledger.stats.evaluatedStudents} evaluated
              </span>
              <span className="font-devanagari">
                {activeStudentRow.hasNg ? 'नोट: पुनः अभ्यास/मूल्याङ्कन आवश्यक (NG)।' : 'प्रस्तुत प्रगति सन्तोषजनक छ।'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-10 text-center text-xs text-slate-700 font-devanagari">
              <div className="border-t border-slate-500 pt-1">कक्षा शिक्षक (Class Teacher)</div>
              <div className="border-t border-slate-500 pt-1">अभिभावक (Guardian)</div>
              <div className="border-t border-slate-500 pt-1">प्रधानाध्यापक (Head Teacher)</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
