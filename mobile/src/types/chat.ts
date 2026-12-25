export type ChatMessage = {
  messageId: string;
  mood?: Mood | null;
  role: 'user' | 'assistant';
  text: string;
  translation?: string;
  correction?: { corrected: string; reason: string } | null;
  engine?: 'offline' | 'fallback' | 'model' | 'memory';
};

export type Memory = { id: string; text: string; savedAt: string };
export type Conversation = {
  practiced: number;
  scene: SceneKey | null;
  sessionId: string;
  prefs: { mood: boolean; greetings: boolean };
  welcome: { day: string; text: string } | null;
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
};

export type ChatAction = 'start' | 'messages' | 'remember' | 'forget' | 'clear' | 'preferences' | 'dismiss' | 'pin' | 'unpin' | 'mood';

export const moods = { happy: '开心', tired: '疲惫', anxious: '紧张', sad: '低落', angry: '生气' };
export type Mood = keyof typeof moods;
export type Moment = {
  id: string; at: string; kind: 'first' | 'hero' | 'date' | 'trip' | 'level' | 'call' | 'pin' | 'note';
  text?: string; reply?: string; level?: number; seconds?: number; turns?: number;
};
export type VoiceTurn = {
  turnId: string; userTranscript: string; assistantReply: string; translation: string;
  engine: ChatMessage['engine']; mood?: Mood | null; correction?: ChatMessage['correction'];
};

export type Trip = {
  key: string; title: string; skill: string; scenes: string[];
  lines: { question: string; task: string; sample: string; tip: string }[];
  completed: number; card: [string, string, string] | null;
};
export type Journey = {
  trips: Trip[];
  growth: Growth;
  exercise: { matched?: boolean; first?: boolean; reviewed?: boolean; fix?: ChatMessage['correction'] };
};

export type SceneKey = 'tokyo' | 'paris' | 'coast';
export type StoryAction =
  | { action: 'accompany'; day: string; option: number }
  | { action: 'theme'; scene: SceneKey | null }
  | { action: 'choose'; scene: SceneKey; stage: number; option: number; path?: number };
export type GrowthAction = { trip: string; step: number; text: string } | (StoryAction & { hero: string });
export type SkillRow = {
  trip: string; step: number; task: string; passed: boolean; reviews: number;
  due: string | null; ready: boolean; retry: boolean; last: string | null;
};
export type DateScene = {
  key: SceneKey; name: string; unlocked: boolean; choices: number[]; requirement: string;
  intro?: string; invite?: [string, string]; paths?: [string, string, string, string][];
  trait?: string; letter?: string; card?: [string, string, string];
};
export type Growth = {
  hero: Hero;
  stage: string; goal: string; finished: number; visited: number; dates: DateScene[];
  day: string; rows: SkillRow[]; scene: SceneKey | null; reviewCount: number;
};
export type Hero = {
  code: string; name: string; title: string; days: number;
  traits: { name: string; score: number }[]; tendency: string | null;
  voice: [string, string] | null; situation: string; options: string[]; reply: string | null;
  chapters: { name: string; need: number; text: string | null }[];
};
