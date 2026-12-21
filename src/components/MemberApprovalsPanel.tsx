import { useEffect, useState } from 'react';
import { Ban, CheckCircle2, Clock, Copy, Link2, Plus, Trash2, UserCheck, UserCog, XCircle } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildInviteUrl, generateInviteToken } from '../lib/invite';
import { SchoolInvite, UserProfile, UserRole } from '../types/portal';
import { ConfirmModal } from './ConfirmModal';

const ASSIGNABLE_NON_DEV_ROLES: UserRole[] = ['head_teacher', 'teacher', 'smc', 'pta', 'parent'];

export function MemberApprovalsPanel({ standalone = false }: { standalone?: boolean }) {
  const { user, isDeveloper, isStaff, activeSchoolId, notify } = usePortal();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<SchoolInvite[]>([]);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [pendingRoleDraft, setPendingRoleDraft] = useState<Record<string, UserRole>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!isStaff) return;
    const usersQuery = isDeveloper
      ? query(collection(db, 'users'), where('uid', '!=', ''), limit(200))
      : query(collection(db, 'users'), where('schoolId', '==', activeSchoolId), limit(200));
    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as UserProfile)
          .filter((u) => (u.schoolId || 'default') === activeSchoolId);
        setUsers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
    const invitesQuery = isDeveloper
      ? query(collection(db, 'schoolInvites'), where('createdBy', '!=', ''), limit(50))
      : query(collection(db, 'schoolInvites'), where('schoolId', '==', activeSchoolId), limit(50));
    const unsubInvites = onSnapshot(
      invitesQuery,
      (snap) => {
        setInvites(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolInvite, 'id'>) }))
            .filter((inv) => (inv.schoolId || 'default') === activeSchoolId)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'schoolInvites')
    );
    return () => {
      unsubUsers();
      unsubInvites();
    };
  }, [isStaff, isDeveloper, activeSchoolId]);

  const handleCreateInvite = async (role: 'head_teacher' | 'teacher') => {
    if (!user) return;
    setCreatingInvite(true);
    const token = generateInviteToken(role);
    const label =
      role === 'head_teacher'
        ? 'Head Teacher Direct Link'
        : 'Focal Person / Teacher Direct Link';
    const maxUses = 0; // 0 = Unlimited (असीमित)
    try {
      await setDoc(doc(db, 'schoolInvites', token), {
        schoolId: activeSchoolId,
        role,
        label,
        active: true,
        maxUses,
        usedCount: 0,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const url = buildInviteUrl(token);
      try {
        await navigator.clipboard.writeText(url);
        notify(`${label} बन्यो र कपी भयो! अब सिधै पठाउनुहोस्।`, 'success');
      } catch {
        notify(`${label} बन्यो! तलको Copy बटन थिच्नुहोस्।`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `schoolInvites/${token}`);
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async (token: string) => {
    const url = buildInviteUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      notify('Direct Invite लिंक कपी भयो!', 'success');
    } catch {
      notify(url, 'info');
    }
  };

  const handleToggleInvite = async (inv: SchoolInvite) => {
    try {
      await updateDoc(doc(db, 'schoolInvites', inv.id), {
        active: !inv.active,
        updatedAt: serverTimestamp(),
      });
      notify(inv.active ? 'Invite लिंक बन्द गरियो।' : 'Invite लिंक फेरि सक्रिय गरियो।', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `schoolInvites/${inv.id}`);
    }
  };

  const handleDeleteInvite = async (inv: SchoolInvite) => {
    try {
      await deleteDoc(doc(db, 'schoolInvites', inv.id));
      notify('Invite लिंक मेटाइयो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `schoolInvites/${inv.id}`);
    }
  };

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
            Developer, Head Teacher, Focal Person र Vice Focal Person ले यहाँबाट अनुरोध स्वीकृत, Invite लिंक निर्माण र पुराना सदस्यहरू Block/Remove गर्न सक्छन्।
          </p>
        </div>
      )}

      {/* Shareable School Code for teachers/parents/SMC/PTA to join this specific school */}
      <section className="bg-sky-50 border border-sky-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-sky-950 font-devanagari">
            यो विद्यालयको School Code (शिक्षक, अभिभावक, SMC/PTA लाई जोडिन दिनुहोस्)
          </p>
          <p className="text-sm font-mono font-bold text-[#0f2744] mt-0.5 break-all">
            {activeSchoolId}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard
              .writeText(activeSchoolId)
              .then(() => notify('School Code कपी भयो!', 'success'))
              .catch(() => notify(activeSchoolId, 'info'));
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold cursor-pointer shrink-0"
        >
          <Copy className="w-3.5 h-3.5" /> Copy Code
        </button>
      </section>

      {/* Direct No-Approval Invite Links for Head Teacher & Focal Person */}
      <section className="bg-white border border-emerald-300 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-emerald-50 border-b border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-emerald-950 font-devanagari">
                बिना Approval सिधै लगइन लिंक (Head Teacher / Focal Person)
              </h2>
              <p className="text-[11px] text-emerald-800">
                यो सुरक्षित लिंक WhatsApp/Messenger मा पठाउनुहोस् — खोलेर Google लगइन गर्नासाथ सिधै पोर्टल खुल्छ।
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={creatingInvite}
              onClick={() => void handleCreateInvite('head_teacher')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Head Teacher Link
            </button>
            <button
              type="button"
              disabled={creatingInvite}
              onClick={() => void handleCreateInvite('teacher')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Focal Person Link
            </button>
          </div>
        </div>

        {invites.length === 0 ? (
          <p className="px-5 py-4 text-xs text-slate-500">
            अहिले कुनै Invite लिंक बनेको छैन। माथिको बटन थिची नयाँ लिंक बनाउनुहोस् र कपी गरेर पठाउनुहोस्।
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {invites.map((inv) => {
              const url = buildInviteUrl(inv.id);
              return (
                <li
                  key={inv.id}
                  className="px-5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{inv.label}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          !inv.active
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {!inv.active ? 'Disabled' : 'Active · Unlimited'}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        प्रयोग: {inv.usedCount} ({inv.maxUses === 0 ? 'असीमित / Unlimited' : `/${inv.maxUses}`})
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-600 truncate mt-1">{url}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite(inv.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleInvite(inv)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {inv.active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteInvite(inv)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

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
              पुराना Head Teacher, Focal Person, Teacher, Parent, SMC र PTA को रोल परिवर्तन, Block वा Remove यहाँबाट गर्न सकिन्छ।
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
                <th className="px-4 py-3 font-semibold text-right">Actions (ब्लक / हटाउनुहोस्)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {otherUsers.map((u) => {
                const isProtectedDev = u.role === 'developer' && !isDeveloper;
                const isSelf = u.uid === user?.uid;
                const isLocked = u.role === 'developer' || isSelf;
                const status = u.approvalStatus || 'approved';
                return (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {u.displayName}
                      {isSelf && (
                        <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                          You
                        </span>
                      )}
                    </td>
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
                        {status === 'rejected' ? 'Blocked / Rejected' : 'Approved'}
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
                    <td className="px-4 py-3 text-right">
                      {isLocked ? (
                        <span className="text-[11px] text-slate-400">Protected</span>
                      ) : (
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {status === 'rejected' ? (
                            <button
                              type="button"
                              disabled={busyUid === u.uid}
                              onClick={() => void handleRoleChange(u, u.role)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Unblock
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyUid === u.uid}
                              onClick={() => void handleReject(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                            >
                              <Ban className="w-3.5 h-3.5" /> Block
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyUid === u.uid}
                            onClick={() => setRemoveTarget(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="प्रयोगकर्ता खाता हटाउनुहोस्?"
        description={
          removeTarget
            ? `${removeTarget.displayName} (${removeTarget.email}) लाई पोर्टलबाट स्थायी रूपमा हटाउन निश्चित हुनुहुन्छ? सरुवा भई गएका पुराना Head Teacher, Focal Person, Teacher, Parent, SMC वा PTA को पहुँच तुरुन्तै बन्द हुन्छ।`
            : ''
        }
        confirmLabel="Remove User (हटाउनुहोस्)"
        danger
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (!removeTarget) return;
          const target = removeTarget;
          setRemoveTarget(null);
          setBusyUid(target.uid);
          void deleteDoc(doc(db, 'users', target.uid))
            .then(() => {
              notify(`${target.displayName} लाई पोर्टलबाट हटाइयो।`, 'success');
            })
            .catch((err) => {
              handleFirestoreError(err, OperationType.DELETE, `users/${target.uid}`);
            })
            .finally(() => setBusyUid(null));
        }}
      />
    </div>
  );
}
