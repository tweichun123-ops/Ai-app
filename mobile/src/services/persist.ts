import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Login } from './api';
import type { AvatarTemplate, LanguageOption } from '../types/customization';

const SESSION_KEY = 'nexis.session.v1';
const ANON_KEY = 'nexis.anon.v1';
const ATTRIB_KEY = 'nexis.attrib.v1';
const memoryStore = new Map<string, string>();
const ALLOWED_LANGS = new Set<LanguageOption>(['en-US', 'ja-JP', 'ko-KR']);
const ALLOWED_HEROES = new Set<AvatarTemplate>([
  'kr_college',
  'jp_senior',
  'us_executive',
  'sunny_athlete',
  'artistic_musician',
  'gentle_researcher',
]);

export type LandingAttribution = {
  inviteCode?: string;
  language?: LanguageOption;
  hero?: AvatarTemplate;
  channel?: string;
  utmCampaign?: string;
};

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

export function getOrCreateAnonymousId(): string {
  const existing = getFlag(ANON_KEY);
  if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) {
    return existing;
  }
  const created = `anon_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  setFlag(ANON_KEY, created);
  return created;
}

export function readLandingAttribution(): LandingAttribution {
  const parsed: LandingAttribution = {};
  let foundInUrl = false;
  try {
    if (typeof window !== 'undefined' && typeof window.location?.search === 'string' && typeof URLSearchParams !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const rawInvite = (params.get('invite') || params.get('code') || '').trim().toUpperCase();
      if (rawInvite && /^[A-Z0-9_-]{4,12}$/.test(rawInvite)) {
        parsed.inviteCode = rawInvite;
        foundInUrl = true;
      } else if (typeof window.location.pathname === 'string') {
        const pathMatch = window.location.pathname.match(/\/invite\/(NX[A-Z0-9]{4,10})(?:\/|$)/i);
        if (pathMatch) {
          parsed.inviteCode = pathMatch[1].toUpperCase();
          foundInUrl = true;
        }
      }
      const rawLang = (params.get('lang') || '').trim() as LanguageOption;
      if (ALLOWED_LANGS.has(rawLang)) {
        parsed.language = rawLang;
        foundInUrl = true;
      }
      const rawHero = (params.get('hero') || params.get('avatar') || '').trim() as AvatarTemplate;
      if (ALLOWED_HEROES.has(rawHero)) {
        parsed.hero = rawHero;
        foundInUrl = true;
      }
      const rawChannel = (params.get('utm_source') || params.get('channel') || '').trim().toLowerCase();
      if (rawChannel && /^[a-z0-9_-]{1,32}$/.test(rawChannel)) {
        parsed.channel = rawChannel;
        foundInUrl = true;
      }
      const rawCampaign = (params.get('utm_campaign') || '').trim().slice(0, 40);
      if (rawCampaign) {
        parsed.utmCampaign = rawCampaign;
        foundInUrl = true;
      }
    }
  } catch {
    // Ignore malformed URLs in non-browser runtimes.
  }
  if (foundInUrl) {
    try {
      setFlag(ATTRIB_KEY, JSON.stringify(parsed));
    } catch {
      // Ignore storage errors.
    }
    return parsed;
  }
  const saved = getFlag(ATTRIB_KEY);
  if (!saved) return {};
  try {
    const data = JSON.parse(saved) as LandingAttribution;
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

export function finishLanding() {
  removeFlag(ANON_KEY);
  removeFlag(ATTRIB_KEY);
  if (Platform.OS !== 'web') return;
  try {
    const url = new URL(window.location.href);
    if (/^\/invite\/NX[A-Z0-9]{4,10}\/?$/i.test(url.pathname)) url.pathname = '/';
    for (const key of ['invite', 'code', 'lang', 'hero', 'avatar', 'utm_source', 'channel', 'utm_campaign']) {
      url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, '', url.toString());
  } catch { /* The visit has still been cleared in local storage. */ }
}

export function saveSession(session: Login): void {
  try {
    const { needCompanionCustomization, isGuest, user, session: tokens } = session;
    const raw = JSON.stringify({
      needCompanionCustomization, isGuest,
      user: { user_id: user.user_id, phone: user.phone, is_guest: user.is_guest,
        profile: { ai_companion: user.profile?.ai_companion || null } },
      session: { access_token: tokens.access_token, refresh_token: tokens.refresh_token },
    });
    if (Platform.OS === 'web') setFlag(SESSION_KEY, raw);
    else SecureStore.setItem(SESSION_KEY, raw);
  } catch {
    // Ignore serialization errors.
  }
}

export function loadSession(): Login | null {
  try {
    const raw = Platform.OS === 'web' ? getFlag(SESSION_KEY) : SecureStore.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Login;
    if (parsed?.user?.user_id && parsed?.session?.access_token) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function clearSession(): void {
  removeFlag(SESSION_KEY);
  if (Platform.OS !== 'web') {
    try { SecureStore.setItem(SESSION_KEY, ''); } catch { /* Server revocation still applies. */ }
  }
}
