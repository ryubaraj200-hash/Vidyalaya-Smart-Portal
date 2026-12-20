import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Edit3,
  LayoutGrid,
  Plus,
  Printer,
  Rows3,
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

const WEEKDAYS = [
  { short: 'Sun', np: 'आइत' },
  { short: 'Mon', np: 'सोम' },
  { short: 'Tue', np: 'मंगल' },
  { short: 'Wed', np: 'बुध' },
  { short: 'Thu', np: 'बिहि' },
  { short: 'Fri', np: 'शुक्र' },
  { short: 'Sat', np: 'शनि' },
];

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
  { bg: string; border: string; text: string; dot: string; label: string }
> = {
  red: {
    bg: 'bg-rose-50',
    border: 'border-rose-300',
    text: 'text-rose-800',
    dot: 'bg-[#9f1239]',
    label: 'Red (Holiday / Exam / Sat)',
  },
  navy: {
    bg: 'bg-slate-100',
    border: 'border-[#0f2744]/30',
    text: 'text-[#0f2744]',
    dot: 'bg-[#0f2744]',
    label: 'Navy (Meeting / Academic)',
  },
  emerald: {
    bg: 'bg-emerald-50',
    border: 'border-emerald-300',
    text: 'text-emerald-800',
    dot: 'bg-emerald-700',
    label: 'Emerald (Activity / ECA)',
  },
  amber: {
    bg: 'bg-amber-50',
    border: 'border-amber-300',
    text: 'text-amber-900',
    dot: 'bg-amber-600',
    label: 'Amber (Festival / Barshikotsav)',
  },
};

