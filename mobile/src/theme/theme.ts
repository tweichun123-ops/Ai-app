import { Platform, TextStyle } from 'react-native';

export const colors = {
  bg: '#FAF7F8',
  background: '#FAF7F8',
  surface: '#FFFFFF',
  cardBg: '#FFFFFF',
  surfaceSubtle: '#FDFBFC',
  surfaceMuted: '#F3EEF0',
  surfaceAccent: '#F9EFF3',
  surfaceWarm: '#F7EEF1',
  posterTop: '#FBF6F8',
  posterBottom: '#F2E9ED',
  heroWashTop: '#F7E9F0',
  heroWashBottom: '#FAF7F8',
  scrim: 'rgba(28, 25, 27, 0.44)',
  scrimSoft: 'rgba(250, 247, 248, 0.16)',
  darkSurface: '#18181B',
  darkAccentBorder: '#D4A5B5',
  darkText: '#FAF7F8',
  ink: '#1C191B',
  textPrimary: '#1C191B',
  inkSecondary: '#5D555A',
  textSecondary: '#5D555A',
  inkMuted: '#8D8489',
  inkInverse: '#FFFFFF',
  inkInverseMuted: 'rgba(255, 255, 255, 0.80)',
  primary: '#B55675',
  primaryPressed: '#9A4360',
  primarySoft: '#F7EBF0',
  primaryText: '#8F3B58',
  accent: '#9C6B7C',
  accentSoft: '#F4EAEF',
  accentText: '#7D4C5E',
  danger: '#C24653',
  dangerSoft: '#FAECEE',
  fillTinted: 'rgba(181, 86, 117, 0.11)',
  fillTintedPressed: 'rgba(181, 86, 117, 0.19)',
  fillGray: 'rgba(28, 25, 27, 0.06)',
  fillGrayPressed: 'rgba(28, 25, 27, 0.12)',
  fillDestructive: 'rgba(194, 70, 83, 0.11)',
  fillDestructivePressed: 'rgba(194, 70, 83, 0.19)',
  segmentedTrack: 'rgba(28, 25, 27, 0.06)',
  appleDark: '#18181B',
  appleDarkPressed: '#2A2A2E',
  border: '#EFE8EB',
  borderStrong: '#DFD5D9',
  portraitBg: '#EFE8EB',
  primaryGradient: ['#B55675', '#B55675'] as [string, string],
  secondaryGradient: ['#FFFFFF', '#FFFFFF'] as [string, string],
  accentGold: '#B69170',
  rarity: {
    common: '#6C6469',
    rare: '#8F3B58',
    ssr: '#9C5C48',
  },
  rarityBg: {
    common: '#F2EDF0',
    rare: '#F7EBF0',
    ssr: '#F6ECE7',
  },
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  sheet: 28,
  dock: 32,
  pill: 999,
};

const serifFont = Platform.select({
  web: "Georgia, 'Noto Serif SC', 'Songti SC', 'STSong', serif",
  ios: 'Georgia',
  android: 'serif',
  default: 'serif',
});

const sansFont = Platform.select({
  web: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
  default: undefined,
});

export const fonts: {
  serif?: string;
  sans?: string;
  regular?: string;
  medium?: string;
  bold?: string;
  script?: string;
} = {
  serif: serifFont,
  sans: sansFont,
  regular: sansFont,
  medium: sansFont,
  bold: sansFont,
  script: serifFont,
};

export const typography: Record<
  'brand' | 'display' | 'h1' | 'h2' | 'h3' | 'quote' | 'body' | 'bodyMuted' | 'caption' | 'overline',
  TextStyle
> = {
  brand: {
    fontFamily: serifFont,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.ink,
  },
  display: {
    fontFamily: serifFont,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.ink,
  },
  h1: {
    fontFamily: serifFont,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: 0.2,
    color: colors.ink,
  },
  h2: {
    fontFamily: sansFont,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.ink,
  },
  h3: {
    fontFamily: sansFont,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.ink,
  },
  quote: {
    fontFamily: serifFont,
    fontSize: 15,
    lineHeight: 24,
    fontStyle: 'italic',
    color: colors.ink,
  },
  body: {
    fontFamily: sansFont,
    fontSize: 14,
    lineHeight: 22,
    color: colors.ink,
  },
  bodyMuted: {
    fontFamily: sansFont,
    fontSize: 13,
    lineHeight: 20,
    color: colors.inkSecondary,
  },
  caption: {
    fontFamily: sansFont,
    fontSize: 12,
    lineHeight: 18,
    color: colors.inkMuted,
  },
  overline: {
    fontFamily: sansFont,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 1,
    color: colors.accentText,
  },
};

export const pressFeedback = { opacity: 0.78 };
export const applePress = { opacity: 0.82, transform: [{ scale: 0.975 }] };
export const plainPress = { opacity: 0.42 };

export const spacing = {
  xs: 4,
  s: 8,
  m: 12,
  l: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const shadows = {
  soft: {
    shadowColor: '#1C191B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  card: {
    shadowColor: '#1C191B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  glow: {
    shadowColor: '#1C191B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  segment: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2.5,
    elevation: 1,
  },
  sheet: {
    shadowColor: '#1C191B',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
  },
  dock: {
    shadowColor: '#18181B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
    elevation: 8,
  },
};

export const rarityLabels: Record<'common' | 'rare' | 'ssr', string> = {
  common: '基础',
  rare: '精选',
  ssr: '限定',
};

export const heroNames: Record<string, string> = {
  kr_college: '韩系大学生',
  jp_senior: '日系温柔学长',
  us_executive: '欧美商务精英',
  sunny_athlete: '阳光运动型',
  artistic_musician: '艺术系音乐人',
  gentle_researcher: '理工温柔研究员',
};

export const tiers = [
  { name: 'Free', price: 0, period: '', highlight: false },
  { name: 'Basic', price: 7.9, period: '/mo', highlight: false },
  { name: 'Pro', price: 17.9, period: '/mo', highlight: true },
  { name: 'Eternal', price: 499, period: 'one-time', highlight: false },
];
