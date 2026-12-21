import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  DEFAULT_SCHOOL_PROFILE,
  DEFAULT_SUBJECTS,
  isDeveloperEmail,
} from '../constants/school';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { ApprovalStatus, SchoolProfile, UserProfile, UserRole } from '../types/portal';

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
  viewAsRole: UserRole | null;
  setViewAsRole: (role: UserRole | null) => void;
  schoolProfile: SchoolProfile;
  allSubjects: string[];
  signInGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const PortalContext = createContext<PortalContextValue | undefined>(undefined);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [viewAsRole, setViewAsRole] = useState<UserRole | null>(null);
  const [schoolProfile, setSchoolProfile] = useState<SchoolProfile>(DEFAULT_SCHOOL_PROFILE);
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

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

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      setUser(firebaseUser);
      if (!firebaseUser) {
        setUserProfile(null);
        setViewAsRole(null);
        setAuthReady(true);
        return;
      }

      const dev = isDeveloperEmail(firebaseUser.email) && firebaseUser.emailVerified;
      const userRef = doc(db, 'users', firebaseUser.uid);

      // Real-time listener so pending users unlock into the portal the instant School/Developer approves
      unsubUserDoc = onSnapshot(
        userRef,
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            if (dev && (data.role !== 'developer' || data.approvalStatus === 'pending' || data.approvalStatus === 'rejected')) {
              void setDoc(
                userRef,
                {
                  displayName: firebaseUser.displayName || data.displayName || 'Raj Rai',
                  role: 'developer',
                  approvalStatus: 'approved',
                  isVerified: true,
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
              setUserProfile({ ...data, role: 'developer', approvalStatus: 'approved', isVerified: true });
            } else {
              setUserProfile(data);
            }
            setAuthReady(true);
          } else {
            const initialRole: UserRole = dev ? 'developer' : 'parent';
            const initialStatus: ApprovalStatus = dev ? 'approved' : 'pending';
            const newProfile: UserProfile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || (dev ? 'Raj Rai' : 'School Member'),
              role: initialRole,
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

  // Subscribe to schoolProfile/main and customSubjects only once user is approved
  const uid = user?.uid;
  const profileReady = Boolean(userProfile) && isApproved;
  useEffect(() => {
    if (!authReady || !uid || !profileReady) return;

    const unsubProfile = onSnapshot(
      doc(db, 'schoolProfile', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSchoolProfile({
            ...DEFAULT_SCHOOL_PROFILE,
            ...(snap.data() as Partial<SchoolProfile>),
            id: snap.id,
          });
        }
      },
      (err) => {
        console.warn('schoolProfile read notice:', err.message);
      }
    );

    const subjQuery = query(
      collection(db, 'customSubjects'),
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
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'customSubjects');
      }
    );

    return () => {
      unsubProfile();
      unsubSubjects();
    };
  }, [authReady, uid, profileReady]);

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled or failed.';
      notify(msg, 'error');
    }
  }, [notify]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setViewAsRole(null);
    notify('Signed out safely.', 'info');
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
        viewAsRole,
        setViewAsRole,
        schoolProfile,
        allSubjects,
        signInGoogle,
        logout,
        toasts,
        notify,
        dismissToast,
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