export function AcademicCalendarModule() {
  const { user, isStaff, schoolProfile, notify } = usePortal();

  const [layoutMode, setLayoutMode] = useState<'poster' | 'wide'>('poster');
  const [monthConfigs, setMonthConfigs] = useState<Record<string, CalendarMonthConfig>>({});
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [barshikotsavDays, setBarshikotsavDays] = useState<BarshikotsavDay[]>([]);

  // Per-month inline grid setup modal
  const [editingMonthCfgIdx, setEditingMonthCfgIdx] = useState<number | null>(null);
  const [cfgStartWeekday, setCfgStartWeekday] = useState<number>(0);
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

  const getMonthGridMeta = (mIdx: number) => {
    const docId = `${safeYearKey}_${mIdx}`;
    const cfg = monthConfigs[docId];
    return {
      docId,
      cfg,
      startWeekday: cfg?.startWeekday ?? DEFAULT_START_WEEKDAYS[mIdx] ?? 0,
      totalDays: cfg?.totalDays ?? DEFAULT_MONTH_LENGTHS[mIdx] ?? 30,
    };
  };

  const openMonthConfig = (mIdx: number) => {
    const meta = getMonthGridMeta(mIdx);
    setEditingMonthCfgIdx(mIdx);
    setCfgStartWeekday(meta.startWeekday);
    setCfgTotalDays(meta.totalDays);
  };

  const handleSaveMonthConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || editingMonthCfgIdx === null) return;
    setSavingCfg(true);
    const mIdx = editingMonthCfgIdx;
    const { docId, cfg } = getMonthGridMeta(mIdx);
    try {
      const ref = doc(db, 'calendarMonths', docId);
      const totalDaysInt = Math.min(32, Math.max(29, Math.round(cfgTotalDays)));
      const startInt = Math.min(6, Math.max(0, Math.round(cfgStartWeekday)));
      if (cfg) {
        await updateDoc(ref, {
          monthName: BS_MONTHS[mIdx],
          yearBs: activeYearBs,
          startWeekday: startInt,
          totalDays: totalDaysInt,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          monthIndex: mIdx,
          monthName: BS_MONTHS[mIdx],
          yearBs: activeYearBs,
          startWeekday: startInt,
          totalDays: totalDaysInt,
          visibility: 'school',
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify(`Updated grid for ${BS_MONTHS[mIdx]} (${totalDaysInt} days).`);
      setEditingMonthCfgIdx(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `calendarMonths/${docId}`);
    } finally {
      setSavingCfg(false);
    }
  };

  const openAddEventForDay = (mIdx: number, day: number) => {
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

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const holidayCount = yearEvents.filter((e) => e.eventType === 'holiday').length;
  const examCount = yearEvents.filter((e) => e.eventType === 'exam').length;
  const meetingCount = yearEvents.filter((e) => e.eventType === 'meeting').length;
  const programmeCount = yearEvents.filter(
    (e) => e.eventType === 'programme' || e.eventType === 'activity'
  ).length;

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Annual Academic Calendar (कार्य पात्रो)
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            सम्पूर्ण १२ महिना (बैशाख – चैत), कार्यक्रम सारांश र वार्षिकोत्सव तालिका एकै ठाउँमा · शैक्षिक वर्ष {activeYearBs}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setLayoutMode('poster')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                layoutMode === 'poster' ? 'bg-white text-[#0f2744] shadow-sm' : 'text-slate-600'
              }`}
              title="2-Column Wall Karya Patro"
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Poster
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('wide')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                layoutMode === 'wide' ? 'bg-white text-[#0f2744] shadow-sm' : 'text-slate-600'
              }`}
              title="Full-Width Monthly Flow"
            >
              <Rows3 className="w-3.5 h-3.5" /> Wide
            </button>
          </div>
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
            <Printer className="w-4 h-4" /> Print Karya Patro
          </button>
        </div>
      </div>

      {/* Unified Official Karya Patro Header Banner */}
      <div className="bg-white border-2 border-[#0f2744] rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            {schoolProfile.logoDataUrl ? (
              <img
                src={schoolProfile.logoDataUrl}
                alt="School Logo"
                className="w-16 h-16 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-[#0f2744] text-white flex items-center justify-center shrink-0">
                <CalendarDays className="w-7 h-7" />
              </div>
            )}
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0f2744] font-devanagari">
                {schoolProfile.schoolNameNp}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                {schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS {schoolProfile.iemisCode}
              </p>
              <p className="text-sm font-bold text-[#9f1239] font-devanagari mt-0.5">
                वार्षिक शैक्षिक कार्य पात्रो — शैक्षिक वर्ष {activeYearBs} (आर्थिक वर्ष {schoolProfile.fiscalYearBs})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200">
              <p className="text-lg font-bold text-[#9f1239] tabular-nums leading-tight">{holidayCount}</p>
              <p className="text-[10px] font-semibold text-rose-800">Holidays</p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200">
              <p className="text-lg font-bold text-[#0f2744] tabular-nums leading-tight">{examCount}</p>
              <p className="text-[10px] font-semibold text-slate-700">Exams</p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200">
              <p className="text-lg font-bold text-[#0f2744] tabular-nums leading-tight">{meetingCount}</p>
              <p className="text-[10px] font-semibold text-slate-700">Meetings</p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
              <p className="text-lg font-bold text-emerald-800 tabular-nums leading-tight">{programmeCount}</p>
              <p className="text-[10px] font-semibold text-emerald-800">ECA/Prog.</p>
            </div>
          </div>
        </div>

        {/* Color Legend + Quick Smooth Jump Bar */}
        <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-medium text-slate-600">
            {(Object.keys(COLOR_STYLES) as CalendarEventItem['color'][]).map((c) => (
              <span key={c} className="inline-flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${COLOR_STYLES[c].dot}`} />
                {COLOR_STYLES[c].label}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap gap-1 no-print">
            {BS_MONTHS.map((m, i) => (
              <button
                key={m}
                type="button"
                onClick={() => scrollToSection(`karya-month-${i}`)}
                className="px-2 py-0.5 text-[10px] font-semibold rounded border border-slate-200 bg-slate-50 hover:bg-[#0f2744] hover:text-white text-slate-700 transition-colors cursor-pointer"
              >
                {m.split(' ')[0]}
              </button>
            ))}
            <button
              type="button"
              onClick={() => scrollToSection('karya-barshikotsav')}
              className="px-2 py-0.5 text-[10px] font-semibold rounded border border-amber-300 bg-amber-50 hover:bg-amber-600 hover:text-white text-amber-900 transition-colors cursor-pointer"
            >
              वार्षिकोत्सव
            </button>
          </div>
        </div>
      </div>

      {/* ALL 12 MONTHS CONTINUOUS KARYA PATRO GRID */}
      <div
        className={
          layoutMode === 'poster'
            ? 'grid grid-cols-1 xl:grid-cols-2 gap-6'
            : 'grid grid-cols-1 gap-6'
        }
      >
        {BS_MONTHS.map((monthLabel, mIdx) => {
          const { startWeekday, totalDays } = getMonthGridMeta(mIdx);
          const totalCells = Math.ceil((startWeekday + totalDays) / 7) * 7;
          const cells = Array.from({ length: totalCells }, (_, idx) => {
            const dayNum = idx - startWeekday + 1;
            return {
              idx,
              dayNum,
              isValid: dayNum >= 1 && dayNum <= totalDays,
              weekday: idx % 7,
            };
          });
          const mEventsMap = eventsByMonthAndDay[mIdx] || {};
          const mEventCount = Object.values(mEventsMap).reduce((sum, arr) => sum + arr.length, 0);

          return (
            <section
              key={monthLabel}
              id={`karya-month-${mIdx}`}
              className="bg-white border border-slate-300 rounded-xl overflow-hidden break-inside-avoid scroll-mt-20"
            >
              {/* Month Header */}
              <div className="px-4 py-2.5 bg-[#0f2744] text-white flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="text-[11px] font-mono text-rose-200 tabular-nums shrink-0">
                    {String(mIdx + 1).padStart(2, '0')}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold font-devanagari truncate">
                    {monthLabel} · {activeYearBs}
                  </h3>
                  <span className="text-[10px] text-slate-300 shrink-0 tabular-nums">
                    ({totalDays} दिन{mEventCount > 0 ? ` · ${mEventCount} कार्यक्रम` : ''})
                  </span>
                </div>
                {isStaff && (
                  <button
                    type="button"
                    onClick={() => openMonthConfig(mIdx)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-white/10 hover:bg-white/20 rounded text-white no-print cursor-pointer shrink-0"
                    title="Set 1st weekday & total days (29-32)"
                  >
                    <Settings2 className="w-3 h-3" /> Grid
                  </button>
                )}
              </div>

              {/* Weekday Strip */}
              <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
                {WEEKDAYS.map((w, i) => (
                  <div
                    key={w.short}
                    className={`py-1.5 text-center border-r last:border-r-0 border-slate-200 ${
                      i === 6 ? 'text-[#9f1239] bg-rose-50/70' : 'text-slate-700'
                    }`}
                  >
                    <div className="text-[10px] font-bold leading-none">{w.short}</div>
                    <div className="text-[10px] font-devanagari leading-tight">{w.np}</div>
                  </div>
                ))}
              </div>

              {/* Month Date Cells */}
              <div className="grid grid-cols-7">
                {cells.map(({ idx, dayNum, isValid, weekday }) => {
                  if (!isValid) {
                    return (
                      <div
                        key={idx}
                        className={`${
                          layoutMode === 'poster' ? 'min-h-[76px]' : 'min-h-[108px]'
                        } bg-slate-50/70 border-r border-b border-slate-200 last:border-r-0`}
                      />
                    );
                  }
                  const dayEvents = mEventsMap[dayNum] || [];
                  const hasRed = weekday === 6 || dayEvents.some((e) => e.color === 'red');
                  const primaryVisual = dayEvents.find((e) => e.customImageUrl || e.illustrationKey);

                  return (
                    <div
                      key={idx}
                      onClick={() => isStaff && openAddEventForDay(mIdx, dayNum)}
                      className={`${
                        layoutMode === 'poster' ? 'min-h-[76px] p-1' : 'min-h-[112px] p-2'
                      } border-r border-b border-slate-200 flex flex-col gap-0.5 transition-colors ${
                        hasRed ? 'bg-rose-50/45' : 'bg-white'
                      } ${isStaff ? 'hover:bg-slate-50 cursor-pointer' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-0.5">
                        <span
                          className={`${
                            layoutMode === 'poster' ? 'text-xs' : 'text-sm'
                          } font-bold tabular-nums leading-none ${
                            hasRed ? 'text-[#9f1239]' : 'text-slate-900'
                          }`}
                        >
                          {dayNum}
                        </span>
                        {isStaff && (
                          <Plus className="w-3 h-3 text-slate-300 hover:text-[#0f2744] no-print shrink-0" />
                        )}
                      </div>

                      {primaryVisual && (
                        <div className="flex justify-center">
                          {primaryVisual.customImageUrl ? (
                            <img
                              src={primaryVisual.customImageUrl}
                              alt={primaryVisual.title}
                              className={`${
                                layoutMode === 'poster' ? 'w-7 h-7' : 'w-11 h-11'
                              } object-cover rounded border border-slate-200`}
                            />
                          ) : (
                            <HumanActionIllustration
                              illustrationKey={primaryVisual.illustrationKey}
                              className={layoutMode === 'poster' ? 'w-7 h-7' : 'w-11 h-11'}
                            />
                          )}
                        </div>
                      )}

                      <div className="space-y-0.5 mt-auto">
                        {dayEvents.map((ev) => {
                          const st = COLOR_STYLES[ev.color] || COLOR_STYLES.navy;
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditEvent(ev);
                              }}
                              className={`w-full text-left px-1 py-0.5 rounded border text-[9px] font-semibold leading-tight truncate cursor-pointer ${st.bg} ${st.border} ${st.text}`}
                              title={`${BS_MONTHS[ev.monthIndex]} ${ev.day}: ${ev.title}`}
                            >
                              {ev.title}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {/* CONTINUOUS YEAR-LONG EVENTS SUMMARY (बैशाख – चैत) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 break-inside-avoid">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-[#0f2744] font-devanagari">
              वार्षिक कार्यक्रम तथा बिदा सूची (Full-Year Events Index · {yearEvents.length})
            </h2>
            <p className="text-xs text-slate-500">
              All holidays, exams, meetings, and ECA activities across Baisakh–Chaitra in chronological order.
            </p>
          </div>
        </div>

        {yearEvents.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No custom events added yet. Click any date box above to populate the annual Karya Patro.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs text-slate-600">
                  <th className="py-2 px-3 font-semibold">Date (BS)</th>
                  <th className="py-2 px-3 font-semibold">Event / Programme</th>
                  <th className="py-2 px-3 font-semibold">Type</th>
                  <th className="py-2 px-3 font-semibold">Notes</th>
                  {isStaff && <th className="py-2 px-3 text-right font-semibold no-print">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {yearEvents.map((ev) => {
                  const st = COLOR_STYLES[ev.color] || COLOR_STYLES.navy;
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-semibold whitespace-nowrap tabular-nums text-slate-800">
                        <span className={`inline-block w-2 h-2 rounded-full mr-1.5 ${st.dot}`} />
                        {BS_MONTHS[ev.monthIndex].split(' ')[0]} {ev.day}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          {ev.customImageUrl ? (
                            <img
                              src={ev.customImageUrl}
                              alt=""
                              className="w-6 h-6 rounded object-cover border border-slate-200 shrink-0"
                            />
                          ) : ev.illustrationKey ? (
                            <HumanActionIllustration
                              illustrationKey={ev.illustrationKey}
                              className="w-6 h-6 shrink-0"
                            />
                          ) : null}
                          <span>{ev.title}</span>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600 capitalize whitespace-nowrap">
                        {ev.eventType}
                        {ev.meetingSubtype ? ` (${ev.meetingSubtype.toUpperCase()})` : ''}
                      </td>
                      <td className="py-2 px-3 text-xs text-slate-600 max-w-xs truncate">
                        {ev.notes || '—'}
                      </td>
                      {isStaff && (
                        <td className="py-2 px-3 text-right no-print">
                          <button
                            type="button"
                            onClick={() => openEditEvent(ev)}
                            className="p-1 text-slate-400 hover:text-[#0f2744] cursor-pointer"
                            title="Edit Event"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* INLINE BARSHIKOTSAV DAY-BY-DAY SCHEDULE (INSIDE SAME KARYA PATRO) */}
      <section
        id="karya-barshikotsav"
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 break-inside-avoid scroll-mt-20"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-[#9f1239] font-devanagari flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              वार्षिकोत्सव (Barshikotsav) Day-by-Day Schedule ({barshikotsavDays.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically embeds into 2-day advance Barshikotsav alerts in Module 14.
            </p>
          </div>
          {isStaff && (
            <button
              type="button"
              onClick={openNewBarshikotsav}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg no-print cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Schedule Day
            </button>
          )}
        </div>

        {barshikotsavDays.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No Barshikotsav schedule days added yet. Click &ldquo;Add Schedule Day&rdquo; to include Day 1 (पहिलो दिन), Day 2 (दोस्रो दिन), etc.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {barshikotsavDays.map((d) => (
              <div
                key={d.id}
                className="border border-slate-200 rounded-lg p-4 flex items-start justify-between gap-3 bg-amber-50/25"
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
                  <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line font-devanagari leading-relaxed">
                    {d.programmes}
                  </p>
                </div>
                {isStaff && (
                  <div className="flex items-center gap-1 no-print shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditBarshikotsav(d)}
                      className="p-1.5 text-slate-500 hover:text-[#0f2744] hover:bg-white rounded-lg cursor-pointer"
                      title="Edit Day"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetB(d)}
                      className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                      title="Delete Day"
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

      {/* Per-Month Grid Setup Modal */}
      {editingMonthCfgIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => void handleSaveMonthConfig(e)}
            className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-devanagari">
                  {BS_MONTHS[editingMonthCfgIdx]} Grid Setup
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
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Starting Weekday (महिनाको १ गते)
              </label>
              <select
                value={cfgStartWeekday}
                onChange={(e) => setCfgStartWeekday(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {WEEKDAYS.map((w, i) => (
                  <option key={w.short} value={i}>
                    {w.short} ({w.np})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Days (२९–३२ दिन)
              </label>
              <select
                value={cfgTotalDays}
                onChange={(e) => setCfgTotalDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums"
              >
                {[29, 30, 31, 32].map((d) => (
                  <option key={d} value={d}>
                    {d} Days
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMonthCfgIdx(null)}
                className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCfg}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCfg ? 'Saving...' : 'Save Grid'}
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
                  {BS_MONTHS[selectedMonthIdx]} · Day {selectedDay}, {activeYearBs}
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
                  Month (महिना)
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
                  Day (गते)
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
                  Event Title (शीर्षक) *
                </label>
                <input
                  required
                  value={evTitle}
                  disabled={!isStaff}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. Dashain Holiday / Football Match / Staff Meeting"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
                  Highlight Color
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
                  Notes / Details (विवरण)
                </label>
                <textarea
                  rows={2}
                  value={evNotes}
                  disabled={!isStaff}
                  onChange={(e) => setEvNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  placeholder="Optional agenda, time, or instructions..."
                />
              </div>
            </div>

            {/* Human-Action Illustration Gallery Picker */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Human-Action Illustration Gallery (सजीव कार्य चित्र)
                </span>
                {isStaff && (
                  <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f2744] hover:underline cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Upload Custom Image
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
                    className="w-12 h-12 object-cover rounded"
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

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto pr-1">
                <button
                  type="button"
                  disabled={!isStaff}
                  onClick={() => setEvIllustration('')}
                  className={`p-2 rounded-lg border text-[10px] font-medium flex flex-col items-center justify-center gap-1 cursor-pointer ${
                    evIllustration === ''
                      ? 'border-[#0f2744] bg-slate-100 text-[#0f2744]'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <span>None</span>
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
                    className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 text-center cursor-pointer ${
                      evIllustration === ill.key && !evCustomImage
                        ? 'border-[#0f2744] bg-slate-100'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <HumanActionIllustration illustrationKey={ill.key} className="w-9 h-9" />
                    <span className="text-[9px] leading-tight text-slate-700 line-clamp-2">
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Day Order
                </label>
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Date (BS) *
                </label>
                <input
                  required
                  value={bDateBs}
                  onChange={(e) => setBDateBs(e.target.value)}
                  placeholder="e.g. 2083 Falgun 12"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Day Label (दिन) *
                </label>
                <input
                  required
                  value={bDayLabel}
                  onChange={(e) => setBDayLabel(e.target.value)}
                  placeholder="e.g. पहिलो दिन (Inauguration & Sports)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Time Range</label>
                <input
                  value={bTimeRange}
                  onChange={(e) => setBTimeRange(e.target.value)}
                  placeholder="10:00 AM - 3:00 PM"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Venue</label>
                <input
                  value={bVenue}
                  onChange={(e) => setBVenue(e.target.value)}
                  placeholder="School Ground"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Programmes / Events List *
                </label>
                <textarea
                  required
                  rows={4}
                  value={bProgrammes}
                  onChange={(e) => setBProgrammes(e.target.value)}
                  placeholder="1. Morning rally & flag hoisting&#10;2. Cultural dance & singing&#10;3. Prize distribution"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBModalOpen(false)}
                className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingB}
                className="px-5 py-2 text-sm font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg disabled:opacity-50 cursor-pointer"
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
