import crypto from 'node:crypto';
import type {
  MoodState,
  MusicScale,
  TasteDNA,
  UserProfile,
  VisualBiome,
  VisualTheme,
} from '../types.ts';

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Seeded pseudo-random generator (Mulberry32) so every user + prompt + timestamp
 * produces a rich, reproducible, 100% unique fingerprint and procedural graph.
 */
export function createSeededRng(seedString: string): () => number {
  const hash = crypto.createHash('sha256').update(seedString).digest();
  let state = hash.readUInt32LE(0) ^ hash.readUInt32LE(4);
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

export function pickDistinct<T>(rng: () => number, items: readonly T[], count: number): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

export function mintDnaFingerprint(
  userId: string,
  medium: string,
  mood: MoodState,
  prompt = ''
): { dnaFingerprint: string; uniquenessHash: string; seedKey: string } {
  const entropy = crypto.randomBytes(6).toString('hex');
  const seedKey = `${userId}::${medium}::${mood.intensity}-${mood.atmosphere}-${mood.reality}-${mood.emotion}::${prompt.trim().toLowerCase()}::${Date.now()}::${entropy}`;
  const fullHash = crypto.createHash('sha256').update(seedKey).digest('hex').toUpperCase();
  const mediumCode = medium === 'movie' ? 'CINE' : medium === 'series' ? 'SERI' : 'PLAY';
  const moodTag =
    mood.intensity > 68
      ? 'KINETIC'
      : mood.atmosphere > 68
        ? 'NOIR'
        : mood.reality > 68
          ? 'SURREAL'
          : mood.emotion > 68
            ? 'LYRIC'
            : 'LUCID';
  const dnaFingerprint = `AETH-${mediumCode}-${moodTag}-${fullHash.slice(0, 4)}-${fullHash.slice(4, 8)}`;
  return {
    dnaFingerprint,
    uniquenessHash: fullHash.slice(0, 24),
    seedKey,
  };
}

export function getDominantTraits(dna: TasteDNA): Array<{ trait: string; weight: number }> {
  const pairs: Array<{ trait: string; weight: number }> = [
    { trait: 'Adrenaline', weight: dna.adrenaline },
    { trait: 'Noir Depth', weight: dna.noir },
    { trait: 'Surrealism', weight: dna.surrealism },
    { trait: 'Emotional Heart', weight: dna.heart },
    { trait: 'Tactical Strategy', weight: dna.strategy },
    { trait: 'Cosmic Wonder', weight: dna.wonder },
  ];
  return pairs.sort((a, b) => b.weight - a.weight).slice(0, 3);
}

export function describeMood(mood: MoodState): string {
  const energyWord =
    mood.intensity >= 72 ? 'High-Voltage' : mood.intensity <= 35 ? 'Hypnotic Slow-Burn' : 'Measured Pulse';
  const lightWord =
    mood.atmosphere >= 70 ? 'Shadow-Noir' : mood.atmosphere <= 35 ? 'Radiant Luminous' : 'Twilight Chiaroscuro';
  const realityWord =
    mood.reality >= 70 ? 'Dreamlike Surreal' : mood.reality <= 35 ? 'Tactile Grounded' : 'Hyper-Real';
  const emotionWord =
    mood.emotion >= 68 ? 'Deeply Intimate' : mood.emotion <= 35 ? 'Razor Cerebral' : 'Bittersweet';
  return `${energyWord} · ${lightWord} · ${realityWord} · ${emotionWord}`;
}

export function extractPromptKeywords(prompt?: string): {
  raw: string;
  cityOrSetting?: string;
  biomeHint?: VisualBiome;
  genreHint?: string;
  archetypeHint?: 'neon_arena' | 'shadow_heist' | 'cosmic_drift';
  customSubject?: string;
} {
  const raw = (prompt || '').trim();
  const lower = raw.toLowerCase();
  if (!raw) return { raw: '' };

  let biomeHint: VisualBiome | undefined;
  if (/cyber|neon|tokyo|lahore|karachi|seoul|city|rain|hack|blade|synth|metropolis/.test(lower)) {
    biomeHint = 'neon_metropolis';
  } else if (/space|star|cosmos|galaxy|planet|orbit|alien|nebula|void|astral|sci-fi/.test(lower)) {
    biomeHint = 'cosmic_void';
  } else if (/noir|detective|murder|mystery|crime|mafia|shadow|spy|heist|thriller/.test(lower)) {
    biomeHint = 'noir_rain';
  } else if (/desert|dune|mars|canyon|samurai|western|sun|empire|ancient|sand/.test(lower)) {
    biomeHint = 'solar_canyon';
  } else if (/ocean|sea|underwater|abyss|submarine|island|water|biolum/.test(lower)) {
    biomeHint = 'abyssal_ocean';
  } else if (/temple|magic|myth|fantasy|sanctum|ritual|ghost|spirit|surreal|dream/.test(lower)) {
    biomeHint = 'cyber_sanctum';
  }

  let genreHint: string | undefined;
  if (/heist/.test(lower)) genreHint = 'Cyber-Noir Heist';
  else if (/romanc|love|heartbreak|heart/.test(lower)) genreHint = 'Sci-Fi Romantic Drama';
  else if (/horror|ghost|haunt|curse/.test(lower)) genreHint = 'Psychological Cosmic Horror';
  else if (/detective|mystery|crime|murder/.test(lower)) genreHint = 'Interactive Neo-Noir Mystery';
  else if (/revenge|action|fight|war|assassin/.test(lower)) genreHint = 'Kinetic Action Thriller';
  else if (/comedy|whims|cozy|slice/.test(lower)) genreHint = 'Surreal Luminous Odyssey';
  else if (/fantasy|myth|ancient|kingdom/.test(lower)) genreHint = 'Mythic Techno-Fantasy';

  let archetypeHint: 'neon_arena' | 'shadow_heist' | 'cosmic_drift' | undefined;
  if (/stealth|heist|spy|sneak|hack|infiltrat|detective|noir/.test(lower)) {
    archetypeHint = 'shadow_heist';
  } else if (/space|fly|flight|star|cosmic|chill|drift|relax|orbit|galaxy/.test(lower)) {
    archetypeHint = 'cosmic_drift';
  } else if (/shoot|arena|boss|action|combat|fight|battle|bullet|cyber|war/.test(lower)) {
    archetypeHint = 'neon_arena';
  }

  const cityMatch = raw.match(
    /\b(?:in|set in|across|of|above|beneath)\s+([A-Z][a-zA-Z0-9-]*(?:\s+[A-Z][a-zA-Z0-9-]*)?)/
  );
  const knownCities = raw.match(
    /\b(neo-?lahore|lahore|karachi|islamabad|tokyo|seoul|london|paris|dubai|mumbai|new york|kyoto|cairo|istanbul|berlin|mars|europa|titan|atlantis)\b/i
  );

  const cityOrSetting = knownCities
    ? knownCities[1].replace(/\b\w/g, (c) => c.toUpperCase())
    : cityMatch?.[1];

  return {
    raw,
    cityOrSetting,
    biomeHint,
    genreHint,
    archetypeHint,
    customSubject: raw.length > 4 ? raw : undefined,
  };
}

export function synthesizeVisualTheme(
  dna: TasteDNA,
  mood: MoodState,
  rng: () => number,
  prompt?: string
): VisualTheme {
  const hints = extractPromptKeywords(prompt);

  let biome: VisualBiome;
  if (hints.biomeHint) {
    biome = hints.biomeHint;
  } else {
    const scores: Array<{ biome: VisualBiome; score: number }> = [
      { biome: 'neon_metropolis', score: dna.adrenaline * 0.6 + dna.noir * 0.5 + mood.intensity * 0.5 + rng() * 18 },
      { biome: 'cosmic_void', score: dna.wonder * 0.8 + mood.reality * 0.6 + (100 - mood.intensity) * 0.2 + rng() * 18 },
      { biome: 'noir_rain', score: dna.noir * 0.8 + dna.strategy * 0.5 + mood.atmosphere * 0.6 + rng() * 18 },
      { biome: 'solar_canyon', score: dna.heart * 0.6 + (100 - mood.atmosphere) * 0.7 + dna.adrenaline * 0.3 + rng() * 18 },
      { biome: 'abyssal_ocean', score: dna.surrealism * 0.7 + dna.wonder * 0.5 + (100 - mood.intensity) * 0.5 + rng() * 18 },
      { biome: 'cyber_sanctum', score: dna.surrealism * 0.8 + dna.strategy * 0.4 + mood.reality * 0.6 + rng() * 18 },
    ];
    scores.sort((a, b) => b.score - a.score);
    biome = scores[0].biome;
  }

  const presets: Record<VisualBiome, Omit<VisualTheme, 'biome' | 'cameraStyle' | 'musicScale' | 'tempoBpm'>> = {
    neon_metropolis: {
      primaryColor: '#00f0ff',
      secondaryColor: '#ff2e97',
      accentColor: '#a855f7',
      bgColor: '#060714',
      weather: 'rain',
      lighting: 'neon_bloom',
    },
    cosmic_void: {
      primaryColor: '#818cf8',
      secondaryColor: '#38bdf8',
      accentColor: '#f472b6',
      bgColor: '#040510',
      weather: 'stardust',
      lighting: 'eclipse',
    },
    noir_rain: {
      primaryColor: '#f59e0b',
      secondaryColor: '#38bdf8',
      accentColor: '#ef4444',
      bgColor: '#09090d',
      weather: 'fog',
      lighting: 'chiaroscuro',
    },
    solar_canyon: {
      primaryColor: '#fb923c',
      secondaryColor: '#facc15',
      accentColor: '#f43f5e',
      bgColor: '#130906',
      weather: 'embers',
      lighting: 'golden_hour',
    },
    abyssal_ocean: {
      primaryColor: '#2dd4bf',
      secondaryColor: '#38bdf8',
      accentColor: '#c084fc',
      bgColor: '#030c14',
      weather: 'spores',
      lighting: 'bioluminescent',
    },
    cyber_sanctum: {
      primaryColor: '#c084fc',
      secondaryColor: '#34d399',
      accentColor: '#fbbf24',
      bgColor: '#0a0614',
      weather: 'data_streams',
      lighting: 'neon_bloom',
    },
  };

  const base = presets[biome];
  const cameraStyle: VisualTheme['cameraStyle'] =
    mood.intensity > 68
      ? 'kinetic_handheld'
      : mood.atmosphere > 68
        ? 'noir_dolly'
        : mood.reality > 65
          ? 'orbital_sweep'
          : 'anamorphic_slow';

  const musicScale: MusicScale =
    mood.atmosphere > 72 && mood.intensity > 55
      ? 'phrygian'
      : mood.reality > 68 && mood.atmosphere < 55
        ? 'lydian'
        : mood.emotion > 65
          ? 'pentatonic'
          : mood.atmosphere > 52
            ? 'dorian'
            : 'aeolian';

  const tempoBpm = clamp(64 + mood.intensity * 0.72, 62, 138);

  return {
    biome,
    ...base,
    cameraStyle,
    musicScale,
    tempoBpm,
  };
}

export function evolveTasteDna(
  current: TasteDNA,
  delta: Partial<Pick<TasteDNA, 'adrenaline' | 'noir' | 'surrealism' | 'heart' | 'strategy' | 'wonder'>>,
  rememberedChar?: { name: string; role: string; originTitle: string; bondDelta: number }
): TasteDNA {
  const next: TasteDNA = {
    ...current,
    adrenaline: clamp(current.adrenaline + (delta.adrenaline ?? 0), 8, 99),
    noir: clamp(current.noir + (delta.noir ?? 0), 8, 99),
    surrealism: clamp(current.surrealism + (delta.surrealism ?? 0), 8, 99),
    heart: clamp(current.heart + (delta.heart ?? 0), 8, 99),
    strategy: clamp(current.strategy + (delta.strategy ?? 0), 8, 99),
    wonder: clamp(current.wonder + (delta.wonder ?? 0), 8, 99),
    favoriteGenres: [...current.favoriteGenres],
    signatureMotifs: [...current.signatureMotifs],
    rememberedCharacters: current.rememberedCharacters.map((c) => ({ ...c })),
  };

  if (rememberedChar) {
    const existing = next.rememberedCharacters.find(
      (c) => c.name.toLowerCase() === rememberedChar.name.toLowerCase()
    );
    if (existing) {
      existing.bond = clamp(existing.bond + rememberedChar.bondDelta, -100, 100);
    } else {
      next.rememberedCharacters.unshift({
        name: rememberedChar.name,
        role: rememberedChar.role,
        originTitle: rememberedChar.originTitle,
        bond: clamp(rememberedChar.bondDelta, -100, 100),
      });
      next.rememberedCharacters = next.rememberedCharacters.slice(0, 8);
    }
  }

  return next;
}

export function computeMatchScore(user: UserProfile, mood: MoodState): number {
  const diff =
    Math.abs(user.tasteDna.adrenaline - mood.intensity) +
    Math.abs(user.tasteDna.noir - mood.atmosphere) +
    Math.abs(user.tasteDna.surrealism - mood.reality) +
    Math.abs(user.tasteDna.heart - mood.emotion);
  const avgDiff = diff / 4;
  return clamp(99.5 - avgDiff * 0.08, 93, 99);
}
