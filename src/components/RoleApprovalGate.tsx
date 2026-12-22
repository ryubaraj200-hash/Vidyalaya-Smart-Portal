import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Edit3,
  GraduationCap,
  LogOut,
  PlusCircle,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { DEFAULT_SCHOOL_PROFILE, ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import {
  db,
  DEFAULT_SCHOOL_ID,
  generateSchoolId,
  handleFirestoreError,
  OperationType,
  setActiveSchoolId,
} from '../lib/firebase';
import { UserRole } from '../types/portal';

const SELECTABLE_ROLES: Array<{
  role: UserRole;
  titleNp: string;
  titleEn: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    role: 'head_teacher',
    titleNp: 'प्रधानाध्यापक',
    titleEn: 'Head Teacher',
    desc: 'विद्यालय प्रशासन तथा सदस्य स्वीकृति',
    icon: ShieldAlert,
  },
  {
    role: 'teacher',
    titleNp: 'शिक्षक / फोकल / सहायक फोकल पर्सन',
    titleEn: 'Teacher / Focal / Vice Focal',
    desc: 'हाजिरी, अंक प्रविष्टि, सदस्य स्वीकृति र पठनपाठन',
    icon: GraduationCap,
  },
  {
    role: 'smc',
    titleNp: 'वि.व्य.स. सदस्य (SMC)',
    titleEn: 'SMC Member',
    desc: 'विद्यालय व्यवस्थापन समिति संवाद र निर्णय',
    icon: Users,
  },
  {
    role: 'pta',
    titleNp: 'शि.अ.सं. सदस्य (PTA)',
    titleEn: 'PTA Member',
    desc: 'शिक्षक अभिभावक संघ संवाद र सहकार्य',
    icon: Users,
  },
  {
    role: 'parent',
    titleNp: 'अभिभावक',
    titleEn: 'Parent / Guardian',
    desc: 'विद्यार्थीको नतिजा, सूचना र कार्यपात्रो',
    icon: UserCheck,
  },
];

