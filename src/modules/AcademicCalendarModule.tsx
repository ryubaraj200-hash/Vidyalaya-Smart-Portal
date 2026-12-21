import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarRange,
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
import { onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import {
  CALENDAR_ILLUSTRATIONS,
  HumanActionIllustration,
  matchIllustrationByKeyword,
} from '../components/CalendarIllustrations';
import { ModuleAccessToggleBar } from '../components/ModuleAccessToggleBar';
import { BS_MONTHS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType, schoolCol, schoolDoc } from '../lib/firebase';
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
const WEEKDAY_LABELS_NP = [
  'आइतबार (Sun)',
  'सोमबार (Mon)',
  'मंगलबार (Tue)',
  'बुधबार (Wed)',
  'बिहिबार (Thu)',
  'शुक्रबार (Fri)',
  'शनिबार (Sat)',
];

const RANGE_PRESETS: Array<{
  label: string;
  title: string;
  eventType: CalendarEventType;
  color: CalendarEventItem['color'];
  illustrationKey: string;
}> = [
  { label: 'दशैं बिदा', title: 'दशैं बिदा', eventType: 'holiday', color: 'red', illustrationKey: 'dashain' },
  { label: 'तिहार बिदा', title: 'तिहार बिदा', eventType: 'holiday', color: 'amber', illustrationKey: 'tihar' },
  { label: 'वर्षे बिदा', title: 'वर्षे बिदा', eventType: 'holiday', color: 'red', illustrationKey: 'barkhe' },
  { label: 'प्रथम परीक्षा', title: 'प्रथम त्रैमासिक परीक्षा', eventType: 'exam', color: 'navy', illustrationKey: 'exam' },
  { label: 'दोस्रो परीक्षा', title: 'दोस्रो त्रैमासिक परीक्षा', eventType: 'exam', color: 'navy', illustrationKey: 'exam' },
  { label: 'वार्षिक परीक्षा', title: 'वार्षिक परीक्षा', eventType: 'exam', color: 'navy', illustrationKey: 'exam' },
];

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
  const { user, isStaff, canViewCalendar, schoolProfile, notify } = usePortal();

  const [monthConfigs, setMonthConfigs] = useState<Record<string, CalendarMonthConfig>>({});
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [barshikotsavDays, setBarshikotsavDays] = useState<BarshikotsavDay[]>([]);
  const [includeExtrasOnPrint, setIncludeExtrasOnPrint] = useState(false);

  // Per-month total days setup modal (29–32) + starting weekday
  const [editingMonthCfgIdx, setEditingMonthCfgIdx] = useState<number | null>(null);
  const [cfgTotalDays, setCfgTotalDays] = useState<number>(30);
  const [cfgStartWeekday, setCfgStartWeekday] = useState<number>(0);
  const [savingCfg, setSavingCfg] = useState(false);

  // All-12-Months quick days & Baisakh-1 weekday setup modal
  const [allMonthsModalOpen, setAllMonthsModalOpen] = useState(false);
  const [draftMonthLengths, setDraftMonthLengths] = useState<number[]>(DEFAULT_MONTH_LENGTHS);
  const [draftBaisakhWeekday, setDraftBaisakhWeekday] = useState<number>(DEFAULT_START_WEEKDAYS[0]);
  const [savingAllMonths, setSavingAllMonths] = useState(false);

  // Quick Range / Short Holiday / Sunday Builder Modal
  const [rangeModalOpen, setRangeModalOpen] = useState(false);
  const [rangeTab, setRangeTab] = useState<'range' | 'short' | 'sunday'>('range');
  const [rngTitle, setRngTitle] = useState('दशैं बिदा');
  const [rngType, setRngType] = useState<CalendarEventType>('holiday');
  const [rngColor, setRngColor] = useState<CalendarEventItem['color']>('red');
  const [rngIllustration, setRngIllustration] = useState('dashain');
  const [rngStartMonth, setRngStartMonth] = useState(5);
  const [rngStartDay, setRngStartDay] = useState(20);
  const [rngEndMonth, setRngEndMonth] = useState(6);
  const [rngEndDay, setRngEndDay] = useState(5);
  const [rngAutoSatRed, setRngAutoSatRed] = useState(true);
  // Short 1/2-day holiday fields
  const [shortTitle, setShortTitle] = useState('');
  const [shortMonth, setShortMonth] = useState(0);
  const [shortDay1, setShortDay1] = useState(1);
  const [shortTwoDays, setShortTwoDays] = useState(false);
  const [shortHalfDay, setShortHalfDay] = useState(false);
  const [shortType, setShortType] = useState<CalendarEventType>('holiday');
  const [shortColor, setShortColor] = useState<CalendarEventItem['color']>('red');
  const [shortIllustration, setShortIllustration] = useState('');
  // Sunday holiday batch fields
  const [sunScope, setSunScope] = useState<'year' | number>('year');
  const [sunTitle, setSunTitle] = useState('आइतबार बिदा');
  const [sunColor, setSunColor] = useState<CalendarEventItem['color']>('red');
  const [savingBatch, setSavingBatch] = useState(false);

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
    if (!canViewCalendar) {
      setMonthConfigs({});
      setEvents([]);
      setBarshikotsavDays([]);
      return;
    }
    const qMonths = query(
      schoolCol('calendarMonths'),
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
      schoolCol('calendarEvents'),
      where('visibility', '==', 'school'),
      limit(500)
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
      schoolCol('barshikotsavDays'),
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
  }, [canViewCalendar]);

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

  const monthMetaList = useMemo(() => {
    const list: Array<{
      docId: string;
      cfg?: CalendarMonthConfig;
      totalDays: number;
      startWeekday: number;
    }> = [];
    for (let mIdx = 0; mIdx < 12; mIdx++) {
      const docId = `${safeYearKey}_${mIdx}`;
      const cfg = monthConfigs[docId];
      const totalDays = cfg?.totalDays ?? DEFAULT_MONTH_LENGTHS[mIdx] ?? 30;
      let startWeekday: number;
      if (mIdx === 0) {
        startWeekday = cfg?.startWeekday ?? DEFAULT_START_WEEKDAYS[0];
      } else {
        const prev = list[mIdx - 1];
        // Auto-chain from previous month so changing Baisakh 1 weekday or any month's days keeps Saturdays exact
        startWeekday = (prev.startWeekday + prev.totalDays) % 7;
      }
      list.push({ docId, cfg, totalDays, startWeekday });
    }
    return list;
  }, [monthConfigs, safeYearKey]);

  const getMonthMeta = (mIdx: number) =>
    monthMetaList[mIdx] || {
      docId: `${safeYearKey}_${mIdx}`,
      cfg: undefined,
      totalDays: DEFAULT_MONTH_LENGTHS[mIdx] ?? 30,
      startWeekday: DEFAULT_START_WEEKDAYS[mIdx] ?? 0,
    };

  const getWeekdayForDate = (mIdx: number, day: number): number => {
    const { startWeekday } = getMonthMeta(mIdx);
    return (startWeekday + (day - 1)) % 7;
  };

  const openMonthDaysEditor = (mIdx: number) => {
    const meta = getMonthMeta(mIdx);
    setEditingMonthCfgIdx(mIdx);
    setCfgTotalDays(meta.totalDays);
    setCfgStartWeekday(meta.startWeekday);
  };

  const openAllMonthsEditor = () => {
    setDraftMonthLengths(BS_MONTHS.map((_, i) => getMonthMeta(i).totalDays));
    setDraftBaisakhWeekday(getMonthMeta(0).startWeekday);
    setAllMonthsModalOpen(true);
  };

  const handleSaveMonthDays = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || editingMonthCfgIdx === null) return;
    setSavingCfg(true);
    const mIdx = editingMonthCfgIdx;
    const { docId, cfg } = getMonthMeta(mIdx);
    try {
      const ref = schoolDoc('calendarMonths', docId);
      const totalDaysInt = Math.min(32, Math.max(29, Math.round(cfgTotalDays)));
      const startWdInt = Math.min(6, Math.max(0, Math.round(cfgStartWeekday)));
      if (cfg) {
        await updateDoc(ref, {
          monthName: BS_MONTHS[mIdx],
          yearBs: activeYearBs,
          startWeekday: startWdInt,
          totalDays: totalDaysInt,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          monthIndex: mIdx,
          monthName: BS_MONTHS[mIdx],
          yearBs: activeYearBs,
          startWeekday: startWdInt,
          totalDays: totalDaysInt,
          visibility: 'school',
          updatedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify(`${NEPALI_MONTH_SHORT[mIdx]} सेट गरियो (${totalDaysInt} दिन)।`);
      setEditingMonthCfgIdx(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `calendarMonths/${docId}`);
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSaveAllMonths = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user) return;
    setSavingAllMonths(true);
    try {
      const batch = writeBatch(db);
      let runningWd = draftBaisakhWeekday;
      for (let mIdx = 0; mIdx < 12; mIdx++) {
        const docId = `${safeYearKey}_${mIdx}`;
        const existing = monthConfigs[docId];
        const totalDaysInt = Math.min(32, Math.max(29, Math.round(draftMonthLengths[mIdx] || 30)));
        const ref = schoolDoc('calendarMonths', docId);
        if (existing) {
          batch.update(ref, {
            monthName: BS_MONTHS[mIdx],
            yearBs: activeYearBs,
            startWeekday: runningWd,
            totalDays: totalDaysInt,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(ref, {
            monthIndex: mIdx,
            monthName: BS_MONTHS[mIdx],
            yearBs: activeYearBs,
            startWeekday: runningWd,
            totalDays: totalDaysInt,
            visibility: 'school',
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        runningWd = (runningWd + totalDaysInt) % 7;
      }
      await batch.commit();
      notify('१२ वटै महिनाको दिन र बार सफलतापूर्वक सेभ गरियो।');
      setAllMonthsModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'calendarMonths');
    } finally {
      setSavingAllMonths(false);
    }
  };

  // Enumerate all dates in a (startMonth, startDay) .. (endMonth, endDay) range
  const getRangeDates = (sM: number, sD: number, eM: number, eD: number) => {
    const out: Array<{ monthIndex: number; day: number; weekday: number }> = [];
    if (sM > eM || (sM === eM && sD > eD)) return out;
    for (let m = sM; m <= eM; m++) {
      const { totalDays } = getMonthMeta(m);
      const fromD = m === sM ? Math.max(1, sD) : 1;
      const toD = m === eM ? Math.min(totalDays, eD) : totalDays;
      for (let d = fromD; d <= toD; d++) {
        out.push({ monthIndex: m, day: d, weekday: getWeekdayForDate(m, d) });
      }
    }
    return out;
  };

  const rangePreviewDates = useMemo(
    () => getRangeDates(rngStartMonth, rngStartDay, rngEndMonth, rngEndDay),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rngStartMonth, rngStartDay, rngEndMonth, rngEndDay, monthMetaList]
  );
  const rangePreviewSatCount = rangePreviewDates.filter((d) => d.weekday === 6).length;

  const commitCalendarEventsBatch = async (
    payloads: Array<{
      monthIndex: number;
      day: number;
      title: string;
      eventType: CalendarEventType;
      color: CalendarEventItem['color'];
      illustrationKey: string;
      notes: string;
    }>
  ) => {
    if (!user || payloads.length === 0) return;
    const CHUNK = 200;
    for (let i = 0; i < payloads.length; i += CHUNK) {
      const slice = payloads.slice(i, i + CHUNK);
      const batch = writeBatch(db);
      for (const p of slice) {
        const id = generateDocId('calev');
        batch.set(schoolDoc('calendarEvents', id), {
          monthIndex: p.monthIndex,
          day: p.day,
          yearBs: activeYearBs,
          title: p.title.trim().slice(0, 180),
          eventType: p.eventType,
          meetingSubtype: '',
          illustrationKey: p.illustrationKey || '',
          customImageUrl: '',
          color: p.color,
          notes: p.notes.trim().slice(0, 2000),
          sourceActivityId: '',
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  };

  const handleSaveRangeEvents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !rngTitle.trim()) return;
    if (rangePreviewDates.length === 0) {
      notify('सुरु मिति अन्त्य मितिभन्दा पहिले हुनुपर्छ।', 'error');
      return;
    }
    setSavingBatch(true);
    try {
      const matched = rngIllustration || matchIllustrationByKeyword(rngTitle);
      const payloads = rangePreviewDates.map((dt) => {
        const isSat = dt.weekday === 6;
        if (isSat && rngAutoSatRed) {
          return {
            monthIndex: dt.monthIndex,
            day: dt.day,
            title: `${rngTitle.trim()} (शनिबार)`,
            eventType: 'holiday' as CalendarEventType,
            color: 'red' as CalendarEventItem['color'],
            illustrationKey: matched || 'holiday',
            notes: 'लामो बिदा/परीक्षाको बीचमा शनिबार परेकाले स्वतः रातो चिन्ह।',
          };
        }
        return {
          monthIndex: dt.monthIndex,
          day: dt.day,
          title: rngTitle.trim(),
          eventType: rngType,
          color: rngColor,
          illustrationKey: matched,
          notes: `${NEPALI_MONTH_SHORT[rngStartMonth]} ${rngStartDay} – ${NEPALI_MONTH_SHORT[rngEndMonth]} ${rngEndDay}`,
        };
      });
      await commitCalendarEventsBatch(payloads);
      notify(
        `${payloads.length} दिन थपियो${
          rngAutoSatRed && rangePreviewSatCount > 0
            ? ` (${rangePreviewSatCount} शनिबार स्वतः रातो गरियो)`
            : ''
        }।`
      );
      setRangeModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'calendarEvents');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleSaveShortHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !shortTitle.trim()) return;
    setSavingBatch(true);
    try {
      const baseTitle = shortHalfDay ? `${shortTitle.trim()} (१/२ दिन)` : shortTitle.trim();
      const matched = shortIllustration || matchIllustrationByKeyword(shortTitle);
      const { totalDays } = getMonthMeta(shortMonth);
      const d1 = Math.min(totalDays, Math.max(1, Math.round(shortDay1)));
      const targets = [d1];
      if (shortTwoDays && d1 + 1 <= totalDays) targets.push(d1 + 1);

      const payloads = targets.map((day) => {
        const isSat = getWeekdayForDate(shortMonth, day) === 6;
        return {
          monthIndex: shortMonth,
          day,
          title: isSat && shortType === 'holiday' ? `${baseTitle} (शनिबार)` : baseTitle,
          eventType: shortType,
          color: isSat ? ('red' as const) : shortColor,
          illustrationKey: matched,
          notes: shortHalfDay ? '१/२ दिने बिदा/कार्यक्रम' : '',
        };
      });
      await commitCalendarEventsBatch(payloads);
      notify(`${NEPALI_MONTH_SHORT[shortMonth]} मा ${payloads.length} दिनको बिदा/कार्यक्रम थपियो।`);
      setShortTitle('');
      setShortIllustration('');
      setRangeModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'calendarEvents');
    } finally {
      setSavingBatch(false);
    }
  };

  const handleSaveSundays = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !sunTitle.trim()) return;
    setSavingBatch(true);
    try {
      const months = sunScope === 'year' ? Array.from({ length: 12 }, (_, i) => i) : [sunScope];
      const cleanTitle = sunTitle.trim();
      const payloads: Array<{
        monthIndex: number;
        day: number;
        title: string;
        eventType: CalendarEventType;
        color: CalendarEventItem['color'];
        illustrationKey: string;
        notes: string;
      }> = [];
      for (const mIdx of months) {
        const { totalDays } = getMonthMeta(mIdx);
        for (let d = 1; d <= totalDays; d++) {
          if (getWeekdayForDate(mIdx, d) === 0) {
            const existing = eventsByMonthAndDay[mIdx]?.[d] || [];
            if (existing.some((ev) => ev.title.trim() === cleanTitle)) continue;
            payloads.push({
              monthIndex: mIdx,
              day: d,
              title: cleanTitle,
              eventType: 'holiday',
              color: sunColor,
              illustrationKey: 'holiday',
              notes: 'साप्ताहिक आइतबार बिदा',
            });
          }
        }
      }
      if (payloads.length === 0) {
        notify('सबै आइतबार पहिले नै थपिएका छन्।', 'info');
      } else {
        await commitCalendarEventsBatch(payloads);
        notify(`${payloads.length} वटा आइतबार बिदा थपियो।`);
      }
      setRangeModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'calendarEvents');
    } finally {
      setSavingBatch(false);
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
        await updateDoc(schoolDoc('calendarEvents', editingEventId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Calendar event updated.');
      } else {
        const id = generateDocId('calev');
        await setDoc(schoolDoc('calendarEvents', id), {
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
        await updateDoc(schoolDoc('barshikotsavDays', editingBId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        notify('Barshikotsav schedule day updated.');
      } else {
        const id = generateDocId('bday');
        await setDoc(schoolDoc('barshikotsavDays', id), {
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

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer mr-1">
            <input
              type="checkbox"
              checked={includeExtrasOnPrint}
              onChange={(e) => setIncludeExtrasOnPrint(e.target.checked)}
              className="rounded border-slate-300"
            />
            Page 2 मा सूची पनि प्रिन्ट
          </label>
          {isStaff && (
            <>
              <button
                type="button"
                onClick={openAllMonthsEditor}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg cursor-pointer"
              >
                <Settings2 className="w-4 h-4" /> महिनाको दिन छान्नुहोस्
              </button>
              <button
                type="button"
                onClick={() => {
                  setRangeTab('range');
                  setRangeModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg cursor-pointer"
              >
                <CalendarRange className="w-4 h-4" /> यति–यति बिदा / परीक्षा / आइतबार
              </button>
              <button
                type="button"
                onClick={() => openAddEventForDay(0, 1)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" /> कार्यक्रम थप्नुहोस्
              </button>
            </>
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

      <ModuleAccessToggleBar moduleKey="calendar" />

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
                      const isAutoSaturday = getWeekdayForDate(mIdx, dayNum) === 6;
                      // If any event on this cell is a Saturday auto-red or red holiday, prioritize showing it in red
                      const satRedEvent = cellEvents.find((ev) => ev.title.includes('शनिबार'));
                      const primary = satRedEvent || cellEvents[0];
                      const style = primary ? COLOR_STYLES[primary.color] : null;
                      const isRedHighlight = primary?.color === 'red' || Boolean(satRedEvent);
                      const tooltip = cellEvents.length
                        ? cellEvents
                            .map((ev) => `${shortNp} ${dayNum}: ${ev.title}${ev.notes ? ` (${ev.notes})` : ''}`)
                            .join('\n')
                        : `${shortNp} ${dayNum}${isAutoSaturday ? ' (शनिबार)' : ''} — Click to add event`;

                      return (
                        <td
                          key={dayNum}
                          onClick={() => handleCellClick(mIdx, dayNum)}
                          title={tooltip}
                          className={`h-[36px] sm:h-[40px] p-0.5 border border-slate-400 align-middle overflow-hidden transition-colors ${
                            satRedEvent
                              ? 'bg-rose-200/95'
                              : style
                              ? style.cellBg
                              : isAutoSaturday && primary
                              ? 'bg-rose-200/95'
                              : 'bg-white'
                          } ${isRedHighlight ? 'text-rose-950' : ''} ${
                            isStaff || cellEvents.length > 0
                              ? 'cursor-pointer hover:ring-1 hover:ring-inset hover:ring-[#0f2744]'
                              : ''
                          }`}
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

      {/* Per-Month Days (29–32) & Start Weekday Setup Modal */}
      {editingMonthCfgIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => void handleSaveMonthDays(e)}
            className="w-full max-w-xs bg-white border border-slate-200 rounded-xl p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-devanagari">
                  {NEPALI_MONTH_SHORT[editingMonthCfgIdx]} — दिन र बार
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">कुल दिन (२९–३२)</label>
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
            </div>
            {editingMonthCfgIdx === 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  बैशाख १ गतेको बार (शनिबार/आइतबार गणनाका लागि)
                </label>
                <select
                  value={cfgStartWeekday}
                  onChange={(e) => setCfgStartWeekday(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {WEEKDAY_LABELS_NP.map((lbl, idx) => (
                    <option key={lbl} value={idx}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            )}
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

      {/* All 12 Months Quick Days (29–32) & Baisakh 1 Weekday Modal */}
      {allMonthsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto no-print">
          <form
            onSubmit={(e) => void handleSaveAllMonths(e)}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#0f2744] font-devanagari">
                  सबै १२ महिनाको दिन छान्नुहोस् ({activeYearBs})
                </h3>
                <p className="text-xs text-slate-500">
                  बैशाख १ को बार छानेपछि सबै महिनाका शनिबार र आइतबार स्वतः ठीक गणना हुन्छन्।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllMonthsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-700 font-devanagari">
                बैशाख १ गतेको सुरु हुने बार:
              </label>
              <select
                value={draftBaisakhWeekday}
                onChange={(e) => setDraftBaisakhWeekday(Number(e.target.value))}
                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {WEEKDAY_LABELS_NP.map((lbl, idx) => (
                  <option key={lbl} value={idx}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {BS_MONTHS.map((_, mIdx) => {
                const daysVal = draftMonthLengths[mIdx] ?? 30;
                return (
                  <div
                    key={mIdx}
                    className="border border-slate-200 rounded-lg p-2.5 bg-white space-y-1.5"
                  >
                    <p className="text-xs font-bold text-[#0f2744] font-devanagari">
                      {mIdx + 1}. {NEPALI_MONTH_SHORT[mIdx]}
                    </p>
                    <div className="grid grid-cols-4 gap-1">
                      {[29, 30, 31, 32].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            setDraftMonthLengths((prev) => {
                              const next = [...prev];
                              next[mIdx] = d;
                              return next;
                            })
                          }
                          className={`py-1 text-xs font-bold rounded tabular-nums cursor-pointer border ${
                            daysVal === d
                              ? 'bg-[#0f2744] text-white border-[#0f2744]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-600 font-devanagari tabular-nums">
                जम्मा दिन: {draftMonthLengths.reduce((a, b) => a + b, 0)} दिन
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAllMonthsModalOpen(false)}
                  className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAllMonths}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingAllMonths ? 'Saving...' : 'सबै सेभ गर्नुहोस्'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Quick Range / Short 1-2 Day Holiday / Sunday Builder Modal */}
      {rangeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto no-print">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 my-8">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#0f2744] font-devanagari">
                  छिटो बिदा / परीक्षा / आइतबार सेट गर्नुहोस्
                </h3>
                <p className="text-xs text-slate-500">
                  लामो बिदा वा परीक्षाको बीचमा शनिबार परेमा स्वतः रातो हुन्छ।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRangeModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-1.5 border-b border-slate-200 pb-2">
              {[
                { id: 'range' as const, label: 'यति–यति बिदा / परीक्षा' },
                { id: 'short' as const, label: '१ / २ दिने वा १/२ दिन बिदा' },
                { id: 'sunday' as const, label: 'आइतबार बिदा' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRangeTab(t.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
                    rangeTab === t.id
                      ? 'bg-[#0f2744] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {rangeTab === 'range' && (
              <form onSubmit={(e) => void handleSaveRangeEvents(e)} className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {RANGE_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setRngTitle(p.title);
                        setRngType(p.eventType);
                        setRngColor(p.color);
                        setRngIllustration(p.illustrationKey);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md font-devanagari cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      शीर्षक (Title) *
                    </label>
                    <input
                      required
                      value={rngTitle}
                      onChange={(e) => {
                        setRngTitle(e.target.value);
                        const auto = matchIllustrationByKeyword(e.target.value);
                        if (auto) setRngIllustration(auto);
                      }}
                      placeholder="जस्तै: दशैं बिदा, तिहार बिदा, वर्षे बिदा, प्रथम परीक्षा"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      सुरु महिना र गते (देखि)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={rngStartMonth}
                        onChange={(e) => setRngStartMonth(Number(e.target.value))}
                        className="flex-1 px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {NEPALI_MONTH_SHORT.map((m, i) => (
                          <option key={m} value={i}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={getMonthMeta(rngStartMonth).totalDays}
                        value={rngStartDay}
                        onChange={(e) => setRngStartDay(Number(e.target.value))}
                        className="w-20 px-2 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      अन्त्य महिना र गते (सम्म)
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={rngEndMonth}
                        onChange={(e) => setRngEndMonth(Number(e.target.value))}
                        className="flex-1 px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {NEPALI_MONTH_SHORT.map((m, i) => (
                          <option key={m} value={i}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={getMonthMeta(rngEndMonth).totalDays}
                        value={rngEndDay}
                        onChange={(e) => setRngEndDay(Number(e.target.value))}
                        className="w-20 px-2 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">प्रकार</label>
                    <select
                      value={rngType}
                      onChange={(e) => setRngType(e.target.value as CalendarEventType)}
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">रङ</label>
                    <select
                      value={rngColor}
                      onChange={(e) => setRngColor(e.target.value as CalendarEventItem['color'])}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {(Object.keys(COLOR_STYLES) as CalendarEventItem['color'][]).map((c) => (
                        <option key={c} value={c}>
                          {COLOR_STYLES[c].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg p-2.5 cursor-pointer font-devanagari">
                  <input
                    type="checkbox"
                    checked={rngAutoSatRed}
                    onChange={(e) => setRngAutoSatRed(e.target.checked)}
                    className="rounded border-rose-300"
                  />
                  बीचमा शनिबार परेमा स्वतः रातो रङ लगाउनुहोस् (Auto-Red Saturdays)
                </label>

                <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 font-devanagari">
                  <span>
                    कुल दिन: <strong>{rangePreviewDates.length}</strong> दिन
                  </span>
                  <span className="text-rose-700 font-bold">
                    शनिबार परेका दिन: {rangePreviewSatCount} दिन
                  </span>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRangeModalOpen(false)}
                    className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingBatch || rangePreviewDates.length === 0}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingBatch ? 'Saving...' : 'क्यालेन्डरमा राख्नुहोस्'}
                  </button>
                </div>
              </form>
            )}

            {rangeTab === 'short' && (
              <form onSubmit={(e) => void handleSaveShortHoliday(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      बिदा / कार्यक्रमको नाम (स्वतः चित्र मिलान हुन्छ) *
                    </label>
                    <input
                      required
                      value={shortTitle}
                      onChange={(e) => {
                        setShortTitle(e.target.value);
                        const auto = matchIllustrationByKeyword(e.target.value);
                        if (auto) setShortIllustration(auto);
                      }}
                      placeholder="जस्तै: होली, जनैपूर्णिमा, ल्होसार, माघी, पिकनिक, डान्स, क्विज, सरसफाइ, फूलबारी"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">महिना</label>
                    <select
                      value={shortMonth}
                      onChange={(e) => setShortMonth(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {NEPALI_MONTH_SHORT.map((m, i) => (
                        <option key={m} value={i}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">गते</label>
                    <input
                      type="number"
                      min={1}
                      max={getMonthMeta(shortMonth).totalDays}
                      value={shortDay1}
                      onChange={(e) => setShortDay1(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">प्रकार</label>
                    <select
                      value={shortType}
                      onChange={(e) => setShortType(e.target.value as CalendarEventType)}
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">रङ</label>
                    <select
                      value={shortColor}
                      onChange={(e) => setShortColor(e.target.value as CalendarEventItem['color'])}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {(Object.keys(COLOR_STYLES) as CalendarEventItem['color'][]).map((c) => (
                        <option key={c} value={c}>
                          {COLOR_STYLES[c].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer font-devanagari">
                    <input
                      type="checkbox"
                      checked={shortTwoDays}
                      onChange={(e) => setShortTwoDays(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    लगातार २ दिन राख्नुहोस् ({shortDay1} र {shortDay1 + 1} गते)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer font-devanagari">
                    <input
                      type="checkbox"
                      checked={shortHalfDay}
                      onChange={(e) => setShortHalfDay(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    १/२ दिन (Half Day) चिन्ह लगाउनुहोस्
                  </label>
                </div>

                {shortIllustration && (
                  <div className="flex items-center gap-2.5 p-2 bg-slate-50 border border-slate-200 rounded-lg">
                    <HumanActionIllustration illustrationKey={shortIllustration} className="w-9 h-9" />
                    <span className="text-xs text-slate-600 font-devanagari">
                      स्वतः छानिएको चित्र: <strong>{shortIllustration}</strong>
                    </span>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRangeModalOpen(false)}
                    className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingBatch}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingBatch ? 'Saving...' : 'थप्नुहोस्'}
                  </button>
                </div>
              </form>
            )}

            {rangeTab === 'sunday' && (
              <form onSubmit={(e) => void handleSaveSundays(e)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      कुन महिनामा राख्ने?
                    </label>
                    <select
                      value={sunScope === 'year' ? 'year' : String(sunScope)}
                      onChange={(e) =>
                        setSunScope(e.target.value === 'year' ? 'year' : Number(e.target.value))
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="year">पूरै वर्ष (बैशाख–चैत सबै आइतबार)</option>
                      {NEPALI_MONTH_SHORT.map((m, i) => (
                        <option key={m} value={String(i)}>
                          {m} महिनाको मात्र
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">रङ</label>
                    <select
                      value={sunColor}
                      onChange={(e) => setSunColor(e.target.value as CalendarEventItem['color'])}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {(Object.keys(COLOR_STYLES) as CalendarEventItem['color'][]).map((c) => (
                        <option key={c} value={c}>
                          {COLOR_STYLES[c].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      शीर्षक (Title)
                    </label>
                    <input
                      required
                      value={sunTitle}
                      onChange={(e) => setSunTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-500 font-devanagari">
                  बैशाख १ को बार अनुसार सबै आइतबार स्वतः पत्ता लगाई थपिनेछ।
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRangeModalOpen(false)}
                    className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingBatch}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingBatch ? 'Saving...' : 'आइतबार बिदा राख्नुहोस्'}
                  </button>
                </div>
              </form>
            )}
          </div>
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
