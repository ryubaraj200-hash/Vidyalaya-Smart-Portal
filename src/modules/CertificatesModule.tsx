import React, { useEffect, useState } from 'react';
import { Award, Printer, Save, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { GRADE_LEVELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { limit } from '../lib/utils';
import { CertificateType, IssuedCertificate } from '../types/portal';

const CERT_TITLES: Record<CertificateType, { np: string; en: string }> = {
  character: { np: 'चरित्र प्रमाणपत्र', en: 'CHARACTER CERTIFICATE' },
  transfer: { np: 'स्थानान्तरण प्रमाणपत्र (TC)', en: 'TRANSFER CERTIFICATE (TC)' },
  recommendation: { np: 'सिफारिस पत्र', en: 'RECOMMENDATION LETTER' },
  appreciation: { np: 'प्रशंसापत्र', en: 'CERTIFICATE OF APPRECIATION' },
};

export function CertificatesModule() {
  const { user, isStaff, schoolProfile, notify } = usePortal();

  const [issuedList, setIssuedList] = useState<IssuedCertificate[]>([]);
  const [certType, setCertType] = useState<CertificateType>('character');
  const [language, setLanguage] = useState<'np' | 'en'>('np');
  const [studentName, setStudentName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [grade, setGrade] = useState(GRADE_LEVELS[0]);
  const [dobBs, setDobBs] = useState('');
  const [rollOrRegNo, setRollOrRegNo] = useState('');
  const [conduct, setConduct] = useState('उत्कृष्ट / Excellent');
  const [reasonOrAchievement, setReasonOrAchievement] = useState('');
  const [issueDateBs, setIssueDateBs] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isStaff) return;
    return onSnapshot(
      query(collection(db, 'issuedCertificates'), where('visibility', '==', 'school'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IssuedCertificate, 'id'>) }));
        items.sort((a, b) => (b.serialNo || '').localeCompare(a.serialNo || ''));
        setIssuedList(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'issuedCertificates')
    );
  }, [isStaff]);

  if (!isStaff) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <Award className="w-10 h-10 text-slate-300 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 font-devanagari">
          डिजिटल प्रमाणपत्र र TC (Staff Access Only)
        </h2>
        <p className="text-sm text-slate-600">प्रमाणपत्र जारी गर्न शिक्षक/प्रशासन लगइन चाहिन्छ।</p>
      </div>
    );
  }

  const serialNo = `CERT-${String(issuedList.length + 1).padStart(4, '0')}`;

  const handleSaveAndPrint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentName.trim()) return;
    setSaving(true);
    try {
      const id = generateDocId('cert');
      await setDoc(doc(db, 'issuedCertificates', id), {
        serialNo,
        certType,
        language,
        studentName: studentName.trim().slice(0, 160),
        guardianName: guardianName.trim().slice(0, 160),
        grade,
        dobBs: dobBs.trim().slice(0, 40),
        rollOrRegNo: rollOrRegNo.trim().slice(0, 60),
        conduct: conduct.trim().slice(0, 120),
        reasonOrAchievement: reasonOrAchievement.trim().slice(0, 500),
        issueDateBs: issueDateBs.trim().slice(0, 40),
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('प्रमाणपत्र दर्ता भयो — प्रिन्ट गर्न तयार छ।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'issuedCertificates');
    } finally {
      setSaving(false);
    }
  };

  const loadFromHistory = (c: IssuedCertificate) => {
    setCertType(c.certType);
    setLanguage(c.language);
    setStudentName(c.studentName);
    setGuardianName(c.guardianName);
    setGrade(c.grade);
    setDobBs(c.dobBs || '');
    setRollOrRegNo(c.rollOrRegNo || '');
    setConduct(c.conduct);
    setReasonOrAchievement(c.reasonOrAchievement || '');
    setIssueDateBs(c.issueDateBs);
  };

  const renderBodyText = () => {
    const sName = studentName || '____________________';
    const gName = guardianName || '____________________';
    const dt = issueDateBs || schoolProfile.currentYearBs;

    if (language === 'np') {
      if (certType === 'character') {
        return `प्रमाणित गरिन्छ कि श्री/सुश्री ${sName}, अभिभावक ${gName}, जन्म मिति ${dobBs || '________'}, यस विद्यालयको ${grade} मा अध्ययनरत नियमित विद्यार्थी हुन्। निजको विद्यालय बसाइँ अवधिमा आचरण तथा चरित्र ${conduct} रहेको व्यहोरा प्रमाणित गरिन्छ।`;
      }
      if (certType === 'transfer') {
        return `प्रमाणित गरिन्छ कि श्री/सुश्री ${sName}, अभिभावक ${gName}, दर्ता/रोल नं. ${rollOrRegNo || '________'}, जन्म मिति ${dobBs || '________'}, यस विद्यालयमा ${grade} सम्म अध्ययन गरी ${reasonOrAchievement || 'अभिभावकको अनुरोधमा'} यस विद्यालयबाट मिति ${dt} मा स्थानान्तरण (TC) प्रदान गरिएको छ। निजको चरित्र ${conduct} रहेको छ।`;
      }
      if (certType === 'recommendation') {
        return `यसै पत्रद्वारा श्री/सुश्री ${sName}, अभिभावक ${gName}, ${grade} का विद्यार्थीलाई ${reasonOrAchievement || 'उच्च शिक्षा / छात्रवृत्ति / अवसर'} को लागि सहर्ष सिफारिस गरिन्छ। निजको अनुशासन तथा अध्ययन स्तर ${conduct} रहेको छ।`;
      }
      return `श्री/सुश्री ${sName} (${grade}) ले ${reasonOrAchievement || 'शैक्षिक तथा अतिरिक्त क्रियाकलापमा उत्कृष्ट प्रदर्शन'} गर्नुभएकोमा विद्यालय परिवार हार्दिक बधाई तथा उज्ज्वल भविष्यको कामना गर्दै यो प्रशंसापत्र प्रदान गर्दछ।`;
    }

    if (certType === 'character') {
      return `This is to certify that Mr./Ms. ${sName}, son/daughter/ward of ${gName}, Date of Birth ${dobBs || '________'}, is a bonafide student of Grade ${grade} at ${schoolProfile.schoolNameEn}. During their stay at this school, their moral character and conduct have been found to be ${conduct}.`;
    }
    if (certType === 'transfer') {
      return `This is to certify that Mr./Ms. ${sName}, ward of ${gName}, Roll/Reg No. ${rollOrRegNo || '________'}, Date of Birth ${dobBs || '________'}, has studied at this school up to ${grade}. Upon ${reasonOrAchievement || 'guardian request'}, this Transfer Certificate is issued on ${dt}. Conduct: ${conduct}.`;
    }
    if (certType === 'recommendation') {
      return `I am pleased to recommend Mr./Ms. ${sName}, ward of ${gName}, student of ${grade}, for ${reasonOrAchievement || 'higher studies, scholarship, or future opportunities'}. Throughout their academic period, their conduct and performance have been ${conduct}.`;
    }
    return `This Certificate of Appreciation is proudly awarded to Mr./Ms. ${sName} (${grade}) in recognition of ${reasonOrAchievement || 'outstanding academic and co-curricular excellence'}. We wish them continued success.`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            डिजिटल प्रमाणपत्र र TC (Certificates)
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            चरित्र, स्थानान्तरण (TC), सिफारिस र प्रशंसापत्र — नेपाली / अंग्रेजीमा १ क्लिक प्रिन्ट
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer"
        >
          <Printer className="w-4 h-4" /> Print Certificate (A4)
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={(e) => void handleSaveAndPrint(e)}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 no-print"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">प्रमाणपत्र प्रकार</label>
              <select
                value={certType}
                onChange={(e) => setCertType(e.target.value as CertificateType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="character">चरित्र (Character)</option>
                <option value="transfer">स्थानान्तरण (TC)</option>
                <option value="recommendation">सिफारिस (Recommendation)</option>
                <option value="appreciation">प्रशंसापत्र (Appreciation)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">भाषा (Language)</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'np' | 'en')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="np">नेपाली</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>

          <input required placeholder="विद्यार्थीको नाम (Student Name) *" value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
          <input placeholder="अभिभावकको नाम (Guardian Name)" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />

          <div className="grid grid-cols-2 gap-2">
            <select value={grade} onChange={(e) => setGrade(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              {GRADE_LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <input placeholder="जन्म मिति (BS)" value={dobBs} onChange={(e) => setDobBs(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
            <input placeholder="रोल / दर्ता नं." value={rollOrRegNo} onChange={(e) => setRollOrRegNo(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            <input placeholder="जारी मिति (BS)" value={issueDateBs} onChange={(e) => setIssueDateBs(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
          </div>

          <input placeholder="आचरण / स्तर (Conduct)" value={conduct} onChange={(e) => setConduct(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
          <textarea
            rows={2}
            placeholder="कारण / उपलब्धि / थप विवरण"
            value={reasonOrAchievement}
            onChange={(e) => setReasonOrAchievement(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'रेकर्ड सेभ गर्नुहोस्'}
          </button>
        </form>

        {/* Live Printable A4 Preview */}
        <section className="lg:col-span-7 bg-white border-4 border-double border-[#0f2744] rounded-xl p-8 sm:p-10 space-y-6 shadow-sm">
          <div className="flex items-center justify-between text-xs text-slate-600 font-mono">
            <span>Serial: {serialNo}</span>
            <span>Date: {issueDateBs}</span>
          </div>

          <div className="text-center space-y-1 border-b-2 border-[#9f1239] pb-4">
            {schoolProfile.logoDataUrl && (
              <img src={schoolProfile.logoDataUrl} alt="School Logo" className="w-16 h-16 mx-auto object-cover rounded-full border border-slate-200 mb-2" />
            )}
            <h2 className="text-2xl font-bold text-[#0f2744] font-devanagari">
              {language === 'np' ? schoolProfile.schoolNameNp : schoolProfile.schoolNameEn}
            </h2>
            <p className="text-xs text-slate-600">
              {schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS: {schoolProfile.iemisCode}
            </p>
            <p className="inline-block mt-3 px-4 py-1 text-sm font-bold tracking-wide text-white bg-[#9f1239] rounded font-devanagari">
              {language === 'np' ? CERT_TITLES[certType].np : CERT_TITLES[certType].en}
            </p>
          </div>

          <p className="text-base leading-loose text-slate-800 text-justify font-devanagari py-6">
            {renderBodyText()}
          </p>

          <div className="pt-14 flex items-end justify-between text-xs text-slate-700 font-devanagari">
            <div className="text-center">
              <div className="border-t border-slate-500 pt-1 px-6">तयार गर्ने (Prepared By)</div>
            </div>
            <div className="text-center">
              <div className="border-t border-slate-500 pt-1 px-6">विद्यालय छाप (Seal)</div>
            </div>
            <div className="text-center">
              <p className="font-bold text-slate-900 mb-0.5">{schoolProfile.headTeacherName}</p>
              <div className="border-t border-slate-500 pt-1 px-6">प्रधानाध्यापक (Head Teacher)</div>
            </div>
          </div>
        </section>
      </div>

      {/* Issued Certificates Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-bold text-[#0f2744] font-devanagari">
            जारी गरिएका प्रमाणपत्र सूची ({issuedList.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Serial</th>
                <th className="px-4 py-2.5 font-semibold">विद्यार्थी / कक्षा</th>
                <th className="px-4 py-2.5 font-semibold">प्रकार / भाषा</th>
                <th className="px-4 py-2.5 font-semibold">मिति</th>
                <th className="px-4 py-2.5 font-semibold text-right">कार्य</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {issuedList.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">कुनै प्रमाणपत्र जारी भएको छैन।</td></tr>
              ) : (
                issuedList.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{c.serialNo}</td>
                    <td className="px-4 py-2.5 font-semibold font-devanagari">{c.studentName} <span className="text-xs font-normal text-slate-500">({c.grade})</span></td>
                    <td className="px-4 py-2.5 text-xs">{CERT_TITLES[c.certType]?.np} · {c.language.toUpperCase()}</td>
                    <td className="px-4 py-2.5 text-xs tabular-nums">{c.issueDateBs}</td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      <button type="button" onClick={() => loadFromHistory(c)} className="text-xs font-semibold text-[#0f2744] hover:underline cursor-pointer">Load</button>
                      <button type="button" onClick={() => void deleteDoc(doc(db, 'issuedCertificates', c.id))} className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
