import React, { useEffect, useState } from 'react';
import { serverTimestamp, setDoc } from 'firebase/firestore';
import { Building2, Save, Upload } from 'lucide-react';
import { NEPAL_PROVINCES } from '../constants/school';
import { ModuleAccessToggleBar } from '../components/ModuleAccessToggleBar';
import { usePortal } from '../context/PortalContext';
import { handleFirestoreError, OperationType, schoolDoc } from '../lib/firebase';
import { compressImageFile } from '../lib/utils';
import { SchoolLevel, SchoolProfile } from '../types/portal';

const LEVELS: SchoolLevel[] = [
  'Basic (ECD-5)',
  'Basic (ECD-8)',
  'Secondary (1-10)',
  'Secondary (1-12)',
];

export function SchoolProfileModule() {
  const { schoolProfile, isAdminOrHead, user, notify } = usePortal();
  const [form, setForm] = useState<SchoolProfile>(schoolProfile);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(schoolProfile);
  }, [schoolProfile]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 360, 0.78);
      setForm((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      notify('School logo prepared. Click Save Profile to apply.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Logo upload failed.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdminOrHead) {
      notify('Only Head Teacher or Developer can update the school profile.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        schoolNameNp: form.schoolNameNp.trim(),
        schoolNameEn: form.schoolNameEn.trim(),
        province: form.province.trim(),
        district: form.district.trim(),
        palika: form.palika.trim(),
        ward: form.ward.trim(),
        iemisCode: form.iemisCode.trim(),
        schoolLevel: form.schoolLevel,
        establishedYear: form.establishedYear.trim(),
        headTeacherName: form.headTeacherName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        motto: form.motto.trim(),
        logoDataUrl: form.logoDataUrl || '',
        currentYearBs: form.currentYearBs.trim(),
        academicYearBs: form.academicYearBs.trim(),
        fiscalYearBs: form.fiscalYearBs.trim(),
        infrastructure: form.infrastructure,
        allowParentsLetterhead: Boolean(schoolProfile.allowParentsLetterhead),
        allowSmcPtaLetterhead: Boolean(schoolProfile.allowSmcPtaLetterhead),
        allowParentsSip: Boolean(schoolProfile.allowParentsSip),
        allowSmcPtaSip: Boolean(schoolProfile.allowSmcPtaSip),
        allowParentsStudents: Boolean(schoolProfile.allowParentsStudents),
        allowSmcPtaStudents: Boolean(schoolProfile.allowSmcPtaStudents),
        allowParentsCalendar: Boolean(schoolProfile.allowParentsCalendar),
        allowSmcPtaCalendar: Boolean(schoolProfile.allowSmcPtaCalendar),
        allowParentsCustomRecords: Boolean(schoolProfile.allowParentsCustomRecords),
        allowSmcPtaCustomRecords: Boolean(schoolProfile.allowSmcPtaCustomRecords),
        allowParentsLibrary: Boolean(schoolProfile.allowParentsLibrary),
        allowSmcPtaLibrary: Boolean(schoolProfile.allowSmcPtaLibrary),
        updatedBy: user?.uid || 'system',
        createdAt: schoolProfile.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(schoolDoc('schoolProfile', 'main'), payload, { merge: false });
      notify('School profile, year settings & infrastructure saved globally.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'schoolProfile/main');
    } finally {
      setSaving(false);
    }
  };

  const infraBoolFields: Array<{ key: keyof SchoolProfile['infrastructure']; label: string }> = [
    { key: 'hasOffice', label: 'Administrative Office (प्रशासनिक कक्ष)' },
    { key: 'hasLibrary', label: 'Library (पुस्तकालय)' },
    { key: 'hasScienceLab', label: 'Science Lab (विज्ञान प्रयोगशाला)' },
    { key: 'hasComputerLab', label: 'Computer Lab (कम्प्युटर प्रयोगशाला)' },
    { key: 'drinkingWater', label: 'Safe Drinking Water (खानेपानी)' },
    { key: 'menstrualHygiene', label: 'Menstrual Hygiene Facility (महिनावारी स्वच्छता)' },
    { key: 'disabilityFriendly', label: 'Disability-Friendly Ramps/Toilets (अपांगतामैत्री)' },
    { key: 'hasInternet', label: 'Internet Connectivity (इन्टरनेट सुविधा)' },
    { key: 'hasPlayground', label: 'Playground (खेलमैदान)' },
    { key: 'hasCompoundWall', label: 'Compound Wall (घेराबारा/पर्खाल)' },
  ];

  const infraNumFields: Array<{ key: keyof SchoolProfile['infrastructure']; label: string }> = [
    { key: 'rccBuildings', label: 'RCC Buildings (पक्की भवन)' },
    { key: 'semiPermanentBuildings', label: 'Semi-Permanent Buildings (अर्ध-पक्की)' },
    { key: 'totalClassrooms', label: 'Total Classrooms (कुल कक्षाकोठा)' },
    { key: 'boysToilets', label: 'Boys Toilets (छात्र शौचालय)' },
    { key: 'girlsToilets', label: 'Girls Toilets (छात्रा शौचालय)' },
    { key: 'workingComputers', label: 'Working Computers (चालु कम्प्युटर)' },
    { key: 'smartBoardProjector', label: 'Smart Boards / Projectors' },
  ];

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 1 · Master Institutional Setup</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            School Profile, IEMIS & Infrastructure
          </h1>
        </div>
        {isAdminOrHead && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save School Profile'}
          </button>
        )}
      </div>

      <div className="space-y-3 no-print">
        <ModuleAccessToggleBar moduleKey="letterhead" compact />
        <ModuleAccessToggleBar moduleKey="sip" compact />
        <ModuleAccessToggleBar moduleKey="students" compact />
        <ModuleAccessToggleBar moduleKey="calendar" compact />
        <ModuleAccessToggleBar moduleKey="custom_records" compact />
        <ModuleAccessToggleBar moduleKey="library" compact />
      </div>

      {/* Year Settings — Dynamic across entire portal */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">
          Global Year Settings (साल / शैक्षिक वर्ष / आर्थिक वर्ष)
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          Displayed dynamically across headers, letterheads, meeting minutes, SIP plans, and reports.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Current Year (साल)</label>
            <input
              type="text"
              required
              disabled={!isAdminOrHead}
              value={form.currentYearBs}
              onChange={(e) => setForm({ ...form, currentYearBs: e.target.value })}
              placeholder="e.g. 2083"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744] disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Academic Year (शैक्षिक वर्ष)</label>
            <input
              type="text"
              required
              disabled={!isAdminOrHead}
              value={form.academicYearBs}
              onChange={(e) => setForm({ ...form, academicYearBs: e.target.value })}
              placeholder="e.g. 2083"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744] disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Fiscal Year (आर्थिक वर्ष)</label>
            <input
              type="text"
              required
              disabled={!isAdminOrHead}
              value={form.fiscalYearBs}
              onChange={(e) => setForm({ ...form, fiscalYearBs: e.target.value })}
              placeholder="e.g. 2083/84"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744] disabled:bg-slate-50"
            />
          </div>
        </div>
      </section>

      {/* School Info & Logo */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-4">
            {form.logoDataUrl ? (
              <img
                src={form.logoDataUrl}
                alt="School Logo preview"
                className="w-16 h-16 rounded-xl object-cover border border-slate-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center border border-slate-200">
                <Building2 className="w-7 h-7" />
              </div>
            )}
            <div>
              <h2 className="text-base font-bold text-slate-900">School Identity & IEMIS</h2>
              <p className="text-xs text-slate-500">Upload official emblem or school logo (auto-compressed for fast printing)</p>
            </div>
          </div>
          {isAdminOrHead && (
            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0f2744] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Upload Logo
              <input type="file" accept="image/*" onChange={(e) => void handleLogoUpload(e)} className="hidden" />
            </label>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">School Name (Nepali)</label>
            <input
              type="text"
              required
              disabled={!isAdminOrHead}
              value={form.schoolNameNp}
              onChange={(e) => setForm({ ...form, schoolNameNp: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">School Name (English)</label>
            <input
              type="text"
              required
              disabled={!isAdminOrHead}
              value={form.schoolNameEn}
              onChange={(e) => setForm({ ...form, schoolNameEn: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">IEMIS Code</label>
            <input
              type="text"
              required
              disabled={!isAdminOrHead}
              value={form.iemisCode}
              onChange={(e) => setForm({ ...form, iemisCode: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">School Level</label>
            <select
              disabled={!isAdminOrHead}
              value={form.schoolLevel}
              onChange={(e) => setForm({ ...form, schoolLevel: e.target.value as SchoolLevel })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 bg-white"
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Province</label>
            <select
              disabled={!isAdminOrHead}
              value={form.province}
              onChange={(e) => setForm({ ...form, province: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 bg-white"
            >
              {NEPAL_PROVINCES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">District</label>
            <input
              type="text"
              disabled={!isAdminOrHead}
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Municipality / Rural Municipality (Palika)</label>
            <input
              type="text"
              disabled={!isAdminOrHead}
              value={form.palika}
              onChange={(e) => setForm({ ...form, palika: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Ward No.</label>
              <input
                type="text"
                disabled={!isAdminOrHead}
                value={form.ward}
                onChange={(e) => setForm({ ...form, ward: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Established Year</label>
              <input
                type="text"
                disabled={!isAdminOrHead}
                value={form.establishedYear}
                onChange={(e) => setForm({ ...form, establishedYear: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Head Teacher Name</label>
            <input
              type="text"
              disabled={!isAdminOrHead}
              value={form.headTeacherName}
              onChange={(e) => setForm({ ...form, headTeacherName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone</label>
              <input
                type="text"
                disabled={!isAdminOrHead}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Email</label>
              <input
                type="email"
                disabled={!isAdminOrHead}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
              />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">School Motto / Tagline</label>
            <input
              type="text"
              disabled={!isAdminOrHead}
              value={form.motto}
              onChange={(e) => setForm({ ...form, motto: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari disabled:bg-slate-50"
            />
          </div>
        </div>
      </section>

      {/* Infrastructure Setup */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">Physical Infrastructure (भौतिक पूर्वाधार)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically referenced when generating your School Improvement Plan (Module 3 SIP).
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {infraNumFields.map(({ key, label }) => (
            <div key={key}>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">{label}</label>
              <input
                type="number"
                min={0}
                max={500}
                disabled={!isAdminOrHead}
                value={Number(form.infrastructure[key] ?? 0)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    infrastructure: {
                      ...form.infrastructure,
                      [key]: Math.max(0, parseInt(e.target.value || '0', 10)),
                    },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums disabled:bg-slate-50"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
          {infraBoolFields.map(({ key, label }) => (
            <label
              key={key}
              className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <input
                type="checkbox"
                disabled={!isAdminOrHead}
                checked={Boolean(form.infrastructure[key])}
                onChange={(e) =>
                  setForm({
                    ...form,
                    infrastructure: {
                      ...form.infrastructure,
                      [key]: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-[#0f2744]"
              />
              <span className="text-sm text-slate-700">{label}</span>
            </label>
          ))}
        </div>
      </section>
    </form>
  );
}
