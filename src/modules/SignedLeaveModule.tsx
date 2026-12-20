import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  FileSignature,
  Printer,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { SignatureModal, SignaturePad } from '../components/SignaturePad';
import { BS_MONTHS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType, sanitizeDocId } from '../lib/firebase';
import { softDeleteToTrash } from '../lib/utils';
import { LeaveCategory, SignedLeaveApplication, StaffRecord, Student } from '../types/portal';

const LEAVE_CATEGORIES: LeaveCategory[] = [
  'Casual (भैपरी)',
  'Sick (बिरामी)',
  'Festival (पर्व)',
  'Study (अध्ययन)',
  'Other (अन्य)',
];

const ALLOWANCE: Record<string, number> = {
  'Casual (भैपरी)': 12,
  'Sick (बिरामी)': 12,
  'Festival (पर्व)': 6,
  'Study (अध्ययन)': 3,
  'Other (अन्य)': 6,
};

export function SignedLeaveModule() {
  const { user, userProfile, effectiveRole, isStaff, isAdminOrHead, isDeveloper, schoolProfile, notify } = usePortal();
  const [tab, setTab] = useState<'teacher' | 'student'>(
    effectiveRole === 'parent' ? 'student' : 'teacher'
  );
  const [applications, setApplications] = useState<SignedLeaveApplication[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [signModalTarget, setSignModalTarget] = useState<SignedLeaveApplication | null>(null);
  const [printTarget, setPrintTarget] = useState<SignedLeaveApplication | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SignedLeaveApplication | null>(null);

  const [form, setForm] = useState({
    leaveCategory: LEAVE_CATEGORIES[0],
    studentId: '',
    monthBs: BS_MONTHS[0] as string,
    dayStart: 12,
    dayEnd: 12,
    reason: '',
    signature: '',
  });

  useEffect(() => {
    if (!user) return;
    const qLeaves = isStaff
      ? query(collection(db, 'signedLeaves'), where('visibility', '==', 'school'), limit(100))
      : query(collection(db, 'signedLeaves'), where('submittedByUid', '==', user.uid), limit(50));

    const u1 = onSnapshot(
      qLeaves,
      (snap) => {
        setApplications(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SignedLeaveApplication, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'signedLeaves')
    );

    const u2 = onSnapshot(
      query(collection(db, 'students'), where('visibility', '==', 'school'), limit(250)),
      (snap) => setStudents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))),
      (err) => console.warn('student list notice:', err.message)
    );

    const u3 = onSnapshot(
      query(collection(db, 'staff'), where('visibility', '==', 'school'), limit(100)),
      (snap) => setStaffList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) }))),
      (err) => console.warn('staff list notice:', err.message)
    );

    return () => {
      u1();
      u2();
      u3();
    };
  }, [user, isStaff]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!form.signature) {
      notify('Please draw or upload your digital signature before submitting.', 'error');
      return;
    }

    const start = Math.min(form.dayStart, form.dayEnd);
    const end = Math.max(form.dayStart, form.dayEnd);
    const daysCount = Math.max(1, end - start + 1);
    const nowStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });

    let applicantName = userProfile?.displayName || user.displayName || 'Teacher';
    let routedToName = schoolProfile.headTeacherName || 'Head Teacher';
    let extraStudent: Partial<SignedLeaveApplication> = {};

    if (tab === 'student') {
      const stu = students.find((s) => s.id === form.studentId);
      if (!stu) {
        notify('Please select a student.', 'error');
        return;
      }
      applicantName = stu.fullName;
      const ct = staffList.find(
        (st) => st.category === 'teacher' && st.assignedClassTeacher === stu.grade
      );
      routedToName = ct?.fullName || schoolProfile.headTeacherName || 'Class Teacher';
      extraStudent = {
        studentId: stu.id,
        grade: stu.grade,
        rollNo: stu.rollNo,
      };
    }

    const id = generateDocId('sleave');
    try {
      await setDoc(doc(db, 'signedLeaves', id), {
        applicantType: tab,
        leaveCategory: form.leaveCategory,
        applicantName,
        applicantRoleLabel: tab === 'teacher' ? 'Teacher / Staff' : 'Student (via Parent)',
        ...extraStudent,
        dateBs: `${schoolProfile.currentYearBs}/${String(BS_MONTHS.indexOf(form.monthBs as (typeof BS_MONTHS)[number]) + 1).padStart(2, '0')}/${String(start).padStart(2, '0')}`,
        monthBs: form.monthBs,
        dayStart: start,
        dayEnd: end,
        daysCount,
        reason: form.reason.trim(),
        applicantSignature: form.signature,
        applicantSignedAt: nowStr,
        routedToName,
        status: 'pending',
        submittedByUid: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setForm({ ...form, reason: '', signature: '' });
      notify(
        tab === 'teacher'
          ? 'Private teacher leave submitted to Head Teacher with e-signature.'
          : `Student leave sent to ${routedToName} with parent signature.`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `signedLeaves/${id}`);
    }
  };

  const handleApproveWithSignature = async (approverSignature: string) => {
    const target = signModalTarget;
    if (!target || !user) return;
    const nowStr = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    const approverName = userProfile?.displayName || user.displayName || 'Approver';

    try {
      await updateDoc(doc(db, 'signedLeaves', target.id), {
        status: 'approved',
        approverSignature,
        approverName,
        approverSignedAt: nowStr,
        updatedAt: serverTimestamp(),
      });

      // If student leave, auto-sync Yellow "L" into attendance register for all requested days
      if (target.applicantType === 'student' && target.studentId && target.grade) {
        const monthKey = target.monthBs.split(' ')[0];
        const attId = sanitizeDocId(`${target.studentId}_${schoolProfile.academicYearBs}_${monthKey}`);
        const attRef = doc(db, 'attendance', attId);
        const snap = await getDoc(attRef);
        const existingDays = snap.exists() ? { ...(snap.data().days || {}) } : {};
        for (let d = target.dayStart; d <= target.dayEnd; d++) {
          existingDays[String(d)] = 'L';
        }
        if (snap.exists()) {
          await updateDoc(attRef, {
            days: existingDays,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(attRef, {
            studentId: target.studentId,
            studentName: target.applicantName,
            grade: target.grade,
            yearBs: schoolProfile.academicYearBs,
            monthBs: target.monthBs,
            days: existingDays,
            isLocked: false,
            createdBy: user.uid,
            visibility: 'school',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      notify(
        target.applicantType === 'student'
          ? 'Approved with signature & auto-marked "L" in attendance register.'
          : 'Teacher leave approved with Head Teacher signature.',
        'success'
      );
      setSignModalTarget(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `signedLeaves/${target.id}`);
    }
  };

  const handleReject = async (rec: SignedLeaveApplication) => {
    try {
      await updateDoc(doc(db, 'signedLeaves', rec.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      notify('Leave application marked rejected.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `signedLeaves/${rec.id}`);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'signedLeaves',
        originalDocId: deleteTarget.id,
        moduleName: 'Module 10 · Signed Leave',
        recordLabel: `${deleteTarget.applicantName} (${deleteTarget.leaveCategory})`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Moved to Developer Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  // Compute remaining teacher leave balance for signed-in user
  const myApprovedTeacherLeaves = applications.filter(
    (a) =>
      a.applicantType === 'teacher' &&
      a.submittedByUid === user?.uid &&
      a.status === 'approved'
  );
  const usedByCategory = (cat: string) =>
    myApprovedTeacherLeaves
      .filter((a) => a.leaveCategory === cat)
      .reduce((acc, a) => acc + (a.daysCount || 0), 0);

  const visibleApps = applications.filter((a) => a.applicantType === tab);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs text-slate-500">Module 10 · हस्ताक्षरसहित गोप्य अनलाइन बिदा निवेदन</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Private E-Signed Leave Management
          </h1>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {isStaff && (
            <button
              onClick={() => setTab('teacher')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                tab === 'teacher' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Teacher Leave
            </button>
          )}
          <button
            onClick={() => setTab('student')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'student' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Student Leave (Parent)
          </button>
        </div>
      </div>

      {/* Auto-updated Teacher Leave Balance */}
      {tab === 'teacher' && isStaff && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
          {LEAVE_CATEGORIES.slice(0, 4).map((cat) => {
            const used = usedByCategory(cat);
            const remain = Math.max(0, ALLOWANCE[cat] - used);
            return (
              <div key={cat} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 font-devanagari">{cat}</p>
                <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {remain} <span className="text-xs font-normal text-slate-400">/ {ALLOWANCE[cat]} days left</span>
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">{used} days approved</p>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 no-print">
        {/* Application Form with Digital Signature Canvas */}
        <form onSubmit={(e) => void handleSubmit(e)} className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {tab === 'teacher' ? 'New Teacher Leave Application' : 'New Student Leave Application'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {tab === 'teacher'
                ? `Privately routed to Head Teacher (${schoolProfile.headTeacherName})`
                : 'Digitally signed by parent & routed to assigned Class Teacher'}
            </p>
          </div>

          {tab === 'student' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student</label>
              <select
                required
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.grade} · Roll {s.rollNo})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Leave Type</label>
              <select
                value={form.leaveCategory}
                onChange={(e) => setForm({ ...form, leaveCategory: e.target.value as LeaveCategory })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
              >
                {LEAVE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nepali Month</label>
              <select
                value={form.monthBs}
                onChange={(e) => setForm({ ...form, monthBs: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
              >
                {BS_MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">From Day</label>
              <input
                type="number"
                min={1}
                max={32}
                value={form.dayStart}
                onChange={(e) => setForm({ ...form, dayStart: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">To Day</label>
              <input
                type="number"
                min={1}
                max={32}
                value={form.dayEnd}
                onChange={(e) => setForm({ ...form, dayEnd: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason (कारण)</label>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
              placeholder="Write brief reason for leave..."
            />
          </div>

          <SignaturePad
            value={form.signature}
            onChange={(sig) => setForm({ ...form, signature: sig })}
            label={tab === 'teacher' ? 'Teacher E-Signature (निवेदकको हस्ताक्षर)' : 'Parent E-Signature (अभिभावकको हस्ताक्षर)'}
          />

          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            Submit Signed Leave Application
          </button>
        </form>

        {/* Applications Queue */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              {tab === 'teacher' ? 'Teacher Leave Records' : 'Student Leave Applications'}
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{visibleApps.length} records</span>
          </div>

          {visibleApps.length === 0 ? (
            <div className="p-12 text-center">
              <FileSignature className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">No signed leave applications yet</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleApps.map((app) => {
                const canApprove =
                  app.status === 'pending' &&
                  ((app.applicantType === 'teacher' && isAdminOrHead) ||
                    (app.applicantType === 'student' && isStaff));
                return (
                  <li key={app.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {app.applicantName}
                          {app.grade ? ` · ${app.grade}` : ''} · {app.leaveCategory}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {app.monthBs} Days {app.dayStart}–{app.dayEnd} ({app.daysCount} day{app.daysCount > 1 ? 's' : ''}) · Routed to: {app.routedToName}
                        </p>
                        <p className="text-sm text-slate-700 mt-2 font-devanagari">{app.reason}</p>
                      </div>
                      <span
                        className={`text-xs font-bold uppercase whitespace-nowrap ${
                          app.status === 'approved'
                            ? 'text-emerald-700'
                            : app.status === 'rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-2">
                      {app.applicantSignature && (
                        <div className="text-[10px] text-slate-500">
                          <img src={app.applicantSignature} alt="Applicant Signature" className="h-9 border border-slate-200 rounded bg-white px-1" />
                          <span>Signed: {app.applicantSignedAt}</span>
                        </div>
                      )}
                      {app.approverSignature && (
                        <div className="text-[10px] text-slate-500">
                          <img src={app.approverSignature} alt="Approver Signature" className="h-9 border border-emerald-200 rounded bg-white px-1" />
                          <span>Approved by {app.approverName}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {canApprove && (
                        <>
                          <button
                            onClick={() => setSignModalTarget(app)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Sign & Approve
                          </button>
                          <button
                            onClick={() => void handleReject(app)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-100 text-rose-700 rounded-lg cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => {
                          setPrintTarget(app);
                          window.setTimeout(() => window.print(), 200);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print Letter
                      </button>
                      {(isDeveloper || app.submittedByUid === user?.uid) && (
                        <button
                          onClick={() => setDeleteTarget(app)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-rose-700 hover:bg-rose-50 rounded-lg ml-auto cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Printable Official Nepali Leave Application */}
      {printTarget && (
        <div className="print-only p-10 bg-white text-slate-900 font-devanagari">
          <div className="text-center border-b-2 border-[#9f1239] pb-4 mb-6">
            <h2 className="text-2xl font-bold text-[#9f1239]">{schoolProfile.schoolNameNp}</h2>
            <p className="text-sm font-semibold">{schoolProfile.schoolNameEn}</p>
            <p className="text-xs">{schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS {schoolProfile.iemisCode}</p>
            <p className="text-base font-bold mt-3 underline">आधिकारिक बिदा निवेदन (Official Leave Application)</p>
          </div>
          <p className="text-right text-sm mb-4">मिति: {printTarget.dateBs}</p>
          <p className="text-sm mb-4">श्री {printTarget.routedToName}ज्यू,<br />{schoolProfile.schoolNameNp}।</p>
          <p className="text-sm font-bold mb-4">विषय: {printTarget.leaveCategory} बिदा स्वीकृत गरिदिनुहुन।</p>
          <p className="text-sm leading-7 mb-8">
            महोदय, उपरोक्त सम्बन्धमा म/मेरो छोरा/छोरी <strong>{printTarget.applicantName}</strong> {printTarget.grade ? `(कक्षा: ${printTarget.grade})` : ''} लाई देहाय बमोजिमको कारणले <strong>{printTarget.monthBs}</strong> को दिन <strong>{printTarget.dayStart} देखि {printTarget.dayEnd}</strong> सम्म जम्मा <strong>{printTarget.daysCount} दिन</strong> बिदा आवश्यक परेकाले स्वीकृत गरिदिनुहुन हार्दिक अनुरोध गर्दछु।<br /><br />
            कारण: {printTarget.reason}
          </p>
          <div className="grid grid-cols-2 gap-10 mt-14">
            <div className="text-center">
              {printTarget.applicantSignature && (
                <img src={printTarget.applicantSignature} alt="Applicant Signature" className="h-14 mx-auto mb-2" />
              )}
              <div className="border-t border-slate-400 pt-1 text-xs">
                <p className="font-bold">निवेदकको हस्ताक्षर ({printTarget.applicantName})</p>
                <p>{printTarget.applicantSignedAt}</p>
              </div>
            </div>
            <div className="text-center">
              {printTarget.approverSignature && (
                <img src={printTarget.approverSignature} alt="Approver Signature" className="h-14 mx-auto mb-2" />
              )}
              <div className="border-t border-slate-400 pt-1 text-xs">
                <p className="font-bold">स्वीकृत गर्नेको हस्ताक्षर ({printTarget.approverName || 'Pending'})</p>
                <p>{printTarget.approverSignedAt || printTarget.status.toUpperCase()}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <SignatureModal
        open={Boolean(signModalTarget)}
        title="Approve & Sign Leave Application"
        subtitle={`Approving ${signModalTarget?.applicantName}'s ${signModalTarget?.leaveCategory} leave (${signModalTarget?.daysCount} day(s)).`}
        onCancel={() => setSignModalTarget(null)}
        onConfirm={handleApproveWithSignature}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Leave Record to Trash Bin?"
        description="This leave application will be moved to Layer 1 Developer Trash Bin and can be restored."
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleSoftDelete()}
      />
    </div>
  );
}
