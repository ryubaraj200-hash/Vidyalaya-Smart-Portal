import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, Upload, X } from 'lucide-react';
import { compressImageFile } from '../lib/utils';

interface SignaturePadProps {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  allowUpload?: boolean;
  height?: number;
}

export function SignaturePad({
  value,
  onChange,
  label = 'Draw signature with mouse or touch',
  allowUpload = true,
  height = 140,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasStrokes, setHasStrokes] = useState(Boolean(value));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (value) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHasStrokes(true);
      };
      img.src = value;
    } else {
      setHasStrokes(false);
    }
  }, [value]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.strokeStyle = '#0f2744';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasStrokes(true);
  };

  const handleUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas) {
      onChange(canvas.toDataURL('image/png'));
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
    onChange('');
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 420, 0.8);
      onChange(dataUrl);
    } catch {
      // ignore invalid
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700">{label}</span>
        <div className="flex items-center gap-2">
          {allowUpload && (
            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0f2744] hover:underline cursor-pointer">
              <Upload className="w-3 h-3" /> Upload Image
              <input
                type="file"
                accept="image/*"
                onChange={(e) => void handleUpload(e)}
                className="hidden"
              />
            </label>
          )}
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-700 cursor-pointer"
          >
            <Eraser className="w-3 h-3" /> Clear
          </button>
        </div>
      </div>
      <div className="border-2 border-dashed border-slate-300 rounded-lg bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={480}
          height={height}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          className="w-full touch-none cursor-crosshair block"
          style={{ height: `${height}px` }}
        />
      </div>
      <p className="text-[11px] text-slate-500">
        {hasStrokes ? 'Signature captured — ready to submit.' : 'Sign inside the dashed box above.'}
      </p>
    </div>
  );
}

interface SignatureModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => Promise<void> | void;
}

export function SignatureModal({
  open,
  title,
  subtitle,
  onCancel,
  onConfirm,
}: SignatureModalProps) {
  const [sig, setSig] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async () => {
    if (!sig || busy) return;
    setBusy(true);
    try {
      await onConfirm(sig);
      setSig('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              setSig('');
              onCancel();
            }}
            className="p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <SignaturePad value={sig} onChange={setSig} label="Digital E-Signature (हस्ताक्षर)" />

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              setSig('');
              onCancel();
            }}
            className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!sig || busy}
            onClick={() => void submit()}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg disabled:opacity-40 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {busy ? 'Signing...' : 'Confirm & Embed Signature'}
          </button>
        </div>
      </div>
    </div>
  );
}
