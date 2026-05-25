import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { repositories } from '@/persistence';
import { GroqClient, DEFAULT_MODEL } from '@/coach/groqClient';
import type { ChatMessage } from '@/coach/types';

/** The Groq key lives in its OWN localStorage item — never in the IndexedDB sync
 *  layer, never in the persisted settings store, never logged. */
const KEY_STORAGE = 'chessbot-groq-key';

function loadKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORAGE);
  } catch {
    return null;
  }
}

export type KeyStatus = 'unknown' | 'valid' | 'invalid';

interface CoachStore {
  apiKey: string | null;
  keyStatus: KeyStatus;
  validating: boolean;

  // Persisted settings
  autoExplain: boolean;
  autoExplainInaccuracies: boolean;
  stream: boolean;
  model: string;

  // Rough rate tracking (request timestamps, last minute)
  requests: number[];

  // Chat (per reviewed game)
  chatOpen: boolean;
  chatGameId: string | null;
  chat: ChatMessage[];

  hasKey: () => boolean;
  setKey: (k: string) => void;
  clearKey: () => void;
  validate: () => Promise<boolean>;
  client: () => GroqClient | null;
  noteRequest: () => void;
  requestsThisMinute: () => number;

  setAutoExplain: (v: boolean) => void;
  setAutoExplainInaccuracies: (v: boolean) => void;
  setStream: (v: boolean) => void;
  setModel: (m: string) => void;

  setChatOpen: (v: boolean) => void;
  loadChat: (gameId: string) => Promise<void>;
  pushUser: (content: string) => void;
  pushAssistant: (content?: string) => void;
  appendToLast: (token: string) => void;
  saveChat: () => void;
  clearChat: () => void;
}

export const useCoach = create<CoachStore>()(
  persist(
    (set, get) => ({
      apiKey: loadKey(),
      keyStatus: 'unknown',
      validating: false,

      autoExplain: true,
      autoExplainInaccuracies: false,
      stream: true,
      model: DEFAULT_MODEL,

      requests: [],

      chatOpen: false,
      chatGameId: null,
      chat: [],

      hasKey: () => !!get().apiKey,
      setChatOpen: (chatOpen) => set({ chatOpen }),

      setKey: (k) => {
        const key = k.trim();
        try {
          localStorage.setItem(KEY_STORAGE, key);
        } catch {
          /* storage blocked — keep in memory only */
        }
        set({ apiKey: key, keyStatus: 'unknown' });
      },

      clearKey: () => {
        try {
          localStorage.removeItem(KEY_STORAGE);
        } catch {
          /* ignore */
        }
        set({ apiKey: null, keyStatus: 'unknown' });
      },

      validate: async () => {
        const client = get().client();
        if (!client) return false;
        set({ validating: true });
        const res = await client.validateKey();
        set({ validating: false, keyStatus: res.ok ? 'valid' : 'invalid' });
        return res.ok;
      },

      client: () => {
        const key = get().apiKey;
        return key ? new GroqClient(key, get().model) : null;
      },

      noteRequest: () => set((s) => ({ requests: [...s.requests, Date.now()].slice(-120) })),
      requestsThisMinute: () => {
        const cutoff = Date.now() - 60_000;
        return get().requests.filter((t) => t >= cutoff).length;
      },

      setAutoExplain: (autoExplain) => set({ autoExplain }),
      setAutoExplainInaccuracies: (autoExplainInaccuracies) => set({ autoExplainInaccuracies }),
      setStream: (stream) => set({ stream }),
      setModel: (model) => set({ model }),

      loadChat: async (gameId) => {
        if (get().chatGameId === gameId) return;
        const rec = await repositories.chat.get(gameId);
        set({ chatGameId: gameId, chat: rec?.messages ?? [] });
      },
      pushUser: (content) => set((s) => ({ chat: [...s.chat, { role: 'user', content }] })),
      pushAssistant: (content = '') =>
        set((s) => ({ chat: [...s.chat, { role: 'assistant', content }] })),
      appendToLast: (token) =>
        set((s) => {
          const chat = s.chat.slice();
          const i = chat.length - 1;
          if (i >= 0) chat[i] = { ...chat[i]!, content: chat[i]!.content + token };
          return { chat };
        }),
      saveChat: () => {
        const { chatGameId, chat } = get();
        if (!chatGameId) return;
        void repositories.chat.upsert({
          id: chatGameId,
          updatedAt: 0,
          schemaVersion: 0,
          deviceId: '',
          messages: chat,
        });
      },
      clearChat: () => {
        const { chatGameId } = get();
        set({ chat: [] });
        if (chatGameId) void repositories.chat.delete(chatGameId);
      },
    }),
    {
      name: 'chessbot-coach',
      // Persist ONLY settings — never the key, chat, or usage.
      partialize: (s) => ({
        autoExplain: s.autoExplain,
        autoExplainInaccuracies: s.autoExplainInaccuracies,
        stream: s.stream,
        model: s.model,
      }),
    },
  ),
);
