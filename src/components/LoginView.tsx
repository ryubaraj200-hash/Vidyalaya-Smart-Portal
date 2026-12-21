import { BookOpen, Building2, FileText, QrCode, ShieldCheck, Users } from 'lucide-react';
import { GENERATED_IMAGES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { CopyrightFooter } from './CopyrightFooter';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginView() {
  const { signInGoogle, schoolProfile, pendingInviteToken } = usePortal();

  const capabilities = [
    { icon: Building2, label: 'IEMIS & Infrastructure Profile' },
    { icon: FileText, label: 'Auto Letterhead & SIP Builder' },
    { icon: Users, label: '3-Way Role-Isolated Chat & Calls' },
    { icon: BookOpen, label: 'Class-Wise Yearly Question Bank' },
    { icon: QrCode, label: 'QR ID Cards & Monthly Register' },
    { icon: ShieldCheck, label: '2-Layer Trash Bin & Backup Safety' },
  ];

  return (
    <div className="min-h-screen flex flex-col auto-bg-vibrant">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
        {/* Left photographic institutional showcase with vibrant color wash */}
        <div className="relative lg:col-span-7 min-h-[340px] lg:min-h-full overflow-hidden flex flex-col justify-end">
          <img
            src={GENERATED_IMAGES.campus}
            alt="Nepali secondary school campus in the Himalayan foothills"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80 mix-blend-luminosity lg:mix-blend-normal"
          />
          <div className="absolute inset-0 auto-bg-vibrant opacity-60 mix-blend-multiply" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
          <div className="relative z-10 p-8 lg:p-12 text-white max-w-2xl">
            <p className="text-sm font-medium text-amber-200 mb-2 font-devanagari">
              विद्यालय स्मार्ट पोर्टल · शैक्षिक वर्ष {schoolProfile.academicYearBs}
            </p>
            <h1 className="text-3xl lg:text-5xl font-bold tracking-tight text-white mb-4 leading-tight text-balance drop-shadow-sm">
              Vidyalaya Smart Portal
            </h1>
            <p className="text-base text-slate-100 leading-relaxed mb-6">
              Unified school administration, official Nepali letterhead correspondence, Education Act 2028 SIP planning, role-separated communication, question banking, and QR attendance registers.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-white/95 pt-4 border-t border-white/25">
              {capabilities.map(({ icon: Icon, label }) => (
                <div key={label} className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right authentication surface over live auto-changing colorful backdrop */}
        <div className="lg:col-span-5 flex flex-col justify-center px-6 py-12 lg:px-12">
          <div className="max-w-sm w-full mx-auto bg-white/92 backdrop-blur-md rounded-2xl shadow-2xl border border-white/60 p-7 sm:p-8">
            <img
              src="/pwa-192x192.png"
              alt="Vidyalaya Smart Portal app icon"
              className="w-16 h-16 rounded-2xl mb-5 border-2 border-white shadow-lg object-cover"
            />

            <h2 className="text-2xl font-bold text-slate-900 tracking-tight mb-2">
              Sign in to the portal
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-5">
              Continue with your verified Google account. Developer privileges are automatically granted to authorized portal maintainers.
            </p>

            {pendingInviteToken && (
              <div className="mb-5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 font-devanagari">
                <p className="font-bold">Direct Invite Link सक्रिय छ</p>
                <p className="mt-0.5 text-emerald-800">
                  Google बाट लगइन गर्नासाथ बिना Approval सिधै प्रवेश मिल्छ।
                </p>
              </div>
            )}

            <button
              onClick={() => void signInGoogle()}
              className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold transition-colors shadow-sm cursor-pointer"
            >
              <svg className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="mt-4 flex justify-center">
              <PWAInstallButton />
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 space-y-2 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Supported Portal Roles</p>
              <p>
                Developer / Super Admin · Head Teacher · Subject Teacher · SMC Member · PTA Member · Parent / Guardian
              </p>
              <p className="text-slate-500 pt-1">
                Authorized Developer Emails: ryubaraj200@gmail.com / raiyubaraj928@gmail.com
              </p>
            </div>
          </div>
        </div>
      </div>

      <CopyrightFooter variant="login" />
    </div>
  );
}
