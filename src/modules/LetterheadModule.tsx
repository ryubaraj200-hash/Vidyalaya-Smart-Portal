import React, { useEffect, useState } from 'react';
import {
  collection,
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
  Edit3,
  FileText,
  Lock,
  Plus,
  Printer,
  Trash2,
  Unlock,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { softDeleteToTrash } from '../lib/utils';
import { LetterRecord, LetterTemplateType } from '../types/portal';

const TEMPLATES: Record<LetterTemplateType, { subject: string; recipient: string; body: string }> = {
  Notice: {
    recipient: 'समस्त अभिभावकज्यूहरू तथा विद्यार्थीहरू',
    subject: 'विद्यालयको महत्वपूर्ण सूचना',
    body: 'उपरोक्त सम्बन्धमा यस विद्यालयमा मिति ____/____/____ गतेका दिन महत्वपूर्ण कार्यक्रम/बैठक सञ्चालन हुने व्यहोरा सम्बन्धित सबैमा जानकारी गराइन्छ।\n\nभवदीय,',
  },
  Recommendation: {
    recipient: 'श्री जो जससँग सम्बन्ध छ',
    subject: 'सिफारिस / चारित्रिक प्रमाणपत्र सम्बन्धमा',
    body: 'प्रस्तुत विषयमा यस विद्यालयमा अध्ययनरत विद्यार्थी श्री ________________ (कक्षा: ____) को आचरण तथा शैक्षिक अवस्था सन्तोषजनक रहेको व्यहोरा प्रमाणित तथा सिफारिस गरिन्छ।',
  },
  'Meeting Minute': {
    recipient: 'विद्यालय व्यवस्थापन समिति / शिक्षक स्टाफ बैठक निर्णय',
    subject: 'बैठकका निर्णयहरू (माइन्युट)',
    body: 'आज मिति ____/____/____ गते अध्यक्षज्यूको अध्यक्षतामा बसेको बैठकले देहाय बमोजिमका निर्णयहरू सर्वसम्मत रूपमा पारित गर्यो:\n\nनिर्णय नं. १: ...\nनिर्णय नं. २: ...',
  },
  General: {
    recipient: 'श्री प्रमुखज्यू,\nशिक्षा शाखा',
    subject: 'आवश्यक जानकारी / पत्राचार सम्बन्धमा',
    body: 'उपरोक्त सम्बन्धमा यस विद्यालयको आवश्यकतानुसार आवश्यक कागजात तथा विवरण यसै पत्रसाथ संलग्न गरी पेश गरिएको व्यहोरा अनुरोध छ।',
  },
};

export function LetterheadModule() {
  const { schoolProfile, isStaff, isDeveloper, user, userProfile, notify } = usePortal();
  const [letters, setLetters] = useState<LetterRecord[]>([]);
  const [selected, setSelected] = useState<LetterRecord | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LetterRecord | null>(null);

  const [form, setForm] = useState({
    patraSankhya: schoolProfile.fiscalYearBs,
    chalaniNo: '106',
    dateBs: `${schoolProfile.currentYearBs}/01/15`,
    recipient: TEMPLATES.Notice.recipient,
    subject: TEMPLATES.Notice.subject,
    body: TEMPLATES.Notice.body,
    templateType: 'Notice' as LetterTemplateType,
    isFinalized: false,
  });

  useEffect(() => {
    const q = query(
      collection(db, 'letters'),
      where('visibility', '==', 'school'),
      limit(100)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LetterRecord, 'id'>) }))
          .sort((a, b) => b.chalaniNo.localeCompare(a.chalaniNo));
        setLetters(list);
        if (!selected && list.length > 0 && !editing) {
          setSelected(list[0]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'letters')
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startNew = (tpl: LetterTemplateType = 'Notice') => {
    const nextChalani = String(100 + letters.length + 1);
    setSelected(null);
    setEditing(true);
    setForm({
      patraSankhya: schoolProfile.fiscalYearBs,
      chalaniNo: nextChalani,
      dateBs: `${schoolProfile.currentYearBs}/01/15`,
      recipient: TEMPLATES[tpl].recipient,
      subject: TEMPLATES[tpl].subject,
      body: TEMPLATES[tpl].body,
      templateType: tpl,
      isFinalized: false,
    });
  };

  const startEdit = (rec: LetterRecord) => {
    if (rec.isFinalized && !isDeveloper) {
      notify('This meeting minute/letter is finalized. Only Developer can unlock it.', 'error');
      return;
    }
    setSelected(rec);
    setEditing(true);
    setForm({
      patraSankhya: rec.patraSankhya,
      chalaniNo: rec.chalaniNo,
      dateBs: rec.dateBs,
      recipient: rec.recipient,
      subject: rec.subject,
      body: rec.body,
      templateType: rec.templateType,
      isFinalized: rec.isFinalized,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      const id = selected?.id ?? generateDocId('letter');
      if (selected) {
        await updateDoc(doc(db, 'letters', id), {
          patraSankhya: form.patraSankhya.trim(),
          chalaniNo: form.chalaniNo.trim(),
          dateBs: form.dateBs.trim(),
          recipient: form.recipient.trim(),
          subject: form.subject.trim(),
          body: form.body,
          templateType: form.templateType,
          fiscalYearBs: schoolProfile.fiscalYearBs,
          isFinalized: form.isFinalized,
          updatedAt: serverTimestamp(),
        });
        notify('Letter updated successfully.', 'success');
      } else {
        await setDoc(doc(db, 'letters', id), {
          patraSankhya: form.patraSankhya.trim(),
          chalaniNo: form.chalaniNo.trim(),
          dateBs: form.dateBs.trim(),
          recipient: form.recipient.trim(),
          subject: form.subject.trim(),
          body: form.body,
          templateType: form.templateType,
          fiscalYearBs: schoolProfile.fiscalYearBs,
          isFinalized: form.isFinalized,
          createdBy: user.uid,
          createdByName: userProfile?.displayName || user.displayName || 'Staff',
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('New official letterhead record created.', 'success');
      }
      setEditing(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'letters');
    }
  };

  const handleToggleFinalize = async (rec: LetterRecord) => {
    if (rec.isFinalized && !isDeveloper) {
      notify('Only Developer can unlock finalized minutes/letters.', 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'letters', rec.id), {
        isFinalized: !rec.isFinalized,
        updatedAt: serverTimestamp(),
      });
      setSelected({ ...rec, isFinalized: !rec.isFinalized });
      notify(rec.isFinalized ? 'Unlocked by Developer for correction.' : 'Record finalized & locked.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `letters/${rec.id}`);
    }
  };

  const handleSoftDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'letters',
        originalDocId: deleteTarget.id,
        moduleName: 'Module 2 · Letterhead',
        recordLabel: `${deleteTarget.subject} (Chalani #${deleteTarget.chalaniNo})`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Moved to Developer Trash Bin (recoverable anytime).', 'success');
      if (selected?.id === deleteTarget.id) setSelected(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const previewData = editing ? form : selected;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs text-slate-500">Module 2 · अटो लेटरप्याड र पत्र व्यवहार</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Auto Letterhead Generator
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {previewData && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print / Export A4 PDF
            </button>
          )}
          {isStaff && (
            <button
              onClick={() => startNew('Notice')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New Letter
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Saved Letters & Minutes</span>
            <span className="text-xs text-slate-500 tabular-nums">{letters.length} records</span>
          </div>
          {letters.length === 0 ? (
            <div className="p-8 text-center">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">No letters created yet</p>
              <p className="text-xs text-slate-500 mt-1">Create a Notice, Recommendation, or Meeting Minute.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {letters.map((rec) => {
                const active = selected?.id === rec.id && !editing;
                return (
                  <li key={rec.id}>
                    <button
                      onClick={() => {
                        setEditing(false);
                        setSelected(rec);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                        active ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 font-devanagari line-clamp-1">
                          {rec.subject}
                        </p>
                        {rec.isFinalized && <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />}
                      </div>
                      <p className="text-xs text-slate-500 mt-1 tabular-nums">
                        {rec.templateType} · Chalani {rec.chalaniNo} · {rec.dateBs}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right Editor & Live A4 Preview */}
        <div className="xl:col-span-8 space-y-6">
          {editing && isStaff ? (
            <form onSubmit={(e) => void handleSave(e)} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900">
                  {selected ? 'Edit Letterhead Record' : 'Create Official Letter'}
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(['Notice', 'Recommendation', 'Meeting Minute', 'General'] as LetterTemplateType[]).map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          templateType: tpl,
                          recipient: TEMPLATES[tpl].recipient,
                          subject: TEMPLATES[tpl].subject,
                          body: TEMPLATES[tpl].body,
                        }))
                      }
                      className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                        form.templateType === tpl
                          ? 'bg-[#0f2744] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {tpl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Patra Sankhya (पत्र संख्या)</label>
                  <input
                    required
                    value={form.patraSankhya}
                    onChange={(e) => setForm({ ...form, patraSankhya: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Chalani No. (चलानी नं.)</label>
                  <input
                    required
                    value={form.chalaniNo}
                    onChange={(e) => setForm({ ...form, chalaniNo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date (मिति BS)</label>
                  <input
                    required
                    value={form.dateBs}
                    onChange={(e) => setForm({ ...form, dateBs: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Recipient (प्राप्तकर्ता)</label>
                <textarea
                  rows={2}
                  required
                  value={form.recipient}
                  onChange={(e) => setForm({ ...form, recipient: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject (विषय)</label>
                <input
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Letter Body (व्यहोरा)</label>
                <textarea
                  rows={7}
                  required
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFinalized}
                    onChange={(e) => setForm({ ...form, isFinalized: e.target.checked })}
                    className="w-4 h-4 accent-[#0f2744]"
                  />
                  Mark as Finalized (Locked — Developer unlock required to edit later)
                </label>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-4 py-2 text-sm font-medium bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-sm font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg"
                  >
                    Save Letterhead
                  </button>
                </div>
              </div>
            </form>
          ) : null}

          {/* Official A4 Letterhead Preview */}
          {previewData ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 lg:p-12 print-sheet">
              {selected && !editing && isStaff && (
                <div className="flex flex-wrap items-center justify-end gap-2 mb-6 pb-4 border-b border-slate-100 no-print">
                  <button
                    onClick={() => void handleToggleFinalize(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                  >
                    {selected.isFinalized ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {selected.isFinalized ? (isDeveloper ? 'Unlock (Developer)' : 'Finalized') : 'Finalize'}
                  </button>
                  <button
                    onClick={() => startEdit(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    onClick={() => setDeleteTarget(selected)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-rose-200 text-rose-700 rounded-lg hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              )}

              {/* Letterhead Masthead */}
              <div className="flex items-center justify-between gap-4 pb-5 border-b-2 border-[#9f1239]">
                <div className="w-20 h-20 shrink-0 flex items-center justify-center">
                  {schoolProfile.logoDataUrl ? (
                    <img
                      src={schoolProfile.logoDataUrl}
                      alt="School Logo"
                      className="w-20 h-20 object-contain"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full border-2 border-[#9f1239] text-[#9f1239] flex items-center justify-center font-bold text-xl">
                      V
                    </div>
                  )}
                </div>
                <div className="text-center flex-1">
                  <p className="text-xs font-medium text-[#9f1239] font-devanagari">
                    {schoolProfile.motto}
                  </p>
                  <h2 className="text-2xl font-bold text-[#9f1239] font-devanagari tracking-tight mt-0.5">
                    {schoolProfile.schoolNameNp}
                  </h2>
                  <p className="text-base font-bold text-[#0f2744]">
                    {schoolProfile.schoolNameEn}
                  </p>
                  <p className="text-xs text-slate-700 mt-1">
                    {schoolProfile.palika} - Ward {schoolProfile.ward}, {schoolProfile.district}, {schoolProfile.province}
                  </p>
                  <p className="text-xs text-slate-600 tabular-nums">
                    Estd: {schoolProfile.establishedYear} · IEMIS: {schoolProfile.iemisCode} · Phone: {schoolProfile.phone} · {schoolProfile.email}
                  </p>
                </div>
                <div className="w-20 shrink-0 text-right text-[11px] text-slate-500 font-mono">
                  आ.व. {schoolProfile.fiscalYearBs}
                </div>
              </div>

              {/* Meta Row */}
              <div className="flex items-start justify-between text-sm text-slate-800 mt-6 mb-8 tabular-nums">
                <div className="space-y-1">
                  <p>
                    <span className="font-semibold font-devanagari">पत्र संख्या:</span>{' '}
                    <span className="font-mono">{previewData.patraSankhya}</span>
                  </p>
                  <p>
                    <span className="font-semibold font-devanagari">चलानी नं.:</span>{' '}
                    <span className="font-mono">{previewData.chalaniNo}</span>
                  </p>
                </div>
                <div>
                  <span className="font-semibold font-devanagari">मिति:</span>{' '}
                  <span className="font-mono">{previewData.dateBs}</span>
                </div>
              </div>

              <div className="whitespace-pre-line text-sm text-slate-900 font-devanagari mb-6">
                {previewData.recipient}
              </div>

              <div className="text-center font-bold text-base text-slate-900 font-devanagari underline underline-offset-4 mb-6">
                विषय: {previewData.subject}
              </div>

              <div className="whitespace-pre-line text-sm text-slate-800 font-devanagari leading-7 min-h-[200px]">
                {previewData.body}
              </div>

              <div className="mt-16 flex justify-end">
                <div className="text-center text-sm text-slate-900 pt-2 border-t border-slate-400 w-56">
                  <p className="font-semibold">{schoolProfile.headTeacherName}</p>
                  <p className="text-xs text-slate-600 font-devanagari">प्रधानाध्यापक (Head Teacher)</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-700">Select a letter or click &ldquo;New Letter&rdquo; to preview official letterhead</p>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Letter to Developer Trash Bin?"
        description={`"${deleteTarget?.subject}" will be safely moved to the Developer Trash Bin (Layer 1 soft delete) and can be restored anytime.`}
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleSoftDelete()}
      />
    </div>
  );
}
