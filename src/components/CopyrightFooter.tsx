import { HeartHandshake } from 'lucide-react';
import { getCopyrightNotice } from '../constants/school';

interface CopyrightFooterProps {
  variant?: 'sidebar' | 'page' | 'login';
  onSupportClick?: () => void;
}

export function CopyrightFooter({ variant = 'page', onSupportClick }: CopyrightFooterProps) {
  const notice = getCopyrightNotice();

  if (variant === 'sidebar') {
    return (
      <div className="px-4 py-3 border-t border-white/10 text-[11px] leading-relaxed text-slate-300/90 space-y-2 select-none">
        {onSupportClick && (
          <button
            type="button"
            onClick={onSupportClick}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            Support Developer (निर्मातालाई सहयोग)
          </button>
        )}
        <div>{notice}</div>
      </div>
    );
  }

  if (variant === 'login') {
    return (
      <footer className="w-full py-4 px-6 border-t border-white/40 bg-white/85 backdrop-blur-md text-center text-xs text-slate-800 font-medium select-none">
        {notice}
      </footer>
    );
  }

  return (
    <footer className="mt-10 pt-4 pb-6 border-t border-slate-300/60 text-center text-xs text-slate-700 no-print space-y-2 select-none">
      {onSupportClick && (
        <div>
          <button
            type="button"
            onClick={onSupportClick}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9f1239] hover:underline cursor-pointer"
          >
            <HeartHandshake className="w-3.5 h-3.5" />
            Support Developer (निर्मातालाई सहयोग)
          </button>
        </div>
      )}
      <div>{notice}</div>
    </footer>
  );
}

