import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Creation, HistoryEvent, MoodState, TasteDNA, UserProfile } from './types.ts';
import { generateInteractiveMovie } from './engine/cinemaEngine.ts';
import { generatePersonalizedSeries } from './engine/seriesEngine.ts';
import { generatePersonalizedGame } from './engine/gameEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'aetheria.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    archetype_title TEXT NOT NULL,
    avatar_color TEXT NOT NULL,
    bio TEXT NOT NULL,
    taste_dna_json TEXT NOT NULL,
    mood_state_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS creations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    dna_fingerprint TEXT NOT NULL UNIQUE,
    medium TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS history_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    creation_id TEXT NOT NULL,
    creation_title TEXT NOT NULL,
    medium TEXT NOT NULL,
    event_type TEXT NOT NULL,
    summary TEXT NOT NULL,
    dna_delta_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function mapUserRow(row: any): UserProfile {
  return {
    id: row.id,
    name: row.name,
    archetypeTitle: row.archetype_title,
    avatarColor: row.avatar_color,
    bio: row.bio,
    tasteDna: JSON.parse(row.taste_dna_json) as TasteDNA,
    moodState: JSON.parse(row.mood_state_json) as MoodState,
    createdAt: row.created_at,
  };
}

export function listUsers(): UserProfile[] {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at ASC').all();
  return rows.map(mapUserRow);
}

export function getUserById(id: string): UserProfile | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return row ? mapUserRow(row) : null;
}

export function saveUser(user: UserProfile): void {
  db.prepare(`
    INSERT INTO users (id, name, archetype_title, avatar_color, bio, taste_dna_json, mood_state_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      archetype_title = excluded.archetype_title,
      avatar_color = excluded.avatar_color,
      bio = excluded.bio,
      taste_dna_json = excluded.taste_dna_json,
      mood_state_json = excluded.mood_state_json
  `).run(
    user.id,
    user.name,
    user.archetypeTitle,
    user.avatarColor,
    user.bio,
    JSON.stringify(user.tasteDna),
    JSON.stringify(user.moodState),
    user.createdAt
  );
}

export function listCreationsByUser(userId: string): Creation[] {
  const rows = db
    .prepare('SELECT payload_json FROM creations WHERE user_id = ? ORDER BY updated_at DESC')
    .all(userId) as Array<{ payload_json: string }>;
  return rows.map((r) => JSON.parse(r.payload_json) as Creation);
}

export function getCreationById(id: string): Creation | null {
  const row = db.prepare('SELECT payload_json FROM creations WHERE id = ?').get(id) as
    | { payload_json: string }
    | undefined;
  return row ? (JSON.parse(row.payload_json) as Creation) : null;
}

export function saveCreation(creation: Creation): void {
  db.prepare(`
    INSERT INTO creations (id, user_id, dna_fingerprint, medium, title, payload_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at
  `).run(
    creation.id,
    creation.userId,
    creation.dnaFingerprint,
    creation.medium,
    creation.title,
    JSON.stringify(creation),
    creation.createdAt,
    creation.updatedAt
  );
}

export function deleteCreation(id: string): void {
  db.prepare('DELETE FROM creations WHERE id = ?').run(id);
}

