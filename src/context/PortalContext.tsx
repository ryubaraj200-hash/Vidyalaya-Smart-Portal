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
  getDoc,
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
import { SchoolProfile, UserProfile, UserRole } from '../types/portal';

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
  isDeveloper: boolean;
  isStaff: boolean;
  isAdminOrHead: boolean;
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
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setUserProfile(null);
        setViewAsRole(null);
        setAuthReady(true);
        return;
      }

      const dev = isDeveloperEmail(firebaseUser.email) && firebaseUser.emailVerified;
      const userRef = doc(db, 'users', firebaseUser.uid);

      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          // Auto-upgrade bootstrapped developer emails if needed
          if (dev && data.role !== 'developer') {
            await setDoc(
              userRef,
              {
                displayName: firebaseUser.displayName || data.displayName || 'Raj Rai',
                role: 'developer',
                isVerified: true,
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
            setUserProfile({ ...data, role: 'developer', isVerified: true });
          } else {
            setUserProfile(data);
          }
        } else {
          const initialRole: UserRole = dev ? 'developer' : 'teacher';
          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || 'School Member',
            role: initialRole,
            assignedClass: '',
            isVerified: firebaseUser.emailVerified,
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setUserProfile(newProfile);
        }
      } catch (err) {
        console.error('Error syncing user profile:', err);
        if (dev) {
          setUserProfile({
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || 'Raj Rai',
            role: 'developer',
            isVerified: true,
          });
        }
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  // Subscribe to schoolProfile/main and customSubjects once user profile is ready
  const uid = user?.uid;
  const profileReady = Boolean(userProfile);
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

  const isDeveloper = Boolean(
    user && (userProfile?.role === 'developer' || (isDeveloperEmail(user.email) && user.emailVerified))
  );
  const actualRole: UserRole = isDeveloper ? 'developer' : userProfile?.role ?? 'parent';
  const effectiveRole: UserRole = isDeveloper && viewAsRole ? viewAsRole : actualRole;
  const isStaff = effectiveRole === 'developer' || effectiveRole === 'head_teacher' || effectiveRole === 'teacher';
  const isAdminOrHead = effectiveRole === 'developer' || effectiveRole === 'head_teacher';

  const allSubjects = Array.from(new Set([...DEFAULT_SUBJECTS, ...customSubjects]));

  return (
    <PortalContext.Provider
      value={{
        user,
        authReady,
        userProfile,
        actualRole,
        effectiveRole,
        isDeveloper,
        isStaff,
        isAdminOrHead,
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
