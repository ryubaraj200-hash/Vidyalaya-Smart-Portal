// Ultra-Low-Bandwidth Cellular Speed & Cache-Cleaning Engine (Smart Bidyalaya Portal v11 / 2.0.0)
// Strictly scoped by schoolId so multiple schools stay completely isolated.

export const CACHE_SCHEMA_VERSION = 'v11';
const STORAGE_PREFIX = `sbp_${CACHE_SCHEMA_VERSION}:`;
const VERSION_MARKER_KEY = 'sbp_engine_version';
const LEGACY_PREFIXES = ['sbp_v8:', 'sbp_v9:', 'sbp_v10:', 'vsp_'];
const DEFAULT_TTL_MS = 2 * 60 * 1000; // 2 min fresh window (stale-while-revalidate up to maxAgeMs)
const DEFAULT_MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48h offline cellular fallback
const MAX_ENTRY_BYTES = 180_000; // protect low-end phone localStorage quota
const MAX_MEMORY_ENTRIES = 160;

interface CacheEnvelope<T> {
  v: string;
  ts: number;
  ttl: number;
  maxAge: number;
  data: T;
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  downlink?: number;
}

function getConnection(): NetworkInformationLike | undefined {
  if (typeof navigator === 'undefined') return undefined;
  return (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
}

export function isOnlineNow(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
}

export function isLowBandwidthConnection(): boolean {
  const conn = getConnection();
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
}

export function canPrefetchAssets(): boolean {
  return isOnlineNow() && !isLowBandwidthConnection();
}

export function getNetworkTimeoutMs(): number {
  const conn = getConnection();
  if (!conn) return 5000;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return 7500;
  if (conn.effectiveType === '3g') return 5500;
  return 4500;
}

export async function withTimeout<T>(promise: Promise<T>, timeoutMs = getNetworkTimeoutMs()): Promise<T> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('NETWORK_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

// Single-flight request deduplication: prevents double cellular downloads for identical concurrent reads
const inFlightMap = new Map<string, Promise<unknown>>();
export function dedupeInFlight<T>(key: string, task: () => Promise<T>): Promise<T> {
  const existing = inFlightMap.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const run = task().finally(() => {
    inFlightMap.delete(key);
  });
  inFlightMap.set(key, run);
  return run;
}

// L1: In-memory RAM cache (0.01ms reads across module switches)
const memoryCache = new Map<string, CacheEnvelope<unknown>>();

function makeKey(scope: string, key: string): string {
  const safeScope = (scope || 'global').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const safeKey = key.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 64);
  return `${STORAGE_PREFIX}${safeScope}:${safeKey}`;
}

function setMemory<T>(fullKey: string, env: CacheEnvelope<T>): void {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(fullKey, env);
}

/**
 * Instant synchronous read (RAM -> localStorage).
 * Returns { data, isFresh, ageMs } or null if missing / expired beyond maxAge.
 */
export function readFastCache<T>(scope: string, key: string): { data: T; isFresh: boolean; ageMs: number } | null {
  const fullKey = makeKey(scope, key);
  const now = Date.now();

  const memHit = memoryCache.get(fullKey) as CacheEnvelope<T> | undefined;
  if (memHit && memHit.v === CACHE_SCHEMA_VERSION) {
    const ageMs = now - memHit.ts;
    if (ageMs <= memHit.maxAge) {
      return { data: memHit.data, isFresh: ageMs <= memHit.ttl, ageMs };
    }
    memoryCache.delete(fullKey);
  }

  try {
    const raw = window.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || parsed.v !== CACHE_SCHEMA_VERSION || typeof parsed.ts !== 'number') {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    const ageMs = now - parsed.ts;
    if (ageMs > parsed.maxAge) {
      window.localStorage.removeItem(fullKey);
      return null;
    }
    setMemory(fullKey, parsed);
    return { data: parsed.data, isFresh: ageMs <= parsed.ttl, ageMs };
  } catch {
    return null;
  }
}

/**
 * Write to RAM + quota-safe localStorage. Automatically prunes expired entries on quota pressure.
 */
export function writeFastCache<T>(
  scope: string,
  key: string,
  data: T,
  ttlMs = DEFAULT_TTL_MS,
  maxAgeMs = DEFAULT_MAX_AGE_MS
): void {
  const fullKey = makeKey(scope, key);
  const env: CacheEnvelope<T> = {
    v: CACHE_SCHEMA_VERSION,
    ts: Date.now(),
    ttl: ttlMs,
    maxAge: maxAgeMs,
    data,
  };
  setMemory(fullKey, env);

  try {
    const serialized = JSON.stringify(env);
    if (serialized.length > MAX_ENTRY_BYTES) return;
    window.localStorage.setItem(fullKey, serialized);
  } catch {
    pruneExpiredCache(true);
    try {
      const serialized = JSON.stringify(env);
      if (serialized.length <= MAX_ENTRY_BYTES) {
        window.localStorage.setItem(fullKey, serialized);
      }
    } catch {
      // Storage full — keep RAM cache only without throwing
    }
  }
}

export function clearSchoolCache(scope: string): void {
  const prefix = `${STORAGE_PREFIX}${(scope || 'global').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}:`;
  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) window.localStorage.removeItem(k);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Auto-Hygiene on boot & version upgrades:
 * Removes legacy version keys (v8/v9/v10), expired cache entries,
 * and trims oldest cache items if storage is tight. Never touches Auth tokens!
 */
export function pruneExpiredCache(aggressive = false): number {
  let removed = 0;
  const now = Date.now();
  try {
    const prevVersion = window.localStorage.getItem(VERSION_MARKER_KEY);
    const versionBumped = prevVersion !== CACHE_SCHEMA_VERSION;
    if (versionBumped) {
      window.localStorage.setItem(VERSION_MARKER_KEY, CACHE_SCHEMA_VERSION);
    }

    const entries: Array<{ key: string; ts: number }> = [];
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (!key) continue;

      if (LEGACY_PREFIXES.some((p) => key.startsWith(p))) {
        window.localStorage.removeItem(key);
        removed++;
        continue;
      }

      if (!key.startsWith(STORAGE_PREFIX)) continue;

      try {
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as Partial<CacheEnvelope<unknown>>;
        if (
          versionBumped ||
          parsed.v !== CACHE_SCHEMA_VERSION ||
          typeof parsed.ts !== 'number' ||
          typeof parsed.maxAge !== 'number'
        ) {
          window.localStorage.removeItem(key);
          removed++;
          continue;
        }
        if (now - parsed.ts > parsed.maxAge) {
          window.localStorage.removeItem(key);
          memoryCache.delete(key);
          removed++;
          continue;
        }
        entries.push({ key, ts: parsed.ts });
      } catch {
        window.localStorage.removeItem(key);
        removed++;
      }
    }

    if (aggressive && entries.length > 8) {
      entries.sort((a, b) => a.ts - b.ts);
      const dropCount = Math.ceil(entries.length / 2);
      for (let i = 0; i < dropCount; i++) {
        window.localStorage.removeItem(entries[i].key);
        memoryCache.delete(entries[i].key);
        removed++;
      }
    }
  } catch {
    // ignore storage access issues
  }
  return removed;
}

