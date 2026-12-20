import React, { useState } from 'react';
import { ShieldCheck, GraduationCap, ArrowRight, X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  requireTypedWord?: string;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  requireTypedWord,
  onCancel,
  onConfirm,
}: ConfirmModalProps) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const canSubmit = !requireTypedWord || typed.trim() === requireTypedWord;

  const handleConfirm = async () => {
    if (!canSubmit || busy) return;
    setBusy(true);
    try {
      await onConfirm();
      setTyped('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <h3 className="text-lg font-bold text-slate-900">{title}</h3>
          <button
            onClick={() => {
              setTyped('');
              onCancel();
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-5">
          {description}
        </p>

        {requireTypedWord && (
          <div className="mb-5">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Type <span className="font-mono font-semibold text-rose-700">{requireTypedWord}</span> to confirm permanent action
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireTypedWord}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-600 font-mono"
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setTyped('');
              onCancel();
            }}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit || busy}
            onClick={() => void handleConfirm()}
            className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
              danger
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-[#0f2744] hover:bg-[#16365c]'
            }`}
          >
            {busy ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export { ShieldCheck, GraduationCap, ArrowRight };
