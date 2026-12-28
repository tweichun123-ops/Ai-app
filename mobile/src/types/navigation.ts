import type { SceneKey } from './chat';
import type { Outfit } from '../services/api';

export type RootStackParamList = {
  Login: undefined;
  Subscription: undefined;
  CustomizationWizard: undefined;
  EditCompanion: undefined;
  Chat: undefined;
  Journey: { today?: boolean; chatId: string; outfit: string | null };
  VoiceCall: { chatId: string; outfit: string | null; useModel: boolean; scene: SceneKey | null };
  Wardrobe: undefined;
  OutfitDetail: { outfit: Outfit };
};
