import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { limit, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  Camera,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  QrCode,
  Send,
  StopCircle,
  Unlock,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { BS_MONTHS, GRADES } from '../constants/school';
import { usePortal } from '../context/PortalContext';
import { generateDocId, handleFirestoreError, OperationType, sanitizeDocId, schoolCol, schoolDoc } from '../lib/firebase';
import { compressImageFile, exportRowsToCsv, playConfirmationChime } from '../lib/utils';
import {
  AttendanceMark,
  AttendanceMonth,
  LeaveRequest,
  StaffRecord,
  Student,
} from '../types/portal';

const DAYS = Array.from({ length: 32 }, (_, i) => i + 1);
const MARK_CYCLE: AttendanceMark[] = ['', 'P', 'A', 'L', 'H'];

function markCellStyle(mark: AttendanceMark): string {
  if (mark === 'P') return 'bg-emerald-600 text-white font-bold';
  if (mark === 'A') return 'bg-rose-600 text-white font-bold';
  if (mark === 'L') return 'bg-amber-400 text-slate-900 font-bold';
  if (mark === 'H') return 'bg-red-700 text-white font-bold';
  return 'bg-white text-slate-300 hover:bg-slate-100';
}

export function QrAttendanceModule() {
  const { schoolProfile, isStaff, isDeveloper, user, userProfile, notify } = usePortal();
  const [subTab, setSubTab] = useState<'register' | 'scanner' | 'cards' | 'leaves'>('register');
  const [selectedGrade, setSelectedGrade] = useState('Class 8');
  const [selectedMonth, setSelectedMonth] = useState<string>(BS_MONTHS[0]);
  const [selectedDay, setSelectedDay] = useState<number>(10);

  const [students, setStudents] = useState<Student[]>([]);
  const [attendanceDocs, setAttendanceDocs] = useState<AttendanceMonth[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [staffList, setStaffList] = useState<StaffRecord[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [singleCardId, setSingleCardId] = useState<string | null>(null);

  // Scanner state
  const [scanning, setScanning] = useState(false);
  const [scanLog, setScanLog] = useState<Array<{ code: string; name: string; time: string }>>([]);
  const [manualCode, setManualCode] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });

  // Leave request form
  const [leaveForm, setLeaveForm] = useState({
    studentId: '',
    dayNumber: 12,
    reason: '',
  });

  useEffect(() => {
    const u1 = onSnapshot(
      query(schoolCol('students'), where('visibility', '==', 'school'), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
          .sort((a, b) => a.grade.localeCompare(b.grade) || a.rollNo - b.rollNo);
        setStudents(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'students')
    );

    const u2 = onSnapshot(
      query(schoolCol('attendance'), where('visibility', '==', 'school'), limit(300)),
      (snap) => {
        setAttendanceDocs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceMonth, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
    );

    const u4 = onSnapshot(
      query(schoolCol('staff'), where('visibility', '==', 'school'), limit(100)),
      (snap) => {
        setStaffList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffRecord, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
    );

    return () => {
      u1();
      u2();
      u4();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const qLeaves = isStaff
      ? query(schoolCol('leaveRequests'), where('visibility', '==', 'school'), limit(100))
      : query(schoolCol('leaveRequests'), where('requestedByUid', '==', user.uid), limit(50));
    const u3 = onSnapshot(
      qLeaves,
      (snap) => {
        setLeaves(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'leaveRequests')
    );
    return () => {
      u3();
    };
  }, [user, isStaff]);

  // Generate real scannable QR data URLs for displayed students
  const classStudents = students.filter((s) => s.grade === selectedGrade);
  useEffect(() => {
    let active = true;
    const targets = subTab === 'cards' ? classStudents : classStudents.slice(0, 10);
    void (async () => {
      const next: Record<string, string> = {};
      for (const s of targets) {
        if (qrMap[s.id]) {
          next[s.id] = qrMap[s.id];
          continue;
        }
        try {
          next[s.id] = await QRCode.toDataURL(`VSP:${s.studentCode}`, {
            width: 180,
            margin: 1,
            color: { dark: '#0f2744', light: '#ffffff' },
          });
        } catch {
          // ignore
        }
      }
      if (active && Object.keys(next).length > 0) {
        setQrMap((prev) => ({ ...prev, ...next }));
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab, selectedGrade, students.length]);

  const monthKey = selectedMonth.split(' ')[0];
  const getAttDoc = (studentId: string, year = schoolProfile.academicYearBs, mKey = monthKey) => {
    const id = sanitizeDocId(`${studentId}_${year}_${mKey}`);
    return attendanceDocs.find((a) => a.id === id);
  };

  const setAttendanceMark = async (
    stu: Student,
    day: number,
    mark: AttendanceMark,
    fromScan = false
  ) => {
    if (!user || !isStaff) {
      notify('Only teachers/admin can mark attendance.', 'error');
      return;
    }
    const attId = sanitizeDocId(`${stu.id}_${schoolProfile.academicYearBs}_${monthKey}`);
    const existing = attendanceDocs.find((a) => a.id === attId);
    if (existing?.isLocked && !isDeveloper) {
      notify('This register month is locked. Only Developer can unlock it.', 'error');
      return;
    }

    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const nextDays = { ...(existing?.days || {}), [String(day)]: mark };
    try {
      if (existing) {
        await updateDoc(schoolDoc('attendance', attId), {
          days: nextDays,
          lastScanTime: fromScan ? nowTime : existing.lastScanTime || nowTime,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(schoolDoc('attendance', attId), {
          studentId: stu.id,
          studentName: stu.fullName,
          grade: stu.grade,
          yearBs: schoolProfile.academicYearBs,
          monthBs: selectedMonth,
          days: nextDays,
          lastScanTime: nowTime,
          isLocked: false,
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (fromScan) {
        playConfirmationChime();
        setScanLog((prev) => [{ code: stu.studentCode, name: stu.fullName, time: nowTime }, ...prev.slice(0, 14)]);
        notify(`${stu.fullName} marked Present (Day ${day}) at ${nowTime}.`, 'success');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `attendance/${attId}`);
    }
  };

  const handleToggleLock = async () => {
    if (!user || !isDeveloper) return;
    const anyLocked = classStudents.some((s) => getAttDoc(s.id)?.isLocked);
    for (const s of classStudents) {
      const attId = sanitizeDocId(`${s.id}_${schoolProfile.academicYearBs}_${monthKey}`);
      const existing = attendanceDocs.find((a) => a.id === attId);
      if (existing) {
        await updateDoc(schoolDoc('attendance', attId), {
          isLocked: !anyLocked,
          updatedAt: serverTimestamp(),
        });
      }
    }
    notify(!anyLocked ? 'Class register locked.' : 'Class register unlocked by Developer.', 'info');
  };

  const processQrPayload = async (rawPayload: string) => {
    const cleaned = rawPayload.replace(/^VSP:/i, '').trim();
    const stu = students.find(
      (s) => s.studentCode.toLowerCase() === cleaned.toLowerCase()
    );
    if (!stu) {
      notify(`No student found for QR code "${cleaned}".`, 'error');
      return;
    }
    await setAttendanceMark(stu, selectedDay, 'P', true);
  };

  const stopScanner = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  };

  const startScanner = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('Camera API unavailable. Use manual code entry below.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
        const tick = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height);
              if (code?.data) {
                const now = Date.now();
                if (
                  lastScanRef.current.code !== code.data ||
                  now - lastScanRef.current.ts > 4000
                ) {
                  lastScanRef.current = { code: code.data, ts: now };
                  void processQrPayload(code.data);
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }, 150);
    } catch {
      notify('Camera permission denied. You can still mark students below.', 'error');
    }
  };

  useEffect(() => {
    return () => stopScanner();
  }, []);

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const stu = students.find((s) => s.id === leaveForm.studentId);
    if (!stu || !leaveForm.reason.trim()) return;
    const classTeacher = staffList.find(
      (st) => st.category === 'teacher' && st.assignedClassTeacher === stu.grade
    );
    const id = generateDocId('leave');
    try {
      await setDoc(schoolDoc('leaveRequests', id), {
        studentId: stu.id,
        studentName: stu.fullName,
        grade: stu.grade,
        yearBs: schoolProfile.academicYearBs,
        monthBs: selectedMonth,
        dayNumber: Number(leaveForm.dayNumber),
        reason: leaveForm.reason.trim(),
        status: 'pending',
        requestedByUid: user.uid,
        requestedByName: userProfile?.displayName || user.displayName || 'Parent',
        routedToTeacher: classTeacher?.fullName || 'Head Teacher',
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setLeaveForm({ studentId: '', dayNumber: 12, reason: '' });
      notify(`Leave request routed automatically to ${classTeacher?.fullName || 'Head Teacher'}.`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `leaveRequests/${id}`);
    }
  };

  const handleLeaveDecision = async (req: LeaveRequest, decision: 'approved' | 'rejected') => {
    try {
      await updateDoc(schoolDoc('leaveRequests', req.id), {
        status: decision,
        updatedAt: serverTimestamp(),
      });
      if (decision === 'approved') {
        const stu = students.find((s) => s.id === req.studentId);
        if (stu) {
          await setAttendanceMark(stu, req.dayNumber, 'L', false);
        }
      }
      notify(
        decision === 'approved'
          ? `Approved — Yellow "L" synced to ${req.studentName}'s register (Day ${req.dayNumber}).`
          : 'Leave request rejected.',
        'success'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leaveRequests/${req.id}`);
    }
  };

  const handleExportRegisterCsv = () => {
    const headers = ['Roll', 'Student Code', 'Name', ...DAYS.map((d) => `D${d}`), 'P', 'A', 'L', 'H', 'Attendance %'];
    const rows = classStudents.map((stu) => {
      const days = getAttDoc(stu.id)?.days || {};
      let p = 0, a = 0, l = 0, h = 0;
      const cells = DAYS.map((d) => {
        const v = (days[String(d)] || '') as AttendanceMark;
        if (v === 'P') p++;
        if (v === 'A') a++;
        if (v === 'L') l++;
        if (v === 'H') h++;
        return v;
      });
      const denom = p + a + l;
      const pct = denom > 0 ? `${Math.round((p / denom) * 100)}%` : '—';
      return [stu.rollNo, stu.studentCode, stu.fullName, ...cells, p, a, l, h, pct];
    });
    exportRowsToCsv(`Attendance_${selectedGrade}_${monthKey}_${schoolProfile.academicYearBs}.csv`.replace(/\s+/g, '_'), headers, rows);
    notify('Monthly attendance register CSV exported.', 'success');
  };

  const cardsToPrint = singleCardId
    ? students.filter((s) => s.id === singleCardId)
    : classStudents;

  const handleCardPhotoUpload = async (stu: Student, file: File | null) => {
    if (!file || !isStaff) return;
    try {
      const dataUrl = await compressImageFile(file, 260, 0.72);
      if (dataUrl.length > 140000) {
        notify('तस्बिर अलि ठूलो भयो। कृपया सानो साइजको फोटो छान्नुहोस्।', 'error');
        return;
      }
      await updateDoc(schoolDoc('students', stu.id), {
        photoDataUrl: dataUrl,
        updatedAt: serverTimestamp(),
      });
      notify(`${stu.fullName} को ID Card फोटो अपडेट भयो!`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `students/${stu.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <p className="text-xs text-slate-500">Module 9 · कक्षागत व्यक्तिगत हाजिरी खाता र QR कार्ड</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            QR Attendance, ID Cards & Register
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedGrade}
            onChange={(e) => setSelectedGrade(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-devanagari"
          >
            {BS_MONTHS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </div>

      {/* Sub-module Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit no-print">
        {[
          { id: 'register' as const, label: 'Individual Register (1–32)' },
          { id: 'scanner' as const, label: 'Live QR Scanner' },
          { id: 'cards' as const, label: 'Printable QR ID Cards' },
          { id: 'leaves' as const, label: `Leave Requests (${leaves.filter((l) => l.status === 'pending').length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              if (scanning && t.id !== 'scanner') stopScanner();
              setSubTab(t.id);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Monthly Individual Attendance Register (1-32) */}
      {subTab === 'register' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span>Click any day cell to cycle:</span>
              <span className="font-semibold text-emerald-700">P Present</span>
              <span className="font-semibold text-rose-700">A Absent</span>
              <span className="font-semibold text-amber-700">L Approved Leave</span>
              <span className="font-semibold text-red-800">H Holiday</span>
            </div>
            <div className="flex items-center gap-2">
              {isDeveloper && (
                <button
                  onClick={() => void handleToggleLock()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  {classStudents.some((s) => getAttDoc(s.id)?.isLocked) ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" /> Unlock Register
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" /> Lock Month
                    </>
                  )}
                </button>
              )}
              <button
                onClick={handleExportRegisterCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Export Excel/CSV
              </button>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0f2744] text-white rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
            </div>
          </div>

          <div className="print-only p-4 text-center border-b border-slate-300">
            <h2 className="font-bold text-lg font-devanagari">{schoolProfile.schoolNameNp}</h2>
            <p className="text-xs">Individual Attendance Register · {selectedGrade} · {selectedMonth} {schoolProfile.academicYearBs}</p>
          </div>

          {classStudents.length === 0 ? (
            <div className="p-12 text-center">
              <QrCode className="w-9 h-9 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-700">No individual students in {selectedGrade}</p>
              <p className="text-xs text-slate-500 mt-1">Add students in Module 8 → Individual QR Students tab (or try Class 8 / Class 10).</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2.5 text-left font-semibold min-w-[155px] border-r border-slate-200">
                      Student ({selectedGrade})
                    </th>
                    {DAYS.map((d) => (
                      <th key={d} className="px-1 py-2 font-mono text-center min-w-[26px] border-r border-slate-100">
                        {d}
                      </th>
                    ))}
                    <th className="px-2 py-2 text-center font-semibold text-emerald-700">P</th>
                    <th className="px-2 py-2 text-center font-semibold text-rose-700">A</th>
                    <th className="px-2 py-2 text-center font-semibold text-amber-700">L</th>
                    <th className="px-2 py-2 text-center font-semibold text-red-800">H</th>
                    <th className="px-2.5 py-2 text-right font-semibold">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {classStudents.map((stu) => {
                    const att = getAttDoc(stu.id);
                    const days = att?.days || {};
                    let p = 0, a = 0, l = 0, h = 0;
                    DAYS.forEach((d) => {
                      const v = days[String(d)];
                      if (v === 'P') p++;
                      if (v === 'A') a++;
                      if (v === 'L') l++;
                      if (v === 'H') h++;
                    });
                    const denom = p + a + l;
                    const pct = denom > 0 ? Math.round((p / denom) * 100) : 0;

                    return (
                      <tr key={stu.id} className="hover:bg-slate-50">
                        <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-slate-200 font-medium text-slate-900">
                          <span className="font-mono text-slate-400 mr-1.5">{stu.rollNo}.</span>
                          {stu.fullName}
                        </td>
                        {DAYS.map((d) => {
                          const mark = (days[String(d)] || '') as AttendanceMark;
                          return (
                            <td key={d} className="p-0.5 border-r border-slate-100 text-center">
                              <button
                                disabled={!isStaff}
                                onClick={() => {
                                  const next = MARK_CYCLE[(MARK_CYCLE.indexOf(mark) + 1) % MARK_CYCLE.length];
                                  void setAttendanceMark(stu, d, next, false);
                                }}
                                className={`w-6 h-6 rounded text-[10px] font-mono transition-colors cursor-pointer disabled:cursor-default ${markCellStyle(mark)}`}
                                title={`${stu.fullName} · Day ${d}: ${mark || 'Blank'}`}
                              >
                                {mark || '·'}
                              </button>
                            </td>
                          );
                        })}
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-emerald-700">{p}</td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-rose-700">{a}</td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-amber-700">{l}</td>
                        <td className="px-2 py-2 text-center font-mono tabular-nums font-semibold text-red-800">{h}</td>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums font-bold text-slate-900">
                          {denom > 0 ? `${pct}%` : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Live Camera QR Scanner */}
      {subTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Live Camera QR Scanner</h2>
                <p className="text-xs text-slate-500">Marks Green &ldquo;P&rdquo; with chime and timestamp</p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs text-slate-600">Day:</label>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(Math.min(32, Math.max(1, Number(e.target.value))))}
                  className="w-16 px-2 py-1.5 text-sm border border-slate-300 rounded-lg font-mono text-center"
                />
                {!scanning ? (
                  <button
                    onClick={() => void startScanner()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9f1239] hover:bg-[#881337] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" /> Start Camera
                  </button>
                ) : (
                  <button
                    onClick={stopScanner}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    <StopCircle className="w-3.5 h-3.5" /> Stop
                  </button>
                )}
              </div>
            </div>

            <div className="relative aspect-video bg-slate-950 rounded-xl overflow-hidden flex items-center justify-center">
              <video ref={videoRef} playsInline muted className={`w-full h-full object-cover ${scanning ? '' : 'hidden'}`} />
              <canvas ref={canvasRef} className="hidden" />
              {!scanning && (
                <div className="text-center text-slate-400 p-6">
                  <QrCode className="w-12 h-12 mx-auto mb-2 text-slate-500" />
                  <p className="text-sm font-medium text-slate-200">Click &ldquo;Start Camera&rdquo; to scan Student QR ID Cards</p>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualCode.trim()) {
                  void processQrPayload(manualCode);
                  setManualCode('');
                }
              }}
              className="flex items-center gap-2 pt-2"
            >
              <input
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or enter Student Code (e.g. HSS-2083-801)..."
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
              <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer">
                Mark Present
              </button>
            </form>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Recent Scan Log</h2>
            {scanLog.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">No scans recorded in this session yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {scanLog.map((s, idx) => (
                  <li key={`${s.code}_${idx}`} className="py-2.5 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <p className="font-semibold text-slate-900">{s.name}</p>
                        <p className="text-xs font-mono text-slate-500">{s.code}</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-600 tabular-nums">{s.time}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Printable QR ID Cards (Individual & Bulk Class Print) */}
      {subTab === 'cards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 no-print">
            <p className="text-xs text-slate-600">
              Showing {cardsToPrint.length} QR Student ID cards · {selectedGrade} · AY {schoolProfile.academicYearBs}
            </p>
            <div className="flex items-center gap-2">
              {singleCardId && (
                <button
                  onClick={() => setSingleCardId(null)}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 rounded-lg"
                >
                  Show All Class Cards
                </button>
              )}
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] text-white rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                {singleCardId ? 'Print Single ID Card' : 'Bulk Print Class ID Cards'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {cardsToPrint.map((stu) => (
              <div
                key={stu.id}
                className="bg-white border-2 border-[#0f2744] rounded-xl overflow-hidden print-break-inside-avoid"
              >
                <div className="bg-[#0f2744] text-white px-4 py-3 text-center">
                  <p className="text-[11px] font-devanagari text-rose-200">{schoolProfile.schoolNameNp}</p>
                  <p className="text-xs font-bold">{schoolProfile.schoolNameEn}</p>
                  <p className="text-[10px] text-slate-300">Student QR ID Card · AY {schoolProfile.academicYearBs}</p>
                </div>
                <div className="p-4 flex items-start gap-3">
                  {/* Student Passport Photo */}
                  <div className="shrink-0 flex flex-col items-center gap-1">
                    <div className="w-[72px] h-[86px] rounded-lg border-2 border-[#0f2744]/20 bg-slate-100 overflow-hidden flex items-center justify-center">
                      {stu.photoDataUrl ? (
                        <img
                          src={stu.photoDataUrl}
                          alt={stu.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="w-8 h-8 text-slate-300" />
                      )}
                    </div>
                    {isStaff && (
                      <label className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-[#0f2744] cursor-pointer">
                        <Camera className="w-2.5 h-2.5" />
                        <span>{stu.photoDataUrl ? 'Change' : 'Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            void handleCardPhotoUpload(stu, f);
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {/* Student Details */}
                  <div className="min-w-0 flex-1 text-[11px] space-y-0.5">
                    <p className="font-bold text-slate-900 text-sm leading-tight truncate">{stu.fullName}</p>
                    {stu.fullNameNp && <p className="text-slate-600 font-devanagari text-[11px] truncate">{stu.fullNameNp}</p>}
                    <p className="text-slate-700 font-medium tabular-nums">{stu.grade} · Roll {stu.rollNo}</p>
                    <p className="font-mono text-[#9f1239] font-semibold truncate">ID: {stu.studentCode}</p>
                    {stu.registrationNo && (
                      <p className="font-mono text-slate-700 truncate">Reg: {stu.registrationNo}</p>
                    )}
                    {stu.symbolNo && (
                      <p className="font-mono text-slate-700 truncate">Sym: {stu.symbolNo}</p>
                    )}
                    {stu.iemisStudentNo && (
                      <p className="font-mono text-slate-700 truncate">IEMIS: {stu.iemisStudentNo}</p>
                    )}
                    <p className="text-slate-500 truncate pt-0.5">Guardian: {stu.guardianName || '—'}</p>
                  </div>

                  {/* Scannable QR Code */}
                  <div className="w-[74px] h-[74px] shrink-0 border border-slate-200 rounded-lg p-1 bg-white flex items-center justify-center">
                    {qrMap[stu.id] ? (
                      <img src={qrMap[stu.id]} alt={`QR code for ${stu.fullName}`} className="w-full h-full object-contain" />
                    ) : (
                      <QrCode className="w-7 h-7 text-slate-300" />
                    )}
                  </div>
                </div>
                <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500 no-print">
                  <span>{schoolProfile.phone}</span>
                  <button
                    onClick={() => {
                      setSingleCardId(stu.id);
                      window.setTimeout(() => window.print(), 200);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#0f2744] hover:underline cursor-pointer"
                  >
                    <Download className="w-3 h-3" /> Print This Card
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Auto-Routed Student Leave Requests */}
      {subTab === 'leaves' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={(e) => void handleSubmitLeave(e)} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
            <div>
              <h2 className="text-base font-bold text-slate-900">Submit Student Leave Request</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Auto-routed to the Assigned Class Teacher (from Module 7). Approval syncs Yellow &ldquo;L&rdquo; to the register.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student</label>
              <select
                required
                value={leaveForm.studentId}
                onChange={(e) => setLeaveForm({ ...leaveForm, studentId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.grade}, Roll {s.rollNo})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Day of {selectedMonth}</label>
              <input
                type="number"
                min={1}
                max={32}
                required
                value={leaveForm.dayNumber}
                onChange={(e) => setLeaveForm({ ...leaveForm, dayNumber: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Leave</label>
              <textarea
                rows={3}
                required
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                placeholder="e.g. Fever / family ceremony"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0f2744] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Send className="w-4 h-4" /> Submit & Auto-Route Leave
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">
                {isStaff ? 'Routed Leave Queue (Staff / Class Teacher / Head Teacher)' : 'My Submitted Leave Requests (निजी)'}
              </span>
            </div>
            {leaves.length === 0 ? (
              <p className="p-10 text-center text-xs text-slate-500">
                {isStaff ? 'No leave requests submitted yet.' : 'तपाईंले पठाएको बिदा निवेदन यहाँ मात्र देखिन्छ (अरू अभिभावक र SMC/PTA ले देख्दैनन्)।'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {leaves.map((req) => (
                  <li key={req.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {req.studentName} · {req.grade} · Day {req.dayNumber}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{req.reason}</p>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Routed to: {req.routedToTeacher || 'Head Teacher'} · Status:{' '}
                        <span
                          className={`font-semibold uppercase ${
                            req.status === 'approved'
                              ? 'text-emerald-700'
                              : req.status === 'rejected'
                              ? 'text-rose-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {req.status}
                        </span>
                      </p>
                    </div>
                    {isStaff && req.status === 'pending' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => void handleLeaveDecision(req, 'approved')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve (L)
                        </button>
                        <button
                          onClick={() => void handleLeaveDecision(req, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-100 text-rose-700 rounded-lg cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
