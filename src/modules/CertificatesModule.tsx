import React, { useEffect, useRef, useState } from 'react';
import { Award, Move, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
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

/** Circular Ring + 6-pointed Shatkona (षट्कोण) + Open Book Logo SVG */
function ShatkonaBookLogo({
  schoolName,
  subtitle,
  size = 110,
  idSuffix = 'logo',
}: {
  schoolName: string;
  subtitle: string;
  size?: number;
  idSuffix?: string;
}) {
  const topArcId = `shatkona-top-${idSuffix}`;
  const botArcId = `shatkona-bot-${idSuffix}`;
  const shortName = schoolName.slice(0, 42);
  const shortSub = subtitle.slice(0, 34);

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className="select-none pointer-events-none"
      aria-label="Shatkona Book School Logo"
    >
      <defs>
        <path id={topArcId} d="M 26,100 A 74,74 0 1,1 174,100" />
        <path id={botArcId} d="M 176,100 A 76,76 0 0,1 24,100" />
      </defs>

      {/* Outer circular ring */}
      <circle cx="100" cy="100" r="95" fill="#ffffff" stroke="#0f2744" strokeWidth="4" />
      <circle cx="100" cy="100" r="87" fill="none" stroke="#9f1239" strokeWidth="1.5" strokeDasharray="3 2" />
      <circle cx="100" cy="100" r="62" fill="#f8fafc" stroke="#0f2744" strokeWidth="2.5" />

      {/* Curved School Name along top ring */}
      <text
        fill="#0f2744"
        fontSize={shortName.length > 26 ? '10' : '11.5'}
        fontWeight="700"
        className="font-devanagari"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          {shortName}
        </textPath>
      </text>

      {/* Curved Address / Subtitle along bottom ring */}
      <text fill="#9f1239" fontSize="9.5" fontWeight="600" className="font-devanagari">
        <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
          {shortSub}
        </textPath>
      </text>

      {/* Side decorative dots */}
      <circle cx="23" cy="100" r="2.5" fill="#9f1239" />
      <circle cx="177" cy="100" r="2.5" fill="#9f1239" />

      {/* Shatkona (षट्कोण - two interlocking triangles) */}
      <polygon
        points="100,44 148,128 52,128"
        fill="none"
        stroke="#0f2744"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <polygon
        points="100,156 148,72 52,72"
        fill="none"
        stroke="#9f1239"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Open Book centered inside the Shatkona */}
      <g transform="translate(100, 100)">
        <path
          d="M -24,-10 Q -12,-16 0,-10 Q 12,-16 24,-10 L 24,12 Q 12,6 0,12 Q -12,6 -24,12 Z"
          fill="#fef3c7"
          stroke="#0f2744"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <line x1="0" y1="-10" x2="0" y2="12" stroke="#0f2744" strokeWidth="2.2" />
        <line x1="-18" y1="-4" x2="-5" y2="-4" stroke="#9f1239" strokeWidth="1.4" />
        <line x1="-18" y1="2" x2="-5" y2="2" stroke="#9f1239" strokeWidth="1.4" />
        <line x1="5" y1="-4" x2="18" y2="-4" stroke="#9f1239" strokeWidth="1.4" />
        <line x1="5" y1="2" x2="18" y2="2" stroke="#9f1239" strokeWidth="1.4" />
        {/* Rays above book */}
        <line x1="0" y1="-18" x2="0" y2="-23" stroke="#d97706" strokeWidth="2" strokeLinecap="round" />
        <line x1="-8" y1="-16" x2="-12" y2="-20" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="8" y1="-16" x2="12" y2="-20" stroke="#d97706" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** Official Round School Stamp (छाप) SVG */
function SchoolOfficialStamp({
  schoolName,
  address,
  iemis,
  inkColor = '#1d4ed8',
  size = 112,
  idSuffix = 'stamp',
}: {
  schoolName: string;
  address: string;
  iemis: string;
  inkColor?: string;
  size?: number;
  idSuffix?: string;
}) {
  const topArcId = `stamp-top-${idSuffix}`;
  const botArcId = `stamp-bot-${idSuffix}`;
  const shortName = schoolName.slice(0, 42);
  const shortAddr = address.slice(0, 36);

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className="select-none pointer-events-none opacity-85"
      aria-label="Official School Stamp"
    >
      <defs>
        <path id={topArcId} d="M 27,100 A 73,73 0 1,1 173,100" />
        <path id={botArcId} d="M 176,100 A 76,76 0 0,1 24,100" />
      </defs>

      {/* Outer stamp double borders */}
      <circle cx="100" cy="100" r="95" fill="none" stroke={inkColor} strokeWidth="4.5" />
      <circle cx="100" cy="100" r="89" fill="none" stroke={inkColor} strokeWidth="1.6" />
      <circle cx="100" cy="100" r="61" fill="none" stroke={inkColor} strokeWidth="2.2" />

      {/* Curved School Name */}
      <text
        fill={inkColor}
        fontSize={shortName.length > 26 ? '10' : '11.5'}
        fontWeight="700"
        className="font-devanagari"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          {shortName}
        </textPath>
      </text>

      {/* Curved Address */}
      <text fill={inkColor} fontSize="9.5" fontWeight="600" className="font-devanagari">
        <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
          {shortAddr}
        </textPath>
      </text>

      {/* Side stars */}
      <text x="20" y="104" fill={inkColor} fontSize="11" fontWeight="bold" textAnchor="middle">★</text>
      <text x="180" y="104" fill={inkColor} fontSize="11" fontWeight="bold" textAnchor="middle">★</text>

      {/* Center Shatkona + Seal label */}
      <polygon
        points="100,56 122,94 78,94"
        fill="none"
        stroke={inkColor}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <polygon
        points="100,104 122,66 78,66"
        fill="none"
        stroke={inkColor}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <text x="100" y="122" fill={inkColor} fontSize="10.5" fontWeight="800" textAnchor="middle" className="font-devanagari">
        विद्यालय छाप
      </text>
      <text x="100" y="135" fill={inkColor} fontSize="8" fontWeight="700" textAnchor="middle" fontFamily="monospace">
        {iemis ? `IEMIS: ${iemis}` : 'OFFICIAL SEAL'}
      </text>
    </svg>
  );
}

