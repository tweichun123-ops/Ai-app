export type Word = {
  origin?: 'context' | 'ai' | 'book'; due?: boolean;
  key: string; term: string; meaning: string; lang: 'en' | 'ja' | 'ko';
  type: 'vocab' | 'phrase' | 'rare' | 'slang' | 'custom';
};
export type WordSummary = { saved: string[]; due: number };
export type WordBook = WordSummary & {
  hints?: Record<string, Word[]>;
  items: (Word & { example: string; next: string; stage: number })[];
  today: string;
};
export type BookAction = { op: 'list' } | { op: 'remove'; key: string }
  | { op: 'review'; key: string; known: boolean }
  | { op: 'custom'; lang: Word['lang']; term: string; meaning: string };

export type ChatMessage = {
  words?: Word[];
  messageId: string;
  mood?: Mood | null;
  role: 'user' | 'assistant';
  text: string;
  translation?: string;
  correction?: { corrected: string; reason: string } | null;
  engine?: 'offline' | 'fallback' | 'model' | 'memory';
};

export type Memory = { id: string; text: string; savedAt: string };
export type StreakInfo = { current: number; best: number; doneToday: boolean };
export type RetentionNudge = {
  dueReviews: number;
  unlockedUnfinishedDate: SceneKey | null;
  accompanyDoneToday: boolean;
  pointsToNextChapter?: number;
  shouldPromptPush: boolean;
};

export type Conversation = {
  vocabulary?: WordSummary;
  relationship: Relationship;
  practiced: number;
  scene: SceneKey | null;
  sessionId: string;
  prefs: { mood: boolean; greetings: boolean; autoWords?: boolean; reuseWords?: boolean };
  welcome: { day: string; text: string; share?: {
    title: string; text: string; number: number | null;
  } | null } | null;
  timeline: Moment[];
  companion: { name: string; language: string; worn: string | null };
  messages: ChatMessage[];
  memories: Memory[];
  modelHost: string | null;
  localModel: boolean;
  bond: {
    level: number; label: string; points: number; start: number; nextAt: number | null;
    nextLabel: string | null; gain: number; earned: number; limit: number;
  };
  hearts?: number;
  isVip?: boolean;
  streak?: StreakInfo;
  nudge?: RetentionNudge;
};

export type ChatAction = 'start' | 'messages' | 'remember' | 'forget' | 'clear' | 'preferences' | 'dismiss' | 'pin' | 'unpin' | 'mood';

export const moods = { happy: '开心', tired: '疲惫', anxious: '紧张', sad: '低落', angry: '生气' };
export type Mood = keyof typeof moods;
export type Moment = {
  id: string; at: string; kind: 'mutual' | 'secret' | 'serial' | 'career' | 'relationship' | 'first' | 'hero' | 'date' | 'trip' | 'level' | 'call' | 'pin' | 'note';
  text?: string; reply?: string; level?: number; seconds?: number; turns?: number;
};
export type VoiceTurn = {
  words?: (Word & { messageId: string })[];
  turnId: string; userTranscript: string; assistantReply: string; translation: string;
  engine: ChatMessage['engine']; mood?: Mood | null; correction?: ChatMessage['correction'];
};

export type Trip = {
  key: string; lang?: 'en-US' | 'ja-JP' | 'ko-KR'; title: string; skill: string; scenes: string[];
  lines: { question: string; task: string; sample: string; tip: string }[];
  completed: number; card: [string, string, string] | null;
};
export type Journey = {
  hearts: number;
  trips: Trip[];
  growth: Growth;
  exercise: { matched?: boolean; first?: boolean; reviewed?: boolean; fix?: ChatMessage['correction'] };
};

export type SceneKey = 'tokyo' | 'paris' | 'coast';
export type StoryAction =
  | { action: 'letter'; index: number; option: number; day: string }
  | { action: 'career'; stage: number; option: number }
  | { action: 'favorite'; card: string; enabled: boolean }
  | { action: 'accept' }
  | { action: 'accompany'; day: string; option: number }
  | { action: 'theme'; scene: SceneKey | null }
  | { action: 'choose'; scene: SceneKey; stage: number; option: number; path?: number }
  | { action: 'mutual_pledge'; ritualKey: string; focus?: string }
  | { action: 'mutual_checkin'; day: string; note: string; shareToSquare?: boolean };
