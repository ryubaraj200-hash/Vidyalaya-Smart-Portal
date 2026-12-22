import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  collection,
  CollectionReference,
  doc,
  DocumentReference,
  Firestore,
  getDocFromServer,
  getDocs,
  getDocsFromCache,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Query,
  QuerySnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { dedupeInFlight, isLowBandwidthConnection, isOnlineNow, withTimeout } from './fastCache';

const app = initializeApp(firebaseConfig);
const MAX_FIRESTORE_CACHE_BYTES = 50 * 1024 * 1024; // 50 MB bounded IndexedDB cache

function createOptimizedFirestore(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 15 },
        localCache: persistentLocalCache({
          cacheSizeBytes: MAX_FIRESTORE_CACHE_BYTES,
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createOptimizedFirestore();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const DEFAULT_SCHOOL_ID = 'default';

let currentSchoolId = DEFAULT_SCHOOL_ID;

export function setActiveSchoolId(schoolId?: string | null): void {
  const cleaned = (schoolId || '').trim();
  currentSchoolId = cleaned && /^[a-zA-Z0-9_-]{1,120}$/.test(cleaned) ? cleaned : DEFAULT_SCHOOL_ID;
}

export function getActiveSchoolId(): string {
  return currentSchoolId;
}

export function schoolCol(name: string): CollectionReference {
  return currentSchoolId === DEFAULT_SCHOOL_ID
    ? collection(db, name)
    : collection(db, 'schools', currentSchoolId, name);
}

export function schoolDoc(name: string, id: string): DocumentReference {
  return currentSchoolId === DEFAULT_SCHOOL_ID
    ? doc(db, name, id)
    : doc(db, 'schools', currentSchoolId, name, id);
}

export function generateSchoolId(nameHint: string): string {
  const slug = nameHint
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const rand = Math.random().toString(36).slice(2, 7);
  const ts = Date.now().toString(36).slice(-4);
  return `sch_${slug || 'bidyalaya'}_${ts}${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isTransientNetworkError(error: unknown): boolean {
  if (!error) return false;
  const code = typeof (error as { code?: unknown }).code === 'string'
    ? String((error as { code: string }).code).toLowerCase()
    : '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (code === 'permission-denied' || msg.includes('permission_denied') || msg.includes('missing or insufficient permissions')) {
    return false;
  }
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'cancelled' ||
    code === 'aborted' ||
    msg.includes('client is offline') ||
    msg.includes('network_timeout') ||
    msg.includes('network-request-failed') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('failed to fetch') ||
    msg.includes('unavailable') ||
    msg.includes('deadline-exceeded')
  );
}

export function generateDocId(prefix = 'rec'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function sanitizeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

/**
 * True cache-first + stale-while-revalidate Firestore query reader for ultra-low-bandwidth cellular data.
 * 1. If IndexedDB cache already has docs, returns them in ~2-10ms immediately.
 * 2. When online and not forcing skip, silently refreshes the cache in the background (deduplicated).
 * 3. When cache is empty (or forceRefresh is true), fetches from network with timeout guard and cache fallback.
 */
export async function fastFetchDocs(
  q: Query,
  options?: { forceRefresh?: boolean; cacheKey?: string }
): Promise<QuerySnapshot> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const runNetwork = () =>
    options?.cacheKey
      ? dedupeInFlight(options.cacheKey, () => withTimeout(getDocs(q)))
      : withTimeout(getDocs(q));

  if (!forceRefresh) {
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) {
        if (isOnlineNow() && !isLowBandwidthConnection()) {
          void runNetwork().catch(() => {
            // keep warm cache silently on weak cellular hiccups
          });
        }
        return cached;
      }
    } catch {
      // Cache empty or unavailable — fall through to network
    }
  }

  if (!isOnlineNow()) {
    try {
      return await getDocsFromCache(q);
    } catch {
      return await withTimeout(getDocs(q), 3000);
    }
  }

  try {
    return await runNetwork();
  } catch (err) {
    try {
      const cached = await getDocsFromCache(q);
      if (cached.size >= 0) return cached;
    } catch {
      // fall through to original error
    }
    throw err;
  }
}

async function testConnection() {
  if (!isOnlineNow()) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Double-check reachability over plain HTTPS so weak cellular/proxy stalls don't raise a false config error
      try {
        const res = await withTimeout(
          fetch(
            `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/test/connection?key=${firebaseConfig.apiKey}`
          ),
          5000
        );
        if (res.status === 200 || res.status === 404) {
          console.warn('Firestore streaming slow on current network — operating smoothly with local cache.');
          return;
        }
        if (res.status === 400 || res.status === 403) {
          console.error('Please check your Firebase configuration.');
        }
      } catch {
        console.warn('Temporary weak/offline connection — using cached data until network stabilizes.');
      }
    }
  }
}

// Defer connection probe so it never steals cellular bandwidth during initial boot
if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 2500);
}

