import React, { useEffect, useState } from 'react';
import { CheckCircle2, HeartHandshake, Lock, QrCode, Save, Upload } from 'lucide-react';
import { doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile } from '../lib/utils';
import { DeveloperSupportConfig } from '../types/portal';

const DEFAULT_CFG: DeveloperSupportConfig = {
  qrDataUrl: '',
  esewaId: 'ryubaraj200@gmail.com',
  displayName: 'Raj Rai',
  message:
    'Thank you for using Vidyalaya Smart Portal! Your voluntary contribution helps maintain updates, hosting, and free enhancements for Nepali schools.',
};

export function SupportDeveloperModule() {
  const { user, isDeveloper, schoolProfile, notify } = usePortal();

  const [config, setConfig] = useState<DeveloperSupportConfig>(DEFAULT_CFG);
  const [hasDoc, setHasDoc] = useState(false);

  // Developer-only edit state
  const [editQr, setEditQr] = useState('');
  const [editEsewaId, setEditEsewaId] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('Raj Rai');
  const [editMessage, setEditMessage] = useState('');
  const [savingCfg, setSavingCfg] = useState(false);

  // Support confirmation form
  const [supporterName, setSupporterName] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [amountNpr, setAmountNpr] = useState('500');
  const [transactionId, setTransactionId] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [screenshotName, setScreenshotName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [thankYouShown, setThankYouShown] = useState(false);

  useEffect(() => {
    setSchoolName(schoolProfile.schoolNameEn || schoolProfile.schoolNameNp);
  }, [schoolProfile.schoolNameEn, schoolProfile.schoolNameNp]);

  useEffect(() => {
    const ref = doc(db, 'developerSupportConfig', 'main');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as DeveloperSupportConfig;
          setHasDoc(true);
          setConfig(data);
          setEditQr(data.qrDataUrl || '');
          setEditEsewaId(data.esewaId || '');
          setEditDisplayName(data.displayName || 'Raj Rai');
          setEditMessage(data.message || DEFAULT_CFG.message);
        } else {
          setHasDoc(false);
          setConfig(DEFAULT_CFG);
          setEditQr('');
          setEditEsewaId(DEFAULT_CFG.esewaId);
          setEditDisplayName(DEFAULT_CFG.displayName);
          setEditMessage(DEFAULT_CFG.message);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'developerSupportConfig/main')
    );
    return () => unsub();
  }, []);

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 640, 0.78);
      if (dataUrl.length > 290000) {
        notify('QR image too large. Please upload a smaller image.', 'error');
        return;
      }
      setEditQr(dataUrl);
      notify('QR code image loaded — click Save QR Settings to publish.');
    } catch {
      notify('Could not read QR image file.', 'error');
    }
  };

  const handleSaveDeveloperConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isDeveloper || !user) return;
    setSavingCfg(true);
    try {
      const ref = doc(db, 'developerSupportConfig', 'main');
      const payload = {
        qrDataUrl: editQr,
        esewaId: editEsewaId.trim().slice(0, 120),
        displayName: editDisplayName.trim().slice(0, 120) || 'Raj Rai',
        message: editMessage.trim().slice(0, 1500),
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
      notify('Developer eSewa QR settings updated & locked.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'developerSupportConfig/main');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 720, 0.65);
      if (dataUrl.length > 290000) {
        notify('Screenshot too large. Please select a smaller image.', 'error');
        return;
      }
      setScreenshotDataUrl(dataUrl);
      setScreenshotName(file.name);
      notify('Payment screenshot attached.');
    } catch {
      notify('Invalid image file.', 'error');
    }
  };

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !supporterName.trim() || !transactionId.trim()) return;
    const amt = Number(amountNpr);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Please enter a valid contribution amount in NPR.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const id = generateDocId('sup');
      await setDoc(doc(db, 'supportContributions', id), {
        supporterName: supporterName.trim().slice(0, 140),
        schoolName: schoolName.trim().slice(0, 200) || 'Vidyalaya',
        amountNpr: amt,
        transactionId: transactionId.trim().slice(0, 120),
        screenshotDataUrl: screenshotDataUrl || '',
        note: note.trim().slice(0, 1000),
        submittedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      setThankYouShown(true);
      setSupporterName('');
      setTransactionId('');
      setScreenshotDataUrl('');
      setScreenshotName('');
      setNote('');
      notify('Thank you! Your support confirmation was sent to Raj Rai.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'supportContributions');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 font-display flex items-center gap-2">
          <HeartHandshake className="w-6 h-6 text-[#9f1239]" />
          Support the Developer (निर्मातालाई सहयोग)
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Voluntary eSewa QR support for Raj Rai — creator of Vidyalaya Smart Portal.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* QR Display Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500">
            <Lock className="w-3.5 h-3.5 text-[#0f2744]" />
            Verified Official Developer QR
          </div>

          <div className="mx-auto w-64 h-64 bg-slate-50 border-2 border-dashed border-slate-300 rounded-xl flex items-center justify-center overflow-hidden p-3">
            {config.qrDataUrl ? (
              <img
                src={config.qrDataUrl}
                alt={`eSewa QR for ${config.displayName}`}
                className="w-full h-full object-contain rounded-lg"
              />
            ) : (
              <div className="space-y-2 text-slate-400">
                <QrCode className="w-16 h-16 mx-auto" />
                <p className="text-xs px-3">
                  Official eSewa QR code has not been uploaded yet by Raj Rai.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <p className="text-lg font-bold text-[#0f2744]">{config.displayName}</p>
            <p className="text-xs font-mono text-slate-600">
              eSewa / Contact: {config.esewaId || 'ryubaraj200@gmail.com'}
            </p>
            <p className="text-xs text-slate-600 pt-2 leading-relaxed">{config.message}</p>
          </div>
          <p className="text-[11px] text-slate-400 border-t border-slate-100 pt-3">
            QR code editing is strictly locked to authorized developer accounts
            (ryubaraj200@gmail.com / raiyubarj928@gmail.com).
          </p>
        </div>

        {/* Right Column: Contribution Form + Developer-Only QR Editor */}
        <div className="lg:col-span-7 space-y-6">
          {thankYouShown && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-5 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-emerald-900">
                  हार्दिक धन्यवाद! Thank You From Raj Rai
                </h3>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  Your support confirmation has been securely recorded in the Developer Control Panel.
                  Thank you for encouraging continued development of Vidyalaya Smart Portal for schools across Nepal!
                </p>
              </div>
            </div>
          )}

          {/* Optional Support Confirmation Form */}
          <form
            onSubmit={(e) => void handleSubmitContribution(e)}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Confirm Support Contribution (Optional)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                After scanning the QR code, submit your reference so Raj Rai can personally acknowledge your support.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Your Name *
                </label>
                <input
                  required
                  value={supporterName}
                  onChange={(e) => setSupporterName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  School Name *
                </label>
                <input
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Amount (NPR) *
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={amountNpr}
                  onChange={(e) => setAmountNpr(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  eSewa Transaction ID *
                </label>
                <input
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g. 0B4X8K2"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Screenshot Attachment (Optional)
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold border border-dashed border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {screenshotName ? screenshotName : 'Upload Payment Screenshot'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleScreenshotUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Message / Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Any wishes or feature requests..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer disabled:opacity-50"
            >
              <HeartHandshake className="w-4 h-4" />
              {submitting ? 'Submitting...' : 'Confirm Support Contribution'}
            </button>
          </form>

          {/* Developer-Only QR Management Panel */}
          {isDeveloper && (
            <form
              onSubmit={(e) => void handleSaveDeveloperConfig(e)}
              className="bg-slate-50 border border-[#0f2744]/25 rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="text-sm font-bold text-[#0f2744] flex items-center gap-1.5">
                  <Lock className="w-4 h-4" /> Developer-Only QR Configuration
                </h2>
                <p className="text-xs text-slate-600">
                  Visible and editable strictly for verified Developer emails.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Display Name
                  </label>
                  <input
                    required
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    eSewa ID / Email / Mobile
                  </label>
                  <input
                    value={editEsewaId}
                    onChange={(e) => setEditEsewaId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Thank-You Message
                  </label>
                  <textarea
                    rows={2}
                    value={editMessage}
                    onChange={(e) => setEditMessage(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload / Replace eSewa QR Code Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleQrUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingCfg}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg hover:bg-[#16365c] cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCfg ? 'Saving...' : 'Save QR Settings'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
