import { lazy, Suspense, useState } from 'react';
import {
  Award,
  Banknote,
  Bell,
  BellRing,
  BookMarked,
  BookOpen,
  Boxes,
  Building2,
  Bus,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  FileText,
  GraduationCap,
  HeartHandshake,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PenTool,
  QrCode,
  ShieldCheck,
  Table2,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { CopyrightFooter } from './components/CopyrightFooter';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ROLE_LABELS } from './constants/school';
import { PortalProvider, usePortal } from './context/PortalContext';
import { canPrefetchAssets } from './lib/fastCache';
import { ModuleId } from './types/portal';

const AccountCredentialsModal = lazy(() =>
  import('./components/AccountCredentialsModal').then((m) => ({ default: m.AccountCredentialsModal }))
);
const RoleApprovalGate = lazy(() =>
  import('./components/RoleApprovalGate').then((m) => ({ default: m.RoleApprovalGate }))
);
const MemberApprovalsPanel = lazy(() =>
  import('./components/MemberApprovalsPanel').then((m) => ({ default: m.MemberApprovalsPanel }))
);
const DashboardView = lazy(() =>
  import('./modules/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const SchoolProfileModule = lazy(() =>
  import('./modules/SchoolProfileModule').then((m) => ({ default: m.SchoolProfileModule }))
);
const LetterheadModule = lazy(() =>
  import('./modules/LetterheadModule').then((m) => ({ default: m.LetterheadModule }))
);
const SipModule = lazy(() =>
  import('./modules/SipModule').then((m) => ({ default: m.SipModule }))
);
const CommunicationModule = lazy(() =>
  import('./modules/CommunicationModule').then((m) => ({ default: m.CommunicationModule }))
);
const GalleryModule = lazy(() =>
  import('./modules/GalleryModule').then((m) => ({ default: m.GalleryModule }))
);
const QuestionBankModule = lazy(() =>
  import('./modules/QuestionBankModule').then((m) => ({ default: m.QuestionBankModule }))
);
const StaffDirectoryModule = lazy(() =>
  import('./modules/StaffDirectoryModule').then((m) => ({ default: m.StaffDirectoryModule }))
);
const StudentDemographicsModule = lazy(() =>
  import('./modules/StudentDemographicsModule').then((m) => ({ default: m.StudentDemographicsModule }))
);
const QrAttendanceModule = lazy(() =>
  import('./modules/QrAttendanceModule').then((m) => ({ default: m.QrAttendanceModule }))
);
const SignedLeaveModule = lazy(() =>
  import('./modules/SignedLeaveModule').then((m) => ({ default: m.SignedLeaveModule }))
);
const MarksEntryModule = lazy(() =>
  import('./modules/MarksEntryModule').then((m) => ({ default: m.MarksEntryModule }))
);
const ParentResultPortalModule = lazy(() =>
  import('./modules/ParentResultPortalModule').then((m) => ({ default: m.ParentResultPortalModule }))
);
const AcademicCalendarModule = lazy(() =>
  import('./modules/AcademicCalendarModule').then((m) => ({ default: m.AcademicCalendarModule }))
);
const AlertsSchedulerModule = lazy(() =>
  import('./modules/AlertsSchedulerModule').then((m) => ({ default: m.AlertsSchedulerModule }))
);
const ActivitiesModule = lazy(() =>
  import('./modules/ActivitiesModule').then((m) => ({ default: m.ActivitiesModule }))
);
const CustomRecordsModule = lazy(() =>
  import('./modules/CustomRecordsModule').then((m) => ({ default: m.CustomRecordsModule }))
);
const MeetingMinutesModule = lazy(() =>
  import('./modules/MeetingMinutesModule').then((m) => ({ default: m.MeetingMinutesModule }))
);
const SupportDeveloperModule = lazy(() =>
  import('./modules/SupportDeveloperModule').then((m) => ({ default: m.SupportDeveloperModule }))
);
const FeesAccountingModule = lazy(() =>
  import('./modules/FeesAccountingModule').then((m) => ({ default: m.FeesAccountingModule }))
);
const LibraryInventoryModule = lazy(() =>
  import('./modules/LibraryInventoryModule').then((m) => ({ default: m.LibraryInventoryModule }))
);
const CertificatesModule = lazy(() =>
  import('./modules/CertificatesModule').then((m) => ({ default: m.CertificatesModule }))
);
const ParentNotificationsModule = lazy(() =>
  import('./modules/ParentNotificationsModule').then((m) => ({ default: m.ParentNotificationsModule }))
);
const AdmissionsTransportModule = lazy(() =>
  import('./modules/AdmissionsTransportModule').then((m) => ({ default: m.AdmissionsTransportModule }))
);
const ClassNotesModule = lazy(() =>
  import('./modules/ClassNotesModule').then((m) => ({ default: m.ClassNotesModule }))
);
const DeveloperControlPanel = lazy(() =>
  import('./modules/DeveloperControlPanel').then((m) => ({ default: m.DeveloperControlPanel }))
);

// Layer 4: Network-aware module chunk prefetcher (skipped automatically on Save-Data / 2G)
const MODULE_PREFETCH: Partial<Record<ModuleId, () => Promise<unknown>>> = {
  dashboard: () => import('./modules/DashboardView'),
  profile: () => import('./modules/SchoolProfileModule'),
  letterhead: () => import('./modules/LetterheadModule'),
  sip: () => import('./modules/SipModule'),
  communication: () => import('./modules/CommunicationModule'),
  gallery: () => import('./modules/GalleryModule'),
  questions: () => import('./modules/QuestionBankModule'),
  staff: () => import('./modules/StaffDirectoryModule'),
  students: () => import('./modules/StudentDemographicsModule'),
  attendance: () => import('./modules/QrAttendanceModule'),
  signed_leave: () => import('./modules/SignedLeaveModule'),
  marks_entry: () => import('./modules/MarksEntryModule'),
  parent_result: () => import('./modules/ParentResultPortalModule'),
  calendar: () => import('./modules/AcademicCalendarModule'),
  alerts: () => import('./modules/AlertsSchedulerModule'),
  activities: () => import('./modules/ActivitiesModule'),
  custom_records: () => import('./modules/CustomRecordsModule'),
  minutes: () => import('./modules/MeetingMinutesModule'),
  support_dev: () => import('./modules/SupportDeveloperModule'),
  fees: () => import('./modules/FeesAccountingModule'),
  library_inventory: () => import('./modules/LibraryInventoryModule'),
  certificates: () => import('./modules/CertificatesModule'),
  parent_notifications: () => import('./modules/ParentNotificationsModule'),
  admissions_transport: () => import('./modules/AdmissionsTransportModule'),
  class_notes: () => import('./modules/ClassNotesModule'),
  approvals: () => import('./components/MemberApprovalsPanel'),
  developer: () => import('./modules/DeveloperControlPanel'),
};

const prefetchedIds = new Set<ModuleId>();
function prefetchModuleChunk(id: ModuleId): void {
  if (prefetchedIds.has(id) || !canPrefetchAssets()) return;
  const loader = MODULE_PREFETCH[id];
  if (!loader) return;
  prefetchedIds.add(id);
  void loader().catch(() => {
    prefetchedIds.delete(id);
  });
}

function ModuleSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-8 w-56 bg-slate-200/80 rounded-lg" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-28 bg-white border border-slate-200 rounded-xl" />
        <div className="h-28 bg-white border border-slate-200 rounded-xl" />
        <div className="h-28 bg-white border border-slate-200 rounded-xl hidden lg:block" />
      </div>
      <div className="h-52 bg-white border border-slate-200 rounded-xl" />
    </div>
  );
}

