import {
  deleteDoc,
  getDocs,
  limit,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { BACKUP_COLLECTIONS } from '../constants/school';
import { TrashItem } from '../types/portal';
import { auth, generateDocId, handleFirestoreError, OperationType, schoolCol, schoolDoc } from './firebase';

export async function softDeleteToTrash(params: {
  originalCollection: TrashItem['originalCollection'];
  originalDocId: string;
  moduleName: string;
  recordLabel: string;
  snapshotData: Record<string, unknown>;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Authentication required to delete records.');
  }

  const trashId = generateDocId('trash');
  const cleanSnapshot: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params.snapshotData)) {
    if (k === 'id' || k === 'createdAt' || k === 'updatedAt' || v === undefined) {
      continue;
    }
    cleanSnapshot[k] = v;
  }

  try {
    await setDoc(schoolDoc('trashBin', trashId), {
      originalCollection: params.originalCollection,
      originalDocId: params.originalDocId,
      moduleName: params.moduleName.slice(0, 80),
      recordLabel: params.recordLabel.slice(0, 240),
      snapshotData: cleanSnapshot,
      deletedByUid: user.uid,
      deletedByEmail: user.email,
      deletedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `trashBin/${trashId}`);
  }

  try {
    await deleteDoc(schoolDoc(params.originalCollection, params.originalDocId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `${params.originalCollection}/${params.originalDocId}`
    );
  }
}

export async function restoreFromTrash(item: TrashItem): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');

  const payload: Record<string, unknown> = {
    ...item.snapshotData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if ('createdBy' in payload && item.originalCollection !== 'messages') {
    payload.createdBy = user.uid;
  }
  if (item.originalCollection === 'messages') {
    payload.senderUid = user.uid;
  }
  if (item.originalCollection === 'customSubjects') {
    delete payload.updatedAt;
  }
  if (item.originalCollection === 'leaveRequests') {
    payload.requestedByUid = user.uid;
  }

  try {
    await setDoc(schoolDoc(item.originalCollection, item.originalDocId), payload);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `${item.originalCollection}/${item.originalDocId}`
    );
  }

  try {
    await deleteDoc(schoolDoc('trashBin', item.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `trashBin/${item.id}`);
  }
}

export async function downloadFullBackupJson(schoolName = 'SmartBidyalaya'): Promise<string> {
  const backup: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    exportedBy: auth.currentUser?.email ?? 'unknown',
    portal: 'Smart Bidyalaya Portal',
    collections: {},
  };

  const collectionsData: Record<string, Array<Record<string, unknown>>> = {};

  for (const colName of BACKUP_COLLECTIONS) {
    try {
      const snap = await getDocs(schoolCol(colName));
      // limit to first 500 per collection for safety
      collectionsData[colName] = snap.docs.slice(0, 500).map((d) => ({
        id: d.id,
        ...d.data(),
      }));
    } catch {
      collectionsData[colName] = [];
    }
  }

  backup.collections = collectionsData;
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  const safeName = schoolName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
  a.href = url;
  a.download = `${safeName}_Backup_${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return a.download;
}

export async function getCollectionDocsBounded(colName: string, maxItems = 200) {
  const snap = await getDocs(schoolCol(colName));
  return snap.docs.slice(0, maxItems);
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>
): void {
  const escape = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function compressImageFile(file: File, maxWidth = 800, quality = 0.68): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function readSmallFileAsDataUrl(file: File, maxBytes = 250000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`File too large for direct storage (${Math.round(file.size / 1024)} KB). Please upload a file under ${Math.round(maxBytes / 1024)} KB.`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function playConfirmationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(660, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12);
    gain1.gain.setValueAtTime(0.18, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.3);
  } catch {
    // ignore audio block
  }
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return '—';
  if (typeof ts === 'string') return ts.slice(0, 16).replace('T', ' ');
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '—';
}

export { limit };
