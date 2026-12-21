import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Copy,
  Download,
  FileText,
  Mail,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { collection, deleteDoc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { GRADE_LEVELS, isDeveloperEmail, ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType, schoolCol, schoolDoc } from '../lib/firebase';
import { compressImageFile, limit } from '../lib/utils';
import {
  ParentNotice,
  ParentNoticeCategory,
  StaffRecord,
  UserProfile,
} from '../types/portal';

const CATEGORY_LABELS: Record<ParentNoticeCategory, { np: string; cls: string }> = {
  absent: { np: 'अनुपस्थित सूचना (Absent)', cls: 'bg-rose-100 text-rose-800' },
  exam: { np: 'परीक्षा तालिका (Exam)', cls: 'bg-sky-100 text-sky-900' },
  result: { np: 'नतिजा प्रकाशन (Result)', cls: 'bg-emerald-100 text-emerald-800' },
  meeting: { np: 'बैठक सूचना (Meeting)', cls: 'bg-amber-100 text-amber-900' },
  general: { np: 'बिदा / सामान्य सूचना (Notice)', cls: 'bg-slate-100 text-slate-800' },
};

const QUICK_TEMPLATES: Array<{
  label: string;
  category: ParentNoticeCategory;
  title: string;
  message: string;
}> = [
  {
    label: 'परीक्षा तालिका',
    category: 'exam',
    title: 'परीक्षा तालिका सम्बन्धी जरुरी सूचना',
    message:
      'सम्पूर्ण अभिभावकज्यूहरूमा जानकारी गराइन्छ कि विद्यालयको त्रैमासिक/वार्षिक परीक्षा तोकिएको मितिबाट सञ्चालन हुनेछ। कृपया संलग्न तालिका हेर्नुहोला र विद्यार्थीलाई समयमै पठाउनुहोला।',
  },
  {
    label: 'विद्यालय बिदा सूचना',
    category: 'general',
    title: 'विद्यालय बिदा सम्बन्धी सूचना',
    message:
      'सम्पूर्ण अभिभावक तथा विद्यार्थीहरूमा जानकारी गराइन्छ कि भोलि/तोकिएको मितिमा विद्यालय बन्द रहनेछ। बिदा सकिएपछि नियमित पठनपाठन सञ्चालन हुनेछ।',
  },
  {
    label: 'नतिजा प्रकाशन',
    category: 'result',
    title: 'नतिजा प्रकाशन सम्बन्धी सूचना',
    message:
      'आदरणीय अभिभावकज्यू, विद्यालयको परीक्षा नतिजा प्रकाशित गरिएको छ। कृपया पोर्टलको Result Portal बाट वा विद्यालयमा उपस्थित भई नतिजा हेर्नुहोला।',
  },
  {
    label: 'अभिभावक बैठक',
    category: 'meeting',
    title: 'अभिभावक / समिति बैठकको निमन्त्रणा',
    message:
      'विद्यालयको शैक्षिक सुधार तथा महत्वपूर्ण निर्णयका लागि बैठक आयोजना गरिएको हुनाले कृपया समयमै उपस्थित भइदिनुहुन हार्दिक अनुरोध गरिन्छ।',
  },
];

interface EmailOption {
  email: string;
  label: string;
  group: string;
}

export function ParentNotificationsModule() {
  const { user, userProfile, isStaff, isAdminOrHead, isDeveloper, activeSchoolId, schoolProfile, notify } = usePortal();

  const [notices, setNotices] = useState<ParentNotice[]>([]);
  const [portalUsers, setPortalUsers] = useState<UserProfile[]>([]);
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);

  const [category, setCategory] = useState<ParentNoticeCategory>('exam');
  const [targetAudience, setTargetAudience] = useState('सबै अभिभावक (All Parents)');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);
  const [customEmailInput, setCustomEmailInput] = useState('');
  const [manualEmails, setManualEmails] = useState<string[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // File attachment state
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentType, setAttachmentType] = useState('');

  const [dateBs, setDateBs] = useState(`${schoolProfile.currentYearBs || '2083'}-01-01`);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const u1 = onSnapshot(
      query(schoolCol('parentNotices'), where('visibility', '==', 'school'), limit(200)),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ParentNotice, 'id'>),
        }));
        items.sort((a, b) => (b.dateBs || '').localeCompare(a.dateBs || ''));
        setNotices(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'parentNotices')
    );

    const u2 = onSnapshot(
      query(schoolCol('staff'), where('visibility', '==', 'school'), limit(200)),
      (snap) => {
        setStaffList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) })));
      },
      () => {
        // Non-fatal if empty
      }
    );

    let u3: (() => void) | null = null;
    if (isAdminOrHead) {
      const usersQuery = isDeveloper
        ? query(collection(db, 'users'), where('uid', '!=', ''), limit(200))
        : query(collection(db, 'users'), where('schoolId', '==', activeSchoolId), limit(200));
      u3 = onSnapshot(
        usersQuery,
        (snap) => {
          setPortalUsers(
            snap.docs
              .map((d) => d.data() as UserProfile)
              .filter((u) => (u.schoolId || 'default') === activeSchoolId)
          );
        },
        () => {
          // Non-fatal
        }
      );
    }

    return () => {
      u1();
      u2();
      if (u3) u3();
    };
  }, [isAdminOrHead, isDeveloper, activeSchoolId]);

  // Deduplicated multi-choice email directory from Portal Users + Staff Directory + Manual entries
  const emailOptions = useMemo<EmailOption[]>(() => {
    const map = new Map<string, EmailOption>();
    for (const u of portalUsers) {
      const em = (u.email || '').trim().toLowerCase();
      const normRole = String(u.role || '').trim().toLowerCase();
      if (!em || !em.includes('@')) continue;
      if (normRole.includes('developer') || isDeveloperEmail(em)) continue;
      const groupLabel = ROLE_LABELS[u.role]?.en || u.role;
      if (String(groupLabel).toLowerCase().includes('developer')) continue;
      map.set(em, {
        email: em,
        label: u.displayName || em,
        group: groupLabel,
      });
    }
    for (const s of staffList) {
      const em = (s.email || '').trim().toLowerCase();
      if (!em || !em.includes('@') || map.has(em) || isDeveloperEmail(em)) continue;
      map.set(em, {
        email: em,
        label: s.fullName || em,
        group: s.category.toUpperCase(),
      });
    }
    for (const em of manualEmails) {
      if (!map.has(em) && !isDeveloperEmail(em)) {
        map.set(em, { email: em, label: em, group: 'Custom' });
      }
    }
    return Array.from(map.values());
  }, [portalUsers, staffList, manualEmails]);

  const groupKeys = useMemo(
    () =>
      Array.from(
        new Set(
          emailOptions
            .map((o) => o.group)
            .filter((g) => !String(g).toLowerCase().includes('developer'))
        )
      ),
    [emailOptions]
  );

  const visibleEmailOptions = useMemo(
    () => (roleFilter === 'all' ? emailOptions : emailOptions.filter((o) => o.group === roleFilter)),
    [emailOptions, roleFilter]
  );

  const toggleEmail = (em: string) => {
    setSelectedEmails((prev) =>
      prev.includes(em) ? prev.filter((x) => x !== em) : [...prev, em]
    );
  };

  const selectAllVisible = () => {
    setSelectedEmails((prev) => {
      const merged = new Set(prev);
      visibleEmailOptions.forEach((o) => merged.add(o.email));
      return Array.from(merged);
    });
  };

  const clearSelectedEmails = () => setSelectedEmails([]);

  const handleAddManualEmails = () => {
    const parts = customEmailInput
      .split(/[,;\s]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.includes('@') && s.includes('.') && !isDeveloperEmail(s));
    if (parts.length === 0) {
      notify('मान्य इमेल ठेगाना टाइप गर्नुहोस्।', 'error');
      return;
    }
    setManualEmails((prev) => Array.from(new Set([...prev, ...parts])));
    setSelectedEmails((prev) => Array.from(new Set([...prev, ...parts])));
    setCustomEmailInput('');
    notify(`${parts.length} इमेल छानियो।`, 'success');
  };

  const handleAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageFile(file, 1000, 0.72);
        if (compressed.length > 260000) {
          notify('फोटो धेरै ठूलो भयो। सानो फोटो राख्नुहोस्।', 'error');
          return;
        }
        setAttachmentDataUrl(compressed);
        setAttachmentName(file.name);
        setAttachmentType(file.type || 'image/jpeg');
        notify('फोटो संलग्न भयो।', 'success');
      } else {
        if (file.size > 220 * 1024) {
          notify('PDF/फाइल 220 KB भन्दा सानो हुनुपर्छ। (वा फोटो अपलोड गर्नुहोस्)', 'error');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          setAttachmentDataUrl(String(reader.result || ''));
          setAttachmentName(file.name);
          setAttachmentType(file.type || 'application/octet-stream');
          notify('फाइल संलग्न भयो।', 'success');
        };
        reader.readAsDataURL(file);
      }
    } catch {
      notify('फाइल पढ्न सकिएन।', 'error');
    }
  };

  const handlePostNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isStaff || !title.trim() || !message.trim()) return;
    setSaving(true);
    try {
      const id = generateDocId('ntc');
      await setDoc(schoolDoc('parentNotices', id), {
        category,
        targetAudience: targetAudience.trim().slice(0, 120),
        title: title.trim().slice(0, 200),
        message: message.trim().slice(0, 3000),
        recipientPhone: recipientPhone.trim().slice(0, 40),
        recipientEmail: selectedEmails[0] || '',
        recipientEmails: selectedEmails.slice(0, 100),
        attachmentDataUrl: attachmentDataUrl || '',
        attachmentName: attachmentName || '',
        attachmentType: attachmentType || '',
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
      setAttachmentDataUrl('');
      setAttachmentName('');
      setAttachmentType('');
      notify(
        `सूचना प्रकाशित भयो${selectedEmails.length > 0 ? ` (${selectedEmails.length} इमेल छानिएका छन्)` : ''}।`,
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'parentNotices');
    } finally {
      setSaving(false);
    }
  };

  const copyMessage = async (n: ParentNotice) => {
    try {
      await navigator.clipboard.writeText(
        `${n.title}\n\n${n.message}\n— ${schoolProfile.schoolNameNp}`
      );
      notify('सन्देश कपी भयो।', 'success');
    } catch {
      notify('Copy failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 font-display flex items-center gap-2">
          <Bell className="w-6 h-6 text-[#9f1239]" />
          अभिभावक सूचना / बहु–इमेल र फाइल अलर्ट
        </h1>
        <p className="text-sm text-slate-600 font-devanagari mt-0.5">
          परीक्षा तालिका, बिदा वा जरुरी सूचना एकैचोटि धेरै अभिभावकको इमेलमा पठाउनुहोस् र फोटो/PDF फाइल अपलोड गर्नुहोस्।
        </p>
      </div>

      {isStaff && (
        <form
          onSubmit={(e) => void handlePostNotice(e)}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#0f2744] font-devanagari">
              नयाँ सूचना / फाइल तयार गर्नुहोस्
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => {
                    setCategory(tpl.category);
                    setTitle(tpl.title);
                    setMessage(tpl.message);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md font-devanagari cursor-pointer"
                >
                  + {tpl.label}
                </button>
              ))}
            </div>
          </div>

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
                <option value="सबै विद्यालय परिवार (All Members)">सबै विद्यालय परिवार</option>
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
            placeholder="सन्देश लेख्नुहोस्..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
          />

          {/* MULTI-CHOICE EMAIL PICKER */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0f2744] font-devanagari flex items-center gap-1.5">
                <Mail className="w-4 h-4" />
                इमेलहरू छान्नुहोस् (Multiple Choice) — {selectedEmails.length} छानिएको
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#0f2744] text-white rounded cursor-pointer"
                >
                  सबै छान्नुहोस् (Select All)
                </button>
                <button
                  type="button"
                  onClick={clearSelectedEmails}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded cursor-pointer"
                >
                  हटाउनुहोस्
                </button>
              </div>
            </div>

            {/* Role filter tabs */}
            {groupKeys.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setRoleFilter('all')}
                  className={`px-2 py-0.5 text-[11px] rounded font-semibold cursor-pointer ${
                    roleFilter === 'all' ? 'bg-slate-800 text-white' : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  All ({emailOptions.length})
                </button>
                {groupKeys.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setRoleFilter(g)}
                    className={`px-2 py-0.5 text-[11px] rounded font-semibold cursor-pointer ${
                      roleFilter === g ? 'bg-slate-800 text-white' : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}

            {/* Add custom / pasted emails */}
            <div className="flex gap-2">
              <input
                value={customEmailInput}
                onChange={(e) => setCustomEmailInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddManualEmails();
                  }
                }}
                placeholder="अतिरिक्त इमेल थप्नुहोस् (जस्तै: a@gmail.com, b@gmail.com)"
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
              />
              <button
                type="button"
                onClick={handleAddManualEmails}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            {visibleEmailOptions.length === 0 ? (
              <p className="text-xs text-slate-500 font-devanagari">
                अहिलेसम्म दर्ता भएका इमेल छैनन् — माथिबाट अतिरिक्त इमेल थप्नुहोस् वा सदस्यहरू स्वीकृत गर्नुहोस्।
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                {visibleEmailOptions.map((opt) => {
                  const checked = selectedEmails.includes(opt.email);
                  return (
                    <label
                      key={opt.email}
                      className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-sky-50 border-[#0f2744]'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEmail(opt.email)}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900 truncate">
                          {opt.label}
                        </span>
                        <span className="block text-[10px] font-mono text-slate-500 truncate">
                          {opt.email} · {opt.group}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* FILE UPLOAD & OPTIONAL SMS PHONE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-dashed border-[#0f2744]/50 text-[#0f2744] rounded-lg hover:bg-sky-50 cursor-pointer">
                <Paperclip className="w-4 h-4" />
                {attachmentName ? 'फाइल बदल्नुहोस्' : 'फाइल / फोटो / PDF अपलोड गर्नुहोस्'}
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx"
                  onChange={(e) => void handleAttachmentUpload(e)}
                  className="hidden"
                />
              </label>
              {attachmentName && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
                  <span className="truncate flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    {attachmentName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentDataUrl('');
                      setAttachmentName('');
                      setAttachmentType('');
                    }}
                    className="p-0.5 hover:text-rose-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <input
              placeholder="मोबाइल नं. (SMS का लागि ऐच्छिक)"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <p className="text-[11px] text-slate-500 font-devanagari">
              * सबै छानिएका इमेलहरू गोप्य (BCC) गरी एकैचोटि पठाउने बटन तयार हुन्छ; फाइल एपभित्र सबै अभिभावकले हेर्न र डाउनलोड गर्न सक्छन्।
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
            const emails =
              n.recipientEmails && n.recipientEmails.length > 0
                ? n.recipientEmails
                : n.recipientEmail
                ? [n.recipientEmail]
                : [];
            const bccParam = emails.length > 0 ? `&bcc=${encodeURIComponent(emails.join(','))}` : '';
            const smsBody = encodeURIComponent(
              `${n.title}\n${n.message}\n- ${schoolProfile.schoolNameNp}`
            );
            const mailSub = encodeURIComponent(n.title);
            const mailBody = encodeURIComponent(
              `${n.message}\n\n— ${schoolProfile.schoolNameNp}`
            );
            const isImg = (n.attachmentType || '').startsWith('image/');

            return (
              <div
                key={n.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold rounded font-devanagari ${cat.cls}`}
                      >
                        {cat.np}
                      </span>
                      <span className="text-xs text-slate-500 font-devanagari">
                        {n.targetAudience} · {n.dateBs}
                      </span>
                      {emails.length > 0 && (
                        <span className="text-[11px] font-semibold text-[#0f2744]">
                          · {emails.length} इमेल छानिएका
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 font-devanagari">
                      {n.title}
                    </h3>
                  </div>
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() => void deleteDoc(schoolDoc('parentNotices', n.id))}
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <p className="text-sm text-slate-700 whitespace-pre-line font-devanagari leading-relaxed">
                  {n.message}
                </p>

                {/* Attached File / Photo Display */}
                {n.attachmentDataUrl && (
                  <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 space-y-2">
                    {isImg && (
                      <img
                        src={n.attachmentDataUrl}
                        alt={n.attachmentName || 'Notice Attachment'}
                        className="max-h-72 rounded-lg border border-slate-200 object-contain bg-white"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700 truncate flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 shrink-0" />
                        {n.attachmentName || 'Attached File'}
                      </span>
                      <a
                        href={n.attachmentDataUrl}
                        download={n.attachmentName || 'notice-file'}
                        className="inline-flex items-center gap-1 px-3 py-1 bg-[#0f2744] text-white font-semibold rounded-md hover:bg-[#16365c] shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </a>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400">प्रेषक: {n.sentByName}</span>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`mailto:?subject=${mailSub}&body=${mailBody}${bccParam}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-sky-50 text-sky-900 hover:bg-sky-100 rounded-lg"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {emails.length > 1
                        ? `एकैचोटि ${emails.length} इमेल पठाउनुहोस्`
                        : 'Email पठाउनुहोस्'}
                    </a>
                    <a
                      href={`sms:${n.recipientPhone || ''}?body=${smsBody}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-800 hover:bg-emerald-100 rounded-lg"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> SMS पठाउनुहोस्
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
