import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Building2,
  Download,
  Eye,
  HeartHandshake,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { MemberApprovalsPanel } from '../components/MemberApprovalsPanel';
import { ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, DEFAULT_SCHOOL_ID, handleFirestoreError, OperationType, schoolCol, schoolDoc } from '../lib/firebase';
import {
  downloadFullBackupJson,
  formatTimestamp,
  restoreFromTrash,
} from '../lib/utils';
import { SchoolRecord, SupportContribution, TrashItem, UserRole } from '../types/portal';

export function DeveloperControlPanel() {
  const { isDeveloper, activeSchoolId, switchDeveloperSchool, schoolProfile, viewAsRole, setViewAsRole, notify } = usePortal();
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [contributions, setContributions] = useState<SupportContribution[]>([]);
  const [previewScreenshot, setPreviewScreenshot] = useState<SupportContribution | null>(null);
  const [permTarget, setPermTarget] = useState<TrashItem | null>(null);
  const [emptyAllOpen, setEmptyAllOpen] = useState(false);
  const [backingUp, setBackingUp] = useState(false);

  useEffect(() => {
    if (!isDeveloper) return;

    const u1 = onSnapshot(
      query(schoolCol('trashBin'), where('deletedByUid', '!=', ''), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TrashItem, 'id'>),
        }));
        setTrash(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'trashBin')
    );

    const u3 = onSnapshot(
      query(collection(db, 'supportContributions'), where('submittedByUid', '!=', ''), limit(100)),
      (snap) => {
        setContributions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportContribution, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'supportContributions')
    );

    const uSchools = onSnapshot(
      query(collection(db, 'schools'), where('active', '==', true), limit(100)),
      (snap) => {
        setSchools(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SchoolRecord, 'id'>),
          }))
        );
      },
      (err) => console.warn('schools list notice:', err.message)
    );

    return () => {
      u1();
      u3();
      uSchools();
    };
  }, [isDeveloper, activeSchoolId]);

  if (!isDeveloper) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <ShieldCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Developer Access Only</h2>
        <p className="text-sm text-slate-600 mt-1">
          This 2-layer protection console is restricted to authorized system administrators.
        </p>
      </div>
    );
  }

  const handleBackup = async () => {
    setBackingUp(true);
    try {
      const file = await downloadFullBackupJson(schoolProfile.schoolNameEn);
      notify(`Full JSON database backup downloaded: ${file}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Backup failed.', 'error');
    } finally {
      setBackingUp(false);
    }
  };

  const handleRestore = async (item: TrashItem) => {
    try {
      await restoreFromTrash(item);
      notify(`Restored "${item.recordLabel}" back to ${item.originalCollection}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  const handlePermanentDeleteOne = async () => {
    if (!permTarget) return;
    try {
      await downloadFullBackupJson(schoolProfile.schoolNameEn);
      await deleteDoc(schoolDoc('trashBin', permTarget.id));
      notify(`Auto-backup downloaded & "${permTarget.recordLabel}" permanently deleted.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `trashBin/${permTarget.id}`);
    } finally {
      setPermTarget(null);
    }
  };

  const handleEmptyTrash = async () => {
    try {
      await downloadFullBackupJson(schoolProfile.schoolNameEn);
      for (const item of trash) {
        await deleteDoc(schoolDoc('trashBin', item.id));
      }
      notify('Auto-backup downloaded & Trash Bin permanently emptied.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to empty trash.', 'error');
    } finally {
      setEmptyAllOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#9f1239] font-medium">2-Layer Safe Developer Protection</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Developer Control Panel & Trash Bin
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void handleBackup()}
            disabled={backingUp}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {backingUp ? 'Exporting...' : 'Download Full JSON Backup'}
          </button>
          {trash.length > 0 && (
            <button
              onClick={() => setEmptyAllOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empty Trash Bin (Layer 2)
            </button>
          )}
        </div>
      </div>

      {/* Multi-School Switcher */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-5 h-5 text-[#0f2744]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Registered Schools ({schools.length + 1})
              </h2>
              <p className="text-xs text-slate-500">
                Switch between the main school and any newly self-registered school to manage or inspect its isolated workspace.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">
            Active: {activeSchoolId}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => switchDeveloperSchool(DEFAULT_SCHOOL_ID)}
            className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
              activeSchoolId === DEFAULT_SCHOOL_ID
                ? 'bg-[#0f2744] text-white border-[#0f2744]'
                : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <p className="text-xs font-bold">Main School (Default)</p>
            <p className={`text-[10px] font-mono mt-0.5 ${activeSchoolId === DEFAULT_SCHOOL_ID ? 'text-slate-300' : 'text-slate-500'}`}>
              ID: {DEFAULT_SCHOOL_ID}
            </p>
          </button>

          {schools.map((sch) => {
            const isActive = activeSchoolId === sch.id;
            return (
              <button
                key={sch.id}
                type="button"
                onClick={() => switchDeveloperSchool(sch.id)}
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#0f2744] text-white border-[#0f2744]'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-[#0f2744]/40'
                }`}
              >
                <p className="text-xs font-bold truncate">{sch.name}</p>
                <p className={`text-[10px] mt-0.5 truncate ${isActive ? 'text-slate-300' : 'text-slate-500'}`}>
                  {sch.iemisCode ? `IEMIS: ${sch.iemisCode}` : sch.address || sch.id}
                </p>
                <p className={`text-[10px] font-mono truncate ${isActive ? 'text-amber-300' : 'text-slate-400'}`}>
                  {sch.id}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Role Preview Switcher */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">Role View Preview</h2>
        <p className="text-xs text-slate-500 mb-4">
          Inspect how the portal renders for each role while keeping your verified Developer privileges active.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setViewAsRole(null)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              !viewAsRole
                ? 'bg-[#0f2744] text-white border-[#0f2744]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Developer (Actual)
          </button>
          {(['head_teacher', 'teacher', 'smc', 'pta', 'parent'] as UserRole[]).map((role) => (
            <button
              key={role}
              onClick={() => setViewAsRole(role)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                viewAsRole === role
                  ? 'bg-[#9f1239] text-white border-[#9f1239]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Preview: {ROLE_LABELS[role].en}
            </button>
          ))}
        </div>
      </section>

      {/* Layer 1: Soft Delete Trash Bin */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Layer 1: Developer Trash Bin (Recoverable Soft Deletes)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every record deleted across Modules 1–18 is stored here safely with timestamp for one-click recovery.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
            {trash.length} items
          </span>
        </div>

        {trash.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Trash Bin is clean. No soft-deleted records waiting for recovery.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Module / Collection</th>
                  <th className="px-4 py-3 font-semibold">Record Label</th>
                  <th className="px-4 py-3 font-semibold">Deleted By</th>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold text-right">Recovery / Erase</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trash.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs font-semibold text-slate-800 whitespace-nowrap">
                      {item.moduleName}
                    </td>
                    <td className="px-4 py-3 text-slate-900 font-medium">{item.recordLabel}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{item.deletedByEmail}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-600 whitespace-nowrap tabular-nums">
                      {formatTimestamp(item.deletedAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={() => void handleRestore(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer font-devanagari"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore Data (फिर्ता ल्याउनुहोस्)
                      </button>
                      <button
                        onClick={() => setPermTarget(item)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-rose-200 text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Erase
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pending Member Role Requests & User Access Control */}
      <MemberApprovalsPanel />

      {/* Module 18: Support Contributions Log (Developer Only) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartHandshake className="w-5 h-5 text-[#9f1239]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Support Developer Contributions (Module 18)
              </h2>
              <p className="text-xs text-slate-500">
                Private log visible strictly to authorized developer accounts.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
            {contributions.length} records
          </span>
        </div>
        {contributions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No support confirmations submitted yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Supporter</th>
                  <th className="px-4 py-3 font-semibold">School</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Transaction ID</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contributions.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {c.supporterName}
                      {c.note && <p className="text-[11px] font-normal text-slate-500">{c.note}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{c.schoolName}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-emerald-700">
                      NPR {c.amountNpr}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{c.transactionId}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {formatTimestamp(c.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {c.screenshotDataUrl && (
                        <button
                          onClick={() => setPreviewScreenshot(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Receipt
                        </button>
                      )}
                      <button
                        onClick={() => {
                          void deleteDoc(doc(db, 'supportContributions', c.id)).then(() =>
                            notify('Support entry removed.')
                          );
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer"
                        title="Delete entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewScreenshot && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-5 max-w-md w-full space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Receipt — {previewScreenshot.supporterName} (NPR {previewScreenshot.amountNpr})
              </h3>
              <button
                onClick={() => setPreviewScreenshot(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewScreenshot.screenshotDataUrl}
              alt="Payment receipt"
              className="w-full max-h-[65vh] object-contain rounded-lg border border-slate-200"
            />
          </div>
        </div>
      )}

      {/* Layer 2 Modals requiring typed "DELETE" + Auto JSON backup */}
      <ConfirmModal
        open={Boolean(permTarget)}
        title="Layer 2: Permanently Erase Record?"
        description={`A full JSON database backup will download automatically FIRST before "${permTarget?.recordLabel}" is permanently erased from Firestore.`}
        confirmLabel="Backup & Permanently Delete"
        requireTypedWord="DELETE"
        danger
        onCancel={() => setPermTarget(null)}
        onConfirm={() => void handlePermanentDeleteOne()}
      />

      <ConfirmModal
        open={emptyAllOpen}
        title="Layer 2: Empty Entire Trash Bin?"
        description={`A full JSON database backup will download automatically FIRST before permanently erasing all ${trash.length} items from the Trash Bin.`}
        confirmLabel="Backup & Empty Trash"
        requireTypedWord="DELETE"
        danger
        onCancel={() => setEmptyAllOpen(false)}
        onConfirm={() => void handleEmptyTrash()}
      />
    </div>
  );
}
