import { cancel } from './notifications';
import React, { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react';
import { CustomizationProfile, defaultProfile } from '../types/customization';
import { Login, userApi } from './api';

type Session = {
  signIn: (login: Login) => void;
  expired: boolean;
  account: null | {
    api: ReturnType<typeof userApi>;
    profile: CustomizationProfile | null;
    saveProfile: (profile: CustomizationProfile) => Promise<void>;
    signOut: () => Promise<void>;
  };
};
const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;
export const useAccount = () => useSession().account!;

export function SessionProvider({ children }: PropsWithChildren) {
  const [login, setLogin] = useState<Login | null>(null);
  const [expired, setExpired] = useState(false);
  const [profile, setProfile] = useState<CustomizationProfile | null>(null);
  const api = useMemo(() => login && userApi(login, () => {
    void cancel().catch(() => {});
    setExpired(true);
    setLogin(null);
    setProfile(null);
  }), [login]);

  function signIn(next: Login) {
    const persona = next.user.profile.ai_companion;
    setExpired(false);
    setProfile(next.needCompanionCustomization || !persona ? null : {
      ...defaultProfile, ...persona.preferences, language: persona.language, template: persona.avatar_code,
    });
    setLogin(next);
  }

  const account = api && {
    api, profile,
    async saveProfile(next: CustomizationProfile) {
      await api.customize(next);
      setProfile(next);
    },
    async signOut() {
      await cancel().catch(() => {});
      await api.logout();
      setLogin(null);
      setProfile(null);
    },
  };
  return <Context.Provider value={{ account, signIn, expired }}>{children}</Context.Provider>;
}
