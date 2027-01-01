import type { Registration, RemoteStatus } from './invites';
import type {
  BookAction,
  WordBook,
  WordSummary,
  ChatAction,
  Conversation,
  GrowthAction,
  GrowthConfig,
  GrowthDashboard,
  Journey,
  ReferralSummary,
  ShareCard,
  SubscriptionStatus,
  VipPlansPayload,
  VoiceTurn,
  WalletSummary,
} from '../types/chat';
import { Platform } from 'react-native';
import { CustomizationProfile } from '../types/customization';

const host = Platform.OS === 'android' ? '10.0.2.2' : '127.0.0.1';
const base = (process.env.EXPO_PUBLIC_API_URL || `http://${host}:8000`).replace(/\/+$/, '');

export type Outfit = {
  itemCode: string;
  name: string;
  rarity: 'SSR' | 'Rare' | 'Common';
  tab: string;
  heartCost: number;
  isFree: boolean;
  isOwned: boolean;
  isWearing: boolean;
};

type Persona = {
  language: CustomizationProfile['language'];
  avatar_code: CustomizationProfile['template'];
  preferences?: Omit<CustomizationProfile, 'language' | 'template'> | null;
};

export type Login = {
  needCompanionCustomization: boolean;
  isGuest?: boolean;
  referralApplied?: boolean;
  user: { user_id: string; phone?: string; is_guest?: boolean; profile: { ai_companion: Persona | null } };
  session: { access_token: string; refresh_token?: string };
};

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfter = 0, public data?: Record<string, unknown>) {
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
    const raw = await response.text();
    let result: { message?: string; data?: T & { retryAfterSec?: number } } = {};
    if (raw) {
      try {
        result = JSON.parse(raw) as typeof result;
      } catch {
        result = {};
      }
    }
    if (!response.ok) {
      throw new ApiError(
        result.message || `请求失败（${response.status}）`,
        response.status,
        result.data?.retryAfterSec,
        result.data as Record<string, unknown> | undefined,
      );
    }
    return result.data as T;
  } finally {
    clearTimeout(timer);
  }
}

export type AuthMeta = {
  anonymousId?: string;
  channel?: string;
  utmCampaign?: string;
};

export const trackPublic = (
  anonymousId: string,
  events: { name: string; props?: Record<string, string | number | boolean | null> }[],
) =>
  request<{ accepted: number }>('growth/public-events', { anonymousId, events }).catch(() => ({ accepted: 0 }));

export const sendCode = (phone: string) => request<{ retryAfterSec: number }>('auth/send-code', { phone });
export const login = (phone: string, code: string, consent: boolean, inviteCode?: string, meta?: AuthMeta) =>
  request<Login>('auth/login', {
    phone,
    code,
    agreeTerms: consent,
    agreePrivacy: consent,
    ...(inviteCode?.trim() ? { inviteCode: inviteCode.trim() } : {}),
    ...(meta?.anonymousId ? { anonymousId: meta.anonymousId } : {}),
    ...(meta?.channel ? { channel: meta.channel } : {}),
    ...(meta?.utmCampaign ? { utmCampaign: meta.utmCampaign } : {}),
  });

export const guestLogin = (options: {
  inviteCode?: string;
  quickStart?: boolean;
  language?: CustomizationProfile['language'];
  avatarCode?: CustomizationProfile['template'];
  nickname?: string;
} & AuthMeta = {}) =>
  request<Login>('auth/guest', {
    quickStart: options.quickStart ?? true,
    ...(options.inviteCode?.trim() ? { inviteCode: options.inviteCode.trim() } : {}),
    ...(options.language ? { language: options.language } : {}),
    ...(options.avatarCode ? { avatarCode: options.avatarCode } : {}),
    ...(options.nickname ? { nickname: options.nickname } : {}),
    ...(options.anonymousId ? { anonymousId: options.anonymousId } : {}),
    ...(options.channel ? { channel: options.channel } : {}),
    ...(options.utmCampaign ? { utmCampaign: options.utmCampaign } : {}),
  });

export const refreshSession = (refreshToken: string) =>
  request<{ session: Login['session'] }>('auth/refresh', { refreshToken });

