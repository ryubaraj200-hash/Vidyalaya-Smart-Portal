import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, UserCog, XCircle } from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile, UserRole } from '../types/portal';

const ASSIGNABLE_NON_DEV_ROLES: UserRole[] = ['head_teacher', 'teacher', 'smc', 'pta', 'parent'];

export function MemberApprovalsPanel({ standalone = false }: { standalone?: boolean }) {
  const { user, isDeveloper, isAdminOrHead, notify } = usePortal();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [pendingRoleDraft, setPendingRoleDraft] = useState<Record<string, UserRole>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdminOrHead) return;
    const unsub = onSnapshot(
      query(collection(db, 'users'), where('uid', '!=', ''), limit(200)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserProfile);
        setUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    return () => unsub();
  }, [isAdminOrHead]);

  const pendingUsers = users.filter((u) => u.approvalStatus === 'pending');
  const otherUsers = users.filter((u) => u.approvalStatus !== 'pending');

  const getDraftRole = (u: UserProfile): UserRole =>
    pendingRoleDraft[u.uid] || (u.requestedRole as UserRole) || u.role || 'parent';

  const handleApprove = async (u: UserProfile) => {
    if (!user) return;
    setBusyUid(u.uid);
    const chosenRole = getDraftRole(u);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        role: chosenRole,
        approvalStatus: 'approved',
        approvedBy: user.uid,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify(`${u.displayName} लाई ${ROLE_LABELS[chosenRole].np} को रूपमा स्वीकृत गरियो।`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleReject = async (u: UserProfile) => {
    if (!user) return;
    setBusyUid(u.uid);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        approvalStatus: 'rejected',
        approvedBy: user.uid,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify(`${u.displayName} को अनुरोध अस्वीकृत गरियो।`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const handleRoleChange = async (u: UserProfile, nextRole: UserRole) => {
    if (!user) return;
    setBusyUid(u.uid);
    try {
      await updateDoc(doc(db, 'users', u.uid), {
        role: nextRole,
        approvalStatus: 'approved',
        approvedBy: user.uid,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify(`Updated ${u.displayName} to ${ROLE_LABELS[nextRole].en}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    } finally {
      setBusyUid(null);
    }
  };

  const roleOptions: UserRole[] = isDeveloper
    ? (Object.keys(ROLE_LABELS) as UserRole[])
    : ASSIGNABLE_NON_DEV_ROLES;

  return (
    <div className="space-y-6">
      {standalone && (
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            सदस्य स्वीकृति तथा रोल व्यवस्थापन
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            Parent, SMC, PTA र Staff बाट आएका Gmail लगइन अनुरोधहरू यहाँबाट स्वीकृत वा रोल परिवर्तन गर्नुहोस्।
          </p>
        </div>
      )}

      {/* Pending Requests Card */}
      <section className="bg-white border border-amber-300 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-700" />
            <div>
              <h2 className="text-base font-bold text-amber-950 font-devanagari">
                स्वीकृतिको पर्खाइमा रहेका अनुरोधहरू ({pendingUsers.length})
              </h2>
              <p className="text-xs text-amber-800">
                प्रयोगकर्ताले आफैँ छानेको रोल जाँचेर Approve वा Reject गर्नुहोस्।
              </p>
            </div>
          </div>
        </div>

        {pendingUsers.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 text-center font-devanagari">
            अहिले कुनै नयाँ अनुरोध बाँकी छैन।
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {pendingUsers.map((u) => {
              const reqRole = (u.requestedRole as UserRole) || 'parent';
              const busy = busyUid === u.uid;
              return (
                <div
                  key={u.uid}
                  className="p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{u.displayName}</span>
                      <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-900 rounded font-devanagari">
                        माग: {u.requestedRole ? ROLE_LABELS[reqRole]?.np : 'रोल छान्न बाँकी'}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-slate-600 truncate">{u.email}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-600">
                      {u.phone && <span className="font-mono">📞 {u.phone}</span>}
                      {u.requestNote && <span className="font-devanagari">📝 {u.requestNote}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={getDraftRole(u)}
                      disabled={busy}
                      onChange={(e) =>
                        setPendingRoleDraft((prev) => ({
                          ...prev,
                          [u.uid]: e.target.value as UserRole,
                        }))
                      }
                      className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                    >
                      {roleOptions.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r].en}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApprove(u)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReject(u)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* All Portal Members Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
          <UserCog className="w-5 h-5 text-[#0f2744]" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Portal User Role Management</h2>
            <p className="text-xs text-slate-500">
              स्वीकृत वा पुराना सदस्यहरूको रोल यहाँबाट परिवर्तन गर्न सकिन्छ।
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Email / Phone</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Assigned Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {otherUsers.map((u) => {
                const isProtectedDev = u.role === 'developer' && !isDeveloper;
                const status = u.approvalStatus || 'approved';
                return (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">{u.displayName}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="font-mono">{u.email}</div>
                      {u.phone && <div className="font-mono text-slate-500">{u.phone}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold ${
                          status === 'rejected' ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {status === 'rejected' ? 'Rejected' : 'Approved'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {isProtectedDev ? (
                        <span className="text-xs font-semibold text-[#0f2744]">Developer</span>
                      ) : (
                        <select
                          value={u.role}
                          disabled={busyUid === u.uid}
                          onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                          className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
                        >
                          {roleOptions.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r].en}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