export function RoleApprovalGate() {
  const { user, userProfile, approvalStatus, logout, notify } = usePortal();

  const hasSubmittedJoin = Boolean(userProfile?.requestedRole);
  const [mode, setMode] = useState<'create' | 'join'>(hasSubmittedJoin ? 'join' : 'create');

  // Create-new-school state (instant no-approval onboarding!)
  const [schoolName, setSchoolName] = useState('');
  const [iemisCode, setIemisCode] = useState('');
  const [address, setAddress] = useState('');
  const [creatorName, setCreatorName] = useState(
    userProfile?.displayName || user?.displayName || ''
  );
  const [creatorRole, setCreatorRole] = useState<'head_teacher' | 'teacher'>('head_teacher');
  const [creatorPhone, setCreatorPhone] = useState(userProfile?.phone || '');
  const [creatingSchool, setCreatingSchool] = useState(false);

  // Join-existing-school state
  const [editing, setEditing] = useState(!hasSubmittedJoin || approvalStatus === 'rejected');
  const [schoolCodeInput, setSchoolCodeInput] = useState(
    userProfile?.schoolId && userProfile.schoolId !== '' ? userProfile.schoolId : ''
  );
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    (userProfile?.requestedRole as UserRole) || 'parent'
  );
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || user?.displayName || ''
  );
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [requestNote, setRequestNote] = useState(userProfile?.requestNote || '');
  const [submitting, setSubmitting] = useState(false);

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !schoolName.trim() || !creatorName.trim()) {
      notify('कृपया विद्यालयको नाम र आफ्नो नाम लेख्नुहोस्।', 'error');
      return;
    }

    setCreatingSchool(true);
    try {
      const cleanName = schoolName.trim().slice(0, 120);
      const cleanIemis = iemisCode.trim().slice(0, 40);
      const cleanAddress = address.trim().slice(0, 160);
      const cleanCreator = creatorName.trim().slice(0, 120);
      const cleanPhone = creatorPhone.trim().slice(0, 40);
      const newSchoolId = generateSchoolId(cleanName);

      const batch = writeBatch(db);
      // 1. Register new isolated school record
      batch.set(doc(db, 'schools', newSchoolId), {
        name: cleanName,
        iemisCode: cleanIemis,
        address: cleanAddress,
        ownerUid: user.uid,
        ownerEmail: user.email || '',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Initialize isolated schoolProfile/main for this school
      batch.set(doc(db, 'schools', newSchoolId, 'schoolProfile', 'main'), {
        ...DEFAULT_SCHOOL_PROFILE,
        schoolNameNp: cleanName,
        schoolNameEn: cleanName,
        province: '',
        district: '',
        palika: cleanAddress,
        ward: '',
        iemisCode: cleanIemis || '000000',
        establishedYear: '',
        headTeacherName: creatorRole === 'head_teacher' ? cleanCreator : '',
        phone: cleanPhone,
        email: user.email || '',
        motto: '',
        updatedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 3. Grant creator immediate owner access to their brand-new school only
      batch.update(doc(db, 'users', user.uid), {
        displayName: cleanCreator,
        schoolId: newSchoolId,
        schoolName: cleanName,
        role: creatorRole,
        requestedRole: '',
        approvalStatus: 'approved',
        phone: cleanPhone,
        requestNote: '',
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setActiveSchoolId(newSchoolId);
      notify(
        `बधाई छ! "${cleanName}" को छुट्टै पोर्टल तयार भयो — सिधै प्रवेश मिल्यो!`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'schools/create');
    } finally {
      setCreatingSchool(false);
    }
  };

  const handleSubmitJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;

    const targetSchoolId = schoolCodeInput.trim() || DEFAULT_SCHOOL_ID;
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(targetSchoolId)) {
      notify('कृपया सही School Code लेख्नुहोस्।', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let targetSchoolName = 'मुख्य विद्यालय (Main School)';
      if (targetSchoolId !== DEFAULT_SCHOOL_ID) {
        const schSnap = await getDoc(doc(db, 'schools', targetSchoolId));
        if (!schSnap.exists()) {
          notify('यो School Code फेला परेन। कृपया विद्यालयबाट पाएको सही Code जाँच्नुहोस्।', 'error');
          setSubmitting(false);
          return;
        }
        targetSchoolName = String(schSnap.data().name || targetSchoolId);
      }

      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayName.trim().slice(0, 120),
        schoolId: targetSchoolId,
        schoolName: targetSchoolName.slice(0, 120),
        requestedRole: selectedRole,
        approvalStatus: 'pending',
        phone: phone.trim().slice(0, 40),
        requestNote: requestNote.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setEditing(false);
      notify(`तपाईंको अनुरोध "${targetSchoolName}" को Member Approvals मा पठाइएको छ।`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setSubmitting(false);
    }
  };

  const activeReqRole = (userProfile?.requestedRole as UserRole) || 'parent';

  return (
    <div className="min-h-screen auto-bg-vibrant flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white/95 backdrop-blur-md border border-white/60 rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-[#0f2744] text-white px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Smart Bidyalaya Portal"
              className="w-11 h-11 rounded-xl bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold font-display truncate">
                Smart Bidyalaya Portal
              </h1>
              <p className="text-xs text-slate-300 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => setMode('create')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer font-devanagari ${
              mode === 'create'
                ? 'bg-white text-emerald-800 border-b-2 border-emerald-600'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>नयाँ विद्यालय दर्ता (सिधै प्रवेश)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('join')}
            className={`px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer font-devanagari ${
              mode === 'join'
                ? 'bg-white text-[#0f2744] border-b-2 border-[#0f2744]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>पहिलेकै विद्यालयमा जोडिनुहोस्</span>
          </button>
        </div>

        <div className="p-6">
          {mode === 'create' ? (
            <form onSubmit={(e) => void handleCreateSchool(e)} className="space-y-4">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3">
                <p className="text-xs font-bold text-emerald-950 font-devanagari">
                  बिना लिङ्क, बिना Approval — तुरुन्तै आफ्नै विद्यालयको छुट्टै पोर्टल सुरु गर्नुहोस्!
                </p>
                <p className="text-[11px] text-emerald-800 mt-0.5 font-devanagari">
                  तपाईंको विद्यालयको सबै डाटा पूर्ण रूपमा गोप्य र अरू विद्यालयबाट छुट्टै रहनेछ। भित्र गएर शिक्षक/अभिभावक/SMC/PTA थप्न सक्नुहुन्छ।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    विद्यालयको नाम (School Name) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="उदा: श्री सरस्वती माध्यमिक विद्यालय"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    ठेगाना / पालिका (Address)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="उदा: दिक्तेल रूपाकोट मझुवागढी न.पा."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    IEMIS Code (ऐच्छिक)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={iemisCode}
                    onChange={(e) => setIemisCode(e.target.value)}
                    placeholder="उदा: 140120045"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    तपाईंको पूरा नाम *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    placeholder="प्र.अ. / फोकल पर्सनको नाम"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    सम्पर्क नम्बर (ऐच्छिक)
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={creatorPhone}
                    onChange={(e) => setCreatorPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 font-devanagari">
                  तपाईंको पद छान्नुहोस्
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCreatorRole('head_teacher')}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      creatorRole === 'head_teacher'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-xs font-bold font-devanagari">प्रधानाध्यापक (Head Teacher)</p>
                      <p className="text-[10px] text-slate-500">पूर्ण प्रशासन अधिकार</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatorRole('teacher')}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                      creatorRole === 'teacher'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-xs font-bold font-devanagari">फोकल पर्सन (Focal Person)</p>
                      <p className="text-[10px] text-slate-500">व्यवस्थापन तथा सदस्य स्वीकृति</p>
                    </div>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingSchool}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50 font-devanagari"
              >
                <PlusCircle className="w-4 h-4" />
                {creatingSchool ? 'तपाईंको विद्यालय तयार हुँदैछ...' : 'आफ्नो विद्यालय सुरु गर्नुहोस् (अटो लगइन)'}
              </button>
            </form>
          ) : approvalStatus === 'pending' && hasSubmittedJoin && !editing ? (
            <div className="text-center py-6 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 mx-auto flex items-center justify-center">
                <Clock className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-slate-900 font-devanagari">
                  तपाईंको अनुरोध स्वीकृतिको प्रतीक्षामा छ
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  विद्यालय: <span className="font-semibold text-slate-900">{userProfile?.schoolName || userProfile?.schoolId || 'Main School'}</span>
                </p>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  तपाईंले{' '}
                  <span className="font-semibold text-[#0f2744]">
                    {ROLE_LABELS[activeReqRole]?.np || ROLE_LABELS[activeReqRole]?.en || activeReqRole}
                  </span>{' '}
                  पदको लागि अनुरोध पठाउनुभएको छ। सम्बन्धित विद्यालयको Head Teacher / Focal Person ले स्वीकृत (Approve) गर्नासाथ पोर्टल स्वतः खुल्नेछ।
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>तपाईंको अनुरोध सुरक्षित छ — Approve हुनासाथ यो पेज स्वतः खुल्छ।</span>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" /> अनुरोध सच्याउनुहोस्
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitJoinRequest(e)} className="space-y-4">
              {approvalStatus === 'rejected' && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">अघिल्लो अनुरोध अस्वीकृत / ब्लक गरिएको छ।</p>
                    <p className="text-rose-800 mt-0.5">
                      सही विवरण र School Code भरेर पुनः अनुरोध पठाउन सक्नुहुन्छ।
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  विद्यालयको School Code (यदि छ भने)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={schoolCodeInput}
                  onChange={(e) => setSchoolCodeInput(e.target.value)}
                  placeholder="खाली राखे मुख्य विद्यालयमा अनुरोध जान्छ"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744]"
                />
                <p className="text-[11px] text-slate-500 mt-1 font-devanagari">
                  तपाईंको विद्यालयको Head Teacher / Focal Person बाट पाएको School Code हाल्नुहोस्।
                </p>
              </div>

              <div>
                <p className="text-[11px] font-bold text-slate-700 mb-1.5 font-devanagari">
                  सरुवा / पद परिवर्तन (Quick Select)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('head_teacher');
                      setRequestNote('I am the New Head Teacher (नयाँ प्रधानाध्यापक - सरुवा भई आएको)');
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      selectedRole === 'head_teacher' && requestNote.includes('New Head Teacher')
                        ? 'bg-[#0f2744] text-white border-[#0f2744]'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    I&apos;m New Head Teacher
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('teacher');
                      setRequestNote('I am the New Focal Person (नयाँ फोकल पर्सन)');
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      selectedRole === 'teacher' && requestNote.includes('New Focal Person')
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    I&apos;m New Focal Person
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('teacher');
                      setRequestNote('I am the New Vice Focal Person (नयाँ सहायक फोकल पर्सन)');
                    }}
                    className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      selectedRole === 'teacher' && requestNote.includes('Vice Focal')
                        ? 'bg-sky-700 text-white border-sky-700'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    I&apos;m New Vice Focal
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SELECTABLE_ROLES.map((item) => {
                  const Icon = item.icon;
                  const active = selectedRole === item.role;
                  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => setSelectedRole(item.role)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                        active
                          ? 'bg-[#0f2744]/5 border-[#0f2744] ring-1 ring-[#0f2744]'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 font-devanagari">
                          {item.titleNp}
                        </p>
                        <p className="text-[10px] font-medium text-slate-500">{item.titleEn}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    पूरा नाम *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="तपाईंको पूरा नाम"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    मोबाइल नम्बर (ऐच्छिक)
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  परिचय / नोट (ऐच्छिक)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="उदा: कक्षा ८ को अभिभावक / विज्ञान शिक्षक"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-[#0f2744] hover:bg-[#16365c] text-white text-sm font-bold cursor-pointer disabled:opacity-50 font-devanagari"
              >
                {submitting ? 'अनुरोध पठाउँदैछ...' : 'Approval को लागि अनुरोध पठाउनुहोस्'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