interface NavItem {
  id: ModuleId;
  label: string;
  shortNum?: string;
  icon: typeof LayoutDashboard;
  devOnly?: boolean;
  headOrDevOnly?: boolean;
  staffOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'School Profile & IEMIS', shortNum: '1', icon: Building2 },
  { id: 'letterhead', label: 'Auto Letterhead', shortNum: '2', icon: FileText },
  { id: 'sip', label: 'Auto SIP Plan', shortNum: '3', icon: ClipboardCheck },
  { id: 'communication', label: '3-Way Chat & Calls', shortNum: '4', icon: MessageSquare },
  { id: 'gallery', label: 'Gallery & Plates', shortNum: '5', icon: ImageIcon },
  { id: 'questions', label: 'Question Bank', shortNum: '6', icon: BookOpen },
  { id: 'staff', label: 'Teachers & SMC/PTA', shortNum: '7', icon: Users },
  { id: 'students', label: 'Student Demographics', shortNum: '8', icon: GraduationCap },
  { id: 'attendance', label: 'QR Attendance & ID', shortNum: '9', icon: QrCode },
  { id: 'signed_leave', label: 'E-Signed Leave Portal', shortNum: '10', icon: PenTool },
  { id: 'marks_entry', label: 'Online Marks Entry', shortNum: '11', icon: ClipboardList },
  { id: 'parent_result', label: 'Parent Result Portal', shortNum: '12', icon: UserCheck },
  { id: 'calendar', label: 'Academic Calendar', shortNum: '13', icon: CalendarDays },
  { id: 'alerts', label: 'Auto-Alert Scheduler', shortNum: '14', icon: BellRing },
  { id: 'activities', label: 'ECA & Activities Log', shortNum: '15', icon: CalendarCheck },
  { id: 'custom_records', label: 'Custom Record Builder', shortNum: '16', icon: Table2 },
  { id: 'minutes', label: 'Meeting Minute Books', shortNum: '17', icon: FileSignature },
  { id: 'support_dev', label: 'Support Developer', shortNum: '18', icon: HeartHandshake },
  { id: 'fees', label: 'Fees & Accounting', shortNum: '19', icon: Banknote },
  { id: 'library_inventory', label: 'Library & Inventory', shortNum: '20', icon: Boxes },
  { id: 'certificates', label: 'Certificates & TC', shortNum: '21', icon: Award },
  { id: 'parent_notifications', label: 'Parent Alerts (SMS/Email)', shortNum: '22', icon: Bell },
  { id: 'admissions_transport', label: 'Admissions & Bus Routes', shortNum: '23', icon: Bus },
  { id: 'class_notes', label: 'Class Notes & PDF', shortNum: '24', icon: BookMarked },
  { id: 'approvals', label: 'Member Approvals', icon: UserCheck, staffOnly: true },
  { id: 'developer', label: 'Developer Control', icon: ShieldCheck, devOnly: true },
];

