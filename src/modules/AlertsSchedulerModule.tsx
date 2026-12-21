import { useEffect, useMemo, useState } from 'react';
import { BellRing, Copy, MessageCircle, Search, Send, Users, X } from 'lucide-react';
import { onSnapshot, query, where } from 'firebase/firestore';
import { BS_MONTHS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { handleFirestoreError, OperationType, schoolCol } from '../lib/firebase';
import { limit } from '../lib/utils';
import {
  BarshikotsavDay,
  CalendarEventItem,
  CalendarMonthConfig,
  StaffRecord,
  Student,
} from '../types/portal';

const DEFAULT_MONTH_LENGTHS = [31, 31, 32, 31, 31, 30, 30, 29, 30, 29, 30, 30];

function cleanMobile(num?: string): string {
  return (num || '').replace(/[^\d]/g, '');
}

export function AlertsSchedulerModule() {
  const { schoolProfile, canViewCalendar, notify } = usePortal();

  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [monthConfigs, setMonthConfigs] = useState<Record<number, number>>({});
  const [barshikotsavDays, setBarshikotsavDays] = useState<BarshikotsavDay[]>([]);
  const [staff, setStaff] = useState<StaffRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);

  const [refMonth, setRefMonth] = useState<number>(0);
  const [refDay, setRefDay] = useState<number>(1);
  const [dirFilter, setDirFilter] = useState<'all' | 'teacher' | 'smc' | 'pta' | 'parent'>('all');
  const [search, setSearch] = useState('');
  const [bulkModal, setBulkModal] = useState<{ title: string; message: string; targets: Array<{ name: string; mobile: string; group: string }> } | null>(null);

  const activeYearBs = schoolProfile.academicYearBs || schoolProfile.currentYearBs || '2083';

  useEffect(() => {
    let u1 = () => {};
    let u2 = () => {};
    let u3 = () => {};

    if (canViewCalendar) {
      const qEvents = query(
        schoolCol('calendarEvents'),
        where('visibility', '==', 'school'),
        limit(300)
      );
      u1 = onSnapshot(
        qEvents,
        (snap) => {
          setEvents(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CalendarEventItem, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendarEvents')
      );

      const qMonths = query(
        schoolCol('calendarMonths'),
        where('visibility', '==', 'school'),
        limit(60)
      );
      u2 = onSnapshot(
        qMonths,
        (snap) => {
          const map: Record<number, number> = {};
          snap.docs.forEach((d) => {
            const data = d.data() as CalendarMonthConfig;
            if (data.yearBs === activeYearBs) {
              map[data.monthIndex] = data.totalDays;
            }
          });
          setMonthConfigs(map);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'calendarMonths')
      );

      const qBar = query(
        schoolCol('barshikotsavDays'),
        where('visibility', '==', 'school'),
        limit(50)
      );
      u3 = onSnapshot(
        qBar,
        (snap) => {
          setBarshikotsavDays(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<BarshikotsavDay, 'id'>) }))
              .sort((a, b) => a.dayOrder - b.dayOrder)
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'barshikotsavDays')
      );
    } else {
      setEvents([]);
      setMonthConfigs({});
      setBarshikotsavDays([]);
    }

    const qStaff = query(
      schoolCol('staff'),
      where('visibility', '==', 'school'),
      limit(200)
    );
    const u4 = onSnapshot(
      qStaff,
      (snap) => {
        setStaff(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
    );

    const qStudents = query(
      schoolCol('students'),
      where('visibility', '==', 'school'),
      limit(300)
    );
    const u5 = onSnapshot(
      qStudents,
      (snap) => {
        setStudents(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'students')
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [activeYearBs, canViewCalendar]);

  const toDayOfYear = (mIdx: number, day: number): number => {
    let total = 0;
    for (let i = 0; i < mIdx; i++) {
      total += monthConfigs[i] ?? DEFAULT_MONTH_LENGTHS[i] ?? 30;
    }
    return total + day;
  };

  const refDayOfYear = toDayOfYear(refMonth, refDay);

  const enrichedEvents = useMemo(() => {
    return events
      .filter((e) => e.yearBs === activeYearBs || !e.yearBs)
      .map((e) => ({
        ...e,
        daysAway: toDayOfYear(e.monthIndex, e.day) - refDayOfYear,
      }))
      .sort((a, b) => a.daysAway - b.daysAway);
  }, [events, activeYearBs, refDayOfYear, monthConfigs]);

  const meetingAlerts = useMemo(
    () =>
      enrichedEvents.filter(
        (e) => e.eventType === 'meeting' && e.daysAway >= 0 && e.daysAway <= 15
      ),
    [enrichedEvents]
  );

  const programmeAlerts = useMemo(
    () =>
      enrichedEvents.filter(
        (e) =>
          (e.eventType === 'programme' || e.eventType === 'activity') &&
          e.daysAway >= 0 &&
          e.daysAway <= 15
      ),
    [enrichedEvents]
  );

  const contacts = useMemo(() => {
    const list: Array<{ id: string; name: string; mobile: string; group: 'teacher' | 'smc' | 'pta' | 'parent'; role: string }> = [];
    for (const s of staff) {
      if (!s.mobile) continue;
      list.push({
        id: s.id,
        name: s.fullName,
        mobile: s.mobile,
        group: s.category,
        role: s.designation || s.category.toUpperCase(),
      });
    }
    for (const st of students) {
      if (!st.guardianMobile) continue;
      list.push({
        id: st.id,
        name: `${st.guardianName || 'Parent'} (${st.fullName})`,
        mobile: st.guardianMobile,
        group: 'parent',
        role: `Parent · ${st.grade}`,
      });
    }
    return list;
  }, [staff, students]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (dirFilter !== 'all' && c.group !== dirFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        c.role.toLowerCase().includes(q)
      );
    });
  }, [contacts, dirFilter, search]);

  const formatBarshikotsavText = () => {
    if (barshikotsavDays.length === 0) return '';
    return (
      '\n\n📅 विस्तृत कार्यतालिका:\n' +
      barshikotsavDays
        .map(
          (d) =>
            `• ${d.dayLabel} (${d.dateBs}, ${d.timeRange} - ${d.venue}):\n  ${d.programmes.replace(/\n/g, '\n  ')}`
        )
        .join('\n')
    );
  };

  const buildMeetingDraft = (ev: CalendarEventItem & { daysAway: number }) => {
    const groupLabel =
      ev.meetingSubtype === 'smc'
        ? 'वि.व्य.स. (SMC)'
        : ev.meetingSubtype === 'pta'
        ? 'शि.अ.सं. (PTA)'
        : ev.meetingSubtype === 'staff'
        ? 'शिक्षक स्टाफ'
        : 'शिक्षक / वि.व्य.स. / शि.अ.सं.';
    return `सूचना! ${schoolProfile.schoolNameNp}\nआदरणीय ${groupLabel} सदस्यज्यूहरू,\nआगामी मिति ${activeYearBs} ${BS_MONTHS[ev.monthIndex]} ${ev.day} गते (${ev.daysAway} दिन बाँकी) "${ev.title}" बैठक आयोजना हुने भएकोले समयमै उपस्थितिका लागि हार्दिक अनुरोध गर्दछौं।${ev.notes ? `\nविवरण: ${ev.notes}` : ''}\nसम्पर्क: ${schoolProfile.phone}`;
  };

  const buildProgrammeDraft = (ev: CalendarEventItem & { daysAway: number }) => {
    const lower = ev.title.toLowerCase();
    const includeSchedule =
      barshikotsavDays.length > 0 &&
      (lower.includes('barshikotsav') ||
        lower.includes('annual') ||
        lower.includes('वार्षिकोत्सव') ||
        ev.eventType === 'programme');
    return `हार्दिक निमन्त्रणा / सूचना! ${schoolProfile.schoolNameNp}\nआदरणीय अभिभावक, शिक्षक तथा विद्यार्थीहरू,\nआगामी मिति ${activeYearBs} ${BS_MONTHS[ev.monthIndex]} ${ev.day} गते (${ev.daysAway} दिन बाँकी) "${ev.title}" कार्यक्रम भव्य रूपमा आयोजना हुँदैछ। उपस्थितिको लागि हार्दिक अनुरोध गर्दछौं।${ev.notes ? `\nविवरण: ${ev.notes}` : ''}${includeSchedule ? formatBarshikotsavText() : ''}\nसम्पर्क: ${schoolProfile.phone}`;
  };

  const copyText = async (txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      notify('Nepali SMS/WhatsApp message copied.');
    } catch {
      notify('Copy failed — please select text manually.', 'error');
    }
  };

  const openBulkForMeeting = (ev: CalendarEventItem & { daysAway: number }) => {
    const groupFilter = ev.meetingSubtype || '';
    const targets = contacts.filter((c) => {
      if (groupFilter === 'staff') return c.group === 'teacher';
      if (groupFilter === 'smc') return c.group === 'smc';
      if (groupFilter === 'pta') return c.group === 'pta';
      return c.group === 'teacher' || c.group === 'smc' || c.group === 'pta';
    });
    setBulkModal({
      title: `5-Day Meeting Alert: ${ev.title}`,
      message: buildMeetingDraft(ev),
      targets,
    });
  };

  const openBulkForProgramme = (ev: CalendarEventItem & { daysAway: number }) => {
    setBulkModal({
      title: `2-Day Programme Alert: ${ev.title}`,
      message: buildProgrammeDraft(ev),
      targets: contacts,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Dual-Timing Auto-Alert Scheduler
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            ५-दिने बैठक अलर्ट र २-दिने वार्षिकोत्सव/कार्यक्रम अलर्ट प्रणाली
          </p>
        </div>

        {/* Reference BS Date Selector */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-600">Reference Date (आजको मिति):</span>
          <select
            value={refMonth}
            onChange={(e) => setRefMonth(Number(e.target.value))}
            className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white"
          >
            {BS_MONTHS.map((m, i) => (
              <option key={m} value={i}>
                {m.split(' ')[0]}
              </option>
            ))}
          </select>
          <select
            value={refDay}
            onChange={(e) => setRefDay(Number(e.target.value))}
            className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white tabular-nums"
          >
            {Array.from({ length: monthConfigs[refMonth] ?? DEFAULT_MONTH_LENGTHS[refMonth] ?? 30 }, (_, i) => i + 1).map(
              (d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">5-Day Meeting Alerts</p>
          <p className="text-2xl font-bold text-[#0f2744] tabular-nums mt-1">
            {meetingAlerts.filter((m) => m.daysAway <= 5).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">2-Day Programme Alerts</p>
          <p className="text-2xl font-bold text-[#9f1239] tabular-nums mt-1">
            {programmeAlerts.filter((p) => p.daysAway <= 2).length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">Barshikotsav Days Ready</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {barshikotsavDays.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-medium">SMS/WhatsApp Contacts</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {contacts.length}
          </p>
        </div>
      </div>

      {/* Dual Alert Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 5-Day Meeting Advance Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-[#0f2744] flex items-center gap-2">
                <BellRing className="w-4 h-4" /> 5-Day Meeting Alerts
              </h2>
              <p className="text-xs text-slate-500">
                Staff, SMC & PTA Meetings within next 15 days (Highlighted ≤ 5 days)
              </p>
            </div>
          </div>

          {meetingAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No upcoming meetings found in the selected window. Add meetings in Module 13 Calendar.
            </p>
          ) : (
            <div className="space-y-4">
              {meetingAlerts.map((ev) => {
                const draft = buildMeetingDraft(ev);
                const urgent = ev.daysAway <= 5;
                return (
                  <div
                    key={ev.id}
                    className={`border rounded-lg p-4 space-y-2.5 ${
                      urgent ? 'border-[#0f2744] bg-slate-50/80' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{ev.title}</p>
                        <p className="text-xs text-slate-600">
                          {BS_MONTHS[ev.monthIndex]} {ev.day} ·{' '}
                          <span className={urgent ? 'font-bold text-[#0f2744]' : ''}>
                            {ev.daysAway === 0 ? 'Today' : `${ev.daysAway} day(s) away`}
                          </span>
                          {ev.meetingSubtype ? ` · ${ev.meetingSubtype.toUpperCase()}` : ''}
                        </p>
                      </div>
                      {urgent && (
                        <span className="text-[10px] font-bold text-white bg-[#0f2744] px-2 py-0.5 rounded">
                          ALERT DUE
                        </span>
                      )}
                    </div>
                    <pre className="text-[11px] font-devanagari whitespace-pre-wrap bg-white border border-slate-200 rounded p-2.5 text-slate-700">
                      {draft}
                    </pre>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => void copyText(draft)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-800 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                      <button
                        onClick={() => openBulkForMeeting(ev)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Bulk Preview
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 2-Day Programme & Barshikotsav Advance Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-[#9f1239] flex items-center gap-2">
                <BellRing className="w-4 h-4" /> 2-Day Programme & Barshikotsav Alerts
              </h2>
              <p className="text-xs text-slate-500">
                Auto-embeds complete Day-by-Day Barshikotsav schedule (Highlighted ≤ 2 days)
              </p>
            </div>
          </div>

          {programmeAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No upcoming programmes or activities in the next 15 days. Add them in Module 13 or 15.
            </p>
          ) : (
            <div className="space-y-4">
              {programmeAlerts.map((ev) => {
                const draft = buildProgrammeDraft(ev);
                const urgent = ev.daysAway <= 2;
                return (
                  <div
                    key={ev.id}
                    className={`border rounded-lg p-4 space-y-2.5 ${
                      urgent ? 'border-[#9f1239] bg-rose-50/40' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{ev.title}</p>
                        <p className="text-xs text-slate-600">
                          {BS_MONTHS[ev.monthIndex]} {ev.day} ·{' '}
                          <span className={urgent ? 'font-bold text-[#9f1239]' : ''}>
                            {ev.daysAway === 0 ? 'Today' : `${ev.daysAway} day(s) away`}
                          </span>
                          {' · '}
                          {ev.eventType}
                        </p>
                      </div>
                      {urgent && (
                        <span className="text-[10px] font-bold text-white bg-[#9f1239] px-2 py-0.5 rounded">
                          2-DAY ALERT
                        </span>
                      )}
                    </div>
                    <pre className="text-[11px] font-devanagari whitespace-pre-wrap bg-white border border-slate-200 rounded p-2.5 text-slate-700 max-h-48 overflow-y-auto">
                      {draft}
                    </pre>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => void copyText(draft)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-800 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                      <button
                        onClick={() => openBulkForProgramme(ev)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Bulk Preview
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Contact Directory */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0f2744]" />
            <h2 className="text-base font-bold text-slate-900">
              Parent / SMC / PTA / Teacher Mobile Directory
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or mobile..."
                className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-48"
              />
            </div>
            <select
              value={dirFilter}
              onChange={(e) => setDirFilter(e.target.value as typeof dirFilter)}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
            >
              <option value="all">All ({contacts.length})</option>
              <option value="teacher">Teachers</option>
              <option value="smc">SMC</option>
              <option value="pta">PTA</option>
              <option value="parent">Parents</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-4 font-semibold">Name</th>
                <th className="py-2 pr-4 font-semibold">Role / Group</th>
                <th className="py-2 pr-4 font-semibold">Mobile</th>
                <th className="py-2 text-right font-semibold">Quick Links</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredContacts.slice(0, 60).map((c) => {
                const digits = cleanMobile(c.mobile);
                const waNum = digits.startsWith('977') ? digits : `977${digits}`;
                return (
                  <tr key={`${c.group}_${c.id}`}>
                    <td className="py-2 pr-4 font-medium text-slate-900">{c.name}</td>
                    <td className="py-2 pr-4 text-xs text-slate-600">{c.role}</td>
                    <td className="py-2 pr-4 font-mono text-xs text-slate-700 tabular-nums">
                      {c.mobile}
                    </td>
                    <td className="py-2 text-right space-x-2 whitespace-nowrap">
                      <a
                        href={`sms:${digits}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 rounded text-slate-800"
                      >
                        <Send className="w-3 h-3" /> SMS
                      </a>
                      <a
                        href={`https://wa.me/${waNum}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded text-emerald-800"
                      >
                        <MessageCircle className="w-3 h-3" /> WhatsApp
                      </a>
                    </td>
                  </tr>
                );
              })}
              {filteredContacts.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-xs text-slate-500">
                    No matching contacts with mobile numbers found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bulk Preview Modal */}
      {bulkModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{bulkModal.title}</h3>
                <p className="text-xs text-slate-500">
                  {bulkModal.targets.length} recipient(s) selected
                </p>
              </div>
              <button
                onClick={() => setBulkModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <pre className="text-xs font-devanagari whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 max-h-48 overflow-y-auto">
              {bulkModal.message}
            </pre>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-y-auto max-h-48">
              {bulkModal.targets.map((t, i) => {
                const digits = cleanMobile(t.mobile);
                const encoded = encodeURIComponent(bulkModal.message);
                const waNum = digits.startsWith('977') ? digits : `977${digits}`;
                return (
                  <div key={`${t.mobile}_${i}`} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{t.name}</p>
                      <p className="text-slate-500 font-mono">{t.mobile} · {t.group.toUpperCase()}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`sms:${digits}?body=${encoded}`}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-800"
                      >
                        SMS
                      </a>
                      <a
                        href={`https://wa.me/${waNum}?text=${encoded}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded font-semibold text-emerald-800"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })}
              {bulkModal.targets.length === 0 && (
                <p className="p-4 text-center text-xs text-slate-500">
                  No contacts in this target group yet.
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => void copyText(bulkModal.message)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Message
              </button>
              <button
                onClick={() => setBulkModal(null)}
                className="px-4 py-2 text-xs bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
