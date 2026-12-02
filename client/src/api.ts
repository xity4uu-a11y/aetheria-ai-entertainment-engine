import type {
  Creation,
  EngineSettings,
  GameArchetype,
  HistoryEvent,
  Medium,
  MoodState,
  TasteDNA,
  UserProfile,
} from './types';
import { localEngine } from './localEngine';

/**
 * Smart Dual-Mode API Client:
 * - Automatically uses the live Node.js + SQLite Express API when running locally or on a full-stack host.
 * - Seamlessly falls back to the 100% browser-native AETHERIA Neural Engine + localStorage when deployed
 *   statically on GitHub Pages (*.github.io) so the public live site works with zero backend required!
 */
let backendModePromise: Promise<'server' | 'browser'> | null = null;

function detectBackendMode(): Promise<'server' | 'browser'> {
  if (backendModePromise) return backendModePromise;

  backendModePromise = (async () => {
    if (typeof window !== 'undefined' && /\.github\.io$/i.test(window.location.hostname)) {
      return 'browser';
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1400);
    try {
      const res = await fetch('/api/health', { signal: controller.signal });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) return 'server';
      }
      return 'browser';
    } catch {
      return 'browser';
    } finally {
      window.clearTimeout(timer);
    }
  })();

  return backendModePromise;
}

async function requestServer<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

async function withDualMode<T>(serverFn: () => Promise<T>, browserFn: () => Promise<T>): Promise<T> {
  const mode = await detectBackendMode();
  return mode === 'server' ? serverFn() : browserFn();
}

export const api = {
  getUsers: () =>
    withDualMode(
      () => requestServer<{ users: UserProfile[] }>('/api/users'),
      () => localEngine.getUsers()
    ),

  createUser: (payload: {
    name: string;
    bio?: string;
    archetypeTitle?: string;
    avatarColor?: string;
    tasteDna?: Partial<TasteDNA>;
    moodState?: Partial<MoodState>;
  }) =>
    withDualMode(
      () =>
        requestServer<{ user: UserProfile; creations: Creation[] }>('/api/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      () => localEngine.createUser(payload)
    ),

  updateMood: (userId: string, mood: Partial<MoodState>) =>
    withDualMode(
      () =>
        requestServer<{ user: UserProfile }>(`/api/users/${encodeURIComponent(userId)}/mood`, {
          method: 'PATCH',
          body: JSON.stringify(mood),
        }),
      () => localEngine.updateMood(userId, mood)
    ),

  getFeed: (userId: string) =>
    withDualMode(
      () =>
        requestServer<{ user: UserProfile; creations: Creation[]; history: HistoryEvent[] }>(
          `/api/users/${encodeURIComponent(userId)}/feed`
        ),
      () => localEngine.getFeed(userId)
    ),

  generateCreation: (payload: {
    userId: string;
    medium: Medium;
    prompt?: string;
    mood?: Partial<MoodState>;
    gameArchetype?: GameArchetype;
  }) =>
    withDualMode(
      () =>
        requestServer<{ creation: Creation; user: UserProfile }>('/api/generate', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      () => localEngine.generateCreation(payload)
    ),

  advanceStory: (
    creationId: string,
    payload: {
      choiceId?: string;
      customTwist?: string;
      moodOverride?: Partial<MoodState>;
      episodeNumber?: number;
    }
  ) =>
    withDualMode(
      () =>
        requestServer<{ creation: Creation; nextScene: any; unlockedNextEpisode?: any; user: UserProfile }>(
          `/api/creations/${encodeURIComponent(creationId)}/advance`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        ),
      () => localEngine.advanceStory(creationId, payload)
    ),

  switchEpisode: (creationId: string, episodeNumber: number) =>
    withDualMode(
      () =>
        requestServer<{ creation: Creation }>(`/api/creations/${encodeURIComponent(creationId)}/episode`, {
          method: 'POST',
          body: JSON.stringify({ episodeNumber }),
        }),
      () => localEngine.switchEpisode(creationId, episodeNumber)
    ),

  recordGameRun: (
    creationId: string,
    payload: {
      score: number;
      victory: boolean;
      durationSec: number;
      playstyle: string;
      chosenUpgradeDna?: string;
    }
  ) =>
    withDualMode(
      () =>
        requestServer<{ creation: Creation; user: UserProfile }>(
          `/api/creations/${encodeURIComponent(creationId)}/game-run`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        ),
      () => localEngine.recordGameRun(creationId, payload)
    ),

  rateCreation: (creationId: string, rating: number) =>
    withDualMode(
      () =>
        requestServer<{ creation: Creation }>(`/api/creations/${encodeURIComponent(creationId)}/rate`, {
          method: 'POST',
          body: JSON.stringify({ rating }),
        }),
      () => localEngine.rateCreation(creationId, rating)
    ),

  deleteCreation: (creationId: string) =>
    withDualMode(
      () =>
        requestServer<{ ok: boolean }>(`/api/creations/${encodeURIComponent(creationId)}`, {
          method: 'DELETE',
        }),
      () => localEngine.deleteCreation(creationId)
    ),

  getSettings: () =>
    withDualMode(
      () => requestServer<EngineSettings>('/api/settings'),
      () => localEngine.getSettings()
    ),

  updateSettings: (payload: Record<string, unknown>) =>
    withDualMode(
      () =>
        requestServer<EngineSettings>('/api/settings', {
          method: 'PUT',
          body: JSON.stringify(payload),
        }),
      () => localEngine.updateSettings(payload)
    ),
};
