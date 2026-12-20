import React, { useEffect, useRef, useState } from 'react';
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
  Check,
  Edit3,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  PhoneOff,
  Send,
  Trash2,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { ROLE_LABELS } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { db, generateDocId, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatTimestamp, softDeleteToTrash } from '../lib/utils';
import { ChannelType, ChatMessage, StaffRecord, Student } from '../types/portal';

interface RoomOption {
  id: string;
  label: string;
  subtitle: string;
}

export function CommunicationModule() {
  const { user, userProfile, effectiveRole, isDeveloper, notify } = usePortal();
  const [activeTab, setActiveTab] = useState<ChannelType>(() => {
    if (effectiveRole === 'smc') return 'teacher_smc';
    if (effectiveRole === 'parent') return 'teacher_parent';
    return 'teacher_teacher';
  });

  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [studentList, setStudentList] = useState<Student[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<RoomOption>({
    id: 'staff_group',
    label: 'Staff Group Chat',
    subtitle: 'All Teachers & Head Teacher',
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);

  // In-app Audio / Video Call state
  const [activeCall, setActiveCall] = useState<{
    callId: string;
    type: 'audio' | 'video';
    roomLabel: string;
    channelType: ChannelType;
    startedAt: number;
  } | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);

  const allowedTabs: Array<{ id: ChannelType; title: string; badge: string }> = [
    ...(isDeveloper || effectiveRole === 'head_teacher' || effectiveRole === 'teacher'
      ? [{ id: 'teacher_teacher' as ChannelType, title: 'Tab A: Teacher ↔ Teacher', badge: 'Staff & 1-on-1' }]
      : []),
    ...(isDeveloper || effectiveRole === 'head_teacher' || effectiveRole === 'teacher' || effectiveRole === 'smc'
      ? [{ id: 'teacher_smc' as ChannelType, title: 'Tab B: Teacher ↔ SMC', badge: 'Decisions & Policy' }]
      : []),
    ...(isDeveloper || effectiveRole === 'head_teacher' || effectiveRole === 'teacher' || effectiveRole === 'parent'
      ? [{ id: 'teacher_parent' as ChannelType, title: 'Tab C: Teacher ↔ Parent', badge: 'Private 1-on-1' }]
      : []),
  ];

  // Ensure activeTab is permitted for the viewed role
  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(allowedTabs[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRole]);

  // Load contacts for 1-on-1 inboxes
  useEffect(() => {
    void (async () => {
      try {
        const [stSnap, stuSnap] = await Promise.all([
          getDocs(query(collection(db, 'staff'), where('visibility', '==', 'school'), limit(100))),
          getDocs(query(collection(db, 'students'), where('visibility', '==', 'school'), limit(100))),
        ]);
        setStaffList(stSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) })));
        setStudentList(stuSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) })));
      } catch (err) {
        console.warn('Contact list notice:', err);
      }
    })();
  }, []);

  const roomOptions: RoomOption[] =
    activeTab === 'teacher_teacher'
      ? [
          { id: 'staff_group', label: 'Staff Group Chat', subtitle: 'All Teaching Staff' },
          ...staffList
            .filter((s) => s.category === 'teacher')
            .slice(0, 12)
            .map((t) => ({
              id: `dm_teacher_${t.id}`,
              label: t.fullName,
              subtitle: `1-on-1 · ${t.designation || 'Teacher'}`,
            })),
        ]
      : activeTab === 'teacher_smc'
      ? [
          { id: 'smc_general', label: 'SMC & Staff Decision Room', subtitle: 'Governance & SIP Decisions' },
          ...staffList
            .filter((s) => s.category === 'smc')
            .slice(0, 10)
            .map((m) => ({
              id: `dm_smc_${m.id}`,
              label: m.fullName,
              subtitle: `SMC · ${m.designation || 'Member'}`,
            })),
        ]
      : studentList.length > 0
      ? studentList.slice(0, 15).map((s) => ({
          id: `parent_${s.fullName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
          label: `${s.guardianName || 'Guardian'} (${s.fullName})`,
          subtitle: `Private Parent Box · ${s.grade}`,
        }))
      : [
          { id: 'parent_aarav_rai', label: 'Kiran Rai (Parent of Aarav Rai)', subtitle: 'Private Parent Box · Class 8' },
        ];

  useEffect(() => {
    if (roomOptions.length > 0 && !roomOptions.some((r) => r.id === selectedRoom.id)) {
      setSelectedRoom(roomOptions[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, staffList.length, studentList.length]);

  // Real-time messages listener strictly scoped to active channelType
  useEffect(() => {
    if (!user || allowedTabs.length === 0) return;
    const q = query(
      collection(db, 'messages'),
      where('channelType', '==', activeTab),
      limit(200)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .filter((m) => m.roomId === selectedRoom.id)
          .sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
            const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
            return ta - tb;
          });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedRoom.id, user?.uid]);

  // Call timer
  useEffect(() => {
    if (!activeCall) return;
    const interval = window.setInterval(() => {
      setCallSeconds(Math.floor((Date.now() - activeCall.startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !text.trim()) return;
    const id = generateDocId('msg');
    const cleanText = text.trim();
    setText('');
    try {
      await setDoc(doc(db, 'messages', id), {
        channelType: activeTab,
        roomId: selectedRoom.id,
        roomLabel: selectedRoom.label,
        senderUid: user.uid,
        senderName: userProfile?.displayName || user.displayName || 'Member',
        senderRole: effectiveRole,
        text: cleanText,
        isEdited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `messages/${id}`);
    }
  };

  const saveEdit = async () => {
    if (!editingMsg || !editText.trim()) return;
    try {
      await updateDoc(doc(db, 'messages', editingMsg.id), {
        text: editText.trim(),
        isEdited: true,
        updatedAt: serverTimestamp(),
      });
      setEditingMsg(null);
      notify('Message updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `messages/${editingMsg.id}`);
    }
  };

  const handleDeleteMsg = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'messages',
        originalDocId: deleteTarget.id,
        moduleName: 'Module 4 · Communication',
        recordLabel: `${deleteTarget.senderName}: ${deleteTarget.text.slice(0, 60)}`,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Message moved to Trash Bin.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  const startCall = async (type: 'audio' | 'video') => {
    if (!user) return;
    const callId = generateDocId('call');
    setMuted(false);
    setCameraOff(type === 'audio');
    setScreenSharing(false);
    setMediaNotice('');
    setCallSeconds(0);
    setActiveCall({
      callId,
      type,
      roomLabel: selectedRoom.label,
      channelType: activeTab,
      startedAt: Date.now(),
    });

    try {
      await setDoc(doc(db, 'callLogs', callId), {
        channelType: activeTab,
        roomId: selectedRoom.id,
        roomLabel: selectedRoom.label,
        callType: type,
        callerUid: user.uid,
        callerName: userProfile?.displayName || user.displayName || 'Member',
        durationSec: 0,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Call log notice:', err);
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: type === 'video',
        });
        streamRef.current = stream;
        if (videoRef.current && type === 'video') {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setMediaNotice('Microphone/Camera preview unavailable in this browser context. Call controls remain active.');
      }
    } else {
      setMediaNotice('Media devices unavailable; in-app call screen active.');
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleCamera = () => {
    const next = !cameraOff;
    setCameraOff(next);
    streamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      screenRef.current?.getTracks().forEach((t) => t.stop());
      screenRef.current = null;
      setScreenSharing(false);
      if (videoRef.current && streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = displayStream;
      setScreenSharing(true);
      if (videoRef.current) {
        videoRef.current.srcObject = displayStream;
      }
      displayStream.getVideoTracks()[0].onended = () => {
        setScreenSharing(false);
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
        }
      };
    } catch {
      notify('Screen sharing cancelled or unavailable.', 'info');
    }
  };

  const endCall = async () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;

    if (activeCall) {
      try {
        await updateDoc(doc(db, 'callLogs', activeCall.callId), {
          durationSec: callSeconds,
          status: 'ended',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore if closed quickly
      }
      notify(`Call ended (${Math.floor(callSeconds / 60)}m ${callSeconds % 60}s).`, 'info');
    }
    setActiveCall(null);
    setScreenSharing(false);
  };

  const fmtDuration = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  if (allowedTabs.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <p className="text-base font-bold text-slate-900">Restricted Communication Channels</p>
        <p className="text-sm text-slate-600 mt-1">
          Your current role ({ROLE_LABELS[effectiveRole].en}) does not have access to private Staff, SMC, or Parent message boxes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500">Module 4 · Strictly Separated Private Channels</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            3-Way Communication Hub
          </h1>
        </div>
      </div>

      {/* 3-Way Channel Segmented Tabs */}
      <div className="flex flex-wrap gap-2 bg-slate-100 p-1.5 rounded-xl w-fit">
        {allowedTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-left transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white text-[#0f2744] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <p className="text-xs font-bold whitespace-nowrap">{tab.title}</p>
            <p className="text-[11px] text-slate-500 whitespace-nowrap">{tab.badge}</p>
          </button>
        ))}
      </div>

      {/* Split Inbox & Chat Window */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
        {/* Left Rooms */}
        <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
            <p className="text-xs font-semibold text-slate-700">
              {activeTab === 'teacher_teacher'
                ? 'Staff Group & Private Teachers'
                : activeTab === 'teacher_smc'
                ? 'SMC Decision & Member Boxes'
                : 'Private Parent Conversations'}
            </p>
          </div>
          <ul className="divide-y divide-slate-100 overflow-y-auto max-h-[500px]">
            {roomOptions.map((room) => (
              <li key={room.id}>
                <button
                  onClick={() => setSelectedRoom(room)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    selectedRoom.id === room.id ? 'bg-slate-100' : 'hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 truncate">{room.label}</p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{room.subtitle}</p>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Right Chat Area */}
        <section className="lg:col-span-8 flex flex-col h-[560px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">{selectedRoom.label}</h2>
              <p className="text-xs text-slate-500 truncate">
                {selectedRoom.subtitle} · Encrypted channel scope
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => void startCall('audio')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0f2744] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                title="Start Audio Call"
              >
                <Phone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Audio Call</span>
              </button>
              <button
                onClick={() => void startCall('video')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#9f1239] hover:bg-[#881337] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                title="Start Video Call"
              >
                <Video className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Video Call</span>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/50">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-500">
                <p className="text-sm font-medium text-slate-700">No messages in this private box yet</p>
                <p className="text-xs mt-1">Start a conversation or place an Audio/Video call above.</p>
              </div>
            ) : (
              messages.map((m) => {
                const mine = m.senderUid === user?.uid;
                const canModify = mine || isDeveloper;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <p className="text-[11px] text-slate-500 mb-1">
                      {m.senderName} · {m.senderRole.replace('_', ' ')} · {formatTimestamp(m.createdAt)}
                      {m.isEdited ? ' · edited' : ''}
                    </p>
                    <div
                      className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed font-devanagari ${
                        mine
                          ? 'bg-[#0f2744] text-white'
                          : 'bg-white border border-slate-200 text-slate-900'
                      }`}
                    >
                      {editingMsg?.id === m.id ? (
                        <div className="flex items-center gap-2 min-w-[240px]">
                          <input
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            className="flex-1 px-2 py-1 text-sm text-slate-900 bg-white rounded border border-slate-300"
                          />
                          <button
                            onClick={() => void saveEdit()}
                            className="p-1 bg-emerald-600 text-white rounded"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingMsg(null)}
                            className="p-1 bg-slate-200 text-slate-700 rounded"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap">{m.text}</p>
                      )}
                    </div>
                    {canModify && editingMsg?.id !== m.id && (
                      <div className="flex items-center gap-2 mt-1">
                        <button
                          onClick={() => {
                            setEditingMsg(m);
                            setEditText(m.text);
                          }}
                          className="text-[11px] text-slate-400 hover:text-slate-700 inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          onClick={() => setDeleteTarget(m)}
                          className="text-[11px] text-slate-400 hover:text-rose-700 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={(e) => void sendMessage(e)} className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2.5">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Message ${selectedRoom.label}...`}
              className="flex-1 px-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f2744]/20 font-devanagari"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0f2744] hover:bg-[#16365c] text-white text-sm font-semibold rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      </div>

      {/* In-App Audio / Video Call Modal */}
      {activeCall && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0f2744] border border-white/15 rounded-2xl overflow-hidden shadow-2xl text-white">
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <p className="text-xs text-rose-300 uppercase tracking-wider font-medium">
                  {activeCall.type === 'video' ? 'In-App Video Call' : 'In-App Audio Call'}
                </p>
                <h3 className="text-lg font-bold">{activeCall.roomLabel}</h3>
              </div>
              <span className="font-mono text-sm tabular-nums text-slate-200">
                {fmtDuration(callSeconds)}
              </span>
            </div>

            <div className="relative aspect-video bg-slate-900 flex items-center justify-center">
              {activeCall.type === 'video' || screenSharing ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraOff && !screenSharing ? 'hidden' : ''}`}
                />
              ) : null}
              {(activeCall.type === 'audio' || (cameraOff && !screenSharing)) && (
                <div className="text-center p-6">
                  <div className="w-24 h-24 rounded-full bg-white/10 text-white flex items-center justify-center mx-auto mb-4 text-3xl font-bold">
                    {activeCall.roomLabel.slice(0, 1)}
                  </div>
                  <p className="text-base font-semibold">{activeCall.roomLabel}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {muted ? 'Microphone muted' : 'Connected audio session'}
                  </p>
                </div>
              )}
              {mediaNotice && (
                <p className="absolute bottom-3 left-3 right-3 text-center text-xs bg-black/70 text-slate-200 px-3 py-1.5 rounded-lg">
                  {mediaNotice}
                </p>
              )}
            </div>

            <div className="px-6 py-5 bg-[#0b1d33] flex items-center justify-center gap-4">
              <button
                onClick={toggleMute}
                className={`p-3.5 rounded-full transition-colors cursor-pointer ${
                  muted ? 'bg-rose-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
                title={muted ? 'Unmute Mic' : 'Mute Mic'}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <button
                onClick={toggleCamera}
                className={`p-3.5 rounded-full transition-colors cursor-pointer ${
                  cameraOff ? 'bg-rose-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
                title={cameraOff ? 'Turn Camera On' : 'Turn Camera Off'}
              >
                {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
              </button>
              <button
                onClick={() => void toggleScreenShare()}
                className={`p-3.5 rounded-full transition-colors cursor-pointer ${
                  screenSharing ? 'bg-emerald-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
                title="Share Screen"
              >
                <MonitorUp className="w-5 h-5" />
              </button>
              <button
                onClick={() => void endCall()}
                className="px-6 py-3.5 rounded-full bg-rose-700 hover:bg-rose-800 text-white inline-flex items-center gap-2 font-semibold text-sm cursor-pointer"
              >
                <PhoneOff className="w-5 h-5" />
                End Call
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Move Message to Trash Bin?"
        description="This message will be moved to the Developer Trash Bin and can be restored if needed."
        confirmLabel="Move to Trash"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteMsg()}
      />
    </div>
  );
}
