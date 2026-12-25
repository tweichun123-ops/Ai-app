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
  id: string; at: string; kind: 'first' | 'trip' | 'level' | 'call' | 'pin' | 'note';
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
  exercise: { matched?: boolean; fix?: ChatMessage['correction'] };
};
