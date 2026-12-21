const INVITE_STORAGE_KEY = 'vsp_pending_invite_token';
const INVITE_REGEX = /^[a-zA-Z0-9_-]{8,128}$/;

export function sanitizeInviteToken(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return INVITE_REGEX.test(trimmed) ? trimmed : null;
}

export function captureInviteTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = sanitizeInviteToken(params.get('invite'));
    if (fromUrl) {
      window.sessionStorage.setItem(INVITE_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    return sanitizeInviteToken(window.sessionStorage.getItem(INVITE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function getPendingInviteToken(): string | null {
  return captureInviteTokenFromUrl();
}

export function clearPendingInviteToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(INVITE_STORAGE_KEY);
    const url = new URL(window.location.href);
    if (url.searchParams.has('invite')) {
      url.searchParams.delete('invite');
      window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore storage/history errors
  }
}

export function generateInviteToken(role: 'head_teacher' | 'teacher'): string {
  const prefix = role === 'head_teacher' ? 'ht_' : 'fp_';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}${hex}`;
}

export function buildInviteUrl(token: string): string {
  if (typeof window === 'undefined') return `/?invite=${encodeURIComponent(token)}`;
  return `${window.location.origin}/?invite=${encodeURIComponent(token)}`;
}
