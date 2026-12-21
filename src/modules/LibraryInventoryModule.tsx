import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Boxes,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ModuleAccessToggleBar } from '../components/ModuleAccessToggleBar';
import { usePortal } from '../context/PortalContext';
import { generateDocId, handleFirestoreError, OperationType, schoolCol, schoolDoc } from '../lib/firebase';
import { limit } from '../lib/utils';
import { InventoryItem, LibraryBook, LibraryLoan } from '../types/portal';

export function LibraryInventoryModule() {
  const { user, isStaff, canViewLibrary, schoolProfile, notify } = usePortal();

  const [tab, setTab] = useState<'books' | 'loans' | 'inventory'>('books');
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [loans, setLoans] = useState<LibraryLoan[]>([]);
  const [items, setItems] = useState<InventoryItem[]>([]);

  // Book modal
  const [bookModal, setBookModal] = useState(false);
  const [bCode, setBCode] = useState('');
  const [bTitle, setBTitle] = useState('');
  const [bAuthor, setBAuthor] = useState('');
  const [bCategory, setBCategory] = useState('पाठ्यपुस्तक (Textbook)');
  const [bCopies, setBCopies] = useState('5');
  const [bShelf, setBShelf] = useState('Rack A-1');

  // Issue loan modal
  const [loanModal, setLoanModal] = useState(false);
  const [lBookId, setLBookId] = useState('');
  const [lBorrower, setLBorrower] = useState('');
  const [lRole, setLRole] = useState('विद्यार्थी (Student)');
  const [lIssueDate, setLIssueDate] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [lDueDate, setLDueDate] = useState(`${schoolProfile.currentYearBs || '2083'}-01-15`);

  // Inventory modal
  const [invModal, setInvModal] = useState(false);
  const [iCode, setICode] = useState('');
  const [iName, setIName] = useState('');
  const [iCategory, setICategory] = useState('फर्निचर (Furniture)');
  const [iUnit, setIUnit] = useState('थान (Pcs)');
  const [iQty, setIQty] = useState('1');
  const [iVal, setIVal] = useState('0');
  const [iCondition, setICondition] = useState<'good' | 'fair' | 'damaged'>('good');
  const [iLocation, setILocation] = useState('Store Room');

  useEffect(() => {
    if (!canViewLibrary) {
      setBooks([]);
      setItems([]);
      setLoans([]);
      return;
    }
    const u1 = onSnapshot(
      query(schoolCol('libraryBooks'), where('visibility', '==', 'school'), limit(300)),
      (snap) => setBooks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryBook, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'libraryBooks')
    );
    const u2 = onSnapshot(
      query(schoolCol('inventoryItems'), where('visibility', '==', 'school'), limit(300)),
      (snap) => setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryItem, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'inventoryItems')
    );
    let u3 = () => {};
    if (isStaff) {
      u3 = onSnapshot(
        query(schoolCol('libraryLoans'), where('visibility', '==', 'school'), limit(300)),
        (snap) => setLoans(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LibraryLoan, 'id'>) }))),
        (err) => handleFirestoreError(err, OperationType.LIST, 'libraryLoans')
      );
    } else {
      setLoans([]);
    }
    return () => {
      u1();
      u2();
      u3();
    };
  }, [canViewLibrary, isStaff]);

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !bTitle.trim()) return;
    const copies = Math.max(1, Number(bCopies) || 1);
    try {
      const id = generateDocId('book');
      await setDoc(schoolDoc('libraryBooks', id), {
        bookCode: bCode.trim() || `BK-${String(books.length + 1).padStart(3, '0')}`,
        title: bTitle.trim().slice(0, 200),
        author: bAuthor.trim().slice(0, 140),
        category: bCategory.trim().slice(0, 80),
        totalCopies: copies,
        availableCopies: copies,
        shelfLocation: bShelf.trim().slice(0, 60),
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setBookModal(false);
      setBCode('');
      setBTitle('');
      setBAuthor('');
      notify('किताब पुस्तकालयमा थपियो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'libraryBooks');
    }
  };

  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !lBookId || !lBorrower.trim()) return;
    const book = books.find((b) => b.id === lBookId);
    if (!book || book.availableCopies <= 0) {
      notify('यो किताब अहिले स्टकमा उपलब्ध छैन।', 'error');
      return;
    }
    try {
      const id = generateDocId('loan');
      await setDoc(schoolDoc('libraryLoans', id), {
        bookId: book.id,
        bookTitle: book.title,
        borrowerName: lBorrower.trim().slice(0, 160),
        borrowerRole: lRole,
        issueDateBs: lIssueDate.trim(),
        dueDateBs: lDueDate.trim(),
        returnDateBs: '',
        status: 'issued',
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(schoolDoc('libraryBooks', book.id), {
        availableCopies: Math.max(0, book.availableCopies - 1),
        updatedAt: serverTimestamp(),
      });
      setLoanModal(false);
      setLBorrower('');
      notify('किताब जारी (Issue) गरियो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'libraryLoans');
    }
  };

  const handleReturnLoan = async (loan: LibraryLoan) => {
    try {
      await updateDoc(schoolDoc('libraryLoans', loan.id), {
        status: 'returned',
        returnDateBs: `${schoolProfile.currentYearBs || '2083'}`,
        updatedAt: serverTimestamp(),
      });
      const book = books.find((b) => b.id === loan.bookId);
      if (book) {
        await updateDoc(schoolDoc('libraryBooks', book.id), {
          availableCopies: Math.min(book.totalCopies, book.availableCopies + 1),
          updatedAt: serverTimestamp(),
        });
      }
      notify('किताब फिर्ता (Return) गरियो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `libraryLoans/${loan.id}`);
    }
  };

  const handleSaveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !iName.trim()) return;
    try {
      const id = generateDocId('inv');
      await setDoc(schoolDoc('inventoryItems', id), {
        itemCode: iCode.trim() || `JN-${String(items.length + 1).padStart(3, '0')}`,
        name: iName.trim().slice(0, 200),
        category: iCategory.trim().slice(0, 80),
        unit: iUnit.trim().slice(0, 40),
        quantity: Math.max(0, Number(iQty) || 0),
        unitValueNpr: Math.max(0, Number(iVal) || 0),
        condition: iCondition,
        location: iLocation.trim().slice(0, 120),
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInvModal(false);
      setICode('');
      setIName('');
      notify('जिन्सी सामग्री सेभ गरियो।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'inventoryItems');
    }
  };

  const totalInvValue = items.reduce((sum, it) => sum + it.quantity * it.unitValueNpr, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            पुस्तकालय र सामग्री भण्डार (Library & Inventory)
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            किताब लिने–फिर्ता गर्ने रेकर्ड, ल्याब/खेलकुद/फर्निचर स्टक र जिन्सी खाता
          </p>
        </div>
        {isStaff && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBookModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" /> किताब थप्नुहोस्
            </button>
            <button
              type="button"
              onClick={() => {
                setLBookId(books.find((b) => b.availableCopies > 0)?.id || '');
                setLoanModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-amber-600 text-white rounded-lg cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" /> किताब जारी (Issue)
            </button>
            <button
              type="button"
              onClick={() => setInvModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer"
            >
              <Boxes className="w-4 h-4" /> जिन्सी थप्नुहोस्
            </button>
          </div>
        )}
      </div>

      <ModuleAccessToggleBar moduleKey="library" />

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">कुल किताब शीर्षक</p>
          <p className="text-xl font-bold text-[#0f2744] tabular-nums">{books.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">जारी किताब (Issued)</p>
          <p className="text-xl font-bold text-amber-700 tabular-nums">
            {loans.filter((l) => l.status === 'issued').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 font-devanagari">जिन्सी अनुमानित मूल्य</p>
          <p className="text-xl font-bold text-emerald-700 tabular-nums">
            Rs. {totalInvValue.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab('books')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
            tab === 'books' ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> किताब सूची ({books.length})
        </button>
        {isStaff && (
          <button
            type="button"
            onClick={() => setTab('loans')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
              tab === 'loans' ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> लिने–फिर्ता ({loans.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('inventory')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg font-devanagari cursor-pointer ${
            tab === 'inventory' ? 'bg-[#0f2744] text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" /> जिन्सी खाता ({items.length})
        </button>
      </div>

      {tab === 'books' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">कोड</th>
                  <th className="px-4 py-3 font-semibold">किताबको नाम / लेखक</th>
                  <th className="px-4 py-3 font-semibold">वर्ग / र्याक</th>
                  <th className="px-4 py-3 font-semibold text-center">उपलब्ध / जम्मा</th>
                  {isStaff && <th className="px-4 py-3 font-semibold text-right">कार्य</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {books.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      पुस्तकालयमा किताब थपिएको छैन।
                    </td>
                  </tr>
                ) : (
                  books.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{b.bookCode}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 font-devanagari">{b.title}</p>
                        <p className="text-xs text-slate-500">{b.author}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <div>{b.category}</div>
                        <div className="text-slate-400">{b.shelfLocation}</div>
                      </td>
                      <td className="px-4 py-3 text-center font-bold tabular-nums">
                        <span className={b.availableCopies > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {b.availableCopies}
                        </span>{' '}
                        / {b.totalCopies}
                      </td>
                      {isStaff && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void deleteDoc(schoolDoc('libraryBooks', b.id))}
                            className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'loans' && isStaff && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">किताब</th>
                  <th className="px-4 py-3 font-semibold">लग्ने व्यक्ति</th>
                  <th className="px-4 py-3 font-semibold">मिति (जारी / म्याद)</th>
                  <th className="px-4 py-3 font-semibold">अवस्था</th>
                  <th className="px-4 py-3 font-semibold text-right">कार्य</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      कुनै किताब जारी गरिएको छैन।
                    </td>
                  </tr>
                ) : (
                  loans.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900 font-devanagari">{l.bookTitle}</td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-800">{l.borrowerName}</p>
                        <p className="text-slate-500">{l.borrowerRole}</p>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {l.issueDateBs} → {l.dueDateBs}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold">
                        <span className={l.status === 'returned' ? 'text-emerald-700' : 'text-amber-700'}>
                          {l.status === 'returned' ? 'फिर्ता भयो' : 'जारी'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {l.status === 'issued' && (
                          <button
                            type="button"
                            onClick={() => void handleReturnLoan(l)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 rounded cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> फिर्ता लिनुहोस्
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'inventory' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">कोड</th>
                  <th className="px-4 py-3 font-semibold">सामग्री / वर्ग</th>
                  <th className="px-4 py-3 font-semibold">स्थान</th>
                  <th className="px-4 py-3 font-semibold text-center">परिमाण</th>
                  <th className="px-4 py-3 font-semibold text-right">कुल मूल्य</th>
                  <th className="px-4 py-3 font-semibold">अवस्था</th>
                  {isStaff && <th className="px-4 py-3 font-semibold text-right">कार्य</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-500">
                      जिन्सी सामग्री थपिएको छैन।
                    </td>
                  </tr>
                ) : (
                  items.map((it) => (
                    <tr key={it.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{it.itemCode}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 font-devanagari">{it.name}</p>
                        <p className="text-xs text-slate-500">{it.category}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{it.location}</td>
                      <td className="px-4 py-3 text-center text-xs font-bold tabular-nums">
                        {it.quantity} {it.unit}
                      </td>
                      <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums">
                        Rs. {(it.quantity * it.unitValueNpr).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold capitalize">
                        <span
                          className={
                            it.condition === 'good'
                              ? 'text-emerald-700'
                              : it.condition === 'fair'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                          }
                        >
                          {it.condition === 'good' ? 'राम्रो' : it.condition === 'fair' ? 'सामान्य' : 'बिग्रेको'}
                        </span>
                      </td>
                      {isStaff && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void deleteDoc(schoolDoc('inventoryItems', it.id))}
                            className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Book Modal */}
      {bookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSaveBook(e)} className="w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#0f2744] font-devanagari">नयाँ किताब थप्नुहोस्</h3>
              <button type="button" onClick={() => setBookModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="किताबको नाम *" value={bTitle} onChange={(e) => setBTitle(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <input placeholder="लेखक (Author)" value={bAuthor} onChange={(e) => setBAuthor(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="कोड (BK-001)" value={bCode} onChange={(e) => setBCode(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              <input type="number" min={1} placeholder="प्रति संख्या" value={bCopies} onChange={(e) => setBCopies(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              <input placeholder="वर्ग" value={bCategory} onChange={(e) => setBCategory(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              <input placeholder="र्याक / स्थान" value={bShelf} onChange={(e) => setBShelf(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer">Save Book</button>
            </div>
          </form>
        </div>
      )}

      {/* Loan Modal */}
      {loanModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleIssueBook(e)} className="w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-amber-800 font-devanagari">किताब जारी (Issue)</h3>
              <button type="button" onClick={() => setLoanModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <select required value={lBookId} onChange={(e) => setLBookId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="">-- किताब छान्नुहोस् --</option>
              {books.filter((b) => b.availableCopies > 0).map((b) => (
                <option key={b.id} value={b.id}>{b.title} ({b.availableCopies} उपलब्ध)</option>
              ))}
            </select>
            <input required placeholder="लग्ने विद्यार्थी / शिक्षकको नाम *" value={lBorrower} onChange={(e) => setLBorrower(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <input placeholder="भूमिका / कक्षा" value={lRole} onChange={(e) => setLRole(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="जारी मिति" value={lIssueDate} onChange={(e) => setLIssueDate(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              <input placeholder="फिर्ता म्याद" value={lDueDate} onChange={(e) => setLDueDate(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLoanModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-amber-600 text-white rounded-lg cursor-pointer">Issue Book</button>
            </div>
          </form>
        </div>
      )}

      {/* Inventory Modal */}
      {invModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleSaveInv(e)} className="w-full max-w-md bg-white rounded-xl p-6 shadow-xl space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold text-[#9f1239] font-devanagari">जिन्सी सामग्री थप्नुहोस्</h3>
              <button type="button" onClick={() => setInvModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder="सामग्रीको नाम *" value={iName} onChange={(e) => setIName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="कोड (JN-001)" value={iCode} onChange={(e) => setICode(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              <input placeholder="वर्ग (ल्याब/खेलकुद/फर्निचर)" value={iCategory} onChange={(e) => setICategory(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari" />
              <input type="number" min={0} placeholder="संख्या" value={iQty} onChange={(e) => setIQty(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              <input placeholder="इकाई (थान/सेट)" value={iUnit} onChange={(e) => setIUnit(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <input type="number" min={0} placeholder="प्रति एकाइ मूल्य (NPR)" value={iVal} onChange={(e) => setIVal(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums" />
              <select value={iCondition} onChange={(e) => setICondition(e.target.value as 'good' | 'fair' | 'damaged')} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="good">राम्रो (Good)</option>
                <option value="fair">सामान्य (Fair)</option>
                <option value="damaged">बिग्रेको (Damaged)</option>
              </select>
            </div>
            <input placeholder="स्थान (Lab / Store / Room)" value={iLocation} onChange={(e) => setILocation(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setInvModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" className="px-5 py-2 text-sm font-semibold bg-[#9f1239] text-white rounded-lg cursor-pointer">Save Item</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
