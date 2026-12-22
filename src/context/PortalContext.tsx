import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, limit, onSnapshot, query, runTransaction, serverTimestamp, setDoc, where } from 'firebase/firestore';
import {
  DEFAULT_SCHOOL_PROFILE,
  DEFAULT_SUBJECTS,
  isDeveloperEmail,
} from '../constants/school';
import {
  auth,
  db,
  DEFAULT_SCHOOL_ID,
  googleProvider,
  handleFirestoreError,
  isTransientNetworkError,
  OperationType,
  schoolCol,
  schoolDoc,
  setActiveSchoolId,
} from '../lib/firebase';
import {
  purgeAllSmartCaches,
  readFastCache,
  writeFastCache,
} from '../lib/fastCache';
import {
  captureInviteTokenFromUrl,
  clearPendingInviteToken,
  getPendingInviteToken,
} from '../lib/invite';
import { ApprovalStatus, SchoolInvite, SchoolProfile, UserProfile, UserRole } from '../types/portal';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface PortalContextValue {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  actualRole: UserRole;
  effectiveRole: UserRole;
  approvalStatus: ApprovalStatus;
  isApproved: boolean;
  isDeveloper: boolean;
  isStaff: boolean;
  isAdminOrHead: boolean;
  canViewLetterhead: boolean;
  canViewSip: boolean;
  canViewStudents: boolean;
  canViewCalendar: boolean;
  canViewCustomRecords: boolean;
  canViewLibrary: boolean;
  pendingInviteToken: string | null;
  activeSchoolId: string;
  switchDeveloperSchool: (schoolId: string) => void;
  viewAsRole: UserRole | null;
  setViewAsRole: (role: UserRole | null) => void;
  schoolProfile: SchoolProfile;
  allSubjects: string[];
  signInGoogle: () => Promise<void>;
  signInEmailPassword: (email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  clearAppCache: () => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | undefined>(undefined);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [viewAsRole, setViewAsRole] = useState<UserRole | null>(null);
  const [activeSchoolId, setActiveSchoolIdState] = useState<string>(DEFAULT_SCHOOL_ID);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile>(DEFAULT_SCHOOL_PROFILE);
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() =>
    captureInviteTokenFromUrl()
  );
  const claimingInviteRef = useRef(false);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;
    let bootTimer: number | undefined;

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      if (bootTimer !== undefined) {
        window.clearTimeout(bootTimer);
        bootTimer = undefined;
      }
      setUser(firebaseUser);
      if (!firebaseUser) {
        setActiveSchoolId(DEFAULT_SCHOOL_ID);
        setActiveSchoolIdState(DEFAULT_SCHOOL_ID);
        setUserProfile(null);
        setViewAsRole(null);
        setSchoolProfile(DEFAULT_SCHOOL_PROFILE);
        setCustomSubjects([]);
        setAuthReady(true);
        return;
      }

      const dev = isDeveloperEmail(firebaseUser.email) && firebaseUser.emailVerified;
      const userRef = doc(db, 'users', firebaseUser.uid);

      // Layer 1: Instant 0ms boot hydration from cached user profile so low-bandwidth phones never spin on startup
      const cachedUser = readFastCache<UserProfile>('auth', `user_${firebaseUser.uid}`);
      if (cachedUser?.data) {
        const cachedSid = cachedUser.data.schoolId || DEFAULT_SCHOOL_ID;
        setActiveSchoolId(cachedSid);
        setActiveSchoolIdState(cachedSid);
        setUserProfile(cachedUser.data);
        const cachedSchool = readFastCache<SchoolProfile>(cachedSid, 'schoolProfile');
        if (cachedSchool?.data) setSchoolProfile(cachedSchool.data);
        const cachedSubj = readFastCache<string[]>(cachedSid, 'customSubjects');
        if (cachedSubj?.data) setCustomSubjects(cachedSubj.data);
        setAuthReady(true);
      } else {
        // Safety cap: never hang infinitely on "Loading..." if cellular drops during initial auth fetch
        bootTimer = window.setTimeout(() => {
          if (dev) {
            setUserProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || 'Developer',
              role: 'developer',
              schoolId: DEFAULT_SCHOOL_ID,
              approvalStatus: 'approved',
              isVerified: true,
            });
          }
          setAuthReady(true);
        }, 3500);
      }

      // Real-time listener so pending users unlock into the portal the instant School/Developer approves
      unsubUserDoc = onSnapshot(
        userRef,
        (snap) => {
          if (bootTimer !== undefined) {
            window.clearTimeout(bootTimer);
            bootTimer = undefined;
          }
          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            if (dev && (data.role !== 'developer' || data.approvalStatus === 'pending' || data.approvalStatus === 'rejected')) {
              const devSchool = data.schoolId || DEFAULT_SCHOOL_ID;
              setActiveSchoolId(devSchool);
              setActiveSchoolIdState(devSchool);
              void setDoc(
                userRef,
                {
                  displayName: firebaseUser.displayName || data.displayName || 'Developer',
                  role: 'developer',
                  schoolId: devSchool,
                  approvalStatus: 'approved',
                  isVerified: true,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
              setUserProfile({ ...data, role: 'developer', schoolId: devSchool, approvalStatus: 'approved', isVerified: true });
              setAuthReady(true);
              return;
            }

            const activeInvite = !dev ? getPendingInviteToken() : null;
            if (
              activeInvite &&
              (data.approvalStatus === 'pending' || data.approvalStatus === 'rejected') &&
              !claimingInviteRef.current
            ) {
              claimingInviteRef.current = true;
              const inviteRef = doc(db, 'schoolInvites', activeInvite);
              void runTransaction(db, async (tx) => {
                const invSnap = await tx.get(inviteRef);
                if (!invSnap.exists()) throw new Error('INVITE_NOT_FOUND');
                const inv = invSnap.data() as Omit<SchoolInvite, 'id'>;
                if (!inv.active || (inv.maxUses > 0 && inv.usedCount >= inv.maxUses)) throw new Error('INVITE_EXPIRED');
                if (inv.role !== 'head_teacher' && inv.role !== 'teacher') {
                  throw new Error('INVITE_INVALID_ROLE');
                }
                const targetSchoolId = inv.schoolId || DEFAULT_SCHOOL_ID;
                tx.update(inviteRef, {
                  usedCount: inv.usedCount + 1,
                  updatedAt: serverTimestamp(),
                });
                tx.update(userRef, {
                  displayName: firebaseUser.displayName || data.displayName || 'School Member',
                  role: inv.role,
                  schoolId: targetSchoolId,
                  approvalStatus: 'approved',
                  inviteToken: activeInvite,
                  isVerified: firebaseUser.emailVerified,
                  updatedAt: serverTimestamp(),
                });
                return { role: inv.role, schoolId: targetSchoolId };
              })
                .then(({ role: grantedRole, schoolId: grantedSchoolId }) => {
                  clearPendingInviteToken();
                  setPendingInviteToken(null);
                  setActiveSchoolId(grantedSchoolId);
                  setActiveSchoolIdState(grantedSchoolId);
                  setUserProfile({
                    ...data,
                    role: grantedRole,
                    schoolId: grantedSchoolId,
                    approvalStatus: 'approved',
                    inviteToken: activeInvite,
                    isVerified: firebaseUser.emailVerified,
                  });
                  notify(
                    grantedRole === 'head_teacher'
                      ? 'प्रधानाध्यापक (Head Teacher) को रूपमा बिना Approval सिधै प्रवेश मिल्यो!'
                      : 'फोकल पर्सन / शिक्षकको रूपमा बिना Approval सिधै प्रवेश मिल्यो!',
                    'success'
                  );
                })
                .catch(() => {
                  clearPendingInviteToken();
                  setPendingInviteToken(null);
                  const fallbackSid = data.schoolId || DEFAULT_SCHOOL_ID;
                  setActiveSchoolId(fallbackSid);
                  setActiveSchoolIdState(fallbackSid);
                  setUserProfile(data);
                  notify('Invite लिंक म्याद सकिएको वा बन्द गरिएको छ। कृपया नयाँ विद्यालय दर्ता गर्नुहोस् वा Approval अनुरोध पठाउनुहोस्।', 'error');
                })
                .finally(() => {
                  claimingInviteRef.current = false;
                  setAuthReady(true);
                });
              return;
            }

            if (activeInvite && data.approvalStatus === 'approved') {
              clearPendingInviteToken();
              setPendingInviteToken(null);
            }
            if (!dev) {
              const resolvedSchoolId = data.schoolId || DEFAULT_SCHOOL_ID;
              setActiveSchoolId(resolvedSchoolId);
              setActiveSchoolIdState(resolvedSchoolId);
            }
            setUserProfile(data);
            writeFastCache('auth', `user_${firebaseUser.uid}`, data, 5 * 60 * 1000, 7 * 24 * 60 * 60 * 1000);
            setAuthReady(true);
          } else {
            const activeInvite = !dev ? getPendingInviteToken() : null;
            if (activeInvite && !claimingInviteRef.current) {
              claimingInviteRef.current = true;
              const inviteRef = doc(db, 'schoolInvites', activeInvite);
              void runTransaction(db, async (tx) => {
                const invSnap = await tx.get(inviteRef);
                if (!invSnap.exists()) throw new Error('INVITE_NOT_FOUND');
                const inv = invSnap.data() as Omit<SchoolInvite, 'id'>;
                if (!inv.active || (inv.maxUses > 0 && inv.usedCount >= inv.maxUses)) throw new Error('INVITE_EXPIRED');
                if (inv.role !== 'head_teacher' && inv.role !== 'teacher') {
                  throw new Error('INVITE_INVALID_ROLE');
                }
                const targetSchoolId = inv.schoolId || DEFAULT_SCHOOL_ID;
                const profilePayload: UserProfile = {
                  uid: firebaseUser.uid,
                  email: firebaseUser.email || '',
                  displayName:
                    firebaseUser.displayName ||
                    (inv.role === 'head_teacher' ? 'Head Teacher' : 'Focal Person'),
                  role: inv.role,
                  schoolId: targetSchoolId,
                  requestedRole: '',
                  approvalStatus: 'approved',
                  assignedClass: '',
                  phone: '',
                  requestNote: '',
                  inviteToken: activeInvite,
                  isVerified: firebaseUser.emailVerified,
                };
                tx.update(inviteRef, {
                  usedCount: inv.usedCount + 1,
                  updatedAt: serverTimestamp(),
                });
                tx.set(userRef, {
                  ...profilePayload,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                return profilePayload;
              })
                .then((grantedProfile) => {
                  clearPendingInviteToken();
                  setPendingInviteToken(null);
                  const sid = grantedProfile.schoolId || DEFAULT_SCHOOL_ID;
                  setActiveSchoolId(sid);
                  setActiveSchoolIdState(sid);
                  setUserProfile(grantedProfile);
                  notify(
                    grantedProfile.role === 'head_teacher'
                      ? 'प्रधानाध्यापक (Head Teacher) को रूपमा बिना Approval सिधै प्रवेश मिल्यो!'
                      : 'फोकल पर्सन / शिक्षकको रूपमा बिना Approval सिधै प्रवेश मिल्यो!',
                    'success'
                  );
                })
                .catch(() => {
                  clearPendingInviteToken();
                  setPendingInviteToken(null);
                  const fallbackProfile: UserProfile = {
                    uid: firebaseUser.uid,
                    email: firebaseUser.email || '',
                    displayName: firebaseUser.displayName || 'School Member',
                    role: 'parent',
                    schoolId: DEFAULT_SCHOOL_ID,
                    requestedRole: '',
                    approvalStatus: 'pending',
                    assignedClass: '',
                    phone: '',
                    requestNote: '',
                    isVerified: firebaseUser.emailVerified,
                  };
                  void setDoc(userRef, {
                    ...fallbackProfile,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  }).catch(() => {});
                  setActiveSchoolId(DEFAULT_SCHOOL_ID);
                  setActiveSchoolIdState(DEFAULT_SCHOOL_ID);
                  setUserProfile(fallbackProfile);
                  notify('Invite लिंक म्याद सकिएको वा बन्द गरिएको छ। कृपया नयाँ विद्यालय दर्ता गर्नुहोस् वा Approval अनुरोध पठाउनुहोस्।', 'error');
                })
                .finally(() => {
                  claimingInviteRef.current = false;
                  setAuthReady(true);
                });
              return;
            }

            const initialRole: UserRole = dev ? 'developer' : 'parent';
            const initialStatus: ApprovalStatus = dev ? 'approved' : 'pending';
            const newProfile: UserProfile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || (dev ? 'Developer' : 'School Member'),
              role: initialRole,
              schoolId: dev ? DEFAULT_SCHOOL_ID : '',
              requestedRole: '',
              approvalStatus: initialStatus,
              assignedClass: '',
              phone: '',
              requestNote: '',
              isVerified: firebaseUser.emailVerified,
            };
            void setDoc(userRef, {
              ...newProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch((err) => {
              console.error('Error creating user profile:', err);
              setAuthReady(true);
            });
            setActiveSchoolId(DEFAULT_SCHOOL_ID);
            setActiveSchoolIdState(DEFAULT_SCHOOL_ID);
            setUserProfile(newProfile);
            setAuthReady(true);
          }
        },
        (err) => {
          console.error('Error syncing user profile:', err);
          if (dev) {
            setUserProfile({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || 'Raj Rai',
              role: 'developer',
              approvalStatus: 'approved',
              isVerified: true,
            });
          }
          setAuthReady(true);
        }
      );
    });

    return () => {
      if (bootTimer !== undefined) window.clearTimeout(bootTimer);
      if (unsubUserDoc) unsubUserDoc();
      unsubAuth();
    };
  }, []);

  const isDeveloper = Boolean(
    user && (userProfile?.role === 'developer' || (isDeveloperEmail(user.email) && user.emailVerified))
  );
  const approvalStatus: ApprovalStatus = isDeveloper
    ? 'approved'
    : userProfile?.approvalStatus ?? 'approved';
  const isApproved = isDeveloper || approvalStatus === 'approved';

  const switchDeveloperSchool = useCallback(
    (schoolId: string) => {
      if (!isDeveloper) return;
      const next = schoolId.trim() || DEFAULT_SCHOOL_ID;
      setActiveSchoolId(next);
      setActiveSchoolIdState(next);
      setSchoolProfile(DEFAULT_SCHOOL_PROFILE);
      setCustomSubjects([]);
      notify(next === DEFAULT_SCHOOL_ID ? 'मुख्य विद्यालय (Default School) खोलियो।' : `विद्यालय (${next}) खोलियो।`, 'info');
    },
    [isDeveloper, notify]
  );

  // Subscribe to schoolProfile/main and customSubjects only once user is approved
  const uid = user?.uid;
  const profileReady = Boolean(userProfile) && isApproved;
  useEffect(() => {
    if (!authReady || !uid || !profileReady) return;
    setActiveSchoolId(activeSchoolId);

    // Layer 3: Hydrate per-school profile & subjects synchronously before network listener responds
    const cachedProf = readFastCache<SchoolProfile>(activeSchoolId, 'schoolProfile');
    if (cachedProf?.data) {
      setSchoolProfile({ ...DEFAULT_SCHOOL_PROFILE, ...cachedProf.data });
    }
    const cachedSubjects = readFastCache<string[]>(activeSchoolId, 'customSubjects');
    if (cachedSubjects?.data) {
      setCustomSubjects(cachedSubjects.data);
    }

    const unsubProfile = onSnapshot(
      schoolDoc('schoolProfile', 'main'),
      (snap) => {
        if (snap.exists()) {
          const merged: SchoolProfile = {
            ...DEFAULT_SCHOOL_PROFILE,
            ...(snap.data() as Partial<SchoolProfile>),
            id: snap.id,
          };
          setSchoolProfile(merged);
          writeFastCache(activeSchoolId, 'schoolProfile', merged, 5 * 60 * 1000, 7 * 24 * 60 * 60 * 1000);
        } else {
          setSchoolProfile(DEFAULT_SCHOOL_PROFILE);
        }
      },
      (err) => {
        console.warn('schoolProfile read notice:', err.message);
      }
    );

    const subjQuery = query(
      schoolCol('customSubjects'),
      where('visibility', '==', 'school'),
      limit(50)
    );
    const unsubSubjects = onSnapshot(
      subjQuery,
      (snap) => {
        const names = snap.docs
          .map((d) => String(d.data().name || '').trim())
          .filter(Boolean);
        setCustomSubjects(names);
        writeFastCache(activeSchoolId, 'customSubjects', names, 10 * 60 * 1000, 7 * 24 * 60 * 60 * 1000);
      },
      (err) => {
        if (isTransientNetworkError(err)) {
          console.warn('customSubjects transient network notice — keeping cached subjects:', err.message);
          return;
        }
        handleFirestoreError(err, OperationType.LIST, 'customSubjects');
      }
    );

    return () => {
      unsubProfile();
      unsubSubjects();
    };
  }, [authReady, uid, profileReady, activeSchoolId]);

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      notify(msg, 'error');
    }
  }, [notify]);

  const signInEmailPassword = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        notify('सफलतापूर्वक लगइन भयो!', 'success');
        return true;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/operation-not-allowed') {
          notify(
            'Firebase Console मा Email/Password Sign-in method पहिले Enable गर्नुहोस्।',
            'error'
          );
        } else if (
          code === 'auth/invalid-credential' ||
          code === 'auth/wrong-password' ||
          code === 'auth/user-not-found'
        ) {
          notify(
            'इमेल (ID) वा पासवर्ड मिलेन। पहिलोपटक हो भने Google बाट लगइन गरी पासवर्ड बनाउनुहोस्।',
            'error'
          );
        } else if (code === 'auth/too-many-requests') {
          notify('धेरै पटक गलत प्रयास भयो। एकछिन पछि पुनः प्रयास गर्नुहोस्।', 'error');
        } else if (code === 'auth/invalid-email') {
          notify('सही इमेल ठेगाना (Login ID) लेख्नुहोस्।', 'error');
        } else {
          notify(err instanceof Error ? err.message : 'लगइन असफल भयो।', 'error');
        }
        return false;
      }
    },
    [notify]
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<boolean> => {
      const cleaned = email.trim();
      if (!cleaned) {
        notify('कृपया पहिले माथि आफ्नो Login ID (Email) लेख्नुहोस्।', 'error');
        return false;
      }
      try {
        await sendPasswordResetEmail(auth, cleaned);
        notify(
          'पासवर्ड रिसेट लिङ्क तपाईंको इमेलमा पठाइएको छ। कृपया Inbox र Spam फोल्डर जाँच्नुहोस्।',
          'success'
        );
        return true;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/invalid-email') {
          notify('सही इमेल ठेगाना (Login ID) लेख्नुहोस्।', 'error');
        } else if (code === 'auth/operation-not-allowed') {
          notify(
            'Firebase Console मा Email/Password Sign-in method पहिले Enable गर्नुहोस्।',
            'error'
          );
        } else if (code === 'auth/too-many-requests') {
          notify('धेरै पटक प्रयास भयो। एकछिन पछि पुनः प्रयास गर्नुहोस्।', 'error');
        } else if (code === 'auth/user-not-found') {
          notify(
            'यदि यो इमेलमा पासवर्ड सेट गरिएको छ भने, रिसेट लिङ्क इमेलमा पठाइएको छ। Inbox र Spam जाँच्नुहोस्।',
            'info'
          );
          return true;
        } else {
          notify(err instanceof Error ? err.message : 'रिसेट लिङ्क पठाउन सकिएन।', 'error');
        }
        return false;
      }
    },
    [notify]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setActiveSchoolId(DEFAULT_SCHOOL_ID);
    setActiveSchoolIdState(DEFAULT_SCHOOL_ID);
    setViewAsRole(null);
    notify('Signed out safely.', 'info');
  }, [notify]);

  const clearAppCache = useCallback(async () => {
    await purgeAllSmartCaches();
    notify('क्यास सफा भयो! पोर्टल अब झन् छिटो चल्नेछ।', 'success');
  }, [notify]);

  const actualRole: UserRole = isDeveloper ? 'developer' : userProfile?.role ?? 'parent';
  const effectiveRole: UserRole = isDeveloper && viewAsRole ? viewAsRole : actualRole;
  const isStaff = isApproved && (effectiveRole === 'developer' || effectiveRole === 'head_teacher' || effectiveRole === 'teacher');
  const isAdminOrHead = isApproved && (effectiveRole === 'developer' || effectiveRole === 'head_teacher');
  const isSmcOrPta = effectiveRole === 'smc' || effectiveRole === 'pta';
  const canViewLetterhead =
    isStaff ||
    (isApproved && effectiveRole === 'parent' && Boolean(schoolProfile.allowParentsLetterhead)) ||
    (isApproved && isSmcOrPta && Boolean(schoolProfile.allowSmcPtaLetterhead));
  const canViewSip =
    isStaff ||
    (isApproved && effectiveRole === 'parent' && Boolean(schoolProfile.allowParentsSip)) ||
    (isApproved && isSmcOrPta && Boolean(schoolProfile.allowSmcPtaSip));
  const canViewStudents =
    isStaff ||
    (isApproved && effectiveRole === 'parent' && Boolean(schoolProfile.allowParentsStudents)) ||
    (isApproved && isSmcOrPta && Boolean(schoolProfile.allowSmcPtaStudents));
  const canViewCalendar =
    isStaff ||
    (isApproved && effectiveRole === 'parent' && Boolean(schoolProfile.allowParentsCalendar)) ||
    (isApproved && isSmcOrPta && Boolean(schoolProfile.allowSmcPtaCalendar));
  const canViewCustomRecords =
    isStaff ||
    (isApproved && effectiveRole === 'parent' && Boolean(schoolProfile.allowParentsCustomRecords)) ||
    (isApproved && isSmcOrPta && Boolean(schoolProfile.allowSmcPtaCustomRecords));
  const canViewLibrary =
    isStaff ||
    (isApproved && effectiveRole === 'parent' && Boolean(schoolProfile.allowParentsLibrary)) ||
    (isApproved && isSmcOrPta && Boolean(schoolProfile.allowSmcPtaLibrary));

  const allSubjects = Array.from(new Set([...DEFAULT_SUBJECTS, ...customSubjects]));

  return (
    <PortalContext.Provider
      value={{
        user,
        authReady,
        userProfile,
        actualRole,
        effectiveRole,
        approvalStatus,
        isApproved,
        isDeveloper,
        isStaff,
        isAdminOrHead,
        canViewLetterhead,
        canViewSip,
        canViewStudents,
        canViewCalendar,
        canViewCustomRecords,
        canViewLibrary,
        pendingInviteToken,
        activeSchoolId,
        switchDeveloperSchool,
        viewAsRole,
        setViewAsRole,
        schoolProfile,
        allSubjects,
        signInGoogle,
        signInEmailPassword,
        sendPasswordReset,
        logout,
        toasts,
        notify,
        dismissToast,
        clearAppCache,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
