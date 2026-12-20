import React, { useEffect, useState } from 'react';
import {
  Bus,
  CheckCircle2,
  ClipboardPlus,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { GRADE_LEVELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { limit } from '../lib/utils';
import { AdmissionApplication, AdmissionStatus, BusRoute } from '../types/portal';

export function AdmissionsTransportModule() {
  const { user, isStaff, schoolProfile, notify } = usePortal();

  const [tab, setTab] = useState<'admissions' | 'transport'>('admissions');
  const [apps, setApps] = useState<AdmissionApplication[]>([]);
  const [routes, setRoutes] = useState<BusRoute[]>([]);

  // Admission Form
  const [studentName, setStudentName] = useState('');
  const [dobBs, setDobBs] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('female');
  const [applyingGrade, setApplyingGrade] = useState(GRADE_LEVELS[0]);
  const [previousSchool, setPreviousSchool] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);

  // Bus Route Modal
  const [routeModal, setRouteModal] = useState(false);
  const [rCode, setRCode] = useState('');
  const [rName, setRName] = useState('');
  const [rVehicle, setRVehicle] = useState('');
  const [rDriver, setRDriver] = useState('');
  const [rPhone, setRPhone] = useState('');
  const [rStops, setRStops] = useState('');
  const [rFare, setRFare] = useState('1000');
  const [rCap, setRCap] = useState('35');

  useEffect(() => {
    if (!user) return;
    const appsQuery = isStaff
      ? query(collection(db, 'admissionApplications'), where('visibility', '==', 'school'), limit(200))
      : query(collection(db, 'admissionApplications'), where('submittedByUid', '==', user.uid), limit(50));

    const u1 = onSnapshot(
      appsQuery,
      (snap) => setApps(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdmissionApplication, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'admissionApplications')
    );

    const u2 = onSnapshot(
      query(collection(db, 'busRoutes'), where('visibility', '==', 'school'), limit(100)),
      (snap) => setRoutes(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusRoute, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'busRoutes')
    );

    return () => {
      u1();
      u2();
    };
  }, [user, isStaff]);

  const handleSubmitApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentName.trim() || !guardianName.trim() || !phone.trim()) return;
    setSubmittingApp(true);
    try {
      const id = generateDocId('adm');
      await setDoc(doc(db, 'admissionApplications', id), {
        studentName: studentName.trim().slice(0, 160),
        dobBs: dobBs.trim().slice(0, 40),
        gender,
        applyingGrade,
        previousSchool: previousSchool.trim().slice(0, 160),
        guardianName: guardianName.trim().slice(0, 160),
        phone: phone.trim().slice(0, 40),
        email: email.trim().slice(0, 160),
        address: address.trim().slice(0, 200),
        notes: notes.trim().slice(0, 400),
        status: 'pending',
        submittedByUid: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStudentName('');
      setDobBs('');
      setPreviousSchool('');
      setGuardianName('');
      setPhone('');
      setAddress('');
      setNotes('');
      notify('अनलाइन भर्ना आवेदन सफलतापूर्वक दर्ता भयो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'admissionApplications');
    } finally {
      setSubmittingApp(false);
    }
  };

  const updateAppStatus = async (appId: string, status: AdmissionStatus) => {
    try {
      await updateDoc(doc(db, 'admissionApplications', appId), {
        status,
        updatedAt: serverTimestamp(),
      });
      notify(`आवेदनको अवस्था ${status === 'approved' ? 'स्वीकृत' : 'अस्वीकृत'} गरियो।`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `admissionApplications/${appId}`);
    }
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !rName.trim()) return;
    try {
      const id = generateDocId('bus');
      await setDoc(doc(db, 'busRoutes', id), {
        routeCode: rCode.trim() || `R-${routes.length + 1}`,
        routeName: rName.trim().slice(0, 160),
        vehicleNo: rVehicle.trim().slice(0, 60),
        driverName: rDriver.trim().slice(0, 120),
        driverPhone: rPhone.trim().slice(0, 40),
        stopsAndTimes: rStops.trim().slice(0, 1000),
        monthlyFareNpr: Math.max(0, Number(rFare) || 0),
        capacity: Math.max(1, Number(rCap) || 30),
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRouteModal(false);
      setRCode('');
      setRName('');
      setRVehicle('');
      setRDriver('');
      setRPhone('');
      setRStops('');
      notify('बस रुट थपियो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'busRoutes');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            अनलाइन भर्ना र बस/ट्रान्सपोर्ट रुट
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            {schoolProfile.schoolNameNp} — नयाँ विद्यार्थी भर्ना आवेदन र विद्यालय बसको रुट/समय तालिका
          </p>
        </div>
        {isStaff && tab === 'transport' && (
          <button
            type="button"
            onClick={() => setRouteModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" /> बस रुट थप्नुहोस्
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('admissions')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
            tab === 'admissions' ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <ClipboardPlus className="w-3.5 h-3.5" /> अनलाइन भर्ना ({apps.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('transport')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
            tab === 'transport' ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <Bus className="w-3.5 h-3.5" /> बस / ट्रान्सपोर्ट रुट ({routes.length})
        </button>
      </div>

      {tab === 'admissions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Application Form */}
          <form
            onSubmit={(e) => void handleSubmitApp(e)}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h2 className="text-base font-bold text-[#0f2744] font-devanagari">
              नयाँ भर्ना आवेदन फारम
            </h2>
            <input required placeholder="विद्यार्थीको पूरा नाम *" value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="जन्म मिति (BS)" value={dobBs} onChange={(e) => setDobBs(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              <select value={gender} onChange={(e) => setGender(e.target.value as 'male' | 'female' | 'other')} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="female">छात्रा (Female)</option>
                <option value="male">छात्र (Male)</option>
                <option value="other">अन्य (Other)</option>
              </select>
              <select value={applyingGrade} onChange={(e) => setApplyingGrade(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {GRADE_LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <input placeholder="पहिले पढेको विद्यालय" value={previousSchool} onChange={(e) => setPreviousSchool(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            </div>
            <input required placeholder="अभिभावकको नाम *" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="सम्पर्क मोबाइल *" value={phone} onChange={(e) => setPhone(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              <input type="email" placeholder="इमेल (ऐच्छिक)" value={email} onChange={(e) => setEmail(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <input required placeholder="ठेगाना *" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <textarea rows={2} placeholder="थप विवरण / कैफियत" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <button
              type="submit"
              disabled={submittingApp}
              className="w-full px-4 py-2.5 text-sm font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer disabled:opacity-50"
            >
              {submittingApp ? 'पठाउँदै...' : 'आवेदन पेश गर्नुहोस्'}
            </button>
          </form>

          {/* Applications List */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-[#0f2744] font-devanagari">
                {isStaff ? 'आएका भर्ना आवेदनहरू' : 'मेरा भर्ना आवेदनहरू'} ({apps.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {apps.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-500">कुनै आवेदन छैन।</p>
              ) : (
                apps.map((a) => (
                  <div key={a.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <p className="text-sm font-bold text-slate-900 font-devanagari">
                        {a.studentName} <span className="font-normal text-slate-500">({a.applyingGrade})</span>
                      </p>
                      <p className="text-slate-600 font-devanagari">
                        अभिभावक: {a.guardianName} · <span className="font-mono">{a.phone}</span>
                      </p>
                      <p className="text-slate-500 font-devanagari">{a.address}{a.previousSchool ? ` · पूर्व विद्यालय: ${a.previousSchool}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          a.status === 'approved'
                            ? 'text-emerald-700'
                            : a.status === 'rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {a.status === 'approved' ? 'स्वीकृत' : a.status === 'rejected' ? 'अस्वीकृत' : 'प्रतीक्षारत'}
                      </span>
                      {isStaff && a.status === 'pending' && (
                        <>
                          <button type="button" onClick={() => void updateAppStatus(a.id, 'approved')} className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer" title="Approve">
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => void updateAppStatus(a.id, 'rejected')} className="p-1.5 text-rose-700 hover:bg-rose-50 rounded cursor-pointer" title="Reject">
                            <XCircle className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      {isStaff && (
                        <button type="button" onClick={() => void deleteDoc(doc(db, 'admissionApplications', a.id))} className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {tab === 'transport' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {routes.length === 0 ? (
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500 font-devanagari">
              कुनै बस रुट थपिएको छैन।
            </div>
          ) : (
            routes.map((r) => (
              <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono font-bold text-[#9f1239]">{r.routeCode} · {r.vehicleNo}</span>
                    <h3 className="text-base font-bold text-[#0f2744] font-devanagari">{r.routeName}</h3>
                  </div>
                  {isStaff && (
                    <button type="button" onClick={() => void deleteDoc(doc(db, 'busRoutes', r.id))} className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-700 font-devanagari whitespace-pre-line bg-slate-50 rounded-lg p-3 border border-slate-100">
                  {r.stopsAndTimes}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
                  <span>चालक: <strong>{r.driverName}</strong> ({r.driverPhone})</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    मासिक भाडा: Rs. {r.monthlyFareNpr.toLocaleString()}
                  </span>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Bus Route Modal */}
      {routeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSaveRoute(e)} className="w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#0f2744] font-devanagari">नयाँ बस रुट थप्नुहोस्</h3>
              <button type="button" onClick={() => setRouteModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="रुटको नाम (उदा: बजार – स्कूल) *" value={rName} onChange={(e) => setRName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="रुट कोड (R-1)" value={rCode} onChange={(e) => setRCode(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              <input placeholder="गाडी नं. (बा १ क १२३४)" value={rVehicle} onChange={(e) => setRVehicle(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <input placeholder="चालकको नाम" value={rDriver} onChange={(e) => setRDriver(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              <input placeholder="चालकको मोबाइल नं." value={rPhone} onChange={(e) => setRPhone(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              <input type="number" min={0} placeholder="मासिक भाडा (NPR)" value={rFare} onChange={(e) => setRFare(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              <input type="number" min={1} placeholder="सिट क्षमता" value={rCap} onChange={(e) => setRCap(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
            </div>
            <textarea required rows={3} placeholder="स्टप र समय तालिका (जस्तै: ८:०० बसपार्क → ८:१५ चोक → ८:४० विद्यालय)" value={rStops} onChange={(e) => setRStops(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRouteModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer">Save Route</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
