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
    <div className="min-h-[65vh] flex items-center justify-center p-4">
      <div className="relative group bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-sm">
        {config.qrDataUrl ? (
          <img
            src={config.qrDataUrl}
            alt="QR"
            className="w-72 h-72 sm:w-96 sm:h-96 object-contain rounded-xl block"
          />
        ) : isDeveloper ? (
          <label className="w-72 h-72 sm:w-96 sm:h-96 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl flex flex-col items-center justify-center gap-3 text-slate-400 hover:bg-slate-100 cursor-pointer transition-colors">
            <QrCode className="w-20 h-20" />
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Uploading...' : 'QR फोटो राख्नुहोस्'}
            </span>
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={(e) => void handleQrUpload(e)}
              className="hidden"
            />
          </label>
        ) : (
          <div className="w-72 h-72 sm:w-96 sm:h-96 bg-slate-50 rounded-xl flex items-center justify-center text-slate-300">
            <QrCode className="w-20 h-20" />
          </div>
        )}

        {isDeveloper && config.qrDataUrl && (
          <label
            title="Replace QR"
            className="absolute bottom-3 right-3 p-2 rounded-full bg-white/90 border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-white shadow-sm opacity-0 group-hover:opacity-100 focus-within:opacity-100 cursor-pointer transition-opacity"
          >
            <Upload className="w-4 h-4" />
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
    </div>
  );
}
