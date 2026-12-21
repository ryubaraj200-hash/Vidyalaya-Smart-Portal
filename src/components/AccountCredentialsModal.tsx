import React, { useState } from 'react';
import { EmailAuthProvider, linkWithCredential, updatePassword } from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext';

interface AccountCredentialsModalProps {
  open: boolean;
  onClose: () => void;
}

export function AccountCredentialsModal({ open, onClose }: AccountCredentialsModalProps) {
  const { user, notify } = usePortal();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!open || !user) return null;

  const hasPasswordLinked = user.providerData.some((p) => p.providerId === 'password');
  const loginEmail = user.email || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginEmail) {
      notify('तपाईंको खातामा भेरिफाइड इमेल फेला परेन।', 'error');
      return;
    }
    if (password.length < 6) {
      notify('पासवर्ड कम्तीमा ६ अक्षरको हुनुपर्छ।', 'error');
      return;
    }
    if (password !== confirmPassword) {
      notify('दुवै पासवर्ड मिलेनन्। कृपया फेरि जाँच्नुहोस्।', 'error');
      return;
    }

    setSaving(true);
    try {
      if (hasPasswordLinked) {
        await updatePassword(user, password);
        notify('तपाईंको पासवर्ड सफलतापूर्वक अपडेट भयो!', 'success');
      } else {
        const cred = EmailAuthProvider.credential(loginEmail, password);
        await linkWithCredential(user, cred);
        notify(
          `तपाईंको ID (${loginEmail}) र Password सेट भयो! अब Google वा ID/Password दुवैबाट लगइन गर्न मिल्छ।`,
          'success'
        );
      }
      setPassword('');
      setConfirmPassword('');
      onClose();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        notify(
          'Firebase Console → Authentication → Sign-in method मा गएर Email/Password पहिले Enable गर्नुहोस्।',
          'error'
        );
      } else if (code === 'auth/requires-recent-login') {
        notify(
          'सुरक्षाका लागि एकपटक Sign Out गरी फेरि Google बाट लगइन गरेर पासवर्ड बनाउनुहोस्।',
          'error'
        );
      } else if (code === 'auth/weak-password') {
        notify('कृपया अलि बलियो पासवर्ड (कम्तीमा ६ अक्षर) राख्नुहोस्।', 'error');
      } else if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
        notify('यो इमेलमा पहिले नै पासवर्ड जोडिएको छ।', 'error');
      } else {
        notify(err instanceof Error ? err.message : 'पासवर्ड सेभ गर्न सकिएन।', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px] no-print">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="bg-[#0f2744] text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-base font-bold font-devanagari">
                लगइन ID र Password सेट गर्नुहोस्
              </h2>
              <p className="text-[11px] text-slate-300">
                Set or update password for direct ID/Password login
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <div
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs border ${
              hasPasswordLinked
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            {hasPasswordLinked ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-sky-700 shrink-0" />
            )}
            <span className="font-devanagari">
              {hasPasswordLinked
                ? 'तपाईंको खातामा Password लगइन सक्रिय छ — यहाँबाट नयाँ पासवर्ड बदल्न मिल्छ।'
                : 'अहिले Password सेट गरिएको छैन। सेट गरेपछि ID र Password बाट सिधै लगइन गर्न मिल्छ।'}
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
              तपाईंको Login ID (इमेल)
            </label>
            <input
              type="email"
              readOnly
              value={loginEmail}
              className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-300 rounded-lg font-mono text-slate-700"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
              {hasPasswordLinked ? 'नयाँ पासवर्ड (New Password)' : 'पासवर्ड बनाउनुहोस् (Create Password)'}
            </label>
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="कम्तीमा ६ अक्षर"
                className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744]"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Toggle password visibility"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
              पासवर्ड पुनः लेख्नुहोस् (Confirm Password)
            </label>
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="माथिकै पासवर्ड फेरि लेख्नुहोस्"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2744]/20 focus:border-[#0f2744]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2744] hover:bg-[#16365c] rounded-lg cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {saving ? 'सेभ हुँदैछ...' : hasPasswordLinked ? 'पासवर्ड अपडेट गर्नुहोस्' : 'ID र Password सेभ गर्नुहोस्'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
