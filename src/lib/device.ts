const DEVICE_ID_KEY = 'rqr_device_id_v1';

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 12) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function makeRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export interface StoredSessionCreds {
  sessionId: string;
  sessionSecret: string;
}

export function getStoredSessionCreds(qrToken: string): StoredSessionCreds | null {
  try {
    const raw = localStorage.getItem(`rqr_sess_${qrToken}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSessionCreds;
    if (!parsed?.sessionId || !parsed?.sessionSecret) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSessionCreds(qrToken: string, creds: StoredSessionCreds): void {
  try {
    localStorage.setItem(`rqr_sess_${qrToken}`, JSON.stringify(creds));
  } catch {
    // ignore storage quota errors
  }
}

export function clearStoredSessionCreds(qrToken: string): void {
  try {
    localStorage.removeItem(`rqr_sess_${qrToken}`);
  } catch {
    // ignore
  }
}
