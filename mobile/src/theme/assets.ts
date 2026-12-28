import { ImageSourcePropType } from 'react-native';
import type { SceneKey } from '../types/chat';
import type { LanguageOption } from '../types/customization';

export const sceneImages: Record<SceneKey, ImageSourcePropType> = {
  tokyo: require('../../assets/scene_tokyo.jpg'),
  paris: require('../../assets/scene_paris.jpg'),
  coast: require('../../assets/scene_coast.jpg'),
};

export const outfitImages: Record<string, ImageSourcePropType> = {
  suit_midnight_date: require('../../assets/outfit_suit.jpg'),
  sweater_first_snow: require('../../assets/outfit_sweater.jpg'),
  shirt_ceo_black: require('../../assets/outfit_shirt.jpg'),
  jacket_star_denim: require('../../assets/outfit_denim.jpg'),
};

export const journeyCovers: Record<LanguageOption, ImageSourcePropType> = {
  'en-US': require('../../assets/journey_en.jpg'),
  'ja-JP': require('../../assets/journey_ja.jpg'),
  'ko-KR': require('../../assets/journey_ko.jpg'),
};

export const posterLinenImage: ImageSourcePropType = require('../../assets/poster_linen.jpg');
export const vipBannerImage: ImageSourcePropType = require('../../assets/vip_banner.jpg');
