import React, { useState } from 'react';
import { serverTimestamp, writeBatch } from 'firebase/firestore';
import { CheckCircle2, Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import { GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType, schoolDoc } from '../lib/firebase';
import {
  IEMIS_TEMPLATE_HEADERS,
  ParsedImportStudent,
  parseIemisStudentsCsv,
} from '../lib/studentCodes';
import { exportRowsToCsv } from '../lib/utils';
import { Student } from '../types/portal';

interface StudentIemisImportModalProps {
  open: boolean;
  existingStudents: Student[];
  defaultGrade: string;
  onClose: () => void;
}

export function StudentIemisImportModal({
  open,
  existingStudents,
  defaultGrade,
  onClose,
}: StudentIemisImportModalProps) {
  const { user, schoolProfile, notify } = usePortal();
  const [fallbackGrade, setFallbackGrade] = useState<string>(
    defaultGrade === 'All' ? 'Class 1' : defaultGrade
  );
  const [updateExisting, setUpdateExisting] = useState(true);
  const [parsed, setParsed] = useState<ParsedImportStudent[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const newCount = parsed.filter((p) => !p.matchedExistingId).length;
  const matchCount = parsed.filter((p) => Boolean(p.matchedExistingId)).length;

  const handleDownloadTemplate = () => {
    const yr = schoolProfile.academicYearBs || '2083';
    const sampleRows = [
      [
        `VSP-${yr}-0801`,
        `${schoolProfile.iemisCode || '140120045'}8308001`,
        `${schoolProfile.iemisCode || '140120045'}-83-08-001`,
        '8308001',
        'Aarav Rai',
        'आरभ राई',
        'Class 8',
        '1',
        'Boy',
        'Adibasi/Janajati',
        'Bikram Rai',
        '9841000001',
      ],
      [
        `VSP-${yr}-0802`,
        `${schoolProfile.iemisCode || '140120045'}8308002`,
        `${schoolProfile.iemisCode || '140120045'}-83-08-002`,
        '8308002',
        'Sita Tamang',
        'सीता तामाङ',
        'Class 8',
        '2',
        'Girl',
        'Adibasi/Janajati',
        'Prem Tamang',
        '9841000002',
      ],
    ];
    exportRowsToCsv(`IEMIS_Student_Import_Template_${yr}.csv`, IEMIS_TEMPLATE_HEADERS, sampleRows);
    notify('IEMIS Import नमुना CSV डाउनलोड भयो।', 'success');
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseIemisStudentsCsv(text, existingStudents, {
        schoolIemis: schoolProfile.iemisCode || '',
        yearBs: schoolProfile.academicYearBs || '2083',
        fallbackGrade,
      });
      setFileName(file.name);
      setParsed(result.items);
      setSkipped(result.skipped);
      if (result.items.length === 0) {
        notify('फाइलमा मान्य विद्यार्थी विवरण भेटिएन। कृपया नमुना CSV प्रयोग गर्नुहोस्।', 'error');
      }
    } catch {
      notify('CSV फाइल पढ्न सकिएन। UTF-8 CSV फाइल छान्नुहोस्।', 'error');
    }
  };

  const handleImport = async () => {
    if (!user || parsed.length === 0) return;
    const toProcess = parsed.filter((item) => !item.matchedExistingId || updateExisting);
    if (toProcess.length === 0) {
      notify('आयात गर्न कुनै नयाँ विद्यार्थी छैन।', 'info');
      return;
    }

    setImporting(true);
    try {
      const CHUNK = 350;
      let createdTotal = 0;
      let updatedTotal = 0;

      for (let i = 0; i < toProcess.length; i += CHUNK) {
        const slice = toProcess.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const item of slice) {
          if (item.matchedExistingId) {
            const existing = existingStudents.find((s) => s.id === item.matchedExistingId);
            if (!existing) continue;
            batch.update(schoolDoc('students', existing.id), {
              fullName: item.fullName || existing.fullName,
              fullNameNp: item.fullNameNp || existing.fullNameNp || '',
              grade: item.grade || existing.grade,
              rollNo: item.rollNo || existing.rollNo,
              gender: item.gender || existing.gender,
              caste: item.caste || existing.caste,
              guardianName: item.guardianName || existing.guardianName || '',
              guardianMobile: item.guardianMobile || existing.guardianMobile || '',
              registrationNo: item.registrationNo || existing.registrationNo || '',
              symbolNo: item.symbolNo || existing.symbolNo || '',
              iemisStudentNo: item.iemisStudentNo || existing.iemisStudentNo || '',
              academicYearBs: schoolProfile.academicYearBs || existing.academicYearBs || '',
              updatedAt: serverTimestamp(),
            });
            updatedTotal++;
          } else {
            const id = generateDocId('stu');
            batch.set(schoolDoc('students', id), {
              studentCode: item.studentCode,
              fullName: item.fullName,
              fullNameNp: item.fullNameNp || '',
              grade: item.grade,
              rollNo: item.rollNo,
              gender: item.gender,
              caste: item.caste,
              guardianName: item.guardianName || '',
              guardianMobile: item.guardianMobile || '',
              registrationNo: item.registrationNo || '',
              symbolNo: item.symbolNo || '',
              iemisStudentNo: item.iemisStudentNo || '',
              photoDataUrl: '',
              academicYearBs: schoolProfile.academicYearBs || '',
              createdBy: user.uid,
              visibility: 'school',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            createdTotal++;
          }
        }
        await batch.commit();
      }

      notify(
        `IEMIS आयात सम्पन्न: ${createdTotal} नयाँ थपियो${updatedTotal > 0 ? `, ${updatedTotal} अपडेट भयो` : ''}।`,
        'success'
      );
      setParsed([]);
      setFileName('');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'students');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold text-slate-900 font-devanagari">
                IEMIS / Excel CSV बाट विद्यार्थी आयात (Import)
              </h2>
              <p className="text-xs text-slate-500">
                Registration No., Symbol No., Student IEMIS No. सहित एकैपटक थप्नुहोस् वा अपडेट गर्नुहोस्
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                कक्षा नभएको खण्डमा डिफल्ट कक्षा (Fallback Grade)
              </label>
              <select
                value={fallbackGrade}
                onChange={(e) => setFallbackGrade(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                नमुना IEMIS CSV डाउनलोड
              </button>
            </div>
          </div>

          <label className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 rounded-xl cursor-pointer transition-colors">
            <Upload className="w-7 h-7 text-emerald-700" />
            <span className="text-sm font-semibold text-slate-800 font-devanagari">
              {fileName ? `छानिएको फाइल: ${fileName}` : 'IEMIS / Excel CSV फाइल छान्नुहोस् (.csv)'}
            </span>
            <span className="text-xs text-slate-500">
              Excel बाट Save As → CSV UTF-8 गरेर अपलोड गर्नुहोस्
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                e.target.value = '';
                void handleFileChange(f);
              }}
            />
          </label>

          {parsed.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-3 font-semibold">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    नयाँ विद्यार्थी: {newCount}
                  </span>
                  <span className="text-[#0f2744]">पहिले नै भएका (मिल्ने): {matchCount}</span>
                  {skipped > 0 && <span className="text-amber-700">छोडिएका: {skipped}</span>}
                </div>
                {matchCount > 0 && (
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={updateExisting}
                      onChange={(e) => setUpdateExisting(e.target.checked)}
                      className="rounded border-slate-300 accent-[#0f2744]"
                    />
                    मिल्ने विद्यार्थीको Reg/Sym/IEMIS अपडेट गर्नुहोस्
                  </label>
                )}
              </div>

              <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-60">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">स्थिति</th>
                      <th className="px-3 py-2 font-semibold">नाम</th>
                      <th className="px-3 py-2 font-semibold">कक्षा / रोल</th>
                      <th className="px-3 py-2 font-semibold">Reg No.</th>
                      <th className="px-3 py-2 font-semibold">Symbol No.</th>
                      <th className="px-3 py-2 font-semibold">IEMIS No.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsed.slice(0, 50).map((p, idx) => (
                      <tr key={`${p.studentCode}_${idx}`}>
                        <td className="px-3 py-2 font-semibold whitespace-nowrap">
                          {p.matchedExistingId ? (
                            <span className="text-[#0f2744]">{updateExisting ? 'Update' : 'Skip'}</span>
                          ) : (
                            <span className="text-emerald-700">New</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-900">
                          {p.fullName}
                          {p.fullNameNp && <span className="block text-[10px] text-slate-500 font-devanagari">{p.fullNameNp}</span>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                          {p.grade} · {p.rollNo}
                        </td>
                        <td className="px-3 py-2 font-mono">{p.registrationNo || '—'}</td>
                        <td className="px-3 py-2 font-mono">{p.symbolNo || '—'}</td>
                        <td className="px-3 py-2 font-mono">{p.iemisStudentNo || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsed.length > 50 && (
                <p className="text-[11px] text-slate-500">
                  पहिलो ५० जना देखाइएको छ — जम्मा {parsed.length} जना आयात हुनेछन्।
                </p>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
          >
            बन्द गर्नुहोस्
          </button>
          <button
            type="button"
            disabled={importing || parsed.length === 0}
            onClick={() => void handleImport()}
            className="px-5 py-2 text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50 cursor-pointer"
          >
            {importing ? 'आयात हुँदैछ...' : `आयात गर्नुहोस् (${newCount + (updateExisting ? matchCount : 0)})`}
          </button>
        </div>
      </div>
    </div>
  );
}
