import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  BookOpen,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BS_MONTHS, GRADE_LEVELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { limit } from '../lib/utils';
import {
  FeePaymentMethod,
  FeePaymentStatus,
  FeeRecord,
  LedgerEntry,
} from '../types/portal';

export function FeesAccountingModule() {
  const { user, isStaff, schoolProfile, notify } = usePortal();

  const [tab, setTab] = useState<'fees' | 'dues' | 'ledger'>('fees');
  const [feeRecords, setFeeRecords] = useState<FeeRecord[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);

  // Fee Form Modal
  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [grade, setGrade] = useState(GRADE_LEVELS[0]);
  const [monthBs, setMonthBs] = useState(BS_MONTHS[0].split(' ')[0]);
  const [feeType, setFeeType] = useState('मासिक शुल्क (Monthly Fee)');
  const [totalAmount, setTotalAmount] = useState('1500');
  const [paidAmount, setPaidAmount] = useState('1500');
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>('cash');
  const [paidDateBs, setPaidDateBs] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [notes, setNotes] = useState('');
  const [savingFee, setSavingFee] = useState(false);

  // Printable Receipt
  const [receiptRecord, setReceiptRecord] = useState<FeeRecord | null>(null);

  // Ledger Form Modal
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<'income' | 'expense'>('income');
  const [lDateBs, setLDateBs] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [lCategory, setLCategory] = useState('शुल्क आम्दानी (Fee Income)');
  const [lParticulars, setLParticulars] = useState('');
  const [lVoucherNo, setLVoucherNo] = useState('');
  const [lAmount, setLAmount] = useState('');
  const [savingLedger, setSavingLedger] = useState(false);

  useEffect(() => {
    if (!isStaff) return;
    const u1 = onSnapshot(
      query(collection(db, 'feeRecords'), where('visibility', '==', 'school'), limit(300)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeeRecord, 'id'>) }));
        items.sort((a, b) => (b.receiptNo || '').localeCompare(a.receiptNo || ''));
        setFeeRecords(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'feeRecords')
    );

    const u2 = onSnapshot(
      query(collection(db, 'ledgerEntries'), where('visibility', '==', 'school'), limit(300)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) }));
        items.sort((a, b) => (b.dateBs || '').localeCompare(a.dateBs || ''));
        setLedger(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'ledgerEntries')
    );

    return () => {
      u1();
      u2();
    };
  }, [isStaff]);

  const dueRecords = useMemo(
    () => feeRecords.filter((f) => f.dueAmount > 0 || f.status !== 'paid'),
    [feeRecords]
  );

  const totals = useMemo(() => {
    const collected = feeRecords.reduce((s, r) => s + (r.paidAmount || 0), 0);
    const due = feeRecords.reduce((s, r) => s + (r.dueAmount || 0), 0);
    const income = ledger
      .filter((e) => e.entryType === 'income')
      .reduce((s, e) => s + (e.amount || 0), 0);
    const expense = ledger
      .filter((e) => e.entryType === 'expense')
      .reduce((s, e) => s + (e.amount || 0), 0);
    return { collected, due, income, expense, balance: income - expense };
  }, [feeRecords, ledger]);

  if (!isStaff) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <Banknote className="w-10 h-10 text-slate-300 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900 font-devanagari">
          शुल्क र हिसाबकिताब (Staff Access Only)
        </h2>
        <p className="text-sm text-slate-600">
          यो खण्ड शिक्षक तथा विद्यालय प्रशासनका लागि मात्र उपलब्ध छ।
        </p>
      </div>
    );
  }

  const handleSaveFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !studentName.trim()) return;
    const tot = Math.max(0, Number(totalAmount) || 0);
    const paid = Math.max(0, Math.min(tot, Number(paidAmount) || 0));
    const due = Math.max(0, tot - paid);
    const status: FeePaymentStatus = due === 0 ? 'paid' : paid > 0 ? 'partial' : 'due';

    setSavingFee(true);
    try {
      const id = generateDocId('fee');
      const receiptNo = `RCP-${String(feeRecords.length + 1).padStart(4, '0')}`;
      const newRec: Omit<FeeRecord, 'id'> = {
        receiptNo,
        studentName: studentName.trim().slice(0, 160),
        grade,
        monthBs,
        feeType: feeType.trim().slice(0, 120),
        totalAmount: tot,
        paidAmount: paid,
        dueAmount: due,
        status,
        paymentMethod,
        paidDateBs: paidDateBs.trim(),
        notes: notes.trim().slice(0, 400),
        createdBy: user.uid,
        visibility: 'school',
      };
      await setDoc(doc(db, 'feeRecords', id), {
        ...newRec,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeeModalOpen(false);
      setStudentName('');
      setNotes('');
      setReceiptRecord({ id, ...newRec });
      notify('शुल्क रेकर्ड सेभ भयो — रसिद तयार छ।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'feeRecords');
    } finally {
      setSavingFee(false);
    }
  };

  const handleMarkPaid = async (rec: FeeRecord) => {
    try {
      await updateDoc(doc(db, 'feeRecords', rec.id), {
        paidAmount: rec.totalAmount,
        dueAmount: 0,
        status: 'paid',
        updatedAt: serverTimestamp(),
      });
      notify(`${rec.studentName} को बक्यौता चुक्ता गरियो।`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `feeRecords/${rec.id}`);
    }
  };

  const handleDeleteFee = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'feeRecords', id));
      notify('शुल्क रेकर्ड हटाइयो।', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `feeRecords/${id}`);
    }
  };

  const handleSaveLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !lParticulars.trim()) return;
    const amt = Math.max(0, Number(lAmount) || 0);
    setSavingLedger(true);
    try {
      const id = generateDocId('led');
      await setDoc(doc(db, 'ledgerEntries', id), {
        entryType,
        dateBs: lDateBs.trim(),
        category: lCategory.trim().slice(0, 120),
        particulars: lParticulars.trim().slice(0, 240),
        voucherNo: lVoucherNo.trim().slice(0, 60),
        amount: amt,
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setLedgerModalOpen(false);
      setLParticulars('');
      setLVoucherNo('');
      setLAmount('');
      notify('लेजर प्रविष्टि सेभ भयो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'ledgerEntries');
    } finally {
      setSavingLedger(false);
    }
  };

  const handleDeleteLedger = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'ledgerEntries', id));
      notify('लेजर प्रविष्टि हटाइयो।', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `ledgerEntries/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            शुल्क र हिसाबकिताब (Fee & Accounting)
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            मासिक शुल्क, रसिद प्रिन्ट, बक्यौता सूची र विद्यालयको आय–व्यय लेजर
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFeeModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" /> शुल्क / रसिद थप्नुहोस्
          </button>
          <button
            type="button"
            onClick={() => setLedgerModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer"
          >
            <BookOpen className="w-4 h-4" /> आय–व्यय थप्नुहोस्
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">उठेको शुल्क (Collected)</p>
          <p className="text-xl font-bold text-emerald-700 tabular-nums mt-1">
            Rs. {totals.collected.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">बाँकी बक्यौता (Due)</p>
          <p className="text-xl font-bold text-rose-700 tabular-nums mt-1">
            Rs. {totals.due.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">लेजर आम्दानी / खर्च</p>
          <p className="text-sm font-bold text-slate-800 tabular-nums mt-1">
            +{totals.income.toLocaleString()} / -{totals.expense.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">शुद्ध बचत (Balance)</p>
          <p
            className={`text-xl font-bold tabular-nums mt-1 ${
              totals.balance >= 0 ? 'text-[#0f2744]' : 'text-rose-700'
            }`}
          >
            Rs. {totals.balance.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 no-print">
        {[
          { id: 'fees' as const, label: `सबै शुल्क र रसिद (${feeRecords.length})` },
          { id: 'dues' as const, label: `बक्यौता सूची (${dueRecords.length})` },
          { id: 'ledger' as const, label: `आय–व्यय लेजर (${ledger.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
              tab === t.id
                ? 'bg-[#0f2744] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Fees & Dues Table */}
      {(tab === 'fees' || tab === 'dues') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">रसिद नं.</th>
                  <th className="px-4 py-3 font-semibold">विद्यार्थी / कक्षा</th>
                  <th className="px-4 py-3 font-semibold">महिना / शीर्षक</th>
                  <th className="px-4 py-3 font-semibold text-right">जम्मा</th>
                  <th className="px-4 py-3 font-semibold text-right">तिरेको</th>
                  <th className="px-4 py-3 font-semibold text-right">बाँकी</th>
                  <th className="px-4 py-3 font-semibold">अवस्था</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(tab === 'fees' ? feeRecords : dueRecords).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-xs">
                      कुनै रेकर्ड छैन।
                    </td>
                  </tr>
                ) : (
                  (tab === 'fees' ? feeRecords : dueRecords).map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f2744]">
                        {rec.receiptNo}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 font-devanagari">{rec.studentName}</p>
                        <p className="text-xs text-slate-500">{rec.grade}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium text-slate-800 font-devanagari">{rec.monthBs}</p>
                        <p className="text-slate-500">{rec.feeType}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">Rs. {rec.totalAmount.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-semibold">
                        Rs. {rec.paidAmount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-rose-700 font-semibold">
                        Rs. {rec.dueAmount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold">
                        <span
                          className={
                            rec.status === 'paid'
                              ? 'text-emerald-700'
                              : rec.status === 'partial'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }
                        >
                          {rec.status === 'paid' ? 'चुक्ता' : rec.status === 'partial' ? 'आंशिक' : 'बाँकी'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setReceiptRecord(rec)}
                          className="p-1.5 text-slate-600 hover:text-[#0f2744] hover:bg-slate-100 rounded cursor-pointer"
                          title="Print Receipt"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {rec.dueAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleMarkPaid(rec)}
                            className="px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 rounded cursor-pointer"
                          >
                            चुक्ता
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteFee(rec.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Income & Expense Ledger */}
      {tab === 'ledger' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">मिति</th>
                  <th className="px-4 py-3 font-semibold">प्रकार</th>
                  <th className="px-4 py-3 font-semibold">विवरण / शीर्षक</th>
                  <th className="px-4 py-3 font-semibold">भौचर नं.</th>
                  <th className="px-4 py-3 font-semibold text-right">रकम (NPR)</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500 text-xs">
                      आय–व्यय प्रविष्टि थपिएको छैन।
                    </td>
                  </tr>
                ) : (
                  ledger.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-xs tabular-nums">{e.dateBs}</td>
                      <td className="px-4 py-3 text-xs font-bold">
                        <span className={e.entryType === 'income' ? 'text-emerald-700' : 'text-rose-700'}>
                          {e.entryType === 'income' ? 'आम्दानी' : 'खर्च'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 font-devanagari">{e.particulars}</p>
                        <p className="text-xs text-slate-500">{e.category}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{e.voucherNo || '—'}</td>
                      <td
                        className={`px-4 py-3 text-right font-bold tabular-nums ${
                          e.entryType === 'income' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {e.entryType === 'income' ? '+' : '-'} Rs. {e.amount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteLedger(e.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Printable Official Fee Receipt Modal */}
      {receiptRecord && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between no-print">
              <span className="text-xs font-bold text-slate-500">आधिकारिक शुल्क रसिद (Receipt)</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptRecord(null)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="border-2 border-[#0f2744] rounded-lg p-5 space-y-4 font-devanagari">
              <div className="text-center border-b border-slate-300 pb-3">
                <h2 className="text-lg font-bold text-[#0f2744]">{schoolProfile.schoolNameNp}</h2>
                <p className="text-xs text-slate-600">
                  {schoolProfile.palika} - {schoolProfile.ward}, {schoolProfile.district} · IEMIS {schoolProfile.iemisCode}
                </p>
                <p className="text-xs font-bold text-[#9f1239] mt-1">आधिकारिक शुल्क रसिद (FEE RECEIPT)</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <p><strong>रसिद नं.:</strong> <span className="font-mono">{receiptRecord.receiptNo}</span></p>
                <p className="text-right"><strong>मिति:</strong> {receiptRecord.paidDateBs}</p>
                <p><strong>विद्यार्थी:</strong> {receiptRecord.studentName}</p>
                <p className="text-right"><strong>कक्षा:</strong> {receiptRecord.grade}</p>
                <p><strong>महिना:</strong> {receiptRecord.monthBs}</p>
                <p className="text-right"><strong>भुक्तानी माध्यम:</strong> {receiptRecord.paymentMethod.toUpperCase()}</p>
              </div>
              <div className="border-t border-b border-slate-300 py-2 text-xs space-y-1">
                <div className="flex justify-between">
                  <span>{receiptRecord.feeType}</span>
                  <span className="tabular-nums font-semibold">Rs. {receiptRecord.totalAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-emerald-800">
                  <span>तिरेको रकम (Paid)</span>
                  <span className="tabular-nums font-bold">Rs. {receiptRecord.paidAmount.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-rose-800">
                  <span>बाँकी रकम (Due)</span>
                  <span className="tabular-nums font-bold">Rs. {receiptRecord.dueAmount.toLocaleString()}</span>
                </div>
              </div>
              <div className="pt-6 flex justify-between text-xs text-slate-700">
                <span className="border-t border-slate-400 pt-1 px-4">अभिभावक / विद्यार्थी</span>
                <span className="border-t border-slate-400 pt-1 px-4">लेखापाल / प्रधानाध्यापक</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Fee Modal */}
      {feeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => void handleSaveFee(e)}
            className="w-full max-w-lg bg-white rounded-xl p-6 shadow-xl space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#0f2744] font-devanagari">नयाँ शुल्क / रसिद प्रविष्टि</h3>
              <button type="button" onClick={() => setFeeModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">विद्यार्थीको नाम *</label>
                <input required value={studentName} onChange={(e) => setStudentName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">कक्षा</label>
                <select value={grade} onChange={(e) => setGrade(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {GRADE_LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">महिना</label>
                <select value={monthBs} onChange={(e) => setMonthBs(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  {BS_MONTHS.map((m) => { const s = m.split(' ')[0]; return <option key={s} value={s}>{s}</option>; })}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">शुल्क शीर्षक</label>
                <input value={feeType} onChange={(e) => setFeeType(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">जम्मा रकम (NPR) *</label>
                <input required type="number" min={0} value={totalAmount} onChange={(e) => setTotalAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">तिरेको रकम (NPR) *</label>
                <input required type="number" min={0} value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">भुक्तानी माध्यम</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as FeePaymentMethod)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="cash">Cash (नगद)</option>
                  <option value="esewa">eSewa</option>
                  <option value="khalti">Khalti</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">मिति (BS)</label>
                <input value={paidDateBs} onChange={(e) => setPaidDateBs(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFeeModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingFee} className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg disabled:opacity-50 cursor-pointer">
                {savingFee ? 'Saving...' : 'Save & View Receipt'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Ledger Modal */}
      {ledgerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => void handleSaveLedger(e)}
            className="w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-4"
          >
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#9f1239] font-devanagari">आय–व्यय लेजर प्रविष्टि</h3>
              <button type="button" onClick={() => setLedgerModalOpen(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">प्रकार</label>
                <select value={entryType} onChange={(e) => setEntryType(e.target.value as 'income' | 'expense')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                  <option value="income">आम्दानी (Income)</option>
                  <option value="expense">खर्च (Expense)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">मिति (BS)</label>
                <input value={lDateBs} onChange={(e) => setLDateBs(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">शीर्षक (Category)</label>
                <input value={lCategory} onChange={(e) => setLCategory(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">विवरण (Particulars) *</label>
                <input required value={lParticulars} onChange={(e) => setLParticulars(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">भौचर / बिल नं.</label>
                <input value={lVoucherNo} onChange={(e) => setLVoucherNo(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">रकम (NPR) *</label>
                <input required type="number" min={1} value={lAmount} onChange={(e) => setLAmount(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLedgerModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg cursor-pointer">Cancel</button>
              <button type="submit" disabled={savingLedger} className="px-5 py-2 text-sm font-semibold bg-[#9f1239] text-white rounded-lg disabled:opacity-50 cursor-pointer">
                {savingLedger ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
