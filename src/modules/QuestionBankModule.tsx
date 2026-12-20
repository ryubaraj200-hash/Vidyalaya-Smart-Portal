import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BookOpen,
  Download,
  Edit3,
  Eye,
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
import { readSmallFileAsDataUrl, softDeleteToTrash } from '../lib/utils';
import { ExamTerm, QuestionPaper, StaffRecord } from '../types/portal';

const TERMS: ExamTerm[] = ['First Term', 'Second Term', 'Final Term'];

export function QuestionBankModule() {
  const { allSubjects, schoolProfile, isStaff, user, userProfile, notify } = usePortal();
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [gradeFilter, setGradeFilter] = useState('All');
  const [termFilter, setTermFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<QuestionPaper | null>(null);
  const [preview, setPreview] = useState<QuestionPaper | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<QuestionPaper | null>(null);
  const [myStaffHint, setMyStaffHint] = useState<string>('');

  const [form, setForm] = useState({
    grade: 'Class 8',
    subject: allSubjects[0] || 'नेपाली (Nepali)',
    academicYearBs: schoolProfile.academicYearBs,
    term: 'First Term' as ExamTerm,
    title: '',
    fullMarks: 50,
    passMarks: 18,
    contentText: '',
    attachmentName: '',
    attachmentDataUrl: '',
  });

  useEffect(() => {
    const q = query(
      collection(db, 'questions'),
      where('visibility', '==', 'school'),
      limit(150)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<QuestionPaper, 'id'>),
        }));
        setPapers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'questions')
    );
  }, []);

  // Pre-filter hint if teacher matches a staff profile by email
  useEffect(() => {
    if (!user?.email) return;
    void (async () => {
      try {
        const stSnap = await getDocs(
          query(collection(db, 'staff'), where('visibility', '==', 'school'), limit(100))
        );
        const match = stSnap.docs
          .map((d) => d.data() as StaffRecord)
          .find((s) => s.email && s.email.toLowerCase() === user.email!.toLowerCase());
        if (match?.teachingClasses && match.teachingClasses.length > 0) {
          setGradeFilter(match.teachingClasses[0]);
          setMyStaffHint(`Pre-filtered for your assigned classes: ${match.teachingClasses.join(', ')}`);
        }
      } catch {
        // silent
      }
    })();
  }, [user?.email]);

  const handleFileAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readSmallFileAsDataUrl(file, 250000);
      setForm((prev) => ({
        ...prev,
        attachmentName: file.name,
        attachmentDataUrl: dataUrl,
      }));
      notify(`Attached ${file.name}`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Attachment error.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      if (editing) {
        await updateDoc(doc(db, 'questions', editing.id), {
          grade: form.grade,
          subject: form.subject,
          academicYearBs: form.academicYearBs.trim(),
          term: form.term,
          title: form.title.trim(),
          fullMarks: Number(form.fullMarks) || 0,
          passMarks: Number(form.passMarks) || 0,
          contentText: form.contentText,
          attachmentName: form.attachmentName,
          attachmentDataUrl: form.attachmentDataUrl,
          updatedAt: serverTimestamp(),
        });
        notify('Question paper updated.', 'success');
      } else {
        const id = generateDocId('qp');
        await setDoc(doc(db, 'questions', id), {
          grade: form.grade,
          subject: form.subject,
          academicYearBs: form.academicYearBs.trim(),
          term: form.term,
          title: form.title.trim(),
          fullMarks: Number(form.fullMarks) || 0,
          passMarks: Number(form.passMarks) || 0,
          contentText: form.contentText,
          attachmentName: form.attachmentName,
          attachmentDataUrl: form.attachmentDataUrl,
          teacherName: userProfile?.displayName || user.displayName || 'Teacher',
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Question paper added to Question Bank.', 'success');
      }
      setShowForm(false);
      setEditing(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'questions');
    }
  };

  const handleDownload = (paper: QuestionPaper) => {
    if (paper.attachmentDataUrl) {
      const a = document.createElement('a');
      a.href = paper.attachmentDataUrl;
      a.download = paper.attachmentName || `${paper.grade}_${paper.subject}.pdf`;
      a.click();
      return;
    }
    const blob = new Blob([`${paper.title}\n\n${paper.contentText}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${paper.grade}_${paper.term}_${paper.academicYearBs}.txt`.replace(/\s+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'questions',
        originalDocId: deleteTarget.id,
        moduleName: 'Module 6 · Question Bank',
        recordLabel: `${deleteTarget.title} (${deleteTarget.grade})`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Question paper moved to Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const filtered = papers.filter((p) => {
    if (gradeFilter !== 'All' && p.grade !== gradeFilter) return false;
    if (termFilter !== 'All' && p.term !== termFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.contentText.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 6 · कक्षागत वार्षिक प्रश्नपत्र भण्डार</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Class-Wise Yearly Question Bank
          </h1>
          {myStaffHint && <p className="text-xs text-[#9f1239] mt-1">{myStaffHint}</p>}
        </div>
        {isStaff && (
          <button
            onClick={() => {
              setEditing(null);
              setForm({
                grade: gradeFilter === 'All' ? 'Class 8' : gradeFilter,
                subject: allSubjects[0] || 'नेपाली (Nepali)',
                academicYearBs: schoolProfile.academicYearBs,
                term: 'First Term',
                title: '',
                fullMarks: 50,
                passMarks: 18,
                contentText: '',
                attachmentName: '',
                attachmentDataUrl: '',
              });
              setShowForm(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Upload / Add Question Paper
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, subject, or question text..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="All">All Classes</option>
          {GRADES.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <select
          value={termFilter}
          onChange={(e) => setTermFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="All">All Exam Terms</option>
          {TERMS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      {/* Form */}
      {showForm && (
        <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              {editing ? 'Edit Question Paper' : 'Add Yearly Question Paper'}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
              <select
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
              <select
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
              >
                {allSubjects.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Exam Term</label>
              <select
                value={form.term}
                onChange={(e) => setForm({ ...form, term: e.target.value as ExamTerm })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {TERMS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Academic Year (साल)</label>
              <input
                required
                value={form.academicYearBs}
                onChange={(e) => setForm({ ...form, academicYearBs: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Question Paper Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. First Terminal Examination — Mathematics"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Marks</label>
              <input
                type="number"
                value={form.fullMarks}
                onChange={(e) => setForm({ ...form, fullMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pass Marks</label>
              <input
                type="number"
                value={form.passMarks}
                onChange={(e) => setForm({ ...form, passMarks: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Typed Question Paper Text</label>
            <textarea
              rows={6}
              required={!form.attachmentDataUrl}
              value={form.contentText}
              onChange={(e) => setForm({ ...form, contentText: e.target.value })}
              placeholder="Paste or type complete exam questions here..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {form.attachmentName ? `Attached: ${form.attachmentName}` : 'Attach PDF / Image (< 250 KB)'}
              <input type="file" accept=".pdf,image/*,.txt" onChange={(e) => void handleFileAttach(e)} className="hidden" />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg">
                Save Paper
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-700">No question papers match the selected filters</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Class</th>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Term / Year</th>
                  <th className="px-4 py-3 font-semibold text-right">Marks</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">{p.grade}</td>
                    <td className="px-4 py-3 text-slate-700 font-devanagari">{p.subject}</td>
                    <td className="px-4 py-3 text-slate-900 font-medium">{p.title}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap tabular-nums">
                      {p.term} · {p.academicYearBs}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      FM {p.fullMarks ?? '—'} / PM {p.passMarks ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={() => setPreview(p)}
                        className="p-1.5 text-slate-500 hover:text-[#0f2744] rounded"
                        title="Preview"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDownload(p)}
                        className="p-1.5 text-slate-500 hover:text-emerald-700 rounded"
                        title="Download"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {isStaff && (
                        <>
                          <button
                            onClick={() => {
                              setEditing(p);
                              setForm({
                                grade: p.grade,
                                subject: p.subject,
                                academicYearBs: p.academicYearBs,
                                term: p.term,
                                title: p.title,
                                fullMarks: p.fullMarks ?? 50,
                                passMarks: p.passMarks ?? 18,
                                contentText: p.contentText,
                                attachmentName: p.attachmentName || '',
                                attachmentDataUrl: p.attachmentDataUrl || '',
                              });
                              setShowForm(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                            title="Edit"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 text-slate-500 hover:text-rose-700 rounded"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="max-w-2xl w-full bg-white rounded-xl overflow-hidden shadow-2xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500 tabular-nums">
                  {preview.grade} · {preview.subject} · {preview.term} {preview.academicYearBs}
                </p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">{preview.title}</h3>
              </div>
              <button onClick={() => setPreview(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto flex-1">
              <pre className="whitespace-pre-wrap text-sm text-slate-800 font-devanagari leading-relaxed">
                {preview.contentText || 'Attachment only question paper.'}
              </pre>
            </div>
            <div className="px-6 py-3 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                onClick={() => handleDownload(preview)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Download Paper
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Question Paper to Trash Bin?"
        description={`"${deleteTarget?.title}" will be moved to the Developer Trash Bin and can be restored later.`}
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleSoftDelete()}
      />
    </div>
  );
}
