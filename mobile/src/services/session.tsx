import { cancel } from './notifications';
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CustomizationProfile, defaultProfile } from '../types/customization';
import { Login, userApi } from './api';
import { clearSession, finishLanding, loadSession, saveSession } from './persist';

type AccountState = {
  api: ReturnType<typeof userApi>;
  profile: CustomizationProfile | null;
  isGuest: boolean;
  hearts: number;
  isVip: boolean;
  experiments: Record<string, 'control' | 'treatment'>;
  saveProfile: (profile: CustomizationProfile) => Promise<void>;
  refreshGrowth: () => Promise<void>;
  setHeartsBalance: (value: number) => void;
  setVipActive: (value: boolean) => void;
  markBoundPhone: (user: Login['user']) => void;
  signOut: () => Promise<void>;
};

type Session = {
  signIn: (login: Login) => void;
  expired: boolean;
  account: AccountState | null;
};

const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;
export const useAccount = () => useSession().account!;

function extractProfile(next: Login): CustomizationProfile | null {
  const persona = next.user.profile.ai_companion;
  return next.needCompanionCustomization || !persona
    ? null
    : { ...defaultProfile, ...persona.preferences, language: persona.language, template: persona.avatar_code };
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [initialSession] = useState<Login | null>(() => loadSession());
  const [login, setLogin] = useState<Login | null>(initialSession);
  const [expired, setExpired] = useState(false);
  const [profile, setProfile] = useState<CustomizationProfile | null>(() => (
    initialSession ? extractProfile(initialSession) : null
  ));
  const [hearts, setHearts] = useState(0);
  const [isVip, setIsVip] = useState(false);
  const [experiments, setExperiments] = useState<Record<string, 'control' | 'treatment'>>({});
  const loginRef = useRef<Login | null>(login);


  const api = useMemo(() => login && userApi(
    login,
    () => {
      if (loginRef.current?.user.user_id !== login.user.user_id) return;
      loginRef.current = null;
      void cancel().catch(() => {});
      clearSession();
      setExpired(true);
      setLogin(null);
      setProfile(null);
      setHearts(0);
      setIsVip(false);
      setExperiments({});
    },
    (refreshed) => {
      const current = loginRef.current;
      if (!current || current.user.user_id !== refreshed.user.user_id) return;
      const updated = { ...current, session: refreshed.session };
      saveSession(updated);
      loginRef.current = updated;
    },
  ), [login]);

  const refreshGrowth = useCallback(async () => {
    if (!api) return;
    try {
      const cfg = await api.growthConfig();
      setHearts(cfg.wallet.hearts);
      setIsVip(cfg.subscription.active);
      setExperiments(cfg.experiments);
    } catch {
      // Non-blocking hydration; individual screens handle their own errors.
    }
  }, [api]);

  useEffect(() => {
    if (api) void refreshGrowth();
  }, [api, refreshGrowth]);

  function signIn(next: Login) {
    finishLanding();
    loginRef.current = next;
    saveSession(next);
    setExpired(false);
    setProfile(extractProfile(next));
    setLogin(next);
  }

  function markBoundPhone(updatedUser: Login['user']) {
    const current = loginRef.current;
    if (!current) return;
    const next: Login = { ...current, isGuest: false, user: { ...updatedUser, is_guest: false } };
    saveSession(next);
    loginRef.current = next;
    setLogin(next);
  }

  const account: AccountState | null = api ? {
    api,
    profile,
    isGuest: Boolean(login?.isGuest || login?.user.is_guest),
    hearts,
    isVip,
    experiments,
    async saveProfile(next: CustomizationProfile) {
      await api.customize(next);
      setProfile(next);
      const current = loginRef.current;
      if (current) {
        const updated: Login = {
          ...current,
          needCompanionCustomization: false,
          user: {
            ...current.user,
            profile: {
              ai_companion: {
                language: next.language,
                avatar_code: next.template,
                preferences: {
                  hairColor: next.hairColor,
                  bodyType: next.bodyType,
                  warmth: next.warmth,
                  initiative: next.initiative,
                  humor: next.humor,
                  possessiveness: next.possessiveness,
                  voice: next.voice,
                  nickname: next.nickname,
                },
              },
            },
          },
        };
        saveSession(updated);
        loginRef.current = updated;
      }
    },
    refreshGrowth,
    setHeartsBalance: setHearts,
    setVipActive: setIsVip,
    markBoundPhone,
    async signOut() {
      await cancel().catch(() => {});
      try {
        await api.logout();
      } catch {
        // Proceed with local sign-out even if server session is already gone.
      }
      loginRef.current = null;
      clearSession();
      setLogin(null);
      setProfile(null);
      setHearts(0);
      setIsVip(false);
      setExperiments({});
    },
  } : null;

  return <Context.Provider value={{ account, signIn, expired }}>{children}</Context.Provider>;
}
