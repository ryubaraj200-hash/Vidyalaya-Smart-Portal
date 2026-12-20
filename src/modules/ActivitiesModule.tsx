import React, { useEffect, useState } from 'react';
import { CalendarCheck, Edit3, Plus, Printer, Trash2, Upload, X } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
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
import { SchoolActivity } from '../types/portal';

const CATEGORIES = [
  'Cultural (सांस्कृतिक)',
  'Sports (खेलकुद)',
  'Quiz / Debate (हाजिरीजवाफ/वक्तृत्व)',
  'Cleanliness / Garden (सरसफाइ/फूलबारी)',
  'Educational Tour / Picnic (भ्रमण)',
  'Red Cross / Scout / Eco Club',
  'Community Awareness',
  'Other ECA',
];

export function ActivitiesModule() {
  const { user, isStaff, schoolProfile, notify } = usePortal();

  const [activities, setActivities] = useState<SchoolActivity[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SchoolActivity | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [monthIndex, setMonthIndex] = useState(0);
  const [day, setDay] = useState(15);
  const [venue, setVenue] = useState('School Ground');
  const [coordinator, setCoordinator] = useState('');
  const [participants, setParticipants] = useState('');
  const [outcome, setOutcome] = useState('');
  const [illustrationKey, setIllustrationKey] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [syncToCalendar, setSyncToCalendar] = useState(true);

  const activeYearBs = schoolProfile.academicYearBs || schoolProfile.currentYearBs || '2083';

  useEffect(() => {
    const q = query(
      collection(db, 'activities'),
      where('visibility', '==', 'school'),
      limit(200)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolActivity, 'id'>) }))
          .sort((a, b) => a.monthIndex - b.monthIndex || a.day - b.day);
        setActivities(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'activities')
    );
    return () => unsub();
  }, []);

  const openAdd = () => {
    setEditingId(null);
    setTitle('');
    setCategory(CATEGORIES[0]);
    setMonthIndex(0);
    setDay(15);
    setVenue('School Ground');
    setCoordinator(user?.displayName || '');
    setParticipants('');
    setOutcome('');
    setIllustrationKey('');
    setAttachmentName('');
    setAttachmentUrl('');
    setSyncToCalendar(true);
    setModalOpen(true);
  };

  const openEdit = (a: SchoolActivity) => {
    setEditingId(a.id);
    setTitle(a.title);
    setCategory(a.category);
    setMonthIndex(a.monthIndex);
    setDay(a.day);
    setVenue(a.venue);
    setCoordinator(a.coordinator);
    setParticipants(a.participants);
    setOutcome(a.outcome);
    setIllustrationKey(a.illustrationKey || '');
    setAttachmentName(a.attachmentName || '');
    setAttachmentUrl(a.attachmentUrl || '');
    setSyncToCalendar(a.syncToCalendar);
    setModalOpen(true);
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 720, 0.65);
      if (dataUrl.length > 280000) {
        notify('Attachment too large after compression. Choose a smaller photo.', 'error');
        return;
      }
      setAttachmentName(file.name);
      setAttachmentUrl(dataUrl);
      notify('Photo attached.');
    } catch {
      notify('Please attach an image file (JPG/PNG).', 'error');
    }
  };

  const syncActivityToCalendar = async (
    actId: string,
    payload: {
      title: string;
      monthIndex: number;
      day: number;
      venue: string;
      illustrationKey: string;
      outcome: string;
    }
  ) => {
    if (!user) return;
    const qCal = query(
      collection(db, 'calendarEvents'),
      where('visibility', '==', 'school'),
      where('sourceActivityId', '==', actId),
      limit(5)
    );
    const snap = await getDocs(qCal);
    const calPayload = {
      monthIndex: payload.monthIndex,
      day: payload.day,
      yearBs: activeYearBs,
      title: payload.title.slice(0, 180),
      eventType: 'activity' as const,
      meetingSubtype: '' as const,
      illustrationKey: payload.illustrationKey || matchIllustrationByKeyword(payload.title),
      customImageUrl: '',
      color: 'emerald' as const,
      notes: `${payload.venue ? `Venue: ${payload.venue}. ` : ''}${payload.outcome}`.slice(0, 2000),
      sourceActivityId: actId,
      visibility: 'school' as const,
    };
    if (!snap.empty) {
      await updateDoc(doc(db, 'calendarEvents', snap.docs[0].id), {
        ...calPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      const calId = generateDocId('calev');
      await setDoc(doc(db, 'calendarEvents', calId), {
        ...calPayload,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !title.trim()) return;
    setSaving(true);
    try {
      const dayInt = Math.min(32, Math.max(1, Math.round(day)));
      const dateBs = `${activeYearBs} ${BS_MONTHS[monthIndex].split(' ')[0]} ${dayInt}`;
      const autoIll = illustrationKey || matchIllustrationByKeyword(title);
      const actId = editingId || generateDocId('act');

      const payload = {
        title: title.trim().slice(0, 200),
        category: category.slice(0, 100),
        dateBs,
        monthIndex,
        day: dayInt,
        venue: venue.trim().slice(0, 180),
        coordinator: coordinator.trim().slice(0, 140),
        participants: participants.trim().slice(0, 400),
        outcome: outcome.trim().slice(0, 3000),
        illustrationKey: autoIll,
        attachmentName: attachmentName || '',
        attachmentUrl: attachmentUrl || '',
        syncToCalendar,
        visibility: 'school' as const,
      };

      if (editingId) {
        await updateDoc(doc(db, 'activities', editingId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'activities', actId), {
          ...payload,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (syncToCalendar) {
        await syncActivityToCalendar(actId, {
          title: payload.title,
          monthIndex: payload.monthIndex,
          day: payload.day,
          venue: payload.venue,
          illustrationKey: autoIll,
          outcome: payload.outcome,
        });
      }

      notify(
        syncToCalendar
          ? 'Activity saved & synced to Annual Calendar / 2-Day Alerts.'
          : 'Activity saved to ECA Log.'
      );
      setModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'activities');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'activities',
        originalDocId: deleteTarget.id,
        moduleName: 'ECA & Activities Log',
        recordLabel: `${deleteTarget.dateBs} - ${deleteTarget.title}`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Activity moved to Developer Trash Bin.');
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Other School Activities & ECA Log
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            अतिरिक्त क्रियाकलाप तथा विद्यालय गतिविधि अभिलेख · पात्रोमा अटो-सिंक
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print Annual Report
          </button>
          {isStaff && (
            <button
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add New Activity
            </button>
          )}
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block text-center border-b-2 border-[#0f2744] pb-3 mb-4">
        <h2 className="text-xl font-bold text-[#0f2744] font-devanagari">
          {schoolProfile.schoolNameNp}
        </h2>
        <p className="text-sm font-semibold">{schoolProfile.schoolNameEn}</p>
        <p className="text-xs text-slate-600 mt-1">
          Annual ECA & School Activities Report · Academic Year {activeYearBs}
        </p>
      </div>

      {activities.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <CalendarCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">No school activities recorded yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Add ECA events, competitions, tours, or cleanliness drives — they can auto-sync to the calendar and 2-day alert system.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activities.map((a) => (
            <div
              key={a.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3 break-inside-avoid"
            >
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 shrink-0 flex items-center justify-center overflow-hidden">
                  {a.attachmentUrl ? (
                    <img
                      src={a.attachmentUrl}
                      alt={a.title}
                      className="w-full h-full object-cover"
                    />
                  ) : a.illustrationKey ? (
                    <HumanActionIllustration illustrationKey={a.illustrationKey} className="w-10 h-10" />
                  ) : (
                    <CalendarCheck className="w-5 h-5 text-emerald-700" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-slate-900">{a.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {a.dateBs} · {a.category}
                  </p>
                </div>
                {isStaff && (
                  <div className="flex items-center gap-1 no-print shrink-0">
                    <button
                      onClick={() => openEdit(a)}
                      className="p-1.5 text-slate-400 hover:text-[#0f2744] rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(a)}
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="text-xs text-slate-600 flex flex-wrap gap-x-3 gap-y-1">
                <span>
                  <strong className="text-slate-800">Venue:</strong> {a.venue || '—'}
                </span>
                <span>·</span>
                <span>
                  <strong className="text-slate-800">Coordinator:</strong> {a.coordinator || '—'}
                </span>
                {a.syncToCalendar && (
                  <>
                    <span>·</span>
                    <span className="text-emerald-700 font-semibold">Synced to Calendar</span>
                  </>
                )}
              </div>

              {a.participants && (
                <p className="text-xs text-slate-600">
                  <strong className="text-slate-800">Participants:</strong> {a.participants}
                </p>
              )}
              {a.outcome && (
                <p className="text-sm text-slate-700 whitespace-pre-line border-t border-slate-100 pt-2">
                  {a.outcome}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingId ? 'Edit School Activity' : 'Add New School Activity'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Activity Title *
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!editingId) {
                      const auto = matchIllustrationByKeyword(e.target.value);
                      if (auto) setIllustrationKey(auto);
                    }
                  }}
                  placeholder="e.g. Inter-House Quiz Competition"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Month</label>
                  <select
                    value={monthIndex}
                    onChange={(e) => setMonthIndex(Number(e.target.value))}
                    className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {BS_MONTHS.map((m, i) => (
                      <option key={m} value={i}>
                        {m.split(' ')[0]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Day</label>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={day}
                    onChange={(e) => setDay(Number(e.target.value))}
                    className="w-full px-2 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Venue</label>
                <input
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Coordinator
                </label>
                <input
                  value={coordinator}
                  onChange={(e) => setCoordinator(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Participants (Houses / Classes / Count)
                </label>
                <input
                  value={participants}
                  onChange={(e) => setParticipants(e.target.value)}
                  placeholder="e.g. Grades 6-10, 4 Houses (80 students)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Outcome / Highlights / Winners
                </label>
                <textarea
                  rows={3}
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Calendar Action Icon
                </label>
                <select
                  value={illustrationKey}
                  onChange={(e) => setIllustrationKey(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Auto-match by title</option>
                  {CALENDAR_ILLUSTRATIONS.map((ill) => (
                    <option key={ill.key} value={ill.key}>
                      {ill.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Photo Attachment (Optional)
                </label>
                <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold border border-dashed border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer w-full justify-center">
                  <Upload className="w-3.5 h-3.5" />
                  {attachmentName ? attachmentName : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleAttachmentUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
              <input
                type="checkbox"
                checked={syncToCalendar}
                onChange={(e) => setSyncToCalendar(e.target.checked)}
                className="rounded border-slate-300"
              />
              Auto-sync this activity to Annual Calendar (Module 13) & 2-Day Alerts (Module 14)
            </label>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Activity'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Move Activity to Trash?</h3>
            <p className="text-sm text-slate-600">
              &ldquo;{deleteTarget.title}&rdquo; will be moved to the recoverable Developer Trash Bin.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmDelete()}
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
