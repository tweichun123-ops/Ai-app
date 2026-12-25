import type { Registration, RemoteStatus } from './invites';
import type { ChatAction, Conversation, Journey, VoiceTurn } from '../types/chat';
import { Platform } from 'react-native';
import { CustomizationProfile } from '../types/customization';

const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
const base = (process.env.EXPO_PUBLIC_API_URL || `http://${host}:8000`).replace(/\/+$/, '');

export type Outfit = {
  itemCode: string;
  name: string;
  rarity: 'SSR' | 'Rare' | 'Common';
  isWearing: boolean;
};
type Persona = {
  language: CustomizationProfile['language'];
  avatar_code: CustomizationProfile['template'];
  preferences?: Omit<CustomizationProfile, 'language' | 'template'> | null;
};
export type Login = {
  needCompanionCustomization: boolean;
  user: { user_id: string; profile: { ai_companion: Persona | null } };
  session: { access_token: string };
};

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfter = 0) {
    super(message);
  }
}

export function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : '连接失败，请检查本地服务后重试';
}

async function request<T>(path: string, body?: object, token?: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), (path.endsWith('/chat/messages') || path.includes('/call/')) ? 35000 : 12000);
  try {
    const response = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(token && { Authorization: 'Bearer ' + token }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      signal: controller.signal,
    });
    const result = await response.json();
    if (!response.ok) throw new ApiError(result.message, response.status, result.data?.retryAfterSec);
    return result.data;
  } finally {
    clearTimeout(timer);
  }
}

export const sendCode = (phone: string) => request<{ retryAfterSec: number }>('auth/send-code', { phone });
export const login = (phone: string, code: string, consent: boolean) =>
  request<Login>('auth/login', { phone, code, agreeTerms: consent, agreePrivacy: consent });

export function userApi(login: Login, onExpired: () => void) {
  async function call<T>(path: string, body?: object) {
    try {
      return await request<T>(`users/${login.user.user_id}/${path}`, body, login.session.access_token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired();
      throw error;
    }
  }
  return {
    owner: login.user.user_id,
    push: (body?: Registration) => call<RemoteStatus>('push', body),
    customize({ language, template, ...preferences }: CustomizationProfile) {
      const tags = [
        preferences.warmth >= 60 && 'gentle_kind',
        preferences.initiative >= 60 && 'energetic',
        template === 'gentle_researcher' && 'intellectual',
      ].filter(Boolean);
      return call('companion-customization', {
        language, avatarCode: template, preferences,
        personalityTags: tags.length ? tags : ['gentle_kind'],
      });
    },
    chat: (action: ChatAction, data: object = {}) => call<Conversation>('chat/' + action, data),
    journey: (sessionId: string, answer?: { trip: string; step: number; text: string }) =>
      call<Journey>('chat/journey', { sessionId, ...answer }),
    connect: (sessionId: string) => call<{ sessionId: string }>('call/start', { sessionId }),
    turn: (sessionId: string, clientId: string, transcript: string, useModel: boolean) =>
      call<{ turn: VoiceTurn }>('call/stream-turn', { sessionId, clientId, transcript, useModel, isFinal: true }),
    hangUp: (sessionId: string) => call('call/end', { sessionId }),
    items: () => call<{ items: Outfit[] }>('closet/items'),
    preview: (itemCode: string) => call<{ itemCode: string }>('closet/try-on', { itemCode }),
    wear: (itemCode: string | null) => call<{ wornItemCode: string | null }>('closet/wear', { itemCode }),
    logout: () => call('logout', {}),
  };
}