export function addHistoryEvent(event: HistoryEvent): void {
  db.prepare(`
    INSERT INTO history_events (id, user_id, creation_id, creation_title, medium, event_type, summary, dna_delta_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    event.id,
    event.userId,
    event.creationId,
    event.creationTitle,
    event.medium,
    event.eventType,
    event.summary,
    JSON.stringify(event.dnaDelta),
    event.createdAt
  );
}

export function listHistoryByUser(userId: string, limit = 30): HistoryEvent[] {
  const rows = db
    .prepare('SELECT * FROM history_events WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(userId, limit) as any[];
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    creationId: r.creation_id,
    creationTitle: r.creation_title,
    medium: r.medium,
    eventType: r.event_type,
    summary: r.summary,
    dnaDelta: JSON.parse(r.dna_delta_json),
    createdAt: r.created_at,
  }));
}

export function getSetting(key: string): string | undefined {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

export function setSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

/**
 * Seeds 3 richly differentiated demo users with distinct Taste DNA, Moods, and personalized starting worlds
 * so anyone exploring AETHERIA immediately sees 100% unique content per individual user.
 */
export function seedInitialUniverseIfEmpty(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existing.count > 0) return;

  const now = new Date().toISOString();

  const starterUsers: UserProfile[] = [
    {
      id: 'user-aarav',
      name: 'Aarav',
      archetypeTitle: 'Neon Strategist',
      avatarColor: '#00f0ff',
      bio: 'Drawn to rain-drenched cyberpunk heists, morally gray anti-heroes, razor-sharp plot twists, and tactical stealth.',
      tasteDna: {
        adrenaline: 76,
        noir: 88,
        surrealism: 62,
        heart: 54,
        strategy: 91,
        wonder: 64,
        favoriteGenres: ['Cyber-Noir Heist', 'Interactive Thriller', 'Tactical Stealth'],
        signatureMotifs: ['Rain on holographic glass', 'Unreliable AI confidant', 'Midnight countdown'],
        rememberedCharacters: [
          {
            name: 'Vex-9',
            role: 'Rogue Signal Ghost',
            originTitle: 'Velvet Static (Prev. Season)',
            bond: 72,
          },
        ],
      },
      moodState: {
        intensity: 74,
        atmosphere: 84,
        reality: 58,
        emotion: 48,
        presetLabel: 'Late-Night Cyberpunk Rain',
      },
      createdAt: now,
    },
    {
      id: 'user-zoya',
      name: 'Zoya',
      archetypeTitle: 'Cosmic Dreamer',
      avatarColor: '#c084fc',
      bio: 'Craves poetic sci-fi odysseys, bioluminescent surrealism, deeply emotional character arcs, and meditative cosmic flight.',
      tasteDna: {
        adrenaline: 38,
        noir: 44,
        surrealism: 92,
        heart: 89,
        strategy: 58,
        wonder: 95,
        favoriteGenres: ['Poetic Sci-Fi', 'Surreal Mystery', 'Atmospheric Odyssey'],
        signatureMotifs: ['Twin suns over glass oceans', 'Forgotten lullabies in orbit', 'Time-loop letters'],
        rememberedCharacters: [
          {
            name: 'Noor Al-Sama',
            role: 'Orbital Cartographer',
            originTitle: 'The Luminous Meridian',
            bond: 86,
          },
        ],
      },
      moodState: {
        intensity: 34,
        atmosphere: 42,
        reality: 86,
        emotion: 88,
        presetLabel: 'Cozy Cosmic Wonder',
      },
      createdAt: now,
    },
    {
      id: 'user-kabir',
      name: 'Kabir',
      archetypeTitle: 'Adrenaline Maverick',
      avatarColor: '#fb923c',
      bio: 'Lives for kinetic boss-rush combat, high-stakes revenge sagas, blazing desert citadels, and explosive cinematic pacing.',
      tasteDna: {
        adrenaline: 95,
        noir: 66,
        surrealism: 55,
        heart: 68,
        strategy: 74,
        wonder: 72,
        favoriteGenres: ['Kinetic Action', 'Boss-Rush Roguelite', 'Mythic Revenge'],
        signatureMotifs: ['Solar eclipse showdowns', 'Broken oaths', 'Overdrive guitar-synth drops'],
        rememberedCharacters: [
          {
            name: 'Commander Mira',
            role: 'Exiled Vanguard Captain',
            originTitle: 'Cinder Protocol',
            bond: 64,
          },
        ],
      },
      moodState: {
        intensity: 92,
        atmosphere: 58,
        reality: 52,
        emotion: 65,
        presetLabel: 'Pure Adrenaline Overdrive',
      },
      createdAt: now,
    },
  ];

  for (const u of starterUsers) {
    saveUser(u);

    // Synthesize 1 unique Movie, 1 unique Web-Series, and 1 unique Playable Game per user!
    const moviePrompt =
      u.id === 'user-aarav'
        ? 'A rain-drenched cyberpunk heist in Neo-Lahore where an AI informant hides a secret'
        : u.id === 'user-zoya'
          ? 'A bioluminescent ocean sanctuary where memories drift like constellations'
          : 'A blazing twin-sun canyon rebellion against an orbital empire';

    const seriesPrompt =
      u.id === 'user-aarav'
        ? 'A midnight noir detective web-series in Tokyo with shifting loyalties'
        : u.id === 'user-zoya'
          ? 'A surreal dreamlike sci-fi series aboard an orbital glass observatory'
          : 'A high-octane cyber-sanctum revenge saga with shocking cliffhangers';

    const gameArchetype =
      u.id === 'user-aarav' ? 'shadow_heist' : u.id === 'user-zoya' ? 'cosmic_drift' : 'neon_arena';

    const movie = generateInteractiveMovie(u, u.moodState, moviePrompt);
    const series = generatePersonalizedSeries(u, u.moodState, seriesPrompt);
    const game = generatePersonalizedGame(u, u.moodState, undefined, gameArchetype);

    saveCreation(movie);
    saveCreation(series);
    saveCreation(game);

    addHistoryEvent({
      id: `evt-seed-${u.id}`,
      userId: u.id,
      creationId: movie.id,
      creationTitle: movie.title,
      medium: 'movie',
      eventType: 'generated',
      summary: `Minted personal universe for ${u.name} (${movie.dnaFingerprint}, ${series.dnaFingerprint}, ${game.dnaFingerprint})`,
      dnaDelta: {},
      createdAt: now,
    });
  }
}
