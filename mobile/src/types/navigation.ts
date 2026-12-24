import type { Outfit } from '../services/api';

export type RootStackParamList = {
  Login: undefined;
  Subscription: undefined;
  CustomizationWizard: undefined;
  EditCompanion: undefined;
  Chat: undefined;
  VoiceCall: { chatId: string; useModel: boolean };
  Wardrobe: undefined;
  OutfitDetail: { outfit: Outfit };
};
