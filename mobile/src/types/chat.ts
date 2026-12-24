export type ChatMessage = {
  messageId: string;
  role: 'user' | 'assistant';
  text: string;
  translation?: string;
  correction?: { corrected: string; reason: string } | null;
  engine?: 'offline' | 'fallback' | 'model' | 'memory';
};

export type Memory = { id: string; text: string; savedAt: string };
export type Conversation = {
  sessionId: string;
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

export type ChatAction = 'start' | 'messages' | 'remember' | 'forget' | 'clear';
