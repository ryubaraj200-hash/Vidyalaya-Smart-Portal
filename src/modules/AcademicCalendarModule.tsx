import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Edit3,
  Plus,
  Printer,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CALENDAR_ILLUSTRATIONS,
  HumanActionIllustration,
  matchIllustrationByKeyword,
} from '../components/CalendarIllustrations';
import { BS_MONTHS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile, limit, softDeleteToTrash } from '../lib/utils';
import {
  BarshikotsavDay,
  CalendarEventItem,
  CalendarEventType,
  CalendarMonthConfig,
} from '../types/portal';

const NEPALI_MONTH_SHORT = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
];

const DAYS_1_TO_32 = Array.from({ length: 32 }, (_, i) => i + 1);
const DEFAULT_MONTH_LENGTHS = [31, 31, 32, 31, 31, 30, 30, 29, 30, 29, 30, 30];
const DEFAULT_START_WEEKDAYS = [1, 4, 0, 4, 0, 3, 5, 0, 1, 3, 4, 6];

const EVENT_TYPE_OPTIONS: Array<{ value: CalendarEventType; label: string }> = [
  { value: 'holiday', label: 'Holiday (बिदा)' },
  { value: 'exam', label: 'Exam / Result (परीक्षा/नतिजा)' },
  { value: 'meeting', label: 'Meeting (बैठक)' },
  { value: 'programme', label: 'Programme / Barshikotsav (कार्यक्रम)' },
  { value: 'activity', label: 'School Activity / ECA (गतिविधि)' },
  { value: 'festival', label: 'Festival (चाडपर्व)' },
  { value: 'custom', label: 'Custom Note (अन्य)' },
];

const COLOR_STYLES: Record<
  CalendarEventItem['color'],
  { cellBg: string; bg: string; border: string; text: string; dot: string; label: string }
> = {
  red: {
    cellBg: 'bg-rose-100/90',
    bg: 'bg-rose-50',
    border: 'border-rose-300',
    text: 'text-rose-900',
    dot: 'bg-[#9f1239]',
    label: 'बिदा / परीक्षा (Holiday/Exam)',
  },
  navy: {
    cellBg: 'bg-sky-100/80',
    bg: 'bg-slate-100',
    border: 'border-[#0f2744]/30',
    text: 'text-[#0f2744]',
    dot: 'bg-[#0f2744]',
    label: 'बैठक / शैक्षिक (Meeting)',
  },
  emerald: {
    cellBg: 'bg-emerald-100/85',
    bg: 'bg-emerald-50',
    border: 'border-emerald-300',
    text: 'text-emerald-900',
    dot: 'bg-emerald-700',
    label: 'गतिविधि / ECA (Activity)',
  },
  amber: {
    cellBg: 'bg-amber-100/90',
    bg: 'bg-amber-50',
    border: 'border-amber-300',
    text: 'text-amber-950',
    dot: 'bg-amber-600',
    label: 'चाडपर्व / वार्षिकोत्सव (Festival)',
  },
};

