import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  GraduationCap,
  LogOut,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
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

  const hasSubmitted = Boolean(userProfile?.requestedRole);
  const [editing, setEditing] = useState(!hasSubmitted || approvalStatus === 'rejected');
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    (userProfile?.requestedRole as UserRole) || 'parent'
  );
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || user?.displayName || ''
  );
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [requestNote, setRequestNote] = useState(userProfile?.requestNote || '');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setSubmitting(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayName.trim().slice(0, 120),
        requestedRole: selectedRole,
        approvalStatus: 'pending',
        phone: phone.trim().slice(0, 40),
        requestNote: requestNote.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      setEditing(false);
      notify('तपाईंको अनुरोध विद्यालय स्वीकृतिका लागि पठाइएको छ।', 'success');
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
              alt="Vidyalaya Smart Portal"
              className="w-11 h-11 rounded-xl bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-lg font-bold font-display truncate">
                Vidyalaya Smart Portal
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

        <div className="p-6 space-y-5">
          {!editing && approvalStatus === 'pending' && (
            <div className="text-center space-y-4 py-4">
              <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                <Clock className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-bold text-slate-900 font-devanagari">
                  विद्यालय स्वीकृतिको पर्खाइमा छ
                </h2>
                <p className="text-sm text-slate-600 font-devanagari max-w-md mx-auto">
                  Developer, Head Teacher, Focal Person वा Vice Focal Person ले तपाईंको अनुरोध स्वीकृत गर्नेबित्तिकै यो पेज स्वतः खुल्नेछ।
                </p>
              </div>

              <div className="max-w-sm mx-auto bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">नाम:</span>
                  <span className="font-semibold text-slate-900">{userProfile?.displayName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">माग गरिएको रोल:</span>
                  <span className="font-bold text-[#0f2744] font-devanagari">
                    {ROLE_LABELS[activeReqRole]?.np || activeReqRole} ({ROLE_LABELS[activeReqRole]?.en})
                  </span>
                </div>
                {userProfile?.phone && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">मोबाइल:</span>
                    <span className="font-mono text-slate-800">{userProfile.phone}</span>
                  </div>
                )}
                {userProfile?.requestNote && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">विवरण:</span>
                    <span className="text-slate-800 text-right">{userProfile.requestNote}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> अनुरोध सच्याउनुहोस् (Edit Request)
              </button>
            </div>
          )}

          {editing && (
            <form onSubmit={(e) => void handleSubmitRequest(e)} className="space-y-5">
              {approvalStatus === 'rejected' && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-devanagari">
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">अघिल्लो अनुरोध स्वीकृत भएन।</p>
                    <p>कृपया सही रोल र विवरण भरेर पुनः अनुरोध पठाउनुहोस्।</p>
                  </div>
                </div>
              )}

              <div>
                <h2 className="text-lg font-bold text-[#0f2744] font-devanagari">
                  आफ्नो भूमिका (Role) छान्नुहोस्
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Developer, Head Teacher, Focal Person वा Vice Focal Person ले स्वीकृत गरेपछि मात्र तपाईं पोर्टलमा प्रवेश गर्न सक्नुहुनेछ।
                </p>
              </div>

              {/* Transfer / Handover Quick Selection */}
              <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-[#0f2744] font-devanagari">
                  सरुवा भएर आउनुभएको नयाँ प्रधानाध्यापक, फोकल पर्सन वा सहायक फोकल पर्सन हुनुहुन्छ?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('head_teacher');
                      setRequestNote('I am New Head Teacher (सरुवा भई आएको नयाँ प्रधानाध्यापक)');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedRole === 'head_teacher' && requestNote.includes('New Head Teacher')
                        ? 'bg-[#0f2744] text-white border-[#0f2744]'
                        : 'bg-white text-[#0f2744] border-sky-300 hover:bg-sky-100'
                    }`}
                  >
                    I&apos;m New Head Teacher (नयाँ प्र.अ.)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('teacher');
                      setRequestNote('I am New Focal Person (सरुवा भई आएको नयाँ फोकल पर्सन)');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedRole === 'teacher' && requestNote.includes('New Focal Person')
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    I&apos;m New Focal Person (नयाँ फोकल पर्सन)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRole('teacher');
                      setRequestNote('I am New Vice Focal Person (नयाँ सहायक फोकल पर्सन)');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedRole === 'teacher' && requestNote.includes('New Vice Focal Person')
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-teal-800 border-teal-300 hover:bg-teal-50'
                    }`}
                  >
                    I&apos;m New Vice Focal Person (सहायक फोकल)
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
                      className={`text-left p-3.5 rounded-xl border-2 transition-colors flex items-start gap-3 cursor-pointer ${
                        active
                          ? 'border-[#0f2744] bg-sky-50/70'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-slate-900 font-devanagari leading-tight">
                          {item.titleNp}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500">{item.titleEn}</p>
                        <p className="text-[11px] text-slate-600 mt-1 font-devanagari">
                          {item.desc}
                        </p>
                      </div>
                      {active && (
                        <CheckCircle2 className="w-5 h-5 text-[#0f2744] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    पूरा नाम (Full Name) *
                  </label>
                  <input
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="तपाईंको पूरा नाम"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    मोबाइल नम्बर (Optional)
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                    थप परिचय (जस्तै: कक्षा / विद्यार्थीको नाम / वडा नं.)
                  </label>
                  <input
                    value={requestNote}
                    onChange={(e) => setRequestNote(e.target.value)}
                    placeholder="विद्यालयले चिन्न सजिलो हुने विवरण लेख्नुहोस्..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                {hasSubmitted && approvalStatus === 'pending' && (
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer disabled:opacity-50 font-devanagari"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {submitting ? 'पठाउँदै...' : 'स्वीकृतिका लागि अनुरोध पठाउनुहोस्'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
