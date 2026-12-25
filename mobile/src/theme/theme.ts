export const colors = {
  bg: '#F8F6F2',
  background: '#F8F6F2',
  surface: '#FFFFFF',
  cardBg: '#FFFFFF',
  surfaceMuted: '#F1ECE4',
  surfaceAccent: '#EDF2EF',
  surfaceWarm: '#F7EFEA',
  scrim: 'rgba(28, 25, 23, 0.42)',
  ink: '#1F1C1A',
  textPrimary: '#1F1C1A',
  inkSecondary: '#5A534C',
  textSecondary: '#5A534C',
  inkMuted: '#8C837A',
  inkInverse: '#FFFFFF',
  primary: '#2F5246',
  primarySoft: '#E6EFEA',
  primaryText: '#24453A',
  accent: '#A66357',
  accentSoft: '#F6ECE9',
  accentText: '#7E453B',
  danger: '#B64A4A',
  border: '#E7E1D8',
  borderStrong: '#D4CBBF',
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

export const fonts: {
  regular?: string;
  medium?: string;
  bold?: string;
  script?: string;
} = {
  regular: undefined,
  medium: undefined,
  bold: undefined,
  script: undefined,
};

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
