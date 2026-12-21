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
  Edit3,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModuleAccessToggleBar } from '../components/ModuleAccessToggleBar';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { softDeleteToTrash } from '../lib/utils';
import { SipAction, SipActionStatus, SipSection, StudentDemographic } from '../types/portal';

export function SipModule() {
  const { schoolProfile, isStaff, isDeveloper, canViewSip, user, notify } = usePortal();
  const [sections, setSections] = useState<SipSection[]>([]);
  const [actions, setActions] = useState<SipAction[]>([]);
  const [editingSec, setEditingSec] = useState<SipSection | null>(null);
  const [editingAction, setEditingAction] = useState<SipAction | null>(null);
  const [showActionForm, setShowActionForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'section' | 'action'; item: SipSection | SipAction } | null>(null);
  const [generating, setGenerating] = useState(false);

  const [secForm, setSecForm] = useState({ titleNp: '', titleEn: '', content: '' });
  const [actForm, setActForm] = useState({
    pillar: 'Quality Learning (गुणस्तरीय सिकाइ)',
    activity: '',
    indicator: '',
    timeline: `Shrawan – Chaitra ${schoolProfile.academicYearBs}`,
    responsible: '',
    budgetNpr: 50000,
    fundingSource: 'Palika Conditional Grant',
    status: 'Planned' as SipActionStatus,
  });

  useEffect(() => {
    if (!canViewSip) return;
    const qSec = query(collection(db, 'sipPlans'), where('visibility', '==', 'school'), limit(30));
    const qAct = query(collection(db, 'sipActions'), where('visibility', '==', 'school'), limit(100));

    const u1 = onSnapshot(
      qSec,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SipSection, 'id'>) }))
          .sort((a, b) => a.orderIndex - b.orderIndex);
        setSections(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sipPlans')
    );

    const u2 = onSnapshot(
      qAct,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SipAction, 'id'>) }));
        setActions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sipActions')
    );

    return () => {
      u1();
      u2();
    };
  }, [canViewSip]);

  const handleAutoGenerateSip = async () => {
    if (!user || !isStaff) return;
    setGenerating(true);
    try {
      const [demoSnap, staffSnap] = await Promise.all([
        getDocs(query(collection(db, 'studentDemographics'), where('visibility', '==', 'school'), limit(20))),
        getDocs(query(collection(db, 'staff'), where('visibility', '==', 'school'), limit(100))),
      ]);
      const demos = demoSnap.docs.map((d) => d.data() as StudentDemographic);
      const totalGirls = demos.reduce((a, r) => a + (r.girls || 0), 0);
      const totalBoys = demos.reduce((a, r) => a + (r.boys || 0), 0);
      const totalStudents = totalGirls + totalBoys;
      const totalTeachers = staffSnap.docs.filter((d) => d.data().category === 'teacher').length;
      const infra = schoolProfile.infrastructure;

      const generated = [
        {
          id: 'sip_intro',
          sectionKey: 'introduction',
          titleNp: '१. विद्यालयको परिचय र पृष्ठभूमि (शिक्षा ऐन २०२८ अनुरूप)',
          titleEn: '1. Introduction & School Context',
          content: `${schoolProfile.schoolNameNp} (${schoolProfile.schoolNameEn}), IEMIS Code ${schoolProfile.iemisCode}, located at ${schoolProfile.palika} Ward ${schoolProfile.ward}, ${schoolProfile.district}, was established in ${schoolProfile.establishedYear}. This School Improvement Plan (SIP) for Academic Year ${schoolProfile.academicYearBs} (FY ${schoolProfile.fiscalYearBs}) is prepared in compliance with Nepal's Education Act 2028 and Education Regulations 2059.`,
          orderIndex: 1,
        },
        {
          id: 'sip_status',
          sectionKey: 'status',
          titleNp: '२. वर्तमान अवस्था, विद्यार्थी संख्या र भौतिक पूर्वाधार',
          titleEn: '2. Current Status & Gaps Analysis',
          content: `• Total Enrollment: ${totalStudents} students (Girls: ${totalGirls}, Boys: ${totalBoys}).\n• Teacher Darbandi Active Records: ${totalTeachers} teachers.\n• Physical Infrastructure: ${infra.rccBuildings} RCC + ${infra.semiPermanentBuildings} Semi-permanent buildings, ${infra.totalClassrooms} classrooms, ${infra.workingComputers} working computers, ${infra.smartBoardProjector} smart boards/projectors, ${infra.boysToilets} boys & ${infra.girlsToilets} girls toilets.\n• Facilities: Library (${infra.hasLibrary ? 'Yes' : 'Gap'}), Science Lab (${infra.hasScienceLab ? 'Yes' : 'Gap'}), Computer Lab (${infra.hasComputerLab ? 'Yes' : 'Gap'}), Internet (${infra.hasInternet ? 'Yes' : 'Gap'}), Menstrual Hygiene (${infra.menstrualHygiene ? 'Yes' : 'Gap'}), Disability-Friendly Ramps (${infra.disabilityFriendly ? 'Yes' : 'Gap'}).`,
          orderIndex: 2,
        },
        {
          id: 'sip_goals',
          sectionKey: 'goals',
          titleNp: '३. रणनीतिक लक्ष्य र उद्देश्यहरू',
          titleEn: '3. Goals & Strategic Objectives',
          content: `1. Maintain student daily attendance above 92% using live QR attendance monitoring.\n2. Increase average learning achievement across Basic & Secondary levels by 10% in Academic Year ${schoolProfile.academicYearBs}.\n3. Address identified infrastructure gaps including digital classrooms, safe drinking water, and inclusive WASH standards.\n4. Strengthen transparent coordination among Teachers, SMC, PTA, and Parents.`,
          orderIndex: 3,
        },
        {
          id: 'sip_monitoring',
          sectionKey: 'monitoring',
          titleNp: '४. अनुगमन तथा मूल्यांकन योजना',
          titleEn: '4. Monitoring & Evaluation Framework',
          content: `The Head Teacher (${schoolProfile.headTeacherName}), SMC, PTA, and Social Audit Committee will conduct quarterly reviews against the annual action indicators, QR attendance summaries, and examination outcomes. Final annual compliance reports will be submitted to ${schoolProfile.palika} Education Section.`,
          orderIndex: 4,
        },
      ];

      for (const sec of generated) {
        await setDoc(doc(db, 'sipPlans', sec.id), {
          ...sec,
          isFinalized: false,
          academicYearBs: schoolProfile.academicYearBs,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      notify('SIP drafted dynamically from your live Profile, Student Demographics & Teacher data.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sipPlans');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSec) return;
    try {
      await updateDoc(doc(db, 'sipPlans', editingSec.id), {
        titleNp: secForm.titleNp.trim(),
        titleEn: secForm.titleEn.trim(),
        content: secForm.content,
        academicYearBs: schoolProfile.academicYearBs,
        updatedAt: serverTimestamp(),
      });
      setEditingSec(null);
      notify('SIP section saved.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sipPlans/${editingSec.id}`);
    }
  };

  const handleSaveAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      if (editingAction) {
        await updateDoc(doc(db, 'sipActions', editingAction.id), {
          pillar: actForm.pillar.trim(),
          activity: actForm.activity.trim(),
          indicator: actForm.indicator.trim(),
          timeline: actForm.timeline.trim(),
          responsible: actForm.responsible.trim(),
          budgetNpr: Number(actForm.budgetNpr) || 0,
          fundingSource: actForm.fundingSource.trim(),
          status: actForm.status,
          updatedAt: serverTimestamp(),
        });
        notify('Action plan row updated.', 'success');
      } else {
        const id = generateDocId('sipact');
        await setDoc(doc(db, 'sipActions', id), {
          pillar: actForm.pillar.trim(),
          activity: actForm.activity.trim(),
          indicator: actForm.indicator.trim(),
          timeline: actForm.timeline.trim(),
          responsible: actForm.responsible.trim(),
          budgetNpr: Number(actForm.budgetNpr) || 0,
          fundingSource: actForm.fundingSource.trim(),
          status: actForm.status,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify('Action plan row added.', 'success');
      }
      setEditingAction(null);
      setShowActionForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sipActions');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.kind === 'section') {
        const s = deleteTarget.item as SipSection;
        await softDeleteToTrash({
          originalCollection: 'sipPlans',
          originalDocId: s.id,
          moduleName: 'Module 3 · SIP Section',
          recordLabel: s.titleEn,
          snapshotData: s as unknown as Record<string, unknown>,
        });
      } else {
        const a = deleteTarget.item as SipAction;
        await softDeleteToTrash({
          originalCollection: 'sipActions',
          originalDocId: a.id,
          moduleName: 'Module 3 · SIP Action Plan',
          recordLabel: a.activity,
          snapshotData: a as unknown as Record<string, unknown>,
        });
      }
      notify('Moved to Developer Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const totalBudget = actions.reduce((acc, a) => acc + (Number(a.budgetNpr) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs text-slate-500">Module 3 · शिक्षा ऐन २०२८ / नियमावली २०५९ अनुरूप</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Auto School Improvement Plan (SIP)
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print SIP
          </button>
          {isStaff && (
            <button
              onClick={() => void handleAutoGenerateSip()}
              disabled={generating}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-sm font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Generating...' : 'Auto-Generate from Live Data'}
            </button>
          )}
        </div>
      </div>

      <ModuleAccessToggleBar moduleKey="sip" />

      {/* Print Header */}
      <div className="print-only text-center pb-4 border-b-2 border-[#0f2744] mb-6">
        <h2 className="text-xl font-bold font-devanagari">{schoolProfile.schoolNameNp}</h2>
        <p className="text-sm font-semibold">{schoolProfile.schoolNameEn}</p>
        <p className="text-xs">School Improvement Plan (विद्यालय सुधार योजना) · AY {schoolProfile.academicYearBs} · FY {schoolProfile.fiscalYearBs}</p>
      </div>

      {/* Narrative Sections */}
      <div className="space-y-4">
        {sections.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No SIP sections generated yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Click &ldquo;Auto-Generate from Live Data&rdquo; to build an Education Act 2028 compliant plan from your School Profile, Demographics, and Teacher records.
            </p>
          </div>
        ) : (
          sections.map((sec) => (
            <section key={sec.id} className="bg-white border border-slate-200 rounded-xl p-6 print-break-inside-avoid">
              {editingSec?.id === sec.id ? (
                <form onSubmit={(e) => void handleSaveSection(e)} className="space-y-3 no-print">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      required
                      value={secForm.titleNp}
                      onChange={(e) => setSecForm({ ...secForm, titleNp: e.target.value })}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
                      placeholder="Nepali Title"
                    />
                    <input
                      required
                      value={secForm.titleEn}
                      onChange={(e) => setSecForm({ ...secForm, titleEn: e.target.value })}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      placeholder="English Title"
                    />
                  </div>
                  <textarea
                    rows={5}
                    required
                    value={secForm.content}
                    onChange={(e) => setSecForm({ ...secForm, content: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg leading-relaxed"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingSec(null)}
                      className="px-3.5 py-1.5 text-xs font-medium bg-slate-100 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg"
                    >
                      Save Section
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 font-devanagari">{sec.titleNp}</h3>
                      <p className="text-xs text-slate-500">{sec.titleEn}</p>
                    </div>
                    {isStaff && (!sec.isFinalized || isDeveloper) && (
                      <div className="flex items-center gap-1.5 no-print shrink-0">
                        <button
                          onClick={() => {
                            setEditingSec(sec);
                            setSecForm({ titleNp: sec.titleNp, titleEn: sec.titleEn, content: sec.content });
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                          title="Edit section"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeleteTarget({ kind: 'section', item: sec })}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                          title="Delete section"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                    {sec.content}
                  </p>
                </>
              )}
            </section>
          ))
        )}
      </div>

      {/* Annual Action Plan & Budget Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Annual Action Plan & Budget Table</h2>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
              FY {schoolProfile.fiscalYearBs} · Total Planned Budget:{' '}
              <span className="font-semibold text-slate-900">NPR {totalBudget.toLocaleString()}</span>
            </p>
          </div>
          {isStaff && (
            <button
              onClick={() => {
                setEditingAction(null);
                setActForm({
                  pillar: 'Quality Learning (गुणस्तरीय सिकाइ)',
                  activity: '',
                  indicator: '',
                  timeline: `Shrawan – Chaitra ${schoolProfile.academicYearBs}`,
                  responsible: '',
                  budgetNpr: 50000,
                  fundingSource: 'Palika Conditional Grant',
                  status: 'Planned',
                });
                setShowActionForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white text-xs font-semibold no-print whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Budget Row
            </button>
          )}
        </div>

        {showActionForm && (
          <form onSubmit={(e) => void handleSaveAction(e)} className="p-6 bg-slate-50 border-b border-slate-200 space-y-4 no-print">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                required
                placeholder="Pillar / Area"
                value={actForm.pillar}
                onChange={(e) => setActForm({ ...actForm, pillar: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
              <input
                required
                placeholder="Activity / Program"
                value={actForm.activity}
                onChange={(e) => setActForm({ ...actForm, activity: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
              <input
                required
                placeholder="Success Indicator"
                value={actForm.indicator}
                onChange={(e) => setActForm({ ...actForm, indicator: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
              <input
                required
                placeholder="Timeline (e.g. Bhadra 2083)"
                value={actForm.timeline}
                onChange={(e) => setActForm({ ...actForm, timeline: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
              <input
                required
                placeholder="Responsible Person"
                value={actForm.responsible}
                onChange={(e) => setActForm({ ...actForm, responsible: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
              <input
                required
                type="number"
                min={0}
                placeholder="Budget (NPR)"
                value={actForm.budgetNpr}
                onChange={(e) => setActForm({ ...actForm, budgetNpr: Number(e.target.value) })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
              />
              <input
                required
                placeholder="Funding Source"
                value={actForm.fundingSource}
                onChange={(e) => setActForm({ ...actForm, fundingSource: e.target.value })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              />
              <select
                value={actForm.status}
                onChange={(e) => setActForm({ ...actForm, status: e.target.value as SipActionStatus })}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Planned">Planned</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowActionForm(false)}
                className="px-4 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold bg-[#9f1239] text-white rounded-lg"
              >
                {editingAction ? 'Update Row' : 'Save Row'}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Pillar</th>
                <th className="px-4 py-3 font-semibold">Activity</th>
                <th className="px-4 py-3 font-semibold">Indicator</th>
                <th className="px-4 py-3 font-semibold">Timeline</th>
                <th className="px-4 py-3 font-semibold">Responsible</th>
                <th className="px-4 py-3 font-semibold text-right">Budget (NPR)</th>
                <th className="px-4 py-3 font-semibold">Source</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                {isStaff && <th className="px-4 py-3 font-semibold text-right no-print">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {actions.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{row.pillar}</td>
                  <td className="px-4 py-3 text-slate-700">{row.activity}</td>
                  <td className="px-4 py-3 text-slate-600">{row.indicator}</td>
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{row.timeline}</td>
                  <td className="px-4 py-3 text-slate-600">{row.responsible}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-slate-900">
                    {Number(row.budgetNpr).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.fundingSource}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold ${
                        row.status === 'Completed'
                          ? 'text-emerald-700'
                          : row.status === 'In Progress'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  {isStaff && (
                    <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                      <button
                        onClick={() => {
                          setEditingAction(row);
                          setActForm({
                            pillar: row.pillar,
                            activity: row.activity,
                            indicator: row.indicator,
                            timeline: row.timeline,
                            responsible: row.responsible,
                            budgetNpr: row.budgetNpr,
                            fundingSource: row.fundingSource,
                            status: row.status,
                          });
                          setShowActionForm(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                        title="Edit row"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget({ kind: 'action', item: row })}
                        className="p-1.5 text-slate-500 hover:text-rose-700 rounded"
                        title="Delete row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {actions.length > 0 && (
                <tr className="bg-slate-50 font-bold text-slate-900">
                  <td colSpan={5} className="px-4 py-3 text-right">
                    Total Planned Budget
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    NPR {totalBudget.toLocaleString()}
                  </td>
                  <td colSpan={isStaff ? 3 : 2}></td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move SIP Item to Developer Trash Bin?"
        description="This item will be soft-deleted to Layer 1 Trash Bin and can be restored with one click."
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
