import React, { useEffect, useState } from 'react';
import { Bell, Copy, Mail, MessageSquare, Send, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { GRADE_LEVELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { limit } from '../lib/utils';
import { ParentNotice, ParentNoticeCategory } from '../types/portal';

const CATEGORY_LABELS: Record<ParentNoticeCategory, { np: string; cls: string }> = {
  absent: { np: 'अनुपस्थित सूचना (Absent)', cls: 'bg-rose-100 text-rose-800' },
  exam: { np: 'परीक्षा तालिका (Exam)', cls: 'bg-sky-100 text-sky-900' },
  result: { np: 'नतिजा प्रकाशन (Result)', cls: 'bg-emerald-100 text-emerald-800' },
  meeting: { np: 'बैठक सूचना (Meeting)', cls: 'bg-amber-100 text-amber-900' },
  general: { np: 'सामान्य सूचना (Notice)', cls: 'bg-slate-100 text-slate-800' },
};

export function ParentNotificationsModule() {
  const { user, userProfile, isStaff, schoolProfile, notify } = usePortal();

  const [notices, setNotices] = useState<ParentNotice[]>([]);
  const [category, setCategory] = useState<ParentNoticeCategory>('general');
  const [targetAudience, setTargetAudience] = useState('सबै अभिभावक (All Parents)');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [dateBs, setDateBs] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return onSnapshot(
      query(collection(db, 'parentNotices'), where('visibility', '==', 'school'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ParentNotice, 'id'>) }));
        items.sort((a, b) => (b.dateBs || '').localeCompare(a.dateBs || ''));
        setNotices(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'parentNotices')
    );
  }, []);

  const handlePostNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isStaff || !title.trim() || !message.trim()) return;
    setSaving(true);
    try {
      const id = generateDocId('ntc');
      await setDoc(doc(db, 'parentNotices', id), {
        category,
        targetAudience: targetAudience.trim().slice(0, 120),
        title: title.trim().slice(0, 200),
        message: message.trim().slice(0, 3000),
        recipientPhone: recipientPhone.trim().slice(0, 40),
        recipientEmail: recipientEmail.trim().slice(0, 160),
        dateBs: dateBs.trim(),
        sentByName: userProfile?.displayName || 'School Staff',
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setMessage('');
      setRecipientPhone('');
      setRecipientEmail('');
      notify('सूचना पोर्टलमा प्रकाशित गरियो — तलबाट SMS/Email पठाउन सक्नुहुन्छ।', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'parentNotices');
    } finally {
      setSaving(false);
    }
  };

  const copyMessage = async (n: ParentNotice) => {
    try {
      await navigator.clipboard.writeText(`${n.title}\n\n${n.message}\n— ${schoolProfile.schoolNameNp}`);
      notify('सन्देश कपी भयो (WhatsApp / Viber / SMS मा पेस्ट गर्नुहोस्)।', 'success');
    } catch {
      notify('Copy failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 font-display flex items-center gap-2">
          <Bell className="w-6 h-6 text-[#9f1239]" />
          अभिभावक सूचना / SMS र Email अलर्ट
        </h1>
        <p className="text-sm text-slate-600 font-devanagari mt-0.5">
          अनुपस्थित विद्यार्थी, परीक्षा तालिका, नतिजा वा बैठकको सूचना पोर्टल, SMS र Email मार्फत पठाउनुहोस्।
        </p>
      </div>

      {isStaff && (
        <form
          onSubmit={(e) => void handlePostNotice(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-[#0f2744] font-devanagari">
            नयाँ सूचना / अलर्ट तयार गर्नुहोस्
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">सूचना प्रकार</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ParentNoticeCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {(Object.keys(CATEGORY_LABELS) as ParentNoticeCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_LABELS[k].np}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">लक्षित समूह</label>
              <select
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="सबै अभिभावक (All Parents)">सबै अभिभावक (All Parents)</option>
                <option value="व्यक्तिगत अभिभावक (Single Guardian)">व्यक्तिगत अभिभावक</option>
                {GRADE_LEVELS.map((g) => (
                  <option key={g} value={g}>{g} का अभिभावक</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">मिति (BS)</label>
              <input
                value={dateBs}
                onChange={(e) => setDateBs(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
          </div>

          <input
            required
            placeholder="सूचनाको शीर्षक (Title) *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
          />
          <textarea
            required
            rows={3}
            placeholder="सन्देश लेख्नुहोस्... (उदाहरण: आज तपाईंको बाबु/नानी कक्षामा अनुपस्थित हुनुहुन्छ।)"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              placeholder="अभिभावकको मोबाइल नं. (SMS का लागि ऐच्छिक)"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
            <input
              type="email"
              placeholder="अभिभावकको इमेल (Email का लागि ऐच्छिक)"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-[11px] text-slate-500 font-devanagari">
              * प्रकाशित सूचना सबै स्वीकृत अभिभावकले एपभित्र तुरुन्त देख्नेछन्; SMS/Email बटनले तपाईंको डिभाइसको SMS/Mail एप खोल्छ।
            </p>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[#9f1239] hover:bg-[#881337] text-white rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              {saving ? 'पठाउँदै...' : 'सूचना प्रकाशित गर्नुहोस्'}
            </button>
          </div>
        </form>
      )}

      {/* Notices Feed */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[#0f2744] font-devanagari">
          प्रकाशित सूचनाहरू ({notices.length})
        </h2>
        {notices.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500 font-devanagari">
            अहिलेसम्म कुनै सूचना प्रकाशित भएको छैन।
          </div>
        ) : (
          notices.map((n) => {
            const cat = CATEGORY_LABELS[n.category] || CATEGORY_LABELS.general;
            const smsBody = encodeURIComponent(`${n.title}\n${n.message}\n- ${schoolProfile.schoolNameNp}`);
            const mailSub = encodeURIComponent(n.title);
            const mailBody = encodeURIComponent(`${n.message}\n\n— ${schoolProfile.schoolNameNp}`);
            return (
              <div
                key={n.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 text-[11px] font-bold rounded font-devanagari ${cat.cls}`}>
                        {cat.np}
                      </span>
                      <span className="text-xs text-slate-500 font-devanagari">
                        {n.targetAudience} · {n.dateBs}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 font-devanagari">{n.title}</h3>
                  </div>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => void deleteDoc(doc(db, 'parentNotices', n.id))}
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-slate-700 whitespace-pre-line font-devanagari leading-relaxed">
                  {n.message}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400">प्रेषक: {n.sentByName}</span>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`sms:${n.recipientPhone || ''}?body=${smsBody}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 rounded-lg"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> SMS पठाउनुहोस्
                    </a>
                    <a
                      href={`mailto:${n.recipientEmail || ''}?subject=${mailSub}&body=${mailBody}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-sky-50 text-sky-900 hover:bg-sky-100 rounded-lg"
                    >
                      <Mail className="w-3.5 h-3.5" /> Email पठाउनुहोस्
                    </a>
                    <button
                      type="button"
                      onClick={() => void copyMessage(n)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
