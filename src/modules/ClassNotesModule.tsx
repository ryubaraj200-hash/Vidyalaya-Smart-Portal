import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BookMarked,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Link2,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageFile, readSmallFileAsDataUrl } from '../lib/utils';
import { ClassNote, ClassNoteType } from '../types/portal';

const MAX_DATA_URL_LEN = 445000;

function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function getTypeMeta(type: ClassNoteType) {
  if (type === 'photo') {
    return { label: 'फोटो (Photo)', icon: ImageIcon, badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (type === 'pdf') {
    return { label: 'PDF / फाइल', icon: FileText, badge: 'bg-rose-50 text-rose-800 border-rose-200' };
  }
  return { label: 'नोट (Note)', icon: BookMarked, badge: 'bg-blue-50 text-[#0f2744] border-blue-200' };
}

export function ClassNotesModule() {
  const { user, userProfile, isStaff, allSubjects, schoolProfile, notify } = usePortal();

  const [notes, setNotes] = useState<ClassNote[]>([]);
  const [gradeFilter, setGradeFilter] = useState<string>('All');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<'all' | ClassNoteType>('all');
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClassNote | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewNote, setPreviewNote] = useState<ClassNote | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClassNote | null>(null);

  const [form, setForm] = useState({
    grade: 'Class 5',
    subject: allSubjects[0] || 'नेपाली (Nepali)',
    chapter: '',
    title: '',
    noteType: 'note' as ClassNoteType,
    noteText: '',
    attachmentName: '',
    attachmentType: '',
    attachmentDataUrl: '',
    externalUrl: '',
    dateBs: `${schoolProfile.currentYearBs || '2083'}/01/01`,
    teacherName: userProfile?.displayName || user?.displayName || '',
  });

  useEffect(() => {
    const q = query(
      collection(db, 'classNotes'),
      where('visibility', '==', 'school'),
      limit(250)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ClassNote, 'id'>) }))
          .sort((a, b) => (b.dateBs || '').localeCompare(a.dateBs || ''));
        setNotes(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'classNotes')
    );
  }, []);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>(allSubjects);
    for (const n of notes) {
      if (n.subject) set.add(n.subject);
    }
    return Array.from(set);
  }, [allSubjects, notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (gradeFilter !== 'All' && n.grade !== gradeFilter) return false;
      if (subjectFilter !== 'All' && n.subject !== subjectFilter) return false;
      if (typeFilter !== 'all' && n.noteType !== typeFilter) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        (n.chapter || '').toLowerCase().includes(q) ||
        n.teacherName.toLowerCase().includes(q) ||
        n.noteText.toLowerCase().includes(q)
      );
    });
  }, [notes, gradeFilter, subjectFilter, typeFilter, search]);

  const resetForm = () => {
    setEditing(null);
    setForm({
      grade: gradeFilter !== 'All' ? gradeFilter : 'Class 5',
      subject: subjectFilter !== 'All' ? subjectFilter : allSubjects[0] || 'नेपाली (Nepali)',
      chapter: '',
      title: '',
      noteType: 'note',
      noteText: '',
      attachmentName: '',
      attachmentType: '',
      attachmentDataUrl: '',
      externalUrl: '',
      dateBs: `${schoolProfile.currentYearBs || '2083'}/01/01`,
      teacherName: userProfile?.displayName || user?.displayName || 'Teacher',
    });
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (note: ClassNote) => {
    if (!isStaff) return;
    setEditing(note);
    setForm({
      grade: note.grade,
      subject: note.subject,
      chapter: note.chapter || '',
      title: note.title,
      noteType: note.noteType,
      noteText: note.noteText || '',
      attachmentName: note.attachmentName || '',
      attachmentType: note.attachmentType || '',
      attachmentDataUrl: note.attachmentDataUrl || '',
      externalUrl: note.externalUrl || '',
      dateBs: note.dateBs,
      teacherName: note.teacherName,
    });
    setShowForm(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let dataUrl = '';
      let detectedType: ClassNoteType = 'pdf';

      if (file.type.startsWith('image/')) {
        dataUrl = await compressImageFile(file, 960, 0.72);
        if (dataUrl.length > MAX_DATA_URL_LEN) {
          dataUrl = await compressImageFile(file, 720, 0.58);
        }
        detectedType = 'photo';
      } else {
        dataUrl = await readSmallFileAsDataUrl(file, 320000);
        detectedType = 'pdf';
      }

      if (dataUrl.length > MAX_DATA_URL_LEN) {
        notify('फाइल अझै ठूलो छ। कृपया सानो फोटो/PDF वा Google Drive लिङ्क राख्नुहोस्।', 'error');
        return;
      }

      setForm((prev) => ({
        ...prev,
        noteType: detectedType,
        attachmentName: file.name.slice(0, 200),
        attachmentType: (file.type || (detectedType === 'photo' ? 'image/jpeg' : 'application/pdf')).slice(0, 120),
        attachmentDataUrl: dataUrl,
      }));
      notify(`${file.name} तयार भयो।`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'फाइल अपलोड गर्न सकिएन।', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isStaff) return;

    const cleanTitle = form.title.trim().slice(0, 200);
    const cleanUrl = form.externalUrl.trim().slice(0, 600);
    if (!cleanTitle) {
      notify('कृपया शीर्षक (Title) राख्नुहोस्।', 'error');
      return;
    }
    if (cleanUrl && !isSafeHttpUrl(cleanUrl)) {
      notify('कृपया http:// वा https:// बाट सुरु हुने सही लिङ्क राख्नुहोस्।', 'error');
      return;
    }
    if (!form.noteText.trim() && !form.attachmentDataUrl && !cleanUrl) {
      notify('नोट टेक्स्ट, PDF/फोटो वा लिङ्क मध्ये कम्तीमा एक राख्नुहोस्।', 'error');
      return;
    }

    setSaving(true);
    try {
      const baseData = {
        grade: form.grade.slice(0, 40),
        subject: form.subject.trim().slice(0, 100),
        chapter: form.chapter.trim().slice(0, 120),
        title: cleanTitle,
        noteType: form.noteType,
        noteText: form.noteText.slice(0, 20000),
        attachmentName: form.attachmentName.slice(0, 200),
        attachmentType: form.attachmentType.slice(0, 120),
        attachmentDataUrl: form.attachmentDataUrl.slice(0, MAX_DATA_URL_LEN),
        externalUrl: cleanUrl,
        dateBs: (form.dateBs.trim() || schoolProfile.currentYearBs || '2083').slice(0, 40),
        teacherName: (form.teacherName.trim() || userProfile?.displayName || 'Teacher').slice(0, 140),
      };

      if (editing) {
        await updateDoc(doc(db, 'classNotes', editing.id), {
          ...baseData,
          updatedAt: serverTimestamp(),
        });
        notify('नोट सफलतापूर्वक अपडेट भयो।', 'success');
      } else {
        const id = generateDocId('note');
        await setDoc(doc(db, 'classNotes', id), {
          ...baseData,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('नयाँ कक्षा नोट / PDF / फोटो सेभ भयो।', 'success');
      }

      setShowForm(false);
      resetForm();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'classNotes');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !isStaff) return;
    try {
      await deleteDoc(doc(db, 'classNotes', deleteTarget.id));
      notify('नोट हटाइयो।', 'success');
      if (previewNote?.id === deleteTarget.id) setPreviewNote(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `classNotes/${deleteTarget.id}`);
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 24 · कक्षा र विषय अनुसार अध्ययन सामग्री</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight font-devanagari">
            कक्षा नोट, PDF र फोटो (Class Notes)
          </h1>
          <p className="text-xs text-slate-600 mt-0.5 font-devanagari">
            {isStaff
              ? 'शिक्षकले कक्षा र विषय छानेर नोट, PDF वा फोटो अपलोड, सम्पादन र मेटाउन सक्नुहुन्छ।'
              : 'तपाईंले शिक्षकहरूले राख्नुभएका कक्षा र विषय अनुसारका नोट, PDF र फोटोहरू हेर्न तथा डाउनलोड गर्न मात्र सक्नुहुन्छ।'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isStaff && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-devanagari">
              <Lock className="w-3.5 h-3.5" /> हेर्ने मात्र (View Only)
            </span>
          )}
          {isStaff && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              नयाँ नोट / PDF / फोटो
            </button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        {/* Class Pills */}
        <div className="flex flex-wrap gap-1.5">
          {(['All', ...GRADES] as string[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradeFilter(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                gradeFilter === g
                  ? 'bg-[#0f2744] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {g === 'All' ? 'सबै कक्षा' : g}
            </button>
          ))}
        </div>

        {/* Subject, Type & Search */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
          >
            <option value="All">सबै विषय (All Subjects)</option>
            {subjectOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | ClassNoteType)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
          >
            <option value="all">सबै प्रकार (All Types)</option>
            <option value="note">लिखित नोट (Notes)</option>
            <option value="pdf">PDF / फाइल</option>
            <option value="photo">फोटो (Photos)</option>
          </select>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="शीर्षक, पाठ वा शिक्षक खोज्नुहोस्..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
            />
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="flex items-center justify-between text-xs text-slate-600 px-1">
        <span className="font-devanagari">
          जम्मा सामग्री: <strong className="text-slate-900 tabular-nums">{filtered.length}</strong>
        </span>
        {(gradeFilter !== 'All' || subjectFilter !== 'All' || typeFilter !== 'all' || search) && (
          <button
            type="button"
            onClick={() => {
              setGradeFilter('All');
              setSubjectFilter('All');
              setTypeFilter('all');
              setSearch('');
            }}
            className="font-semibold text-[#0f2744] hover:underline cursor-pointer"
          >
            फिल्टर हटाउनुहोस्
          </button>
        )}
      </div>

      {/* Notes Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center">
          <BookMarked className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-700 font-devanagari">
            यो कक्षा वा विषयमा हाल कुनै नोट/PDF/फोटो छैन
          </p>
          {isStaff && (
            <button
              type="button"
              onClick={openCreate}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2744] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> पहिलो नोट थप्नुहोस्
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((note) => {
            const meta = getTypeMeta(note.noteType);
            const Icon = meta.icon;
            const isImage =
              note.attachmentDataUrl &&
              (note.noteType === 'photo' || (note.attachmentType || '').startsWith('image/'));
            return (
              <article
                key={note.id}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col hover:border-[#0f2744]/40 transition-colors"
              >
                {/* Thumbnail if Photo */}
                {isImage && (
                  <button
                    type="button"
                    onClick={() => setPreviewNote(note)}
                    className="w-full h-44 bg-slate-100 overflow-hidden cursor-pointer block"
                  >
                    <img
                      src={note.attachmentDataUrl}
                      alt={note.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform"
                    />
                  </button>
                )}

                <div className="p-4 flex-1 flex flex-col space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2 py-0.5 text-[11px] font-bold bg-[#0f2744] text-white rounded">
                      {note.grade}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded ${meta.badge}`}
                    >
                      <Icon className="w-3 h-3" /> {meta.label}
                    </span>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-[#9f1239] font-devanagari">
                      {note.subject}
                      {note.chapter ? ` · ${note.chapter}` : ''}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 font-devanagari mt-0.5 line-clamp-2">
                      {note.title}
                    </h3>
                  </div>

                  {note.noteText && (
                    <p className="text-xs text-slate-600 font-devanagari line-clamp-3 leading-relaxed">
                      {note.noteText}
                    </p>
                  )}

                  {note.attachmentName && !isImage && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1 w-fit max-w-full">
                      <FileText className="w-3.5 h-3.5 text-rose-700 shrink-0" />
                      <span className="truncate">{note.attachmentName}</span>
                    </div>
                  )}

                  <div className="pt-2 mt-auto border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate font-devanagari">{note.teacherName}</span>
                    <span className="font-mono tabular-nums shrink-0">{note.dateBs}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewNote(note)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> हेर्नुहोस्
                    </button>

                    {note.attachmentDataUrl && (
                      <a
                        href={note.attachmentDataUrl}
                        download={note.attachmentName || `${note.grade}_${note.title}`}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                        title="Download"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}

                    {isSafeHttpUrl(note.externalUrl) && (
                      <a
                        href={note.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0f2744] text-xs font-semibold"
                        title="Open Link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}

                    {isStaff && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(note)}
                          className="p-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(note)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Teacher-Only Create / Edit Modal */}
      {showForm && isStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900 font-devanagari">
                {editing ? 'नोट / PDF / फोटो सच्याउनुहोस्' : 'नयाँ कक्षा नोट, PDF वा फोटो थप्नुहोस्'}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  कक्षा (Class) *
                </label>
                <select
                  value={form.grade}
                  onChange={(e) => setForm({ ...form, grade: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  विषय (Subject) *
                </label>
                <select
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
                >
                  {subjectOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  एकाइ / पाठ (Chapter)
                </label>
                <input
                  value={form.chapter}
                  onChange={(e) => setForm({ ...form, chapter: e.target.value })}
                  placeholder="जस्तै: पाठ ३ / Unit 2"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  मिति (Date BS) *
                </label>
                <input
                  required
                  value={form.dateBs}
                  onChange={(e) => setForm({ ...form, dateBs: e.target.value })}
                  placeholder="2083/01/15"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                शीर्षक (Title) *
              </label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="जस्तै: बल र गति — मुख्य प्रश्नोत्तर नोट्स"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  सामग्री प्रकार (Type)
                </label>
                <select
                  value={form.noteType}
                  onChange={(e) => setForm({ ...form, noteType: e.target.value as ClassNoteType })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
                >
                  <option value="note">लिखित नोट (Note)</option>
                  <option value="pdf">PDF / डकुमेन्ट</option>
                  <option value="photo">फोटो (Photo)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                  शिक्षकको नाम (Teacher) *
                </label>
                <input
                  required
                  value={form.teacherName}
                  onChange={(e) => setForm({ ...form, teacherName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari">
                नोट / विवरण / गृहकार्य (Note Text)
              </label>
              <textarea
                rows={4}
                value={form.noteText}
                onChange={(e) => setForm({ ...form, noteText: e.target.value })}
                placeholder="पाठको मुख्य नोट, सारांश वा गृहकार्य यहाँ लेख्नुहोस्..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari leading-relaxed"
              />
            </div>

            {/* File / Photo / PDF Upload Box */}
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-800 font-devanagari">
                    PDF वा फोटो अपलोड गर्नुहोस्
                  </p>
                  <p className="text-[11px] text-slate-500 font-devanagari">
                    फोटो स्वतः कम्प्रेस हुन्छ। PDF/फाइल ३२० KB सम्म सिधै अपलोड गर्न सकिन्छ।
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  फाइल / फोटो छान्नुहोस्
                  <input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.txt,.ppt,.pptx"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                </label>
              </div>

              {form.attachmentName && (
                <div className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs">
                  <span className="truncate font-medium text-slate-800">{form.attachmentName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        attachmentName: '',
                        attachmentType: '',
                        attachmentDataUrl: '',
                      }))
                    }
                    className="text-rose-700 font-semibold hover:underline cursor-pointer shrink-0"
                  >
                    हटाउनुहोस्
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 font-devanagari flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5" /> ठूलो PDF / Google Drive / YouTube लिङ्क (ऐच्छिक)
              </label>
              <input
                type="url"
                value={form.externalUrl}
                onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                placeholder="https://drive.google.com/..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium cursor-pointer"
              >
                रद्द गर्नुहोस्
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'सेभ हुँदैछ...' : editing ? 'अपडेट गर्नुहोस्' : 'सेभ गर्नुहोस्'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Read-Only Preview Modal */}
      {previewNote && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-start justify-between gap-4 z-10">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2 py-0.5 text-[11px] font-bold bg-[#0f2744] text-white rounded">
                    {previewNote.grade}
                  </span>
                  <span className="text-xs font-semibold text-[#9f1239] font-devanagari">
                    {previewNote.subject}
                    {previewNote.chapter ? ` · ${previewNote.chapter}` : ''}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 font-devanagari">
                  {previewNote.title}
                </h2>
                <p className="text-xs text-slate-500 font-devanagari mt-0.5">
                  शिक्षक: {previewNote.teacherName} · मिति: {previewNote.dateBs}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewNote(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {previewNote.noteText && (
                <div className="whitespace-pre-line text-sm text-slate-800 font-devanagari leading-7 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  {previewNote.noteText}
                </div>
              )}

              {previewNote.attachmentDataUrl &&
                (previewNote.noteType === 'photo' ||
                  (previewNote.attachmentType || '').startsWith('image/')) && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src={previewNote.attachmentDataUrl}
                      alt={previewNote.title}
                      className="w-full max-h-[65vh] object-contain mx-auto"
                    />
                  </div>
                )}

              {previewNote.attachmentDataUrl &&
                (previewNote.attachmentType === 'application/pdf' ||
                  (previewNote.attachmentName || '').toLowerCase().endsWith('.pdf')) && (
                  <iframe
                    src={previewNote.attachmentDataUrl}
                    title={previewNote.attachmentName || previewNote.title}
                    className="w-full h-[55vh] rounded-xl border border-slate-200"
                  />
                )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                {previewNote.attachmentDataUrl && (
                  <a
                    href={previewNote.attachmentDataUrl}
                    download={previewNote.attachmentName || `${previewNote.grade}_${previewNote.title}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold"
                  >
                    <Download className="w-4 h-4" />
                    डाउनलोड ({previewNote.attachmentName || 'फाइल'})
                  </a>
                )}

                {isSafeHttpUrl(previewNote.externalUrl) && (
                  <a
                    href={previewNote.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0f2744] text-xs font-semibold"
                  >
                    <ExternalLink className="w-4 h-4" />
                    बाह्य लिङ्क खोल्नुहोस्
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="यो नोट हटाउने हो?"
        description={`"${deleteTarget?.title}" (${deleteTarget?.grade} · ${deleteTarget?.subject}) स्थायी रूपमा हटाइनेछ।`}
        confirmLabel="हटाउनुहोस्"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
