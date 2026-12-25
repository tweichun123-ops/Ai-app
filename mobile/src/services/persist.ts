import type { Login } from './api';

const SESSION_KEY = 'nexis.session.v1';
const memoryStore = new Map<string, string>();

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function getFlag(key: string): string | null {
  try {
    if (hasStorage()) return window.localStorage.getItem(key);
  } catch {
    // Fall back to in-memory storage when web storage is unavailable.
  }
  return memoryStore.get(key) ?? null;
}

export function setFlag(key: string, value: string): void {
  memoryStore.set(key, value);
  try {
    if (hasStorage()) window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota or privacy-mode storage errors.
  }
}

export function removeFlag(key: string): void {
  memoryStore.delete(key);
  try {
    if (hasStorage()) window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors.
  }
}

export function saveSession(session: Login): void {
  try {
    setFlag(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore serialization errors.
  }
}

export function loadSession(): Login | null {
  const raw = getFlag(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Login;
    if (parsed?.user?.user_id && parsed?.session?.access_token) {
      return parsed;
    }
  } catch {
    removeFlag(SESSION_KEY);
  }
  return null;
}

export function clearSession(): void {
  removeFlag(SESSION_KEY);
}
