import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileSignature,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  PenTool,
  Phone,
  PhoneOff,
  Plus,
  Printer,
  Save,
  Send,
  Trash2,
  Unlock,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { SignatureModal } from '../components/SignaturePad';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatTimestamp, limit, softDeleteToTrash } from '../lib/utils';
import {
  MeetingMinuteRecord,
  MinuteBookType,
  MinuteComment,
  MinuteParticipant,
} from '../types/portal';

const BOOK_META: Record<MinuteBookType, { en: string; np: string }> = {
  staff: { en: 'Staff Minute Book', np: 'शिक्षक स्टाफ निर्णय खाता' },
  smc: { en: 'SMC Minute Book', np: 'वि.व्य.स. निर्णय खाता' },
  pta: { en: 'PTA Minute Book', np: 'शि.अ.सं. निर्णय खाता' },
};

export function MeetingMinutesModule() {
  const { user, userProfile, isDeveloper, effectiveRole, schoolProfile, notify } = usePortal();

  const [bookType, setBookType] = useState<MinuteBookType>('staff');
  const [minutes, setMinutes] = useState<MeetingMinuteRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [comments, setComments] = useState<MinuteComment[]>([]);
  const [commentText, setCommentText] = useState('');

  // Editable minute fields
  const [meetingNo, setMeetingNo] = useState('01');
  const [dateBs, setDateBs] = useState('');
  const [timeStr, setTimeStr] = useState('11:00 AM');
  const [chairperson, setChairperson] = useState('');
  const [agendas, setAgendas] = useState('');
  const [decisions, setDecisions] = useState('');
  const [participants, setParticipants] = useState<MinuteParticipant[]>([]);
  const [newPartName, setNewPartName] = useState('');
  const [newPartRole, setNewPartRole] = useState('Member');
  const [saving, setSaving] = useState(false);

  // Signing modal
  const [signingParticipant, setSigningParticipant] = useState<MinuteParticipant | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MeetingMinuteRecord | null>(null);

  // Live Call Modal State
  const [callActive, setCallActive] = useState<'audio' | 'video' | null>(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const activeYearBs = schoolProfile.academicYearBs || schoolProfile.currentYearBs || '2083';

  useEffect(() => {
    const q = query(
      collection(db, 'meetingMinutes'),
      where('visibility', '==', 'school'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MeetingMinuteRecord, 'id'>) }))
          .sort((a, b) => (b.dateBs || '').localeCompare(a.dateBs || ''));
        setMinutes(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'meetingMinutes')
    );
    return () => unsub();
  }, []);

  const bookMinutes = useMemo(
    () => minutes.filter((m) => m.bookType === bookType),
    [minutes, bookType]
  );

  useEffect(() => {
    if (!bookMinutes.some((m) => m.id === selectedId)) {
      setSelectedId(bookMinutes[0]?.id || '');
    }
  }, [bookMinutes, selectedId]);

  const activeMinute = bookMinutes.find((m) => m.id === selectedId) || null;

  useEffect(() => {
    if (activeMinute) {
      setMeetingNo(activeMinute.meetingNo);
      setDateBs(activeMinute.dateBs);
      setTimeStr(activeMinute.timeStr);
      setChairperson(activeMinute.chairperson);
      setAgendas(activeMinute.agendas);
      setDecisions(activeMinute.decisions);
      setParticipants(activeMinute.participants || []);
    }
  }, [activeMinute?.id, activeMinute?.isFinalized]);

  useEffect(() => {
    if (!activeMinute) {
      setComments([]);
      return;
    }
    const q = query(
      collection(db, 'minuteComments'),
      where('visibility', '==', 'school'),
      where('minuteId', '==', activeMinute.id),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MinuteComment, 'id'>) }))
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
            const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
            return ta - tb;
          });
        setComments(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'minuteComments')
    );
    return () => unsub();
  }, [activeMinute?.id]);

  // Cleanup camera/mic on unmount
  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const canEditMinute = activeMinute ? isDeveloper || !activeMinute.isFinalized : false;

  const handleCreateMinute = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const id = generateDocId('min');
      const nextNo = String(bookMinutes.length + 1).padStart(2, '0');
      const initParticipants: MinuteParticipant[] = [
        {
          id: `p_${Date.now()}`,
          name: userProfile?.displayName || user.displayName || 'Participant',
          role: effectiveRole.toUpperCase(),
        },
      ];
      await setDoc(doc(db, 'meetingMinutes', id), {
        bookType,
        meetingNo: nextNo,
        dateBs: `${activeYearBs}-01-15`,
        timeStr: '11:00 AM',
        chairperson: schoolProfile.headTeacherName || 'Chairperson',
        agendas: '१. नियमित पठनपाठन तथा गुणस्तर सुधार बारे।\n२. विविध।',
        decisions: 'छलफल अनुसार सर्वसम्मत निर्णय गरियो।',
        participants: initParticipants,
        isFinalized: false,
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(id);
      notify(`New ${BOOK_META[bookType].en} entry created.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'meetingMinutes');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveMinute = async (overrideFinalized?: boolean, overrideParticipants?: MinuteParticipant[]) => {
    if (!activeMinute || !user) return;
    if (activeMinute.isFinalized && !isDeveloper) {
      notify('This minute is finalized and locked. Only the Developer can unlock it.', 'error');
      return;
    }
    setSaving(true);
    try {
      const nextFinal = overrideFinalized ?? activeMinute.isFinalized;
      const nextParts = overrideParticipants ?? participants;
      await updateDoc(doc(db, 'meetingMinutes', activeMinute.id), {
        meetingNo: meetingNo.trim().slice(0, 40) || '01',
        dateBs: dateBs.trim().slice(0, 40) || activeYearBs,
        timeStr: timeStr.trim().slice(0, 40),
        chairperson: chairperson.trim().slice(0, 140) || 'Chairperson',
        agendas: agendas.slice(0, 10000),
        decisions: decisions.slice(0, 15000),
        participants: nextParts.slice(0, 40),
        isFinalized: nextFinal,
        updatedAt: serverTimestamp(),
      });
      setParticipants(nextParts);
      notify(
        overrideFinalized === true
          ? 'Meeting minute finalized & locked.'
          : overrideFinalized === false
          ? 'Meeting minute unlocked by Developer.'
          : 'Meeting minute saved.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `meetingMinutes/${activeMinute.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleAddParticipant = () => {
    if (!newPartName.trim() || !canEditMinute) return;
    if (participants.length >= 40) {
      notify('Maximum 40 participants per minute.', 'error');
      return;
    }
    const next: MinuteParticipant[] = [
      ...participants,
      {
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: newPartName.trim(),
        role: newPartRole.trim() || 'Member',
      },
    ];
    setNewPartName('');
    void handleSaveMinute(undefined, next);
  };

  const handleConfirmSignature = async (dataUrl: string) => {
    if (!signingParticipant || !activeMinute) return;
    const nowStr = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    const next = participants.map((p) =>
      p.id === signingParticipant.id
        ? { ...p, signatureDataUrl: dataUrl, signedAt: nowStr }
        : p
    );
    await handleSaveMinute(undefined, next);
    setSigningParticipant(null);
    notify(`Signature embedded for ${signingParticipant.name}.`);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !activeMinute || !user) return;
    try {
      const id = generateDocId('mc');
      await setDoc(doc(db, 'minuteComments', id), {
        minuteId: activeMinute.id,
        bookType: activeMinute.bookType,
        senderUid: user.uid,
        senderName: userProfile?.displayName || user.displayName || 'Member',
        senderRole: effectiveRole,
        text: commentText.trim().slice(0, 3000),
        visibility: 'school',
        createdAt: serverTimestamp(),
      });
      setCommentText('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'minuteComments');
    }
  };

  const startCall = async (mode: 'audio' | 'video') => {
    setCallActive(mode);
    setMuted(false);
    setCamOff(mode === 'audio');
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: mode === 'video',
        });
        mediaStreamRef.current = stream;
        if (localVideoRef.current && mode === 'video') {
          localVideoRef.current.srcObject = stream;
        }
      }
    } catch {
      notify('Joined call room (camera/microphone permission unavailable in this browser).', 'info');
    }
  };

  const endCall = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    setCallActive(null);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mediaStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    mediaStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'meetingMinutes',
        originalDocId: deleteTarget.id,
        moduleName: 'Meeting Minute Register',
        recordLabel: `${BOOK_META[deleteTarget.bookType].en} #${deleteTarget.meetingNo} (${deleteTarget.dateBs})`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Meeting minute moved to Developer Trash Bin.');
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Digital Meeting Minutes & Live Discussion
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            शिक्षक, वि.व्य.स. र शि.अ.सं. निर्णय खाता · अनलाइन छलफल र डिजिटल हस्ताक्षर
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void handleCreateMinute()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Minute
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print A4
          </button>
        </div>
      </div>

      {/* 3 Separate Minute Books */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-2 no-print">
        {(['staff', 'smc', 'pta'] as MinuteBookType[]).map((bt) => (
          <button
            key={bt}
            onClick={() => setBookType(bt)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              bookType === bt
                ? 'bg-[#9f1239] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span>{BOOK_META[bt].en}</span>
            <span className="ml-1.5 font-devanagari opacity-85">({BOOK_META[bt].np})</span>
          </button>
        ))}
      </div>

      {/* Minute Selector Strip */}
      {bookMinutes.length > 0 && (
        <div className="flex flex-wrap gap-2 no-print">
          {bookMinutes.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelectedId(m.id)}
              className={`px-3 py-1.5 text-xs rounded-lg border flex items-center gap-1.5 cursor-pointer ${
                activeMinute?.id === m.id
                  ? 'border-[#0f2744] bg-[#0f2744] text-white font-semibold'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>Meeting #{m.meetingNo}</span>
              <span className="opacity-70">· {m.dateBs}</span>
              {m.isFinalized && <Lock className="w-3 h-3" />}
            </button>
          ))}
        </div>
      )}

      {!activeMinute ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <FileSignature className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800">
            No entries in {BOOK_META[bookType].en} yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Click &ldquo;New Minute&rdquo; to open a live discussion and digital minute sheet.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Live Discussion & Call Trigger */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl flex flex-col max-h-[760px] no-print">
            <div className="p-4 border-b border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0f2744] flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4" /> Live Online Discussion
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => void startCall('audio')}
                    className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0f2744] cursor-pointer"
                    title="Start Audio Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => void startCall('video')}
                    className="p-1.5 rounded-lg bg-[#0f2744] hover:bg-[#16365c] text-white cursor-pointer"
                    title="Start Video Call"
                  >
                    <Video className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Discuss agenda points for Meeting #{activeMinute.meetingNo} in real time.
              </p>
            </div>

            {callActive && (
              <div className="p-3 bg-[#0f2744] text-white space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{callActive === 'video' ? 'Live Video Meeting' : 'Live Audio Meeting'}</span>
                  <span className="text-emerald-300 text-[10px]">ACTIVE</span>
                </div>
                {callActive === 'video' && (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-36 bg-slate-900 rounded-lg object-cover"
                  />
                )}
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    onClick={toggleMute}
                    className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                  >
                    {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                  {callActive === 'video' && (
                    <button
                      onClick={toggleCam}
                      className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
                    >
                      {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                    </button>
                  )}
                  <button
                    onClick={endCall}
                    className="p-2 rounded-full bg-rose-600 hover:bg-rose-700 cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[260px]">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  No discussion messages yet. Share your thoughts on the agenda below.
                </p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500 mb-1">
                      <span className="font-bold text-slate-800">{c.senderName}</span>
                      <span className="uppercase">{c.senderRole}</span>
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-wrap">{c.text}</p>
                    <p className="text-[9px] text-slate-400 mt-1">{formatTimestamp(c.createdAt)}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => void handlePostComment(e)}
              className="p-3 border-t border-slate-200 flex items-center gap-2"
            >
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write agenda feedback..."
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="p-2 bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Right Panel: Official Nepali Meeting Minute Sheet & E-Signatures */}
          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            {/* Official Header */}
            <div className="text-center border-b-2 border-[#0f2744] pb-3">
              <p className="text-lg font-bold text-[#0f2744] font-devanagari">
                {schoolProfile.schoolNameNp}
              </p>
              <p className="text-xs text-slate-600">
                {schoolProfile.palika}, Ward {schoolProfile.ward}, {schoolProfile.district}
              </p>
              <p className="text-sm font-bold text-[#9f1239] font-devanagari mt-1">
                {BOOK_META[bookType].np} ({BOOK_META[bookType].en})
              </p>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="text-xs font-semibold">
                {activeMinute.isFinalized ? (
                  <span className="inline-flex items-center gap-1 text-rose-800">
                    <Lock className="w-3.5 h-3.5" /> Finalized &amp; Locked
                  </span>
                ) : (
                  <span className="text-emerald-700">Open for Edits &amp; Signatures</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canEditMinute && (
                  <>
                    <button
                      onClick={() => void handleSaveMinute()}
                      disabled={saving}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg hover:bg-[#16365c] cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" /> Save Minute
                    </button>
                    {!activeMinute.isFinalized && (
                      <button
                        onClick={() => void handleSaveMinute(true)}
                        disabled={saving}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#9f1239] text-white rounded-lg hover:bg-[#881337] cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" /> Finalize &amp; Lock
                      </button>
                    )}
                  </>
                )}
                {activeMinute.isFinalized && isDeveloper && (
                  <button
                    onClick={() => void handleSaveMinute(false)}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Developer Unlock
                  </button>
                )}
                {(isDeveloper || !activeMinute.isFinalized) && (
                  <button
                    onClick={() => setDeleteTarget(activeMinute)}
                    className="p-1.5 text-slate-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 cursor-pointer"
                    title="Move Minute to Trash"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Meta Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  बैठक नं. (No.)
                </label>
                <input
                  value={meetingNo}
                  disabled={!canEditMinute}
                  onChange={(e) => setMeetingNo(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  मिति (Date BS)
                </label>
                <input
                  value={dateBs}
                  disabled={!canEditMinute}
                  onChange={(e) => setDateBs(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  समय (Time)
                </label>
                <input
                  value={timeStr}
                  disabled={!canEditMinute}
                  onChange={(e) => setTimeStr(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  अध्यक्ष (Chairperson)
                </label>
                <input
                  value={chairperson}
                  disabled={!canEditMinute}
                  onChange={(e) => setChairperson(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 font-devanagari"
                />
              </div>
            </div>

            {/* Agendas & Decisions */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 font-devanagari mb-1">
                  प्रस्तावहरू (Meeting Agendas)
                </label>
                <textarea
                  rows={4}
                  value={agendas}
                  disabled={!canEditMinute}
                  onChange={(e) => setAgendas(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari disabled:bg-slate-50 leading-relaxed"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-800 font-devanagari mb-1">
                  निर्णयहरू (Decisions)
                </label>
                <textarea
                  rows={5}
                  value={decisions}
                  disabled={!canEditMinute}
                  onChange={(e) => setDecisions(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari disabled:bg-slate-50 leading-relaxed"
                />
              </div>
            </div>

            {/* Participants & E-Signatures Table */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 font-devanagari">
                  उपस्थिति तथा डिजिटल हस्ताक्षर (Attendance &amp; E-Signatures)
                </h3>
              </div>

              {canEditMinute && (
                <div className="flex flex-wrap gap-2 no-print">
                  <input
                    value={newPartName}
                    onChange={(e) => setNewPartName(e.target.value)}
                    placeholder="Participant full name..."
                    className="flex-1 min-w-[160px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    value={newPartRole}
                    onChange={(e) => setNewPartRole(e.target.value)}
                    placeholder="Role / Designation"
                    className="w-36 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    onClick={handleAddParticipant}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-800 cursor-pointer"
                  >
                    + Add Participant
                  </button>
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                      <th className="py-2 px-3 text-left w-10">क्र.सं.</th>
                      <th className="py-2 px-3 text-left">नाम, थर (Name)</th>
                      <th className="py-2 px-3 text-left">पद (Role)</th>
                      <th className="py-2 px-3 text-center">हस्ताक्षर (Signature)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {participants.map((p, idx) => (
                      <tr key={p.id}>
                        <td className="py-2 px-3 text-xs text-slate-500 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-900">{p.name}</td>
                        <td className="py-2 px-3 text-xs text-slate-600">{p.role}</td>
                        <td className="py-2 px-3 text-center">
                          {p.signatureDataUrl ? (
                            <div className="inline-flex flex-col items-center">
                              <img
                                src={p.signatureDataUrl}
                                alt={`Signature of ${p.name}`}
                                className="h-10 max-w-[140px] object-contain"
                              />
                              {p.signedAt && (
                                <span className="text-[9px] text-slate-400">{p.signedAt}</span>
                              )}
                            </div>
                          ) : canEditMinute ? (
                            <button
                              onClick={() => setSigningParticipant(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded no-print cursor-pointer"
                            >
                              <PenTool className="w-3 h-3" /> Sign (हस्ताक्षर गर्नुहोस्)
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Unsigned</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {participants.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-xs text-slate-500">
                          Add participants above to capture e-signatures.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      <SignatureModal
        open={Boolean(signingParticipant)}
        title={`Digital Signature — ${signingParticipant?.name || ''}`}
        subtitle={`Embedding into ${BOOK_META[bookType].en} #${activeMinute?.meetingNo || ''}`}
        onCancel={() => setSigningParticipant(null)}
        onConfirm={handleConfirmSignature}
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Move Minute to Trash?</h3>
            <p className="text-sm text-slate-600">
              Meeting #{deleteTarget.meetingNo} will be moved to the recoverable Developer Trash Bin.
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