export function AcademicCalendarModule() {
  const { user, isStaff, schoolProfile, notify } = usePortal();

  const [monthConfigs, setMonthConfigs] = useState<Record<string, CalendarMonthConfig>>({});
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [barshikotsavDays, setBarshikotsavDays] = useState<BarshikotsavDay[]>([]);
  const [includeExtrasOnPrint, setIncludeExtrasOnPrint] = useState(false);

  // Per-month total days setup modal (29–32)
  const [editingMonthCfgIdx, setEditingMonthCfgIdx] = useState<number | null>(null);
  const [cfgTotalDays, setCfgTotalDays] = useState<number>(30);
  const [savingCfg, setSavingCfg] = useState(false);

  // Event modal state
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(0);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState<CalendarEventType>('custom');
  const [evMeetingSubtype, setEvMeetingSubtype] = useState<'staff' | 'smc' | 'pta' | ''>('');
  const [evColor, setEvColor] = useState<CalendarEventItem['color']>('navy');
  const [evNotes, setEvNotes] = useState('');
  const [evIllustration, setEvIllustration] = useState('');
  const [evCustomImage, setEvCustomImage] = useState('');
  const [evSourceActivityId, setEvSourceActivityId] = useState('');
  const [savingEv, setSavingEv] = useState(false);
  const [deleteTargetEvent, setDeleteTargetEvent] = useState<CalendarEventItem | null>(null);

  // Day-chooser popup when a cell already has multiple events
  const [cellOverview, setCellOverview] = useState<{ monthIdx: number; day: number } | null>(null);

  // Barshikotsav form state
  const [bModalOpen, setBModalOpen] = useState(false);
  const [editingBId, setEditingBId] = useState<string | null>(null);
  const [bDayOrder, setBDayOrder] = useState(1);
  const [bDayLabel, setBDayLabel] = useState('');
  const [bDateBs, setBDateBs] = useState('');
  const [bTimeRange, setBTimeRange] = useState('10:00 AM - 3:00 PM');
  const [bVenue, setBVenue] = useState('School Ground');
  const [bProgrammes, setBProgrammes] = useState('');
  const [savingB, setSavingB] = useState(false);
  const [deleteTargetB, setDeleteTargetB] = useState<BarshikotsavDay | null>(null);

  const activeYearBs = schoolProfile.academicYearBs || schoolProfile.currentYearBs || '2083';
  const safeYearKey = activeYearBs.replace(/[^a-zA-Z0-9]/g, '');

  useEffect(() => {
    const qMonths = query(
      collection(db, 'calendarMonths'),
      where('visibility', '==', 'school'),
      limit(60)
    );
    const unsub1 = onSnapshot(
      qMonths,
      (snap) => {
        const map: Record<string, CalendarMonthConfig> = {};
        snap.docs.forEach((d) => {
          map[d.id] = { id: d.id, ...(d.data() as Omit<CalendarMonthConfig, 'id'>) };
        });
        setMonthConfigs(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calendarMonths')
    );

    const qEvents = query(
      collection(db, 'calendarEvents'),
      where('visibility', '==', 'school'),
      limit(300)
    );
    const unsub2 = onSnapshot(
      qEvents,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CalendarEventItem, 'id'>),
        }));
        setEvents(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calendarEvents')
    );

    const qBar = query(
      collection(db, 'barshikotsavDays'),
      where('visibility', '==', 'school'),
      limit(50)
    );
    const unsub3 = onSnapshot(
      qBar,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BarshikotsavDay, 'id'>) }))
          .sort((a, b) => a.dayOrder - b.dayOrder);
        setBarshikotsavDays(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'barshikotsavDays')
    );

    return () => {
      unsub1();
      unsub2();
      unsub3();
    };
  }, []);

  const yearEvents = useMemo(
    () =>
      events
        .filter((e) => e.yearBs === activeYearBs || !e.yearBs)
        .sort((a, b) => a.monthIndex - b.monthIndex || a.day - b.day),
    [events, activeYearBs]
  );

  const eventsByMonthAndDay = useMemo(() => {
    const map: Record<number, Record<number, CalendarEventItem[]>> = {};
    for (const ev of yearEvents) {
      if (!map[ev.monthIndex]) map[ev.monthIndex] = {};
      if (!map[ev.monthIndex][ev.day]) map[ev.monthIndex][ev.day] = [];
      map[ev.monthIndex][ev.day].push(ev);
    }
    return map;
  }, [yearEvents]);

  const getMonthMeta = (mIdx: number) => {
    const docId = `${safeYearKey}_${mIdx}`;
    const cfg = monthConfigs[docId];
    return {
      docId,
      cfg,
      totalDays: cfg?.totalDays ?? DEFAULT_MONTH_LENGTHS[mIdx] ?? 30,
      startWeekday: cfg?.startWeekday ?? DEFAULT_START_WEEKDAYS[mIdx] ?? 0,
    };
  };

  const openMonthDaysEditor = (mIdx: number) => {
    const meta = getMonthMeta(mIdx);
    setEditingMonthCfgIdx(mIdx);
    setCfgTotalDays(meta.totalDays);
  };

  const handleSaveMonthDays = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || editingMonthCfgIdx === null) return;
    setSavingCfg(true);
    const mIdx = editingMonthCfgIdx;
    const { docId, cfg, startWeekday } = getMonthMeta(mIdx);
    try {
      const ref = doc(db, 'calendarMonths', docId);
      const totalDaysInt = Math.min(32, Math.max(29, Math.round(cfgTotalDays)));
      if (cfg) {
        await updateDoc(ref, {
          monthName: BS_MONTHS[mIdx],
          yearBs: activeYearBs,
          startWeekday,
          totalDays: totalDaysInt,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          monthIndex: mIdx,
          monthName: BS_MONTHS[mIdx],
          yearBs: activeYearBs,
          startWeekday,
          totalDays: totalDaysInt,
          visibility: 'school',
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify(`${NEPALI_MONTH_SHORT[mIdx]} set to ${totalDaysInt} days.`);
      setEditingMonthCfgIdx(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `calendarMonths/${docId}`);
    } finally {
      setSavingCfg(false);
    }
  };

  const openAddEventForDay = (mIdx: number, day: number) => {
    setCellOverview(null);
    setSelectedMonthIdx(mIdx);
    setSelectedDay(day);
    setEditingEventId(null);
    setEvTitle('');
    setEvType('custom');
    setEvMeetingSubtype('');
    setEvColor('navy');
    setEvNotes('');
    setEvIllustration('');
    setEvCustomImage('');
    setEvSourceActivityId('');
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEventItem) => {
    setCellOverview(null);
    setSelectedMonthIdx(ev.monthIndex);
    setSelectedDay(ev.day);
    setEditingEventId(ev.id);
    setEvTitle(ev.title);
    setEvType(ev.eventType);
    setEvMeetingSubtype(ev.meetingSubtype || '');
    setEvColor(ev.color);
    setEvNotes(ev.notes || '');
    setEvIllustration(ev.illustrationKey || '');
    setEvCustomImage(ev.customImageUrl || '');
    setEvSourceActivityId(ev.sourceActivityId || '');
    setEventModalOpen(true);
  };

  const handleCellClick = (mIdx: number, day: number) => {
    const cellEvents = eventsByMonthAndDay[mIdx]?.[day] || [];
    if (cellEvents.length === 0) {
      if (isStaff) openAddEventForDay(mIdx, day);
    } else if (cellEvents.length === 1) {
      openEditEvent(cellEvents[0]);
    } else {
      setCellOverview({ monthIdx: mIdx, day });
    }
  };

  const handleTitleChange = (val: string) => {
    setEvTitle(val);
    if (!editingEventId) {
      const autoKey = matchIllustrationByKeyword(val);
      if (autoKey) setEvIllustration(autoKey);
    }
  };

  const handleEventImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 480, 0.65);
      if (dataUrl.length > 240000) {
        notify('Image too large after compression. Choose a smaller photo.', 'error');
        return;
      }
      setEvCustomImage(dataUrl);
      notify('Custom illustration image attached.');
    } catch {
      notify('Could not process image file.', 'error');
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !evTitle.trim()) return;
    setSavingEv(true);
    try {
      const dayInt = Math.min(32, Math.max(1, Math.round(selectedDay)));
      const payload = {
        monthIndex: selectedMonthIdx,
        day: dayInt,
        yearBs: activeYearBs,
        title: evTitle.trim().slice(0, 180),
        eventType: evType,
        meetingSubtype: evType === 'meeting' ? evMeetingSubtype : '',
        illustrationKey: evIllustration || '',
        customImageUrl: evCustomImage || '',
        color: evColor,
        notes: evNotes.trim().slice(0, 2000),
        sourceActivityId: evSourceActivityId || '',
        visibility: 'school' as const,
      };
      if (editingEventId) {
        await updateDoc(doc(db, 'calendarEvents', editingEventId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Calendar event updated.');
      } else {
        const id = generateDocId('calev');
        await setDoc(doc(db, 'calendarEvents', id), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Calendar event added.');
      }
      setEventModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'calendarEvents');
    } finally {
      setSavingEv(false);
    }
  };

  const confirmDeleteEvent = async () => {
    if (!deleteTargetEvent) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'calendarEvents',
        originalDocId: deleteTargetEvent.id,
        moduleName: 'Academic Calendar',
        recordLabel: `${BS_MONTHS[deleteTargetEvent.monthIndex]} ${deleteTargetEvent.day} - ${deleteTargetEvent.title}`,
        snapshotData: deleteTargetEvent as unknown as Record<string, unknown>,
      });
      notify('Event moved to Developer Trash Bin.');
      setDeleteTargetEvent(null);
      setEventModalOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  // Barshikotsav CRUD
  const openNewBarshikotsav = () => {
    setEditingBId(null);
    setBDayOrder(barshikotsavDays.length + 1);
    setBDayLabel(`दिन ${barshikotsavDays.length + 1} (Day ${barshikotsavDays.length + 1})`);
    setBDateBs(`${activeYearBs} `);
    setBTimeRange('10:00 AM - 3:00 PM');
    setBVenue('School Ground');
    setBProgrammes('');
    setBModalOpen(true);
  };

  const openEditBarshikotsav = (d: BarshikotsavDay) => {
    setEditingBId(d.id);
    setBDayOrder(d.dayOrder);
    setBDayLabel(d.dayLabel);
    setBDateBs(d.dateBs);
    setBTimeRange(d.timeRange);
    setBVenue(d.venue);
    setBProgrammes(d.programmes);
    setBModalOpen(true);
  };

  const handleSaveBarshikotsav = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !bDayLabel.trim() || !bProgrammes.trim()) return;
    setSavingB(true);
    try {
      const payload = {
        dayOrder: Math.max(0, Math.min(50, Math.round(bDayOrder))),
        dayLabel: bDayLabel.trim().slice(0, 100),
        dateBs: bDateBs.trim().slice(0, 40) || activeYearBs,
        timeRange: bTimeRange.trim().slice(0, 100),
        venue: bVenue.trim().slice(0, 160),
        programmes: bProgrammes.trim().slice(0, 4000),
        visibility: 'school' as const,
      };
      if (editingBId) {
        await updateDoc(doc(db, 'barshikotsavDays', editingBId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Barshikotsav schedule day updated.');
      } else {
        const id = generateDocId('bday');
        await setDoc(doc(db, 'barshikotsavDays', id), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Barshikotsav schedule day added.');
      }
      setBModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'barshikotsavDays');
    } finally {
      setSavingB(false);
    }
  };

  const confirmDeleteBarshikotsav = async () => {
    if (!deleteTargetB) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'barshikotsavDays',
        originalDocId: deleteTargetB.id,
        moduleName: 'Barshikotsav Planner',
        recordLabel: `${deleteTargetB.dayLabel} (${deleteTargetB.dateBs})`,
        snapshotData: deleteTargetB as unknown as Record<string, unknown>,
      });
      notify('Schedule day moved to Developer Trash Bin.');
      setDeleteTargetB(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const totalSchoolDaysYear = BS_MONTHS.reduce((sum, _, idx) => sum + getMonthMeta(idx).totalDays, 0);
  const holidayCount = yearEvents.filter((e) => e.eventType === 'holiday').length;
  const examCount = yearEvents.filter((e) => e.eventType === 'exam').length;
  const meetingCount = yearEvents.filter((e) => e.eventType === 'meeting').length;
  const programmeCount = yearEvents.filter(
    (e) => e.eventType === 'programme' || e.eventType === 'activity'
  ).length;

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            वार्षिक शैक्षिक कार्य पात्रो (A4 Matrix)
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            गते तेर्सो (१–३२) · महिना ठाडो (बैशाख–चैत) · बार बिना एउटै A4 पानामा अट्ने कार्य पात्रो ({activeYearBs})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={includeExtrasOnPrint}
              onChange={(e) => setIncludeExtrasOnPrint(e.target.checked)}
              className="rounded border-slate-300"
            />
            Page 2 मा सूची पनि प्रिन्ट
          </label>
          {isStaff && (
            <button
              type="button"
              onClick={() => openAddEventForDay(0, 1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Event
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print 1-Page A4
          </button>
        </div>
      </div>

      {/* SINGLE-PAGE A4 LANDSCAPE KARYA PATRO MATRIX */}
      <section className="karya-a4-sheet bg-white border-2 border-[#0f2744] rounded-xl p-3 sm:p-4 space-y-2.5">
        {/* Compact Official Banner */}
        <div className="flex items-center justify-between gap-3 pb-2 border-b-2 border-[#0f2744]">
          <div className="flex items-center gap-2.5 min-w-0">
            {schoolProfile.logoDataUrl ? (
              <img
                src={schoolProfile.logoDataUrl}
                alt="School Logo"
                className="w-10 h-10 rounded object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded bg-[#0f2744] text-white flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#0f2744] font-devanagari leading-tight truncate">
                {schoolProfile.schoolNameNp} — वार्षिक शैक्षिक कार्य पात्रो ({activeYearBs})
              </h2>
              <p className="text-[10px] sm:text-xs text-slate-600 truncate">
                {schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS {schoolProfile.iemisCode} · आ.व. {schoolProfile.fiscalYearBs}
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2.5 text-[10px] shrink-0 font-devanagari tabular-nums">
            <span className="text-slate-700 font-semibold">कुल दिन: {totalSchoolDaysYear}</span>
            <span className="text-rose-800 font-semibold">बिदा: {holidayCount}</span>
            <span className="text-[#0f2744] font-semibold">परीक्षा: {examCount}</span>
            <span className="text-[#0f2744] font-semibold">बैठक: {meetingCount}</span>
            <span className="text-emerald-800 font-semibold">कार्यक्रम: {programmeCount}</span>
          </div>
        </div>

        {/* Inline Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] sm:text-[10px] text-slate-700 font-devanagari">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {(Object.keys(COLOR_STYLES) as CalendarEventItem['color'][]).map((c) => (
              <span key={c} className="inline-flex items-center gap-1">
                <span className={`w-2.5 h-2.5 rounded-sm border border-slate-400/50 ${COLOR_STYLES[c].cellBg}`} />
                {COLOR_STYLES[c].label}
              </span>
            ))}
          </div>
          <span className="text-slate-500 no-print">
            कुनै पनि गते कोठामा क्लिक गरी कार्यक्रम थप्नुहोस् / सच्याउनुहोस्
          </span>
        </div>

        {/* 12 MONTHS (VERTICAL) × 32 DATES (HORIZONTAL) — NO WEEKDAYS */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1060px] table-fixed border-collapse border border-slate-800 text-center">
            <thead>
              <tr className="bg-[#0f2744] text-white">
                <th className="w-[74px] py-1.5 px-1 text-[10px] font-bold font-devanagari border border-slate-700 text-left">
                  महिना ↓ / गते →
                </th>
                {DAYS_1_TO_32.map((d) => (
                  <th
                    key={d}
                    className="py-1.5 px-0 text-[9px] sm:text-[10px] font-bold tabular-nums border border-slate-700"
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {BS_MONTHS.map((fullMonth, mIdx) => {
                const { totalDays } = getMonthMeta(mIdx);
                const mMap = eventsByMonthAndDay[mIdx] || {};
                const shortNp = NEPALI_MONTH_SHORT[mIdx] || fullMonth.split(' ')[0];

                return (
                  <tr key={fullMonth}>
                    {/* Month Label Column (Vertical) */}
                    <th className="py-1 px-1.5 bg-slate-100 border border-slate-700 text-left align-middle">
                      <div className="flex items-center justify-between gap-0.5">
                        <div className="leading-tight">
                          <div className="text-[11px] font-bold text-[#0f2744] font-devanagari">
                            {shortNp}
                          </div>
                          <div className="text-[8px] font-medium text-slate-500 tabular-nums">
                            {totalDays} दिन
                          </div>
                        </div>
                        {isStaff && (
                          <button
                            type="button"
                            onClick={() => openMonthDaysEditor(mIdx)}
                            className="p-0.5 text-slate-400 hover:text-[#0f2744] no-print cursor-pointer"
                            title={`Edit ${shortNp} total days (29–32)`}
                          >
                            <Settings2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </th>

                    {/* Dates 1 to 32 (Horizontal) */}
                    {DAYS_1_TO_32.map((dayNum) => {
                      const inMonth = dayNum <= totalDays;
                      if (!inMonth) {
                        return (
                          <td
                            key={dayNum}
                            className="h-[36px] sm:h-[40px] border border-slate-300 bg-slate-200/75"
                          />
                        );
                      }

                      const cellEvents = mMap[dayNum] || [];
                      const primary = cellEvents[0];
                      const style = primary ? COLOR_STYLES[primary.color] : null;
                      const tooltip = cellEvents.length
                        ? cellEvents
                            .map((ev) => `${shortNp} ${dayNum}: ${ev.title}${ev.notes ? ` (${ev.notes})` : ''}`)
                            .join('\n')
                        : `${shortNp} ${dayNum} — Click to add event`;

                      return (
                        <td
                          key={dayNum}
                          onClick={() => handleCellClick(mIdx, dayNum)}
                          title={tooltip}
                          className={`h-[36px] sm:h-[40px] p-0.5 border border-slate-400 align-middle overflow-hidden transition-colors ${
                            style ? style.cellBg : 'bg-white'
                          } ${isStaff || cellEvents.length > 0 ? 'cursor-pointer hover:ring-1 hover:ring-inset hover:ring-[#0f2744]' : ''}`}
                        >
                          {primary ? (
                            <div className="flex flex-col items-center justify-center w-full h-full leading-none gap-0.5">
                              {primary.customImageUrl ? (
                                <img
                                  src={primary.customImageUrl}
                                  alt={primary.title}
                                  className="w-5 h-5 object-cover rounded-sm"
                                />
                              ) : primary.illustrationKey ? (
                                <HumanActionIllustration
                                  illustrationKey={primary.illustrationKey}
                                  className="w-5 h-5 shrink-0"
                                />
                              ) : null}
                              <span
                                className={`text-[7px] sm:text-[7.5px] font-bold font-devanagari leading-[1.05] line-clamp-2 break-words ${style?.text || 'text-slate-900'}`}
                              >
                                {primary.title}
                              </span>
                              {cellEvents.length > 1 && (
                                <span className="text-[6.5px] font-mono text-slate-600">
                                  +{cellEvents.length - 1}
                                </span>
                              )}
                            </div>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Compact A4 Footer Signatures */}
        <div className="pt-2 flex items-center justify-between text-[9px] text-slate-600 font-devanagari">
          <span>{schoolProfile.schoolNameNp} · {schoolProfile.motto}</span>
          <span>
            प्रधानाध्यापक: {schoolProfile.headTeacherName} · सम्पर्क: {schoolProfile.phone}
          </span>
        </div>
      </section>

      {/* BELOW THE A4 MATRIX: FULL-YEAR EVENT INDEX + BARSHIKOTSAV (optional Page 2 print) */}
      <div className={includeExtrasOnPrint ? 'space-y-5' : 'space-y-5 no-print'}>
        {/* Full-Year Events List */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <h2 className="text-base font-bold text-[#0f2744] font-devanagari">
              कार्यक्रम तथा बिदाको विस्तृत सूची ({yearEvents.length})
            </h2>
          </div>

          {yearEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              कुनै कार्यक्रम थपिएको छैन। माथिको कार्य पात्रोको कुनै पनि कोठामा क्लिक गरी कार्यक्रम थप्नुहोस्।
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {yearEvents.map((ev) => {
                const st = COLOR_STYLES[ev.color] || COLOR_STYLES.navy;
                return (
                  <div
                    key={ev.id}
                    className={`flex items-start gap-2.5 p-2.5 border rounded-lg ${st.bg} ${st.border}`}
                  >
                    <div className="w-8 h-8 shrink-0 flex items-center justify-center bg-white rounded border border-slate-200 overflow-hidden">
                      {ev.customImageUrl ? (
                        <img src={ev.customImageUrl} alt="" className="w-full h-full object-cover" />
                      ) : ev.illustrationKey ? (
                        <HumanActionIllustration
                          illustrationKey={ev.illustrationKey}
                          className="w-7 h-7"
                        />
                      ) : (
                        <span className="text-xs font-bold tabular-nums text-[#0f2744]">
                          {ev.day}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 font-devanagari truncate">
                        {NEPALI_MONTH_SHORT[ev.monthIndex]} {ev.day} — {ev.title}
                      </p>
                      <p className="text-[10px] text-slate-600 capitalize">
                        {ev.eventType}
                        {ev.meetingSubtype ? ` (${ev.meetingSubtype.toUpperCase()})` : ''}
                      </p>
                      {ev.notes && (
                        <p className="text-[10px] text-slate-600 mt-0.5 line-clamp-1">{ev.notes}</p>
                      )}
                    </div>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => openEditEvent(ev)}
                        className="p-1 text-slate-500 hover:text-[#0f2744] no-print cursor-pointer shrink-0"
                        title="Edit Event"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Barshikotsav Day-by-Day Schedule */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-[#9f1239] font-devanagari flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                वार्षिकोत्सव (Barshikotsav) कार्यतालिका ({barshikotsavDays.length})
              </h2>
              <p className="text-xs text-slate-500">
                यो तालिका Module 14 को २-दिने वार्षिकोत्सव अलर्टमा स्वतः जोडिन्छ।
              </p>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={openNewBarshikotsav}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg no-print cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Schedule Day
              </button>
            )}
          </div>

          {barshikotsavDays.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              वार्षिकोत्सव दिनहरू थपिएको छैन।
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {barshikotsavDays.map((d) => (
                <div
                  key={d.id}
                  className="border border-slate-200 rounded-lg p-3.5 flex items-start justify-between gap-3 bg-amber-50/25"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                      <span className="font-bold text-sm text-[#0f2744] font-devanagari">
                        {d.dayLabel}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums font-medium">{d.dateBs}</span>
                      <span>·</span>
                      <span>{d.timeRange}</span>
                      <span>·</span>
                      <span>{d.venue}</span>
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-line font-devanagari leading-relaxed">
                      {d.programmes}
                    </p>
                  </div>
                  {isStaff && (
                    <div className="flex items-center gap-1 no-print shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditBarshikotsav(d)}
                        className="p-1.5 text-slate-500 hover:text-[#0f2744] hover:bg-white rounded-lg cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTargetB(d)}
                        className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Multi-Event Cell Picker Modal */}
      {cellOverview && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 font-devanagari">
                {NEPALI_MONTH_SHORT[cellOverview.monthIdx]} {cellOverview.day} — Events
              </h3>
              <button
                type="button"
                onClick={() => setCellOverview(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {(eventsByMonthAndDay[cellOverview.monthIdx]?.[cellOverview.day] || []).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => openEditEvent(ev)}
                  className="w-full text-left p-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-sm font-semibold text-slate-900 font-devanagari truncate">
                    {ev.title}
                  </span>
                  <Edit3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={() => openAddEventForDay(cellOverview.monthIdx, cellOverview.day)}
                className="w-full py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
              >
                + Add Another Event on {NEPALI_MONTH_SHORT[cellOverview.monthIdx]} {cellOverview.day}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Per-Month Days (29–32) Setup Modal */}
      {editingMonthCfgIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => void handleSaveMonthDays(e)}
            className="w-full max-w-xs bg-white border border-slate-200 rounded-xl p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-devanagari">
                  {NEPALI_MONTH_SHORT[editingMonthCfgIdx]} — कुल दिन
                </h3>
                <p className="text-xs text-slate-500">Academic Year {activeYearBs}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMonthCfgIdx(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={cfgTotalDays}
              onChange={(e) => setCfgTotalDays(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
            >
              {[29, 30, 31, 32].map((d) => (
                <option key={d} value={d}>
                  {d} दिन (Days)
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMonthCfgIdx(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCfg}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Event Add/Edit Modal */}
      {eventModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto no-print">
          <form
            onSubmit={(e) => void handleSaveEvent(e)}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingEventId ? 'Edit Calendar Event' : 'Add Calendar Event'}
                </h3>
                <p className="text-xs text-slate-500 font-devanagari">
                  {NEPALI_MONTH_SHORT[selectedMonthIdx]} {selectedDay}, {activeYearBs}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  महिना (Month)
                </label>
                <select
                  value={selectedMonthIdx}
                  disabled={!isStaff}
                  onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {BS_MONTHS.map((m, i) => (
                    <option key={m} value={i}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  गते (Day 1–32)
                </label>
                <input
                  type="number"
                  min={1}
                  max={32}
                  disabled={!isStaff}
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  कार्यक्रम / बिदाको नाम (Title) *
                </label>
                <input
                  required
                  value={evTitle}
                  disabled={!isStaff}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="जस्तै: दशैं बिदा / परीक्षा / बैठक / खेलकुद"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Type
                </label>
                <select
                  value={evType}
                  disabled={!isStaff}
                  onChange={(e) => {
                    const next = e.target.value as CalendarEventType;
                    setEvType(next);
                    if (next === 'holiday' || next === 'exam') setEvColor('red');
                    else if (next === 'meeting') setEvColor('navy');
                    else if (next === 'activity') setEvColor('emerald');
                    else if (next === 'festival' || next === 'programme') setEvColor('amber');
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {EVENT_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  कोठाको रङ (Color)
                </label>
                <select
                  value={evColor}
                  disabled={!isStaff}
                  onChange={(e) => setEvColor(e.target.value as CalendarEventItem['color'])}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {(Object.keys(COLOR_STYLES) as CalendarEventItem['color'][]).map((c) => (
                    <option key={c} value={c}>
                      {COLOR_STYLES[c].label}
                    </option>
                  ))}
                </select>
              </div>

              {evType === 'meeting' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Meeting Group (for 5-Day Alert)
                  </label>
                  <select
                    value={evMeetingSubtype}
                    disabled={!isStaff}
                    onChange={(e) =>
                      setEvMeetingSubtype(e.target.value as 'staff' | 'smc' | 'pta' | '')
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">All / General</option>
                    <option value="staff">Staff Meeting (शिक्षक)</option>
                    <option value="smc">SMC Meeting (वि.व्य.स.)</option>
                    <option value="pta">PTA Meeting (शि.अ.सं.)</option>
                  </select>
                </div>
              )}

              <div className={evType === 'meeting' ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  विवरण (Notes)
                </label>
                <textarea
                  rows={2}
                  value={evNotes}
                  disabled={!isStaff}
                  onChange={(e) => setEvNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
            </div>

            {/* Human-Action Illustration Gallery Picker */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  सजीव कार्य चित्र (Illustration)
                </span>
                {isStaff && (
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f2744] hover:underline cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Upload Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleEventImageUpload(e)}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {evCustomImage && (
                <div className="flex items-center gap-3 p-2 border border-slate-200 rounded-lg bg-slate-50">
                  <img
                    src={evCustomImage}
                    alt="Custom preview"
                    className="w-10 h-10 object-cover rounded"
                  />
                  <span className="text-xs text-slate-600 flex-1">Custom image attached</span>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => setEvCustomImage('')}
                      className="text-xs text-rose-700 font-semibold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-40 overflow-y-auto pr-1">
                <button
                  type="button"
                  disabled={!isStaff}
                  onClick={() => setEvIllustration('')}
                  className={`p-2 rounded-lg border text-[10px] font-medium flex items-center justify-center cursor-pointer ${
                    evIllustration === ''
                      ? 'border-[#0f2744] bg-slate-100 text-[#0f2744]'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  None
                </button>
                {CALENDAR_ILLUSTRATIONS.map((ill) => (
                  <button
                    key={ill.key}
                    type="button"
                    disabled={!isStaff}
                    onClick={() => {
                      setEvIllustration(ill.key);
                      setEvCustomImage('');
                    }}
                    className={`p-1 rounded-lg border flex flex-col items-center gap-0.5 text-center cursor-pointer ${
                      evIllustration === ill.key && !evCustomImage
                        ? 'border-[#0f2744] bg-slate-100'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <HumanActionIllustration illustrationKey={ill.key} className="w-8 h-8" />
                    <span className="text-[9px] leading-tight text-slate-700 line-clamp-1">
                      {ill.label.split(' ')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              {editingEventId && isStaff ? (
                <button
                  type="button"
                  onClick={() => {
                    const found = events.find((x) => x.id === editingEventId);
                    if (found) setDeleteTargetEvent(found);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Move to Trash
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEventModalOpen(false)}
                  className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                {isStaff && (
                  <button
                    type="submit"
                    disabled={savingEv}
                    className="px-5 py-2 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {savingEv ? 'Saving...' : editingEventId ? 'Update Event' : 'Save Event'}
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Barshikotsav Modal */}
      {bModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => void handleSaveBarshikotsav(e)}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingBId ? 'Edit Schedule Day' : 'Add Barshikotsav Day'}
              </h3>
              <button
                type="button"
                onClick={() => setBModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Day Order</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={bDayOrder}
                  onChange={(e) => setBDayOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date (BS) *</label>
                <input
                  required
                  value={bDateBs}
                  onChange={(e) => setBDateBs(e.target.value)}
                  placeholder="e.g. 2083 Falgun 12"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Day Label *</label>
                <input
                  required
                  value={bDayLabel}
                  onChange={(e) => setBDayLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Time Range</label>
                <input
                  value={bTimeRange}
                  onChange={(e) => setBTimeRange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Venue</label>
                <input
                  value={bVenue}
                  onChange={(e) => setBVenue(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Programmes *</label>
                <textarea
                  required
                  rows={4}
                  value={bProgrammes}
                  onChange={(e) => setBProgrammes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBModalOpen(false)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingB}
                className="px-5 py-2 text-sm font-semibold bg-[#9f1239] text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {savingB ? 'Saving...' : 'Save Day'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Soft Delete Confirmations */}
      {deleteTargetEvent && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Move Event to Trash?</h3>
            <p className="text-sm text-slate-600">
              &ldquo;{deleteTargetEvent.title}&rdquo; will be moved to the recoverable Developer Trash Bin.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTargetEvent(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmDeleteEvent()}
                className="px-4 py-2 text-sm font-semibold bg-rose-700 text-white rounded-lg cursor-pointer"
              >
                Move to Trash
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTargetB && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Move Schedule Day to Trash?</h3>
            <p className="text-sm text-slate-600">
              &ldquo;{deleteTargetB.dayLabel}&rdquo; will be safely moved to the Developer Trash Bin.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTargetB(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmDeleteBarshikotsav()}
                className="px-4 py-2 text-sm font-semibold bg-rose-700 text-white rounded-lg cursor-pointer"
              >
                Move to Trash
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