/**
 * Cleans obsolete browser CacheStorage buckets (keeps only current v11 & active workbox precache).
 */
export async function cleanStaleBrowserCaches(clearAll = false): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  let deleted = 0;
  try {
    const keys = await window.caches.keys();
    for (const k of keys) {
      const isOldVersion =
        /^v(?:[1-9]|10)-/.test(k) ||
        k.includes('sbp-v10') ||
        k.includes('v10-') ||
        k.includes('v9-') ||
        k.includes('v8-') ||
        k.includes('dev-sw');
      const isCurrentV11 = k.startsWith(`${CACHE_SCHEMA_VERSION}-`) || k.includes('sbp-v11');
      if (clearAll || isOldVersion || (!isCurrentV11 && !k.includes('workbox-precache'))) {
        const ok = await window.caches.delete(k).catch(() => false);
        if (ok) deleted++;
      }
    }
  } catch {
    // ignore cache API errors
  }
  return deleted;
}

/**
 * Safe one-tap full cache clean: clears RAM cache, app snapshot cache,
 * stale/runtime Service Worker caches, and updates SW — without signing out
 * or deleting pending offline Firestore writes.
 */
export async function purgeAllSmartCaches(): Promise<{ storageCleared: number; swCachesCleared: number }> {
  const storageCleared = memoryCache.size;
  memoryCache.clear();
  inFlightMap.clear();

  let lsRemoved = 0;
  try {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith('sbp_') || LEGACY_PREFIXES.some((p) => k.startsWith(p)))) {
        window.localStorage.removeItem(k);
        lsRemoved++;
      }
    }
    window.localStorage.setItem(VERSION_MARKER_KEY, CACHE_SCHEMA_VERSION);
  } catch {
    // ignore
  }

  const swCachesCleared = await cleanStaleBrowserCaches(true);

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
    } catch {
      // ignore
    }
  }

  return { storageCleared: storageCleared + lsRemoved, swCachesCleared };
}