export type GrowthAction =
  | { trip: string; step: number; text: string; language?: 'en-US' | 'ja-JP' | 'ko-KR'; offsetMinutes?: number }
  | { language: 'en-US' | 'ja-JP' | 'ko-KR'; offsetMinutes?: number }
  | (StoryAction & { hero: string; language?: 'en-US' | 'ja-JP' | 'ko-KR'; offsetMinutes?: number });
export type SkillRow = {
  trip: string; lang?: 'en-US' | 'ja-JP' | 'ko-KR'; step: number; task: string; passed: boolean; reviews: number;
  due: string | null; ready: boolean; retry: boolean; last: string | null;
};
export type LanguageSummary = {
  practiced: number; total: number; due: number; completedTrips: number; totalTrips: number;
};
export type DateScene = {
  key: SceneKey; name: string; unlocked: boolean; choices: number[]; requirement: string;
  intro?: string; invite?: [string, string]; paths?: [string, string, string, string][];
  trait?: string; letter?: string; card?: [string, string, string];
};
export type Life = {
  title: string; completed: number; total: number;
  schedule: { hour: number; task: string }[];
  pages: { number: number; text: string; english: string; options?: string[];
    day?: string; choice?: string; answer?: string }[];
  secrets: { hint: string; event: string | null; at: string | null }[];
  ending: string | null;
};
export type MutualEchoEntry = {
  id: string;
  day: string;
  at: string;
  ritualKey: string;
  ritualTitle: string;
  cycle: number;
  rolledOver: boolean;
  note: string;
  echoText: string;
  echoLine: string;
  lang: 'en-US' | 'ja-JP' | 'ko-KR';
  shared: boolean;
};
export type MutualBond = {
  season: string;
  userGrowth: { expression: number; consistency: number; resonance: number };
  companionShift: { climate: string; cycle: number; completedCycles: number; mirrorNote: string };
  activeRitual: {
    key: string;
    title: string;
    subtitle: string;
    prompt: string;
    focus: string;
    cycle: number;
    progress: number;
    target: number;
    doneToday: boolean;
    lastEcho: MutualEchoEntry | null;
  };
  catalog: { key: string; title: string; subtitle: string; prompt: string; tag: string }[];
  totalCheckins: number;
  completedCycles: number;
  resonancesGiven: number;
};
export type CommunityEcho = {
  echoId: string;
  lang: 'en-US' | 'ja-JP' | 'ko-KR';
  heroCode: string;
  tag: string;
  text: string;
  resonates: number;
  resonatedByMe: boolean;
  createdAt: string;
  isMine: boolean;
};
export type Growth = {
  life: Life;
  relationship: Relationship; career: Career; cards: Keepsake[];
  mutual?: MutualBond;
  hero: Hero;
  stage: string; goal: string; finished: number; visited: number; dates: DateScene[];
  day: string; rows: SkillRow[]; scene: SceneKey | null; reviewCount: number;
  language?: 'en-US' | 'ja-JP' | 'ko-KR';
  languagesSummary?: Record<'en-US' | 'ja-JP' | 'ko-KR', LanguageSummary>;
};
export type Hero = {
  code: string; name: string; title: string; days: number;
  traits: { name: string; score: number }[]; tendency: string | null;
  voice: [string, string] | null; situation: string; options: string[]; reply: string | null;
  chapters: { name: string; need: number; text: string | null }[];
  streak?: StreakInfo & { frozenDaysCount?: number };
};

export type WalletEntry = {
  entryId: string; delta: number; reason: string; refId: string | null; createdAt: string;
};
export type WalletSummary = { hearts: number; ledger: WalletEntry[] };

export type VipPlan = {
  planCode: 'first_heart' | 'deep_guard' | 'eternal_vow';
  name: string;
  badge?: string;
  price: { symbol: string; value: string; period: string; currency: string };
  priceYearly?: { symbol: string; value: string; period: string; currency: string };
  features: string[];
  benefits: string[];
  allClosetIncluded: boolean;
  trialDays: number;
};

