import { Platform, TextStyle } from 'react-native';

export const colors = {
  bg: '#F8F6F2',
  background: '#F8F6F2',
  surface: '#FFFFFF',
  cardBg: '#FFFFFF',
  surfaceSubtle: '#FBF9F6',
  surfaceMuted: '#F1ECE4',
  surfaceAccent: '#EBF1ED',
  surfaceWarm: '#F6EEE9',
  posterTop: '#FAF7F2',
  posterBottom: '#F1EAE0',
  scrim: 'rgba(28, 25, 23, 0.44)',
  scrimSoft: 'rgba(248, 246, 242, 0.14)',
  darkSurface: '#26221F',
  darkAccentBorder: '#C8B598',
  darkText: '#F8F4EE',
  ink: '#1F1C1A',
  textPrimary: '#1F1C1A',
  inkSecondary: '#5A534C',
  textSecondary: '#5A534C',
  inkMuted: '#8B8279',
  inkInverse: '#FFFFFF',
  inkInverseMuted: 'rgba(255, 255, 255, 0.78)',
  primary: '#2F5246',
  primaryPressed: '#254238',
  primarySoft: '#E6EFEA',
  primaryText: '#234237',
  accent: '#A66357',
  accentSoft: '#F5EAE6',
  accentText: '#7D453B',
  danger: '#B64A4A',
  dangerSoft: '#F8ECEC',
  fillTinted: 'rgba(47, 82, 70, 0.11)',
  fillTintedPressed: 'rgba(47, 82, 70, 0.19)',
  fillGray: 'rgba(31, 28, 26, 0.065)',
  fillGrayPressed: 'rgba(31, 28, 26, 0.125)',
  fillDestructive: 'rgba(182, 74, 74, 0.11)',
  fillDestructivePressed: 'rgba(182, 74, 74, 0.19)',
  segmentedTrack: 'rgba(31, 28, 26, 0.065)',
  appleDark: '#1D1D1F',
  appleDarkPressed: '#2C2C2E',
  border: '#EAE4DC',
  borderStrong: '#D6CEC2',
  portraitBg: '#EAE3DA',
  primaryGradient: ['#2F5246', '#2F5246'] as [string, string],
  secondaryGradient: ['#FFFFFF', '#FFFFFF'] as [string, string],
  accentGold: '#B89B72',
  rarity: {
    common: '#6A625B',
    rare: '#2F5246',
    ssr: '#8C4E41',
  },
  rarityBg: {
    common: '#EFECE7',
    rare: '#E6EFEA',
    ssr: '#F5EAE4',
  },
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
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
    shadowColor: '#1F1C1A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  card: {
    shadowColor: '#1F1C1A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  glow: {
    shadowColor: '#1F1C1A',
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