/** Official Head Teacher Designation Seal SVG (प्रधानाध्यापक छाप) */
function HeadTeacherSeal({
  headName,
  schoolName,
  inkColor = '#1d4ed8',
  width = 160,
}: {
  headName: string;
  schoolName: string;
  inkColor?: string;
  width?: number;
}) {
  const height = Math.round(width * 0.48);
  const shortHead = (headName || 'Head Teacher').slice(0, 26);
  const shortSchool = (schoolName || 'School').slice(0, 32);

  return (
    <svg
      viewBox="0 0 220 105"
      width={width}
      height={height}
      className="select-none pointer-events-none opacity-85"
      aria-label="Head Teacher Official Seal"
    >
      <rect x="4" y="4" width="212" height="97" rx="8" fill="none" stroke={inkColor} strokeWidth="3.5" />
      <rect x="9" y="9" width="202" height="87" rx="5" fill="none" stroke={inkColor} strokeWidth="1.2" strokeDasharray="4 2" />
      <text x="110" y="34" textAnchor="middle" fill={inkColor} fontSize="14.5" fontWeight="800" className="font-devanagari">
        प्रधानाध्यापक
      </text>
      <line x1="28" y1="42" x2="192" y2="42" stroke={inkColor} strokeWidth="1.3" />
      <text x="110" y="61" textAnchor="middle" fill={inkColor} fontSize="13" fontWeight="700" className="font-devanagari">
        {shortHead}
      </text>
      <text x="110" y="79" textAnchor="middle" fill={inkColor} fontSize="9.5" fontWeight="600" className="font-devanagari">
        {shortSchool}
      </text>
      <text x="110" y="92" textAnchor="middle" fill={inkColor} fontSize="7.5" fontWeight="700" fontFamily="monospace">
        HEAD TEACHER
      </text>
    </svg>
  );
}

interface EmblemPos {
  xPct: number; // % of preview card width
  yPct: number; // % of preview card height
}