export type SubscriptionStatus = {
  active: boolean;
  planCode: string | null;
  planName: string | null;
  status: string;
  billingCycle: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  trialEligible: boolean;
  allClosetIncluded: boolean;
};

export type VipPlansPayload = {
  currency: { symbol: string; code: string; displayName: string };
  plans: VipPlan[];
  subscription: SubscriptionStatus;
  vipValueAnchor: 'control' | 'treatment';
  hearts: number;
  cta: string;
};

export type ReferralSummary = {
  inviteCode: string;
  invitedCount: number;
  totalHeartsEarned: number;
  referredBy: string | null;
  rewardPerInvite: number;
  shareLink: string;
};

export type CheckinReward = {
  day: number;
  kind: 'hearts' | 'freeze';
  amount: number;
  label: string;
  claimed: boolean;
};

export type CheckinStatus = {
  claimedCount: number;
  totalDays: number;
  claimedToday: boolean;
  completed: boolean;
  rewards: CheckinReward[];
  streakFreezes: number;
  hearts: number;
  granted?: { day: number; kind: 'hearts' | 'freeze'; amount: number; label: string };
};

export type DailyQuestsStatus = {
  day: string;
  quests: { key: string; title: string; done: boolean }[];
  completedCount: number;
  totalCount: number;
  canClaimChest: boolean;
  chestClaimed: boolean;
  chestReward: number;
};

export type GrowthConfig = {
  experiments: Record<string, 'control' | 'treatment'>;
  wallet: WalletSummary;
  referral: ReferralSummary;
  subscription: SubscriptionStatus;
  isGuest: boolean;
  streakFreezes?: number;
  checkin?: CheckinStatus;
};

export type ShareCard = {
  kind: 'trip' | 'date' | 'hero' | 'profile' | 'weekly';
  lang?: 'en-US' | 'ja-JP' | 'ko-KR';
  rarityLabel?: string;
  title: string;
  subtitle: string;
  quoteEn: string;
  quoteZh: string;
  companionName: string;
  inviteCode: string;
  shareText: string;
  shareUrl: string;
  bonusHearts: number;
  hearts: number;
};

export type GrowthDashboard = {
  windowDays: number;
  generatedAt: string;
  totals: {
    accounts: number;
    guestAccounts: number;
    registeredAccounts: number;
    vipActive: number;
    totalEvents: number;
  };
  active: { dau: number; wau: number; waec: number };
  funnel: { stage: string; label: string; users: number; rateFromStart: number }[];
  viral: { shareCardsGenerated: number; referralsRedeemed: number; estimatedKFactor: number };
  experiments: Record<string, {
    control: { users: number; conversions: Record<string, number> };
    treatment: { users: number; conversions: Record<string, number> };
  }>;
  multilingual?: Record<'en-US' | 'ja-JP' | 'ko-KR', {
    accounts: number;
    practices: number;
    completions: number;
    reviews: number;
    teasers: number;
  }>;
  otomeLoops?: {
    landingVisitors: number;
    voiceTeasersPlayed: number;
    checkinsClaimed: number;
    checkinUsers: number;
    questChestsClaimed: number;
    streakFreezesPurchased: number;
    postersDownloaded: number;
    landingToSignupRate: number;
  };
  channels?: {
    channel: string;
    landings: number;
    signups: number;
    conversionRate: number;
  }[];
  heroPopularity?: {
    avatarCode: string;
    previews: number;
    teasers: number;
    signups: number;
  }[];
};

export type Relationship = {
  points: number; stage: string; index: number; pending: boolean; line: string; translation: string;
  steps: { name: string; need: number }[];
};
export type Career = {
  project: string; completed: number; role: string | null;
  skills: { name: string; score: number; target: string }[];
  steps: { title: string; need: number }[];
  current: { prompt: string; options: string[] } | null;
};
export type Keepsake = {
  id: string; kind: '职业' | '关系' | '手记' | '约会'; title: string; requirement: string;
  unlocked: boolean; starred: boolean; text?: string; english?: string | null; scene?: SceneKey | null; at?: string | null;
};
