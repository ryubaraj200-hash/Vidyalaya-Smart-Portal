import React, { useEffect, useState } from 'react';
import { QrCode, Upload } from 'lucide-react';
import { doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { usePortal } from '../context/PortalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile } from '../lib/utils';
import { DeveloperSupportConfig } from '../types/portal';

const DEFAULT_CFG: DeveloperSupportConfig = {
  qrDataUrl: '',
  esewaId: '',
  displayName: 'Raj Rai',
  message: '',
};

export function SupportDeveloperModule() {
  const { user, isDeveloper, notify } = usePortal();

  const [config, setConfig] = useState<DeveloperSupportConfig>(DEFAULT_CFG);
  const [hasDoc, setHasDoc] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const ref = doc(db, 'developerSupportConfig', 'main');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as DeveloperSupportConfig;
          setHasDoc(true);
          setConfig(data);
        } else {
          setHasDoc(false);
          setConfig(DEFAULT_CFG);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'developerSupportConfig/main')
    );
    return () => unsub();
  }, []);

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isDeveloper || !user) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageFile(file, 800, 0.85);
      if (dataUrl.length > 290000) {
        notify('QR image too large. Please upload a smaller image.', 'error');
        return;
      }
      const ref = doc(db, 'developerSupportConfig', 'main');
      const payload = {
        qrDataUrl: dataUrl,
        esewaId: (config.esewaId || '').slice(0, 120),
        displayName: (config.displayName || 'Raj Rai').slice(0, 120),
        message: (config.message || '').slice(0, 1500),
        updatedBy: user.uid,
      };
      if (hasDoc) {
        await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() });
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('QR updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'developerSupportConfig/main');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center py-6 px-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm flex items-center justify-center">
        {config.qrDataUrl ? (
          <img
            src={config.qrDataUrl}
            alt="Developer QR"
            className="w-72 h-72 sm:w-80 sm:h-80 object-contain rounded-lg"
          />
        ) : (
          <div className="w-72 h-72 sm:w-80 sm:h-80 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl flex items-center justify-center text-slate-400">
            <QrCode className="w-20 h-20" />
          </div>
        )}
      </div>

      {isDeveloper && (
        <label className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors">
          <Upload className="w-3.5 h-3.5" />
          {uploading ? 'Uploading...' : config.qrDataUrl ? 'Replace QR' : 'Upload QR'}
          <input
            type="file"
            accept="image/*"
            disabled={uploading}
            onChange={(e) => void handleQrUpload(e)}
            className="hidden"
          />
        </label>
      )}
    </div>
  );
}