export function CertificatesModule() {
  const { user, userProfile, isStaff, schoolProfile, notify } = usePortal();

  const [issuedList, setIssuedList] = useState<IssuedCertificate[]>([]);
  const [certType, setCertType] = useState<CertificateType>('character');
  const [language, setLanguage] = useState<'np' | 'en'>('np');
  const [customSchoolName, setCustomSchoolName] = useState('');
  const [customSchoolAddress, setCustomSchoolAddress] = useState('');
  const [preparedByName, setPreparedByName] = useState(userProfile?.displayName || '');
  const [headTeacherName, setHeadTeacherName] = useState(schoolProfile.headTeacherName || '');
  const [studentName, setStudentName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [grade, setGrade] = useState(GRADE_LEVELS[0]);
  const [dobBs, setDobBs] = useState('');
  const [rollOrRegNo, setRollOrRegNo] = useState('');
  const [conduct, setConduct] = useState('उत्कृष्ट / Excellent');
  const [reasonOrAchievement, setReasonOrAchievement] = useState('');
  const [issueDateBs, setIssueDateBs] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [saving, setSaving] = useState(false);

  // Draggable Logo (Shatkona + Book), Round Official Stamp & Head Teacher Seal controls
  const [showLogo, setShowLogo] = useState(true);
  const [showStamp, setShowStamp] = useState(true);
  const [showHeadSeal, setShowHeadSeal] = useState(true);
  const [stampInk, setStampInk] = useState<'#1d4ed8' | '#9f1239'>('#1d4ed8');
  const [emblemSize, setEmblemSize] = useState(112);
  // Default: Logo on the side (left header), Stamp in bottom center, Head Teacher Seal bottom right!
  const [logoPos, setLogoPos] = useState<EmblemPos>({ xPct: 12, yPct: 18 });
  const [stampPos, setStampPos] = useState<EmblemPos>({ xPct: 50, yPct: 79 });
  const [headSealPos, setHeadSealPos] = useState<EmblemPos>({ xPct: 83, yPct: 78 });

  const sheetRef = useRef<HTMLElement | null>(null);
  const draggingRef = useRef<'logo' | 'stamp' | 'headSeal' | null>(null);

  useEffect(() => {
    if (!preparedByName && userProfile?.displayName) {
      setPreparedByName(userProfile.displayName);
    }
  }, [userProfile?.displayName, preparedByName]);

  useEffect(() => {
    if (!headTeacherName && schoolProfile.headTeacherName) {
      setHeadTeacherName(schoolProfile.headTeacherName);
    }
  }, [schoolProfile.headTeacherName, headTeacherName]);

  useEffect(() => {
    if (!isStaff) return;
    return onSnapshot(
      query(collection(db, 'issuedCertificates'), where('visibility', '==', 'school'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<IssuedCertificate, 'id'>),
        }));
        items.sort((a, b) => (b.serialNo || '').localeCompare(a.serialNo || ''));
        setIssuedList(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'issuedCertificates')
    );
  }, [isStaff]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const active = draggingRef.current;
    if (!active || !sheetRef.current) return;
    const rect = sheetRef.current.getBoundingClientRect();
    const xPct = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(10, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    if (active === 'logo') setLogoPos({ xPct, yPct });
    else if (active === 'stamp') setStampPos({ xPct, yPct });
    else setHeadSealPos({ xPct, yPct });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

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

  const displaySchoolName =
    customSchoolName.trim() ||
    (language === 'np' ? schoolProfile.schoolNameNp : schoolProfile.schoolNameEn);
  const displayAddress =
    customSchoolAddress.trim() ||
    `${schoolProfile.palika} - ${schoolProfile.ward}, ${schoolProfile.district}`;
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
      return `This is to certify that Mr./Ms. ${sName}, son/daughter/ward of ${gName}, Date of Birth ${dobBs || '________'}, is a bonafide student of Grade ${grade} at ${displaySchoolName}. During their stay at this school, their moral character and conduct have been found to be ${conduct}.`;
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
            षट्कोण भित्र किताब भएको लोगो र विद्यालयको छाप — दुवै माउस/टचले बीचमा वा छेउमा सार्न मिल्ने!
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
        {/* Form + Stamp/Logo Position Controls */}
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

          {/* School Name & Address (Auto-updates BOTH Logo & Stamp!) */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
            <p className="text-[11px] font-bold text-[#0f2744] font-devanagari">
              विद्यालयको नाम र ठेगाना (लोगो र छापमा स्वतः आउँछ)
            </p>
            <input
              placeholder={
                language === 'np' ? schoolProfile.schoolNameNp : schoolProfile.schoolNameEn
              }
              value={customSchoolName}
              onChange={(e) => setCustomSchoolName(e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
            />
            <input
              placeholder={`${schoolProfile.palika} - ${schoolProfile.ward}, ${schoolProfile.district}`}
              value={customSchoolAddress}
              onChange={(e) => setCustomSchoolAddress(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-devanagari"
            />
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

          {/* Auto-Filled Prepared By & Head Teacher Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1 font-devanagari">
                तयार गर्ने (Prepared By)
              </label>
              <input
                value={preparedByName}
                onChange={(e) => setPreparedByName(e.target.value)}
                placeholder="तयार गर्नेको नाम"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-devanagari"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1 font-devanagari">
                प्रधानाध्यापक (Head Teacher)
              </label>
              <input
                value={headTeacherName}
                onChange={(e) => setHeadTeacherName(e.target.value)}
                placeholder="प्रधानाध्यापकको नाम"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-devanagari"
              />
            </div>
          </div>

          {/* Logo & Stamp Position Controls */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-950 font-devanagari flex items-center gap-1">
                <Move className="w-3.5 h-3.5" /> लोगो र छाप सार्ने सेटिङ
              </span>
              <button
                type="button"
                onClick={() => {
                  setLogoPos({ xPct: 12, yPct: 18 });
                  setStampPos({ xPct: 50, yPct: 79 });
                  setHeadSealPos({ xPct: 83, yPct: 78 });
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f2744] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> रिसेट
              </button>
            </div>

            <div className="flex flex-wrap gap-3 text-xs font-devanagari">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showLogo} onChange={(e) => setShowLogo(e.target.checked)} />
                षट्कोण किताब लोगो
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showStamp} onChange={(e) => setShowStamp(e.target.checked)} />
                विद्यालयको छाप
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={showHeadSeal} onChange={(e) => setShowHeadSeal(e.target.checked)} />
                प्रधानाध्यापक छाप
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setLogoPos({ xPct: 12, yPct: 18 });
                  setStampPos({ xPct: 50, yPct: 79 });
                }}
                className="px-2 py-1 text-[11px] font-semibold bg-white border border-amber-300 rounded hover:bg-amber-100 cursor-pointer font-devanagari"
              >
                लोगो छेउ · छाप बीच
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogoPos({ xPct: 50, yPct: 14 });
                  setStampPos({ xPct: 84, yPct: 76 });
                }}
                className="px-2 py-1 text-[11px] font-semibold bg-white border border-amber-300 rounded hover:bg-amber-100 cursor-pointer font-devanagari"
              >
                लोगो बीच · छाप छेउ
              </button>
              <button
                type="button"
                onClick={() => setStampInk(stampInk === '#1d4ed8' ? '#9f1239' : '#1d4ed8')}
                className="px-2 py-1 text-[11px] font-semibold bg-white border border-amber-300 rounded hover:bg-amber-100 cursor-pointer font-devanagari"
              >
                छाप रङ: {stampInk === '#1d4ed8' ? 'नीलो' : 'रातो'}
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-700 font-devanagari">
              <span>आकार:</span>
              <input
                type="range"
                min={76}
                max={150}
                value={emblemSize}
                onChange={(e) => setEmblemSize(Number(e.target.value))}
                className="flex-1"
              />
              <span className="tabular-nums font-mono">{emblemSize}px</span>
            </div>
            <p className="text-[10px] text-amber-900/80 font-devanagari">
              * प्रमाणपत्रमा रहेको लोगो वा छापलाई सिधै समातेर (Drag गरेर) जतासुकै सार्न सक्नुहुन्छ।
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'रेकर्ड सेभ गर्नुहोस्'}
          </button>
        </form>

        {/* Live Printable A4 Preview with DRAGGABLE Shatkona-Book Logo & Official Stamp */}
        <section
          ref={sheetRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="lg:col-span-7 relative min-h-[540px] bg-white border-4 border-double border-[#0f2744] rounded-xl p-8 sm:p-10 space-y-6 shadow-sm overflow-hidden"
        >
          <div className="flex items-center justify-between text-xs text-slate-600 font-mono relative z-10">
            <span>Serial: {serialNo}</span>
            <span>Date: {issueDateBs}</span>
          </div>

          <div className="text-center space-y-1 border-b-2 border-[#9f1239] pb-4 px-16 relative z-10">
            <h2 className="text-2xl font-bold text-[#0f2744] font-devanagari leading-tight">
              {displaySchoolName}
            </h2>
            <p className="text-xs text-slate-600">
              {displayAddress} · IEMIS: {schoolProfile.iemisCode}
            </p>
            <p className="inline-block mt-3 px-4 py-1 text-sm font-bold tracking-wide text-white bg-[#9f1239] rounded font-devanagari">
              {language === 'np' ? CERT_TITLES[certType].np : CERT_TITLES[certType].en}
            </p>
          </div>

          <p className="text-base leading-loose text-slate-800 text-justify font-devanagari py-6 relative z-10">
            {renderBodyText()}
          </p>

          <div className="pt-20 flex items-end justify-between text-xs text-slate-700 font-devanagari relative z-10">
            <div className="text-center">
              <p className="font-bold text-slate-900 mb-0.5 min-h-[16px]">
                {preparedByName || ''}
              </p>
              <div className="border-t border-slate-500 pt-1 px-5">तयार गर्ने (Prepared By)</div>
            </div>
            <div className="text-center">
              <div className="border-t border-slate-500 pt-1 px-5">विद्यालय छाप (Seal)</div>
            </div>
            <div className="text-center">
              <p className="font-bold text-slate-900 mb-0.5 min-h-[16px]">
                {headTeacherName || schoolProfile.headTeacherName}
              </p>
              <div className="border-t border-slate-500 pt-1 px-5">प्रधानाध्यापक (Head Teacher)</div>
            </div>
          </div>

          {/* Draggable Emblem 1: Circular Ring + Shatkona + Open Book Logo */}
          {showLogo && (
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                draggingRef.current = 'logo';
              }}
              style={{
                left: `${logoPos.xPct}%`,
                top: `${logoPos.yPct}%`,
                transform: 'translate(-50%, -50%)',
                touchAction: 'none',
              }}
              title="Drag to move Shatkona Book Logo"
              className="absolute z-20 cursor-grab active:cursor-grabbing hover:ring-2 hover:ring-dashed hover:ring-[#0f2744]/50 rounded-full print:hover:ring-0"
            >
              <ShatkonaBookLogo
                schoolName={displaySchoolName}
                subtitle={displayAddress}
                size={emblemSize}
              />
            </div>
          )}

          {/* Draggable Emblem 2: Official Round School Stamp (छाप) */}
          {showStamp && (
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                draggingRef.current = 'stamp';
              }}
              style={{
                left: `${stampPos.xPct}%`,
                top: `${stampPos.yPct}%`,
                transform: 'translate(-50%, -50%) rotate(-8deg)',
                touchAction: 'none',
              }}
              title="Drag to move Official School Stamp"
              className="absolute z-20 cursor-grab active:cursor-grabbing hover:ring-2 hover:ring-dashed hover:ring-blue-500/50 rounded-full print:hover:ring-0"
            >
              <SchoolOfficialStamp
                schoolName={displaySchoolName}
                address={displayAddress}
                iemis={schoolProfile.iemisCode}
                inkColor={stampInk}
                size={emblemSize}
              />
            </div>
          )}

          {/* Draggable Emblem 3: Official Head Teacher Designation Seal */}
          {showHeadSeal && (
            <div
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                draggingRef.current = 'headSeal';
              }}
              style={{
                left: `${headSealPos.xPct}%`,
                top: `${headSealPos.yPct}%`,
                transform: 'translate(-50%, -50%) rotate(-3deg)',
                touchAction: 'none',
              }}
              title="Drag to move Head Teacher Seal"
              className="absolute z-20 cursor-grab active:cursor-grabbing hover:ring-2 hover:ring-dashed hover:ring-blue-500/50 rounded-lg print:hover:ring-0"
            >
              <HeadTeacherSeal
                headName={headTeacherName || schoolProfile.headTeacherName}
                schoolName={displaySchoolName}
                inkColor={stampInk}
                width={Math.round(emblemSize * 1.4)}
              />
            </div>
          )}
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
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                    कुनै प्रमाणपत्र जारी भएको छैन।
                  </td>
                </tr>
              ) : (
                issuedList.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{c.serialNo}</td>
                    <td className="px-4 py-2.5 font-semibold font-devanagari">
                      {c.studentName}{' '}
                      <span className="text-xs font-normal text-slate-500">({c.grade})</span>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {CERT_TITLES[c.certType]?.np} · {c.language.toUpperCase()}
                    </td>
                    <td className="px-4 py-2.5 text-xs tabular-nums">{c.issueDateBs}</td>
                    <td className="px-4 py-2.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => loadFromHistory(c)}
                        className="text-xs font-semibold text-[#0f2744] hover:underline cursor-pointer"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteDoc(doc(db, 'issuedCertificates', c.id))}
                        className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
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
