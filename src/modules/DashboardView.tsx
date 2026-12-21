import { useEffect, useState } from 'react';
import { getCountFromServer, getDocs, limit, query, where } from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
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
  Database,
  FileSignature,
  FileText,
  GraduationCap,
  HeartHandshake,
  Image as ImageIcon,
  MessageSquare,
  PenTool,
  QrCode,
  ShieldCheck,
  Table2,
  UserCheck,
  Users,
} from 'lucide-react';
import { ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { schoolCol } from '../lib/firebase';
import { seedSampleSchoolData } from '../lib/seedData';
import { ModuleId, StudentDemographic } from '../types/portal';

interface DashboardProps {
  onNavigate: (mod: ModuleId) => void;
}

export function DashboardView({ onNavigate }: DashboardProps) {
  const {
    schoolProfile,
    effectiveRole,
    isDeveloper,
    isAdminOrHead,
    canViewLetterhead,
    canViewSip,
    canViewStudents,
    canViewCalendar,
    canViewCustomRecords,
    canViewLibrary,
    userProfile,
    notify,
  } = usePortal();
  const [counts, setCounts] = useState({
    students: 0,
    demoTotal: 0,
    teachers: 0,
    smcPta: 0,
    letters: 0,
    questions: 0,
    gallery: 0,
    trash: 0,
  });
  const [chartData, setChartData] = useState<Array<{ grade: string; girls: number; boys: number }>>([]);
  const [seeding, setSeeding] = useState(false);

  const loadSummary = async () => {
    try {
      const [
        stuSnap,
        staffSnap,
        qSnap,
        galSnap,
      ] = await Promise.all([
        getCountFromServer(query(schoolCol('students'), where('visibility', '==', 'school'))),
        getDocs(query(schoolCol('staff'), where('visibility', '==', 'school'), limit(100))),
        getCountFromServer(query(schoolCol('questions'), where('visibility', '==', 'school'))),
        getCountFromServer(query(schoolCol('galleryPlates'), where('visibility', '==', 'school'))),
      ]);

      let demos: StudentDemographic[] = [];
      if (canViewStudents) {
        try {
          const demoSnap = await getDocs(
            query(schoolCol('studentDemographics'), where('visibility', '==', 'school'), limit(20))
          );
          demos = demoSnap.docs
            .map((d) => d.data() as StudentDemographic)
            .sort((a, b) => a.orderIndex - b.orderIndex);
        } catch {
          demos = [];
        }
      }

      let lettersCount = 0;
      if (canViewLetterhead) {
        try {
          const letSnap = await getCountFromServer(
            query(schoolCol('letters'), where('visibility', '==', 'school'))
          );
          lettersCount = letSnap.data().count;
        } catch {
          lettersCount = 0;
        }
      }

      let trashCount = 0;
      if (isDeveloper) {
        try {
          const tSnap = await getCountFromServer(
            query(schoolCol('trashBin'), where('deletedByUid', '!=', ''))
          );
          trashCount = tSnap.data().count;
        } catch {
          trashCount = 0;
        }
      }

      const demoTotal = demos.reduce((acc, r) => acc + (r.girls || 0) + (r.boys || 0), 0);

      const teachers = staffSnap.docs.filter((d) => d.data().category === 'teacher').length;
      const smcPta = staffSnap.docs.filter((d) => d.data().category !== 'teacher').length;

      setCounts({
        students: stuSnap.data().count,
        demoTotal,
        teachers,
        smcPta,
        letters: lettersCount,
        questions: qSnap.data().count,
        gallery: galSnap.data().count,
        trash: trashCount,
      });

      setChartData(
        demos.map((r) => ({
          grade: r.grade.replace('Class ', 'C'),
          girls: r.girls || 0,
          boys: r.boys || 0,
        }))
      );
    } catch (err) {
      console.warn('Dashboard summary notice:', err);
    }
  };

  useEffect(() => {
    void loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDeveloper, canViewStudents, canViewLetterhead]);

  const handleLoadSample = async () => {
    setSeeding(true);
    try {
      await seedSampleSchoolData();
      notify('Sample Nepali school dataset loaded across all 9 modules.', 'success');
      await loadSummary();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const allQuickModules: Array<{ id: ModuleId; title: string; subtitle: string; icon: typeof Building2 }> = [
    { id: 'profile', title: 'School Profile & IEMIS', subtitle: 'Years, Logo & Infrastructure', icon: Building2 },
    { id: 'letterhead', title: 'Auto Letterhead', subtitle: 'Patra, Chalani & A4 Print', icon: FileText },
    { id: 'sip', title: 'Auto SIP Plan', subtitle: 'Education Act 2028 Builder', icon: ClipboardCheck },
    { id: 'communication', title: '3-Way Chat & Calls', subtitle: 'Teacher, SMC & Parent Boxes', icon: MessageSquare },
    { id: 'gallery', title: 'Gallery & Plates', subtitle: 'Photos, Toppers & Donors', icon: ImageIcon },
    { id: 'questions', title: 'Question Bank', subtitle: 'Class-Wise Yearly Archive', icon: BookOpen },
    { id: 'staff', title: 'Teachers & SMC/PTA', subtitle: 'Multi-Select Assignments', icon: Users },
    { id: 'students', title: 'Student Demographics', subtitle: 'Auto-Calculated Grand Totals', icon: GraduationCap },
    { id: 'attendance', title: 'QR Attendance & Register', subtitle: 'ID Cards, Scan & Grid 1-32', icon: QrCode },
    { id: 'signed_leave', title: 'E-Signed Leave Portal', subtitle: 'Teacher & Parent Canvas Sign', icon: PenTool },
    { id: 'marks_entry', title: 'Online Marks Entry', subtitle: 'CAS / Th+Pr & IEMIS Export', icon: ClipboardList },
    { id: 'parent_result', title: 'Parent Result Portal', subtitle: 'Read-Only Grade Sheet Check', icon: UserCheck },
    { id: 'calendar', title: 'Academic Calendar & Events', subtitle: 'SVG Actions & Barshikotsav', icon: CalendarDays },
    { id: 'alerts', title: 'Auto-Alert Scheduler', subtitle: '5-Day Meeting & 2-Day Event', icon: BellRing },
    { id: 'activities', title: 'ECA & Activities Log', subtitle: 'Calendar Sync & Annual Report', icon: CalendarCheck },
    { id: 'custom_records', title: 'Custom Record Builder', subtitle: 'Scholarship, Mid-Day Meal, etc.', icon: Table2 },
    { id: 'minutes', title: 'Meeting Minute Books', subtitle: 'Staff / SMC / PTA E-Sign', icon: FileSignature },
    { id: 'support_dev', title: 'Support Developer (QR)', subtitle: 'Optional Support QR', icon: HeartHandshake },
    { id: 'fees', title: 'Fees & Accounting', subtitle: 'Receipts, Dues & Ledger', icon: Banknote },
    { id: 'library_inventory', title: 'Library & Inventory', subtitle: 'Books, Loans & Jinsi Khata', icon: Boxes },
    { id: 'certificates', title: 'Certificates & TC', subtitle: 'Character, TC & Appreciation', icon: Award },
    { id: 'parent_notifications', title: 'Parent Alerts (SMS/Email)', subtitle: 'Portal, SMS & Email Dispatch', icon: Bell },
    { id: 'admissions_transport', title: 'Admissions & Bus Routes', subtitle: 'Online Form & Bus Schedule', icon: Bus },
    { id: 'class_notes', title: 'Class Notes & PDF', subtitle: 'Per-Subject Notes & Photos', icon: BookMarked },
  ];
  const quickModules = allQuickModules.filter(
    (m) =>
      (m.id !== 'letterhead' || canViewLetterhead) &&
      (m.id !== 'sip' || canViewSip) &&
      (m.id !== 'students' || canViewStudents) &&
      (m.id !== 'calendar' || canViewCalendar) &&
      (m.id !== 'custom_records' || canViewCustomRecords) &&
      (m.id !== 'library_inventory' || canViewLibrary)
  );

  const isEmpty = counts.demoTotal === 0 && counts.teachers === 0 && counts.letters === 0;

  return (
    <div className="space-y-8">
      {/* Institutional Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          {schoolProfile.logoDataUrl ? (
            <img
              src={schoolProfile.logoDataUrl}
              alt="School Logo"
              className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-[#0f2744] text-white flex items-center justify-center shrink-0 font-display font-bold text-2xl">
              {schoolProfile.schoolNameEn.slice(0, 1)}
            </div>
          )}
          <div>
            <p className="text-sm font-medium text-[#9f1239] font-devanagari">
              {schoolProfile.schoolNameNp}
            </p>
            <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
              {schoolProfile.schoolNameEn}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {schoolProfile.palika} - Ward {schoolProfile.ward}, {schoolProfile.district} · IEMIS{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {schoolProfile.iemisCode}
              </span>{' '}
              · AY {schoolProfile.academicYearBs} · FY {schoolProfile.fiscalYearBs}
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Signed in as {userProfile?.displayName || 'Member'} · Viewing role: {ROLE_LABELS[effectiveRole].en}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {isAdminOrHead && (
            <button
              onClick={() => void handleLoadSample()}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Database className="w-4 h-4" />
              {seeding ? 'Loading Data...' : isEmpty ? 'Load Sample Nepali School Data' : 'Refresh Sample Data'}
            </button>
          )}
          <button
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-medium transition-colors whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            QR Attendance
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Enrollment</p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            {counts.demoTotal || counts.students}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {counts.students} QR ID records active
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Teachers & Staff</p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            {counts.teachers}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {counts.smcPta} SMC / PTA members
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Official Correspondence</p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            {counts.letters}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {counts.questions} question papers archived
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {isDeveloper ? 'Trash Bin Recovery' : 'Gallery & Plates'}
          </p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums mt-1.5">
            {isDeveloper ? counts.trash : counts.gallery}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {isDeveloper ? '2-Layer protection enabled' : `${counts.gallery} published showcase items`}
          </p>
        </div>
      </div>

      {/* Demographics Chart + Quick Infrastructure Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Class-Wise Enrollment Distribution</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Girls (छात्रा) and Boys (छात्र) across grades · Academic Year {schoolProfile.academicYearBs}
              </p>
            </div>
            <button
              onClick={() => onNavigate('students')}
              className="text-xs font-medium text-[#0f2744] hover:underline whitespace-nowrap"
            >
              Open demographics table
            </button>
          </div>
          {chartData.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="grade" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="girls" name="Girls (छात्रा)" fill="#9f1239" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="boys" name="Boys (छात्र)" fill="#0f2744" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center border border-dashed border-slate-200 rounded-lg">
              <GraduationCap className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">No student demographic records yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Click &ldquo;Load Sample Nepali School Data&rdquo; above or add grades inside Module 8.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-1">Campus Infrastructure</h2>
            <p className="text-xs text-slate-500 mb-5">Live snapshot from Module 1 Profile</p>
            <dl className="divide-y divide-slate-100 text-sm">
              {[
                ['Buildings (RCC / Semi)', `${schoolProfile.infrastructure.rccBuildings} / ${schoolProfile.infrastructure.semiPermanentBuildings}`],
                ['Total Classrooms', schoolProfile.infrastructure.totalClassrooms],
                ['Working Computers', schoolProfile.infrastructure.workingComputers],
                ['Smart Board / Projector', schoolProfile.infrastructure.smartBoardProjector],
                ['Toilets (Boys / Girls)', `${schoolProfile.infrastructure.boysToilets} / ${schoolProfile.infrastructure.girlsToilets}`],
                ['Science / Computer Lab', `${schoolProfile.infrastructure.hasScienceLab ? 'Yes' : 'No'} / ${schoolProfile.infrastructure.hasComputerLab ? 'Yes' : 'No'}`],
                ['Internet & Drinking Water', `${schoolProfile.infrastructure.hasInternet ? 'Yes' : 'No'} / ${schoolProfile.infrastructure.drinkingWater ? 'Yes' : 'No'}`],
                ['Menstrual Hygiene / Ramps', `${schoolProfile.infrastructure.menstrualHygiene ? 'Yes' : 'No'} / ${schoolProfile.infrastructure.disabilityFriendly ? 'Yes' : 'No'}`],
              ].map(([label, val]) => (
                <div key={String(label)} className="py-2.5 flex items-center justify-between gap-2">
                  <dt className="text-slate-600">{label}</dt>
                  <dd className="font-semibold text-slate-900 tabular-nums">{val}</dd>
                </div>
              ))}
            </dl>
          </div>
          <button
            onClick={() => onNavigate('profile')}
            className="mt-4 w-full py-2 text-xs font-semibold text-[#0f2744] border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            Update Infrastructure Details
          </button>
        </div>
      </div>

      {/* 9-Module Launchpad Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">Portal Modules (1 – 24)</h2>
          {isDeveloper && (
            <button
              onClick={() => onNavigate('developer')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9f1239] hover:underline"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Developer Control Panel
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickModules.map((mod, idx) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.id}
                onClick={() => onNavigate(mod.id)}
                className="group text-left bg-white border border-slate-200 hover:border-[#0f2744]/40 rounded-xl p-5 transition-colors flex items-start justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 group-hover:bg-[#0f2744] group-hover:text-white text-[#0f2744] flex items-center justify-center shrink-0 transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums">Module {idx + 1}</p>
                    <h3 className="text-sm font-bold text-slate-900 mt-0.5">{mod.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{mod.subtitle}</p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#0f2744] shrink-0 mt-1" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