function PortalShell() {
  const {
    user,
    authReady,
    userProfile,
    effectiveRole,
    isApproved,
    isStaff,
    isAdminOrHead,
    isDeveloper,
    canViewLetterhead,
    canViewSip,
    canViewStudents,
    canViewCalendar,
    canViewCustomRecords,
    canViewLibrary,
    viewAsRole,
    setViewAsRole,
    activeSchoolId,
    schoolProfile,
    logout,
    toasts,
    dismissToast,
    clearAppCache,
  } = usePortal();

  const [activeMod, setActiveMod] = useState<ModuleId>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [credOpen, setCredOpen] = useState(false);

  if (!authReady) {
    return (
      <div className="min-h-screen auto-bg-vibrant flex items-center justify-center p-6">
        <div className="text-center space-y-4 bg-white/90 backdrop-blur-md px-10 py-8 rounded-2xl shadow-2xl border border-white/60">
          <img
            src="/pwa-192x192.png"
            alt="Smart Bidyalaya Portal"
            className="w-16 h-16 rounded-2xl mx-auto shadow-lg border-2 border-white object-cover"
          />
          <p className="text-sm text-slate-800 font-bold tracking-tight">
            Smart Bidyalaya Portal
          </p>
          <p className="text-xs text-slate-600 font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  if (!isDeveloper && !isApproved) {
    return (
      <Suspense fallback={<ModuleSkeleton />}>
        <RoleApprovalGate />
      </Suspense>
    );
  }

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      (!item.devOnly || isDeveloper) &&
      (!item.headOrDevOnly || isAdminOrHead) &&
      (!item.staffOnly || isStaff) &&
      (item.id !== 'letterhead' || canViewLetterhead) &&
      (item.id !== 'sip' || canViewSip) &&
      (item.id !== 'students' || canViewStudents) &&
      (item.id !== 'calendar' || canViewCalendar) &&
      (item.id !== 'custom_records' || canViewCustomRecords) &&
      (item.id !== 'library_inventory' || canViewLibrary)
  );
  const currentNav = visibleNav.find((n) => n.id === activeMod) || visibleNav[0];

  const renderModule = () => {
    switch (activeMod) {
      case 'profile':
        return <SchoolProfileModule />;
      case 'letterhead':
        return canViewLetterhead ? (
          <LetterheadModule />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-slate-900">Access Restricted (पहुँच बन्द गरिएको छ)</h2>
            <p className="text-xs text-slate-600">
              Auto Letterhead (Module 2) अहिले Head Teacher / Focal Person / Staff द्वारा अभिभावक र SMC/PTA का लागि बन्द गरिएको छ।
            </p>
          </div>
        );
      case 'sip':
        return canViewSip ? (
          <SipModule />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-slate-900">Access Restricted (पहुँच बन्द गरिएको छ)</h2>
            <p className="text-xs text-slate-600">
              Auto SIP Plan (Module 3) अहिले Head Teacher / Focal Person / Staff द्वारा अभिभावक र SMC/PTA का लागि बन्द गरिएको छ।
            </p>
          </div>
        );
      case 'communication':
        return <CommunicationModule />;
      case 'gallery':
        return <GalleryModule />;
      case 'questions':
        return <QuestionBankModule />;
      case 'staff':
        return <StaffDirectoryModule />;
      case 'students':
        return canViewStudents ? (
          <StudentDemographicsModule />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-slate-900">Access Restricted (पहुँच बन्द गरिएको छ)</h2>
            <p className="text-xs text-slate-600">
              विद्यार्थी संख्या (Student Demographics) अहिले Head Teacher / Focal Person / Staff द्वारा अभिभावक र SMC/PTA का लागि बन्द गरिएको छ।
            </p>
          </div>
        );
      case 'attendance':
        return <QrAttendanceModule />;
      case 'signed_leave':
        return <SignedLeaveModule />;
      case 'marks_entry':
        return <MarksEntryModule />;
      case 'parent_result':
        return <ParentResultPortalModule />;
      case 'calendar':
        return canViewCalendar ? (
          <AcademicCalendarModule />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-slate-900">Access Restricted (पहुँच बन्द गरिएको छ)</h2>
            <p className="text-xs text-slate-600">
              कार्यपात्रो (Academic Calendar) अहिले Head Teacher / Focal Person / Staff द्वारा अभिभावक र SMC/PTA का लागि बन्द गरिएको छ।
            </p>
          </div>
        );
      case 'alerts':
        return <AlertsSchedulerModule />;
      case 'activities':
        return <ActivitiesModule />;
      case 'custom_records':
        return canViewCustomRecords ? (
          <CustomRecordsModule />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-slate-900">Access Restricted (पहुँच बन्द गरिएको छ)</h2>
            <p className="text-xs text-slate-600">
              Custom Records अहिले Head Teacher / Focal Person / Staff द्वारा अभिभावक र SMC/PTA का लागि बन्द गरिएको छ।
            </p>
          </div>
        );
      case 'minutes':
        return <MeetingMinutesModule />;
      case 'support_dev':
        return <SupportDeveloperModule />;
      case 'fees':
        return <FeesAccountingModule />;
      case 'library_inventory':
        return canViewLibrary ? (
          <LibraryInventoryModule />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
            <h2 className="text-base font-bold text-slate-900">Access Restricted (पहुँच बन्द गरिएको छ)</h2>
            <p className="text-xs text-slate-600">
              पुस्तकालय र जिन्सी सूची (Library &amp; Inventory) अहिले Head Teacher / Focal Person / Staff द्वारा अभिभावक र SMC/PTA का लागि बन्द गरिएको छ।
            </p>
          </div>
        );
      case 'certificates':
        return <CertificatesModule />;
      case 'parent_notifications':
        return <ParentNotificationsModule />;
      case 'admissions_transport':
        return <AdmissionsTransportModule />;
      case 'class_notes':
        return <ClassNotesModule />;
      case 'approvals':
        return <MemberApprovalsPanel standalone />;
      case 'developer':
        return <DeveloperControlPanel />;
      default:
        return <DashboardView onNavigate={setActiveMod} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0f2744] text-white">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-bold font-display tracking-tight truncate">
            Smart Bidyalaya Portal
          </p>
          <p className="text-[11px] text-rose-200 truncate font-mono mt-0.5">
            AY {schoolProfile.academicYearBs} · FY {schoolProfile.fiscalYearBs}
          </p>
        </div>
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeMod === item.id;
          return (
            <button
              key={item.id}
              onMouseEnter={() => prefetchModuleChunk(item.id)}
              onTouchStart={() => prefetchModuleChunk(item.id)}
              onClick={() => {
                setActiveMod(item.id);
                setDrawerOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left text-sm transition-colors cursor-pointer ${
                active
                  ? 'bg-[#9f1239] text-white font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">{item.label}</span>
              {item.shortNum && (
                <span className="text-[10px] font-mono text-white/60 shrink-0">
                  {item.shortNum}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-white/10 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">
            {userProfile?.displayName || user.displayName}
          </p>
          <p className="text-[11px] text-slate-300 truncate">
            {ROLE_LABELS[effectiveRole].en}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void clearAppCache()}
            className="p-2 rounded-lg text-emerald-300 hover:text-emerald-200 hover:bg-white/10 shrink-0 cursor-pointer"
            title="क्यास सफा गर्नुहोस् (Clear Cache & Speed Up)"
            aria-label="Clear Cache"
          >
            <Zap className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCredOpen(true);
              setDrawerOpen(false);
            }}
            className="p-2 rounded-lg text-amber-300 hover:text-amber-200 hover:bg-white/10 shrink-0 cursor-pointer"
            title="ID & Password सेट गर्नुहोस्"
            aria-label="ID & Password"
          >
            <KeyRound className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <CopyrightFooter
        variant="sidebar"
        onSupportClick={() => {
          setActiveMod('support_dev');
          setDrawerOpen(false);
        }}
      />
    </div>
  );

  return (
    <div className="min-h-screen flex auto-bg-soft">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full shadow-2xl z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-white/60 shadow-sm px-4 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate font-devanagari">
                {schoolProfile.schoolNameNp} · साल {schoolProfile.currentYearBs}
              </p>
              <p className="text-sm font-bold text-slate-900 truncate">
                {currentNav.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            {isDeveloper && viewAsRole && (
              <button
                onClick={() => setViewAsRole(null)}
                className="px-3 py-1.5 text-xs font-semibold bg-amber-100 text-amber-900 rounded-lg hover:bg-amber-200 whitespace-nowrap cursor-pointer"
              >
                Viewing: {ROLE_LABELS[viewAsRole].en} · Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setCredOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0f2744] bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap cursor-pointer"
              title="Set or update login password"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>ID &amp; Password</span>
            </button>
            <span className="hidden sm:inline text-xs text-slate-600 whitespace-nowrap">
              {ROLE_LABELS[effectiveRole].en}
            </span>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1400px] w-full mx-auto">
          <div key={activeSchoolId}>
            <Suspense fallback={<ModuleSkeleton />}>{renderModule()}</Suspense>
          </div>
          <CopyrightFooter
            variant="page"
            onSupportClick={activeMod === 'support_dev' ? undefined : () => setActiveMod('support_dev')}
          />
        </main>
      </div>

      {credOpen && (
        <Suspense fallback={null}>
          <AccountCredentialsModal open={credOpen} onClose={() => setCredOpen(false)} />
        </Suspense>
      )}

      {/* Toast Notifications */}
      <div className="fixed bottom-5 right-5 z-50 space-y-2 no-print max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium ${
              t.tone === 'error'
                ? 'bg-rose-900 text-white border-rose-800'
                : t.tone === 'info'
                ? 'bg-[#0f2744] text-white border-[#16365c]'
                : 'bg-emerald-800 text-white border-emerald-700'
            }`}
          >
            <span>{t.text}</span>
            <button onClick={() => dismissToast(t.id)} className="text-white/70 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalProvider>
        <PortalShell />
      </PortalProvider>
    </ErrorBoundary>
  );
}