export function userApi(
  initialLogin: Login,
  onExpired: () => void,
  onSessionRefreshed?: (next: Login) => void,
) {
  let currentLogin = initialLogin;
  let refreshPromise: Promise<boolean> | null = null;

  async function tryRefresh(): Promise<boolean> {
    const token = currentLogin.session.refresh_token;
    if (!token) return false;
    if (!refreshPromise) {
      refreshPromise = refreshSession(token)
        .then(({ session }) => {
          currentLogin = { ...currentLogin, session };
          onSessionRefreshed?.(currentLogin);
          return true;
        })
        .catch(error => {
          if (error instanceof ApiError && error.status === 401) return false;
          throw error; // Preserve the user's refresh token across network failures.
        })
        .finally(() => {
          refreshPromise = null;
        });
    }
    return refreshPromise;
  }

  async function call<T>(path: string, body?: object, allowRetry = true): Promise<T> {
    const usedToken = currentLogin.session.access_token;
    try {
      return await request<T>(`users/${currentLogin.user.user_id}/${path}`, body, currentLogin.session.access_token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        if (allowRetry && (usedToken !== currentLogin.session.access_token || await tryRefresh())) {
          return call<T>(path, body, false);
        }
        onExpired();
      }
      throw error;
    }
  }

  return {
    owner: currentLogin.user.user_id,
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
    bindPhone: (phone: string, code: string, consent: boolean) =>
      call<{ user: Login['user'] }>('bind-phone', { phone, code, agreeTerms: consent, agreePrivacy: consent }),
    chat: (action: ChatAction, data: object = {}) => call<Conversation>('chat/' + action, data),
    journey: (sessionId: string, answer?: GrowthAction) =>
      call<Journey>('chat/journey', {
        sessionId,
        offsetMinutes: -new Date().getTimezoneOffset(),
        ...answer,
      }),
    saveWord: (sessionId: string, messageId: string, key: string) =>
      call<WordSummary>('chat/vocabulary', { sessionId, op: 'save', messageId, key }),
    wordBook: (sessionId: string, action: BookAction) =>
      call<WordBook>('chat/vocabulary', { sessionId, ...action }),
    connect: (sessionId: string) => call<{ sessionId: string; saved?: string[]; autoWords?: boolean }>('call/start', { sessionId }),
    turn: (sessionId: string, clientId: string, transcript: string, useModel: boolean) =>
      call<{ turn: VoiceTurn }>('call/stream-turn', { sessionId, clientId, transcript, useModel, isFinal: true }),
    hangUp: (sessionId: string) => call('call/end', { sessionId }),
    items: (tab?: string) =>
      call<{ items: Outfit[]; hearts: number; isVip: boolean; category: string; tabs: string[] }>(
        tab ? `closet/items?tab=${encodeURIComponent(tab)}` : 'closet/items',
      ),
    preview: (itemCode: string) => call<{ itemCode: string }>('closet/try-on', { itemCode }),
    unlockOutfit: (itemCode: string) => call<{ itemCode: string; hearts: number; isOwned: boolean }>('closet/unlock', { itemCode }),
    wear: (itemCode: string | null) => call<{ wornItemCode: string | null }>('closet/wear', { itemCode }),
    vipPlans: () => call<VipPlansPayload>('vip/plans'),
    subscribeVip: (planCode: string, billingCycle: 'trial' | 'monthly' | 'yearly' | 'lifetime') =>
      call<{ subscription: SubscriptionStatus; wallet: WalletSummary }>('vip/subscribe', { planCode, billingCycle }),
    growthConfig: () => call<GrowthConfig>('growth/config'),
    track: (name: string, props?: Record<string, string | number | boolean | null>) =>
      call<{ accepted: number }>('growth/events', { name, props }).catch(() => ({ accepted: 0 })),
    growthDashboard: (days = 14) => call<GrowthDashboard>(`growth/dashboard?days=${days}`),
    referral: () => call<ReferralSummary>('growth/referral'),
    redeemReferral: (inviteCode: string) =>
      call<{ referral: ReferralSummary; wallet: WalletSummary }>('growth/referral/redeem', { inviteCode }),
    shareCard: (kind: ShareCard['kind'], refId?: string) =>
      call<ShareCard>('growth/share-card', { kind, ...(refId !== undefined ? { refId } : {}) }),
    checkin: () => call<import('../types/chat').CheckinStatus>('growth/checkin'),
    claimCheckin: () => call<import('../types/chat').CheckinStatus>('growth/checkin/claim', {}),
    dailyQuests: () => call<import('../types/chat').DailyQuestsStatus>('growth/quests'),
    claimQuestChest: () =>
      call<{ quests: import('../types/chat').DailyQuestsStatus; hearts: number; reward: number }>('growth/quests/claim', {}),
    buyStreakFreeze: () =>
      call<{ streakFreezes: number; hearts: number; cost: number }>('growth/streak-freeze/buy', {}),
    mutualEchoes: (lang?: string) =>
      call<{ echoes: import('../types/chat').CommunityEcho[] }>(
        lang && lang !== 'all' ? `mutual/echoes?lang=${encodeURIComponent(lang)}` : 'mutual/echoes',
      ),
    resonateEcho: (echoId: string) =>
      call<{ echoId: string; resonates: number; resonatedByMe: boolean; added: boolean }>('mutual/echoes/resonate', { echoId }),
    logout: () => call('logout', {}),
  };
}
