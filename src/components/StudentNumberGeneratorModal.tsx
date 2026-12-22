import React, { useMemo, useState } from 'react';
import { serverTimestamp, writeBatch } from 'firebase/firestore';
import { Sparkles, X } from 'lucide-react';
import { GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, handleFirestoreError, OperationType, schoolDoc } from '../lib/firebase';
import {
  generateRegistrationNo,
  generateStudentCode,
  generateStudentIemisNo,
  generateSymbolNo,
} from '../lib/studentCodes';
import { Student } from '../types/portal';

interface StudentNumberGeneratorModalProps {
  open: boolean;
  students: Student[];
  defaultGrade: string;
  onClose: () => void;
}

export function StudentNumberGeneratorModal({
  open,
  students,
  defaultGrade,
  onClose,
}: StudentNumberGeneratorModalProps) {
  const { schoolProfile, notify } = usePortal();
  const yearBs = schoolProfile.academicYearBs || '2083';
  const yr2 = yearBs.replace(/\D/g, '').slice(-2) || '83';
  const schoolIemis = schoolProfile.iemisCode || '';

  const [scopeGrade, setScopeGrade] = useState<string>(defaultGrade || 'All');
  const [onlyBlank, setOnlyBlank] = useState(true);
  const [genReg, setGenReg] = useState(true);
  const [genSym, setGenSym] = useState(true);
  const [genIemis, setGenIemis] = useState(true);
  const [genCode, setGenCode] = useState(false);

  const [regPrefix, setRegPrefix] = useState(`${schoolIemis || 'REG'}-${yr2}`);
  const [symStart, setSymStart] = useState('');
  const [iemisPrefix, setIemisPrefix] = useState(schoolIemis.replace(/\D/g, '') || '000000');
  const [saving, setSaving] = useState(false);

  const targets = useMemo(
    () =>
      students
        .filter((s) => scopeGrade === 'All' || s.grade === scopeGrade)
        .sort((a, b) => a.grade.localeCompare(b.grade) || a.rollNo - b.rollNo),
    [students, scopeGrade]
  );

  const previewItems = useMemo(() => {
    const startNum = Number(symStart.trim());
    const useSequence = symStart.trim().length > 0 && Number.isFinite(startNum) && startNum > 0;
    let seq = useSequence ? Math.round(startNum) : 0;

    return targets.map((s) => {
      const nextReg =
        genReg && (!onlyBlank || !s.registrationNo)
          ? generateRegistrationNo(schoolIemis, yearBs, s.grade, s.rollNo, regPrefix)
          : s.registrationNo || '';
      const shouldSetSym = genSym && (!onlyBlank || !s.symbolNo);
      const nextSym = shouldSetSym
        ? generateSymbolNo(yearBs, s.grade, s.rollNo, useSequence ? seq++ : undefined)
        : s.symbolNo || '';
      const nextIemis =
        genIemis && (!onlyBlank || !s.iemisStudentNo)
          ? generateStudentIemisNo(schoolIemis, yearBs, s.grade, s.rollNo, iemisPrefix)
          : s.iemisStudentNo || '';
      const nextCode =
        genCode && (!onlyBlank || !s.studentCode)
          ? generateStudentCode(yearBs, s.grade, s.rollNo)
          : s.studentCode;

      const changed =
        nextReg !== (s.registrationNo || '') ||
        nextSym !== (s.symbolNo || '') ||
        nextIemis !== (s.iemisStudentNo || '') ||
        nextCode !== s.studentCode;

      return { student: s, nextReg, nextSym, nextIemis, nextCode, changed };
    });
  }, [targets, genReg, genSym, genIemis, genCode, onlyBlank, regPrefix, symStart, iemisPrefix, schoolIemis, yearBs]);

  if (!open) return null;

  const changedCount = previewItems.filter((x) => x.changed).length;

  const handleApply = async () => {
    const updates = previewItems.filter((x) => x.changed);
    if (updates.length === 0) {
      notify('अपडेट गर्नुपर्ने कुनै खाली नम्बर भेटिएन।', 'info');
      return;
    }
    setSaving(true);
    try {
      const CHUNK = 350;
      for (let i = 0; i < updates.length; i += CHUNK) {
        const slice = updates.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const u of slice) {
          batch.update(schoolDoc('students', u.student.id), {
            studentCode: u.nextCode,
            registrationNo: u.nextReg,
            symbolNo: u.nextSym,
            iemisStudentNo: u.nextIemis,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      notify(`${updates.length} जना विद्यार्थीको नम्बर स्वतः Generate भयो!`, 'success');
      onClose();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'students');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#9f1239]" />
            <div>
              <h2 className="text-base font-bold text-slate-900 font-devanagari">
                Auto-Generate Registration / Symbol / IEMIS No.
              </h2>
              <p className="text-xs text-slate-500">
                कक्षा र रोल नं. अनुसार एकै क्लिकमा सबै विद्यार्थीको नम्बर बनाउनुहोस्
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
                कुन कक्षाको लागि? (Class Scope)
              </label>
              <select
                value={scopeGrade}
                onChange={(e) => setScopeGrade(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="All">सबै कक्षा ({students.length} विद्यार्थी)</option>
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g} ({students.filter((s) => s.grade === g).length})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyBlank}
                  onChange={(e) => setOnlyBlank(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0f2744]"
                />
                खाली भएका मात्र भर्नुहोस् (पुरानो नहटाउने — सुरक्षित)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={genReg}
                  onChange={(e) => setGenReg(e.target.checked)}
                  className="accent-[#0f2744]"
                />
                Registration No.
              </label>
              <input
                disabled={!genReg}
                value={regPrefix}
                onChange={(e) => setRegPrefix(e.target.value)}
                placeholder="Prefix e.g. 140120045-83"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono bg-white disabled:opacity-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={genSym}
                  onChange={(e) => setGenSym(e.target.checked)}
                  className="accent-[#0f2744]"
                />
                Symbol No.
              </label>
              <input
                disabled={!genSym}
                value={symStart}
                onChange={(e) => setSymStart(e.target.value.replace(/[^\d]/g, ''))}
                placeholder="Start No. (खाली = Auto)"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono bg-white disabled:opacity-50"
              />
            </div>
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={genIemis}
                  onChange={(e) => setGenIemis(e.target.checked)}
                  className="accent-[#0f2744]"
                />
                Student IEMIS No.
              </label>
              <input
                disabled={!genIemis}
                value={iemisPrefix}
                onChange={(e) => setIemisPrefix(e.target.value)}
                placeholder="School IEMIS prefix"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono bg-white disabled:opacity-50"
              />
            </div>
            <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={genCode}
                onChange={(e) => setGenCode(e.target.checked)}
                className="accent-[#0f2744]"
              />
              QR Student Code पनि मिलाउनुहोस् (VSP-{yearBs}-CCRR)
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              पूर्वदृश्य (Preview) — {changedCount} / {targets.length} विद्यार्थी अपडेट हुनेछन्
            </p>
            <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-56">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2 font-semibold">नाम / कक्षा</th>
                    <th className="px-3 py-2 font-semibold">Registration No.</th>
                    <th className="px-3 py-2 font-semibold">Symbol No.</th>
                    <th className="px-3 py-2 font-semibold">Student IEMIS No.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewItems.slice(0, 40).map((item) => (
                    <tr key={item.student.id} className={item.changed ? 'bg-amber-50/30' : ''}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900">{item.student.fullName}</p>
                        <p className="text-[10px] text-slate-500">
                          {item.student.grade} · Roll {item.student.rollNo}
                        </p>
                      </td>
                      <td className="px-3 py-2 font-mono">{item.nextReg || '—'}</td>
                      <td className="px-3 py-2 font-mono">{item.nextSym || '—'}</td>
                      <td className="px-3 py-2 font-mono">{item.nextIemis || '—'}</td>
                    </tr>
                  ))}
                  {previewItems.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-3 py-6 text-center text-slate-500">
                        कुनै विद्यार्थी छैन।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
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
            disabled={saving || changedCount === 0}
            onClick={() => void handleApply()}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {saving ? 'Generate हुँदैछ...' : `Generate & Save (${changedCount})`}
          </button>
        </div>
      </div>
    </div>
  );
}
