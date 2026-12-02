import type {
  CastMember,
  CinemaScene,
  Creation,
  DialogueBeat,
  EngineSettings,
  GameArchetype,
  GameBlueprint,
  GameUpgradeCard,
  HistoryEvent,
  Medium,
  MoodState,
  MusicScale,
  SceneChoice,
  SeriesEpisode,
  TasteDNA,
  UserProfile,
  VisualBiome,
  VisualTheme,
} from './types';

/**
 * Browser-Native AETHERIA Synthesis & Persistence Engine
 * Powers 100% live interactive Movies, AI Web-Series, and Playable Games on static hosts
 * like GitHub Pages (using localStorage + Web Crypto) with zero backend dependency.
 */

const STORAGE_KEY = 'aetheria_universe_v1';

interface StoredUniverse {
  users: UserProfile[];
  creations: Creation[];
  history: HistoryEvent[];
  settings: {
    provider: 'auto' | 'local' | 'gemini' | 'openai';
    geminiApiKey: string;
    openaiApiKey: string;
    geminiModel: string;
    openaiModel: string;
    voiceNarrationDefault: boolean;
    adaptiveScoreDefault: boolean;
  };
}

function clamp(v: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function hashHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0')
  ).toUpperCase();
}

function randomHex(bytes = 6): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function createRng(seedStr: string): () => number {
  const hex = hashHex(seedStr);
  let state = parseInt(hex.slice(0, 8), 16) ^ parseInt(hex.slice(8, 16), 16);
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

function mintFingerprint(userId: string, medium: Medium, mood: MoodState, prompt = '') {
  const seedKey = `${userId}::${medium}::${mood.intensity}-${mood.atmosphere}-${mood.reality}-${mood.emotion}::${prompt.trim().toLowerCase()}::${Date.now()}::${randomHex(4)}`;
  const h = hashHex(seedKey);
  const code = medium === 'movie' ? 'CINE' : medium === 'series' ? 'SERI' : 'PLAY';
  const tag =
    mood.intensity > 68
      ? 'KINETIC'
      : mood.atmosphere > 68
        ? 'NOIR'
        : mood.reality > 68
          ? 'SURREAL'
          : mood.emotion > 68
            ? 'LYRIC'
            : 'LUCID';
  return {
    dnaFingerprint: `AETH-${code}-${tag}-${h.slice(0, 4)}-${h.slice(4, 8)}`,
    uniquenessHash: h,
    seedKey,
  };
}

function extractHints(prompt?: string) {
  const raw = (prompt || '').trim();
  const lower = raw.toLowerCase();
  if (!raw) return { raw: '' };

  let biomeHint: VisualBiome | undefined;
  if (/cyber|neon|tokyo|lahore|karachi|seoul|city|rain|hack|blade|synth|metropolis/.test(lower)) biomeHint = 'neon_metropolis';
  else if (/space|star|cosmos|galaxy|planet|orbit|alien|nebula|void|astral|sci-fi/.test(lower)) biomeHint = 'cosmic_void';
  else if (/noir|detective|murder|mystery|crime|mafia|shadow|spy|heist|thriller/.test(lower)) biomeHint = 'noir_rain';
  else if (/desert|dune|mars|canyon|samurai|western|sun|empire|ancient|sand/.test(lower)) biomeHint = 'solar_canyon';
  else if (/ocean|sea|underwater|abyss|submarine|island|water|biolum/.test(lower)) biomeHint = 'abyssal_ocean';
  else if (/temple|magic|myth|fantasy|sanctum|ritual|ghost|spirit|surreal|dream/.test(lower)) biomeHint = 'cyber_sanctum';

  let genreHint: string | undefined;
  if (/heist/.test(lower)) genreHint = 'Cyber-Noir Heist';
  else if (/romanc|love|heartbreak|heart/.test(lower)) genreHint = 'Sci-Fi Romantic Drama';
  else if (/detective|mystery|crime|murder/.test(lower)) genreHint = 'Interactive Neo-Noir Mystery';
  else if (/revenge|action|fight|war|assassin/.test(lower)) genreHint = 'Kinetic Action Thriller';

  let archetypeHint: GameArchetype | undefined;
  if (/stealth|heist|spy|sneak|hack|infiltrat|detective|noir/.test(lower)) archetypeHint = 'shadow_heist';
  else if (/space|fly|flight|star|cosmic|chill|drift|relax|orbit|galaxy/.test(lower)) archetypeHint = 'cosmic_drift';
  else if (/shoot|arena|boss|action|combat|fight|battle|bullet|cyber|war/.test(lower)) archetypeHint = 'neon_arena';

  const knownCities = raw.match(
    /\b(neo-?lahore|lahore|karachi|islamabad|tokyo|seoul|london|paris|dubai|mumbai|new york|kyoto|cairo|istanbul|berlin|mars|europa|titan|atlantis)\b/i
  );
  const cityOrSetting = knownCities ? knownCities[1].replace(/\b\w/g, (c) => c.toUpperCase()) : undefined;

  return { raw, biomeHint, genreHint, archetypeHint, cityOrSetting, customSubject: raw.length > 4 ? raw : undefined };
}

function buildVisualTheme(dna: TasteDNA, mood: MoodState, rng: () => number, prompt?: string): VisualTheme {
  const hints = extractHints(prompt);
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

  const palettes: Record<VisualBiome, Omit<VisualTheme, 'biome' | 'cameraStyle' | 'musicScale' | 'tempoBpm'>> = {
    neon_metropolis: { primaryColor: '#00f0ff', secondaryColor: '#ff2e97', accentColor: '#a855f7', bgColor: '#060714', weather: 'rain', lighting: 'neon_bloom' },
    cosmic_void: { primaryColor: '#818cf8', secondaryColor: '#38bdf8', accentColor: '#f472b6', bgColor: '#040510', weather: 'stardust', lighting: 'eclipse' },
    noir_rain: { primaryColor: '#f59e0b', secondaryColor: '#38bdf8', accentColor: '#ef4444', bgColor: '#09090d', weather: 'fog', lighting: 'chiaroscuro' },
    solar_canyon: { primaryColor: '#fb923c', secondaryColor: '#facc15', accentColor: '#f43f5e', bgColor: '#130906', weather: 'embers', lighting: 'golden_hour' },
    abyssal_ocean: { primaryColor: '#2dd4bf', secondaryColor: '#38bdf8', accentColor: '#c084fc', bgColor: '#030c14', weather: 'spores', lighting: 'bioluminescent' },
    cyber_sanctum: { primaryColor: '#c084fc', secondaryColor: '#34d399', accentColor: '#fbbf24', bgColor: '#0a0614', weather: 'data_streams', lighting: 'neon_bloom' },
  };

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

  return {
    biome,
    ...palettes[biome],
    cameraStyle: mood.intensity > 68 ? 'kinetic_handheld' : mood.atmosphere > 68 ? 'noir_dolly' : 'anamorphic_slow',
    musicScale,
    tempoBpm: clamp(64 + mood.intensity * 0.72, 62, 138),
  };
}

function describeMood(mood: MoodState): string {
  const e = mood.intensity >= 72 ? 'High-Voltage' : mood.intensity <= 35 ? 'Hypnotic Slow-Burn' : 'Measured Pulse';
  const l = mood.atmosphere >= 70 ? 'Shadow-Noir' : mood.atmosphere <= 35 ? 'Radiant Luminous' : 'Twilight Chiaroscuro';
  const r = mood.reality >= 70 ? 'Dreamlike Surreal' : mood.reality <= 35 ? 'Tactile Grounded' : 'Hyper-Real';
  const em = mood.emotion >= 68 ? 'Deeply Intimate' : mood.emotion <= 35 ? 'Razor Cerebral' : 'Bittersweet';
  return `${e} · ${l} · ${r} · ${em}`;
}

function dominantTraits(dna: TasteDNA) {
  return [
    { trait: 'Adrenaline', weight: dna.adrenaline },
    { trait: 'Noir Depth', weight: dna.noir },
    { trait: 'Surrealism', weight: dna.surrealism },
    { trait: 'Emotional Heart', weight: dna.heart },
    { trait: 'Tactical Strategy', weight: dna.strategy },
    { trait: 'Cosmic Wonder', weight: dna.wonder },
  ]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);
}

function matchScore(user: UserProfile, mood: MoodState) {
  const diff =
    (Math.abs(user.tasteDna.adrenaline - mood.intensity) +
      Math.abs(user.tasteDna.noir - mood.atmosphere) +
      Math.abs(user.tasteDna.surrealism - mood.reality) +
      Math.abs(user.tasteDna.heart - mood.emotion)) /
    4;
  return clamp(99.5 - diff * 0.08, 93, 99);
}

function evolveDna(
  dna: TasteDNA,
  delta: Partial<Record<keyof TasteDNA, number>>,
  rememberedChar?: { name: string; role: string; originTitle: string; bondDelta: number }
): TasteDNA {
  const next: TasteDNA = {
    ...dna,
    adrenaline: clamp(dna.adrenaline + (delta.adrenaline ?? 0), 8, 99),
    noir: clamp(dna.noir + (delta.noir ?? 0), 8, 99),
    surrealism: clamp(dna.surrealism + (delta.surrealism ?? 0), 8, 99),
    heart: clamp(dna.heart + (delta.heart ?? 0), 8, 99),
    strategy: clamp(dna.strategy + (delta.strategy ?? 0), 8, 99),
    wonder: clamp(dna.wonder + (delta.wonder ?? 0), 8, 99),
    favoriteGenres: [...dna.favoriteGenres],
    signatureMotifs: [...dna.signatureMotifs],
    rememberedCharacters: dna.rememberedCharacters.map((c) => ({ ...c })),
  };
  if (rememberedChar) {
    const ex = next.rememberedCharacters.find((c) => c.name.toLowerCase() === rememberedChar.name.toLowerCase());
    if (ex) ex.bond = clamp(ex.bond + rememberedChar.bondDelta, -100, 100);
    else {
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

const LEADS = ['Kira Vance', 'Zayd Al-Mansoor', 'Sora Takahashi', 'Nadia Rostova', 'Rohan Verma', 'Elena Corvus', 'Tariq Solis'];
const ALLIES = ['Lyra-7', 'Inspector Aris', 'Dr. Rhea Kapoor', 'Juno Mercer', 'Sami Nadir', 'Hana Kurosawa'];
const VILLAINS = ['Director Kaelen', 'The Architect of Echoes', 'Magistrate Vesper', 'Sovereign Orlov', 'Broker Zero', 'Warden Malakor'];
const ARTIFACTS = ['the Resonance Key', 'the Unwritten Memory Drive', 'the Chrono-Glass Cipher', 'the Sovereign Neural Ledger', 'the Starlight Blackbox'];
const ADJ: Record<VisualBiome, string[]> = {
  neon_metropolis: ['Velvet', 'Chrome', 'Electric', 'Midnight', 'Phantom', 'Monsoon'],
  cosmic_void: ['Astral', 'Luminous', 'Orbital', 'Celestial', 'Eclipse', 'Starborn'],
  noir_rain: ['Amber', 'Shattered', 'Glass', 'Crimson', 'Shadow', 'Forgotten'],
  solar_canyon: ['Gilded', 'Red', 'Mirage', 'Burning', 'Sovereign', 'Obsidian'],
  abyssal_ocean: ['Bioluminescent', 'Sunken', 'Tidal', 'Pearl', 'Deepwater', 'Cerulean'],
  cyber_sanctum: ['Runic', 'Oracle', 'Fractured', 'Quantum', 'Ivory', 'Ethereal'],
};
const NOUN: Record<VisualBiome, string[]> = {
  neon_metropolis: ['Frequency', 'Protocol', 'Skyline', 'Alibi', 'Syndicate', 'Requiem'],
  cosmic_void: ['Meridian', 'Drift', 'Horizon', 'Elegy', 'Paradox', 'Odyssey'],
  noir_rain: ['Confession', 'Witness', 'Nocturne', 'Labyrinth', 'Heist', 'Cipher'],
  solar_canyon: ['Citadel', 'Oath', 'Empire', 'Reckoning', 'Crown', 'Vanguard'],
  abyssal_ocean: ['Cathedral', 'Archive', 'Trench', 'Memory', 'Hymn', 'Sanctuary'],
  cyber_sanctum: ['Loom', 'Relic', 'Covenant', 'Echo', 'Codex', 'Threshold'],
};
const LOCS: Record<VisualBiome, string[]> = {
  neon_metropolis: ['Sector-9 Skybridge', 'The Glass Teahouse', 'Sub-Level Memory Vault', 'Rooftop Relay Spire'],
  cosmic_void: ['Observatory Deck Aethel', 'Zero-Gravity Glass Atrium', 'The Singing Nebula Outpost', 'Event Horizon Lighthouse'],
  noir_rain: ['Velvet Syndicate Penthouse', 'Platform 13 Midnight Express', 'Submerged Clocktower Archives', 'Amber Jazz Backroom'],
  solar_canyon: ['Twin-Sun Monolith Crossing', 'Obsidian Amphitheater', 'Solar Citadel Parapet', 'Golden Dusk Oasis'],
  abyssal_ocean: ['Mariana Glass Reef Dome', 'Bioluminescent Cathedral Ruins', 'Thermal Data Sanctum', 'Living Coral Conservatory'],
  cyber_sanctum: ['Hall of Quantum Mirrors', 'Temple of Unwritten Timelines', 'Oracle Data Waterfall', 'Ivory Memory Chasm'],
};

function makeCast(user: UserProfile, theme: VisualTheme, rng: () => number, setting: string) {
  const callbacks: string[] = [];
  const rem = user.tasteDna.rememberedCharacters[0];
  const ally: CastMember = rem
    ? (() => {
        callbacks.push(`Cross-Media Continuity: ${rem.name} (${rem.role}) returns from "${rem.originTitle}" with bond ${rem.bond >= 0 ? '+' : ''}${rem.bond}`);
        return {
          id: 'cast-ally',
          name: rem.name,
          role: `${rem.role} (Returning from ${rem.originTitle})`,
          archetype: 'Familiar Confidant',
          accentColor: theme.secondaryColor,
          voicePitch: 1.08,
          voiceRate: 0.98,
          trust: clamp(55 + Math.round(rem.bond * 0.35), 20, 95),
          isCallback: true,
          callbackOrigin: rem.originTitle,
        };
      })()
    : {
        id: 'cast-ally',
        name: pick(rng, ALLIES),
        role: 'Signal Cryptographer & Confidant',
        archetype: 'Loyal Catalyst',
        accentColor: theme.secondaryColor,
        voicePitch: 1.12,
        voiceRate: 1.0,
        trust: 62,
      };

  const cast: CastMember[] = [
    {
      id: 'cast-protagonist',
      name: pick(rng, LEADS),
      role: 'Your On-Screen Avatar / Lead',
      archetype: user.tasteDna.strategy > 65 ? 'Reluctant Mastermind' : 'Kinetic Outsider',
      accentColor: theme.primaryColor,
      voicePitch: 0.96,
      voiceRate: 1.0,
      trust: 100,
    },
    ally,
    {
      id: 'cast-antagonist',
      name: pick(rng, VILLAINS),
      role: `Shadow Architect of ${setting}`,
      archetype: 'Brilliant Adversary',
      accentColor: theme.accentColor,
      voicePitch: 0.82,
      voiceRate: 0.92,
      trust: 22,
    },
  ];
  return { cast, callbacks };
}

function buildScene(opts: {
  sceneNumber: number;
  totalScenes: number;
  title: string;
  setting: string;
  artifact: string;
  theme: VisualTheme;
  cast: CastMember[];
  mood: MoodState;
  user: UserProfile;
  rng: () => number;
  prevChoice?: string;
  customTwist?: string;
  epCtx?: { epNum: number; epTitle: string; previouslyOn?: string[] };
}): CinemaScene {
  const { sceneNumber, totalScenes, title, setting, artifact, theme, cast, mood, user, prevChoice, customTwist, epCtx } = opts;
  const [lead, ally, villain] = cast;
  const locBase = LOCS[theme.biome][(sceneNumber - 1) % 4];
  const isEnding = sceneNumber >= totalScenes;
  const tension = clamp(38 + sceneNumber * 15 + (mood.intensity - 50) * 0.45, 25, 98);
  const acts = ['ACT I · THE INCITING SIGNAL', 'ACT II · FRACTURED ALLEGIANCES', 'ACT III · POINT OF NO RETURN', 'FINALE · PERSONAL RECKONING'];

  const beats: DialogueBeat[] =
    sceneNumber === 1
      ? [
          {
            id: `s1-b1`,
            speaker: 'NARRATOR',
            accentColor: theme.primaryColor,
            line: epCtx?.previouslyOn?.length
              ? `Previously in ${title}: ${epCtx.previouslyOn[0]} Now, every thread converges inside ${setting}.`
              : `The camera glides across ${setting}. Synthesized exclusively for ${user.name}'s ${mood.presetLabel.toLowerCase()} pulse, ${artifact} awakens in the dark.`,
            emotion: 'enigmatic',
            cameraCue: 'wide',
          },
          {
            id: `s1-b2`,
            speaker: ally.name,
            speakerRole: ally.role,
            accentColor: ally.accentColor,
            line: ally.isCallback
              ? `"After ${ally.callbackOrigin}, I thought we were done — yet here we are, racing ${villain.name} for ${artifact}."`
              : `"Keep moving. ${villain.name} already locked down ${locBase}, and our window to grab ${artifact} is collapsing."`,
            emotion: 'whisper',
            cameraCue: 'closeup',
          },
          {
            id: `s1-b3`,
            speaker: lead.name,
            speakerRole: lead.role,
            accentColor: lead.accentColor,
            line: `"Every lock ${villain.name} builds has a heartbeat flaw. Hand me the frequency key — tonight belongs to us."`,
            emotion: 'defiant',
            cameraCue: 'push_in',
          },
          {
            id: `s1-b4`,
            speaker: villain.name,
            speakerRole: villain.role,
            accentColor: villain.accentColor,
            line: `A hologram shatters the rain: "Impressive, ${lead.name}. Step onto my board and show me what you're willing to sacrifice."`,
            emotion: 'tense',
            cameraCue: 'shake',
          },
        ]
      : customTwist
        ? [
            {
              id: `s${sceneNumber}-b1`,
              speaker: 'NARRATOR',
              accentColor: theme.accentColor,
              line: `LIVE DIRECTOR OVERRIDE — obeying "${customTwist}", reality fractures across ${locBase} in real time.`,
              emotion: 'awe',
              cameraCue: 'shake',
            },
            {
              id: `s${sceneNumber}-b2`,
              speaker: ally.name,
              speakerRole: ally.role,
              accentColor: ally.accentColor,
              line: `"Wait—did you see that?! Because of '${customTwist}', every prediction we made just inverted!"`,
              emotion: 'tense',
              cameraCue: 'closeup',
            },
            {
              id: `s${sceneNumber}-b3`,
              speaker: villain.name,
              speakerRole: villain.role,
              accentColor: villain.accentColor,
              line: `"Impossible... who is rewriting the script of ${setting} from behind the curtain?"`,
              emotion: 'defiant',
              cameraCue: 'push_in',
            },
            {
              id: `s${sceneNumber}-b4`,
              speaker: lead.name,
              speakerRole: lead.role,
              accentColor: lead.accentColor,
              line: `"Your control just ended, ${villain.name}. ${artifact} answers to our choices now."`,
              emotion: 'defiant',
              cameraCue: 'wide',
            },
          ]
        : isEnding
          ? [
              {
                id: `s${sceneNumber}-b1`,
                speaker: 'NARRATOR',
                accentColor: theme.primaryColor,
                line: `Driven by your decisive gambit ("${prevChoice || 'the final move'}"), ${locBase} ignites in ${theme.lighting.replace('_', ' ')} brilliance.`,
                emotion: 'awe',
                cameraCue: 'wide',
              },
              {
                id: `s${sceneNumber}-b2`,
                speaker: villain.name,
                speakerRole: villain.role,
                accentColor: villain.accentColor,
                line: `"You didn't just outplay me, ${lead.name} — you rewrote what ${setting} dares to remember."`,
                emotion: 'tense',
                cameraCue: 'closeup',
              },
              {
                id: `s${sceneNumber}-b3`,
                speaker: ally.name,
                speakerRole: ally.role,
                accentColor: ally.accentColor,
                line: `"We made it through. Look at the horizon — every signal is singing back to us. Whatever chapter comes next, I'm with you."`,
                emotion: 'tender',
                cameraCue: 'push_in',
              },
            ]
          : [
              {
                id: `s${sceneNumber}-b1`,
                speaker: 'NARRATOR',
                accentColor: theme.primaryColor,
                line: `Consequence cascades through ${setting}: choosing "${prevChoice || 'to advance'}" pulls the team deeper into ${locBase}.`,
                emotion: 'tense',
                cameraCue: 'pan',
              },
              {
                id: `s${sceneNumber}-b2`,
                speaker: ally.name,
                speakerRole: ally.role,
                accentColor: ally.accentColor,
                line: `"That play broke ${villain.name}'s outer firewall — and exposed a secret: ${artifact} is keyed directly to your neural DNA."`,
                emotion: 'whisper',
                cameraCue: 'closeup',
              },
              {
                id: `s${sceneNumber}-b3`,
                speaker: villain.name,
                speakerRole: villain.role,
                accentColor: villain.accentColor,
                line: `"Surrender ${artifact} and ${ally.name} walks free. Refuse, and watch ${setting} fade to static."`,
                emotion: 'tense',
                cameraCue: 'push_in',
              },
              {
                id: `s${sceneNumber}-b4`,
                speaker: lead.name,
                speakerRole: lead.role,
                accentColor: lead.accentColor,
                line: `"Look at the frequency meter, ${villain.name}. The countdown isn't yours anymore."`,
                emotion: 'defiant',
                cameraCue: 'shake',
              },
            ];

  const choices: SceneChoice[] = isEnding
    ? []
    : [
        {
          id: `s${sceneNumber}-c1`,
          label: `Overload ${artifact} and shatter ${villain.name}'s lockdown`,
          sublabel: 'High-stakes kinetic breach — surges adrenaline & tension',
          vectorTag: 'KINETIC +Adrenaline',
          tone: 'defiant',
          dnaDelta: { adrenaline: 5, noir: 2 },
          trustDelta: { characterName: ally.name, delta: 6 },
        },
        {
          id: `s${sceneNumber}-c2`,
          label: `Shield ${ally.name} and reveal the hidden emotional truth`,
          sublabel: 'Deepens alliance bond & unlocks intimate dialogue',
          vectorTag: 'INTIMATE +Heart',
          tone: 'empathetic',
          dnaDelta: { heart: 6, wonder: 2 },
          trustDelta: { characterName: ally.name, delta: 14 },
        },
        {
          id: `s${sceneNumber}-c3`,
          label: `Bend reality and step into the mirrored timeline`,
          sublabel: 'Surreal twist that destabilizes enemy architecture',
          vectorTag: 'SURREAL +Surrealism',
          tone: 'surreal',
          dnaDelta: { surrealism: 6, wonder: 4 },
          trustDelta: { characterName: villain.name, delta: -10 },
        },
      ];

  return {
    id: `scene-${sceneNumber}-${randomHex(3)}`,
    sceneNumber,
    actTitle: epCtx ? `EP ${epCtx.epNum} · SCENE ${sceneNumber} · ${epCtx.epTitle.toUpperCase()}` : acts[Math.min(sceneNumber - 1, 3)],
    location: `${setting} — ${locBase}`,
    timeOfDay: '02:14 AM · Live Render',
    visualCue: `Anamorphic 2.39:1 camera sweeping across ${locBase} in ${theme.lighting.replace('_', ' ')} lighting.`,
    tension,
    directorNote: customTwist
      ? `Live Director Override applied: "${customTwist}" — scene, cast & score mutated live.`
      : prevChoice
        ? `Branched dynamically from your choice: "${prevChoice}".`
        : `Synthesized live from ${user.name}'s Taste DNA and ${mood.presetLabel} mood.`,
    beats,
    choices,
    isEnding,
    endingTitle: isEnding ? 'Ending · The Sovereign Frequency' : undefined,
    endingSummary: isEnding
      ? `Unique Finale unlocked solely for ${user.name}. Your choices reshaped ${setting}, evolved your Taste DNA, and saved ${ally.name} to your Cross-Media Memory.`
      : undefined,
  };
}

function synthMovie(user: UserProfile, mood: MoodState, prompt?: string): Creation {
  const { dnaFingerprint, uniquenessHash, seedKey } = mintFingerprint(user.id, 'movie', mood, prompt);
  const rng = createRng(seedKey);
  const hints = extractHints(prompt);
  const theme = buildVisualTheme(user.tasteDna, mood, rng, prompt);
  const setting = hints.cityOrSetting || pick(rng, ['Neo-Lahore', 'Sector-9 Kyoto', 'Solaris Meridian', 'New Alhambra', 'Onyx Harbor']);
  const title = hints.cityOrSetting ? `${pick(rng, ADJ[theme.biome])} ${hints.cityOrSetting}` : `${pick(rng, ADJ[theme.biome])} ${pick(rng, NOUN[theme.biome])}`;
  const artifact = pick(rng, ARTIFACTS);
  const { cast, callbacks } = makeCast(user, theme, rng, setting);
  const now = new Date().toISOString();

  return {
    id: `cre-${randomHex(6)}`,
    userId: user.id,
    dnaFingerprint,
    medium: 'movie',
    title,
    tagline: `Every frame bent to ${user.name}'s pulse — one choice rewrites ${setting}.`,
    logline: hints.customSubject
      ? `Forged from your vision ("${hints.customSubject}"), ${cast[0].name} and ${cast[1].name} face ${cast[2].name} over ${artifact} in ${setting}.`
      : `In the ${theme.lighting.replace('_', ' ')} expanse of ${setting}, ${cast[0].name} joins ${cast[1].name} to outwit ${cast[2].name} before ${artifact} rewrites reality.`,
    genre: hints.genreHint || 'Interactive Neo-Noir Sci-Fi',
    durationLabel: 'Interactive Feature · 4 Dynamic Acts',
    matchScore: matchScore(user, mood),
    moodSnapshot: { ...mood, customPrompt: prompt || mood.customPrompt },
    visualTheme: theme,
    cast,
    worldLore: `${setting} pulses under ${theme.weather.replace('_', ' ')} and ${theme.musicScale} harmonies around ${artifact}.`,
    proof: {
      dnaFingerprint,
      uniquenessHash,
      synthesizedForUser: user.name,
      aiEngine: 'neural-local',
      moodSummary: describeMood(mood),
      dominantTraits: dominantTraits(user.tasteDna),
      historyCallbacks: callbacks,
      promptInfluence: prompt?.trim() || undefined,
    },
    scenes: [buildScene({ sceneNumber: 1, totalScenes: 4, title, setting, artifact, theme, cast, mood, user, rng })],
    choicesHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

const EP_TEMPLATES = [
  { title: 'The Signal That Knew My Name', synopsis: 'An impossible transmission shatters the city stillness and triggers a covert chase.', hook: 'The vault opens to reveal a face from your memory.' },
  { title: 'Mirrors in the Rain', synopsis: 'Consequences of Episode 1 spiral outward as allegiances fracture.', hook: 'A blackout traps the team with a ticking countdown.' },
  { title: 'The Architecture of Memory', synopsis: 'Inside enemy territory, hidden truths invert everything you believed.', hook: 'Your adversary offers a shocking truce before the sky opens.' },
  { title: 'Season Finale · Rewrite the World', synopsis: 'Every trust score and decision collides in a one-of-a-kind finale.', hook: 'Season 2 seed minted from your finale choice.' },
];

function synthSeries(user: UserProfile, mood: MoodState, prompt?: string): Creation {
  const { dnaFingerprint, uniquenessHash, seedKey } = mintFingerprint(user.id, 'series', mood, prompt);
  const rng = createRng(seedKey);
  const hints = extractHints(prompt);
  const theme = buildVisualTheme(user.tasteDna, mood, rng, prompt);
  const setting = hints.cityOrSetting || pick(rng, ['Orbital Tokyo', 'Neo-Lahore', 'Vespera City', 'New Alexandria']);
  const title = hints.cityOrSetting ? `Chronicles of ${hints.cityOrSetting}` : pick(rng, ['The Glass Frequency', 'Echoes of the Ninth Meridian', 'Sovereigns of Static', 'Velvet Horizon']);
  const { cast, callbacks } = makeCast(user, theme, rng, setting);
  callbacks.push('4-Episode Persistent Continuity Engine active — every choice mutates future episodes');
  const ep1 = buildScene({
    sceneNumber: 1,
    totalScenes: 3,
    title,
    setting,
    artifact: 'the Sovereign Cipher',
    theme,
    cast,
    mood,
    user,
    rng,
    epCtx: { epNum: 1, epTitle: EP_TEMPLATES[0].title },
  });
  const episodes: SeriesEpisode[] = EP_TEMPLATES.map((t, i) => ({
    episodeNumber: i + 1,
    title: t.title,
    synopsis: t.synopsis,
    previouslyOn: i === 0 ? [] : ['Awaiting your choices from the previous episode...'],
    cliffhangerHook: t.hook,
    status: i === 0 ? 'ready' : 'locked',
    scenes: i === 0 ? [ep1] : [],
    choicesMade: [],
  }));
  const now = new Date().toISOString();

  return {
    id: `cre-${randomHex(6)}`,
    userId: user.id,
    dnaFingerprint,
    medium: 'series',
    title,
    tagline: 'Season 1 · 4 Adaptive Episodes · Written live as you watch.',
    logline: hints.customSubject
      ? `A 4-episode original web-series forged from "${hints.customSubject}" inside ${setting}, remembering every betrayal and alliance.`
      : `An exclusive 4-episode AI web-series set in ${setting} where ${cast[0].name} and ${cast[1].name} outmaneuver ${cast[2].name} across branching episodes.`,
    genre: hints.genreHint || 'Original Prestige AI Web-Series',
    durationLabel: 'Season 1 · 4 Episodes · Persistent Canon',
    matchScore: matchScore(user, mood),
    moodSnapshot: { ...mood, customPrompt: prompt || mood.customPrompt },
    visualTheme: theme,
    cast,
    worldLore: `${setting} is a living serialized universe built solely for ${user.name}, generating dynamic "Previously On..." recaps from your exact choices.`,
    proof: {
      dnaFingerprint,
      uniquenessHash,
      synthesizedForUser: user.name,
      aiEngine: 'neural-local',
      moodSummary: describeMood(mood),
      dominantTraits: dominantTraits(user.tasteDna),
      historyCallbacks: callbacks,
      promptInfluence: prompt?.trim() || undefined,
    },
    episodes,
    activeEpisodeNumber: 1,
    choicesHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

const UPGRADES: Record<GameArchetype, GameUpgradeCard[]> = {
  neon_arena: [
    { id: 'u1', title: 'Tri-Vector Resonance', description: 'Splits plasma bolts into a synchronized spread with +30% fire rate.', statBoost: 'firepower', dnaTag: 'adrenaline' },
    { id: 'u2', title: 'Chrono-Phase Thrusters', description: 'Boosts speed and halves Phase-Dash cooldown.', statBoost: 'speed', dnaTag: 'strategy' },
    { id: 'u3', title: 'Bioluminescent Aegis', description: 'Restores +40 hull integrity and boosts max shield.', statBoost: 'shield', dnaTag: 'heart' },
  ],
  shadow_heist: [
    { id: 'u4', title: 'Optical Shadow Cloak', description: 'Extends cloak invisibility and drains alert faster.', statBoost: 'stealth_cloak', dnaTag: 'noir' },
    { id: 'u5', title: 'Zero-Echo Stride', description: 'Increases infiltration speed by 24% across neon corridors.', statBoost: 'speed', dnaTag: 'strategy' },
    { id: 'u6', title: 'EMP Disruptor Wave', description: 'Blinds sentinel vision cones for 4.5s on [SPACE].', statBoost: 'overdrive', dnaTag: 'adrenaline' },
  ],
  cosmic_drift: [
    { id: 'u7', title: 'Harmonic Prism Lance', description: 'Amplifies pulse spread to shatter Dark-Matter Rifts.', statBoost: 'firepower', dnaTag: 'wonder' },
    { id: 'u8', title: 'Solar Sail Drift', description: 'Silky high-velocity drift with magnetic Star-Shard pull.', statBoost: 'speed', dnaTag: 'adrenaline' },
    { id: 'u9', title: 'Celestial Sanctuary', description: 'Restores +40 resonance hull and reinforces cosmic shields.', statBoost: 'shield', dnaTag: 'heart' },
  ],
};

function synthGame(user: UserProfile, mood: MoodState, prompt?: string, forced?: GameArchetype): Creation {
  const { dnaFingerprint, uniquenessHash, seedKey } = mintFingerprint(user.id, 'game', mood, prompt);
  const rng = createRng(seedKey);
  const hints = extractHints(prompt);
  const theme = buildVisualTheme(user.tasteDna, mood, rng, prompt);
  const archetype: GameArchetype =
    forced ||
    hints.archetypeHint ||
    (mood.intensity > 72 ? 'neon_arena' : mood.atmosphere > 68 ? 'shadow_heist' : 'cosmic_drift');

  const setting =
    hints.cityOrSetting ||
    (archetype === 'neon_arena' ? 'Hyperion Core' : archetype === 'shadow_heist' ? 'The Velvet Vault' : 'The Singing Nebula');
  const { cast, callbacks } = makeCast(user, theme, rng, setting);
  const [protagonist, ally, nemesis] = cast;

  const title =
    archetype === 'neon_arena'
      ? pick(rng, ['NEON OVERDRIVE', 'HYPERION BREACH', 'VECTOR REQUIEM'])
      : archetype === 'shadow_heist'
        ? pick(rng, ['GHOST PROTOCOL', 'SHADOW CIPHER', 'MIDNIGHT VAULT'])
        : pick(rng, ['GRAVITY HYMN', 'STARLIGHT DRIFT', 'ASTRAL RESONANCE']);

  const meta =
    archetype === 'neon_arena'
      ? { label: 'Kinetic Vector Arena · Real-Time Boss Action', controls: 'WASD / Arrows Move · Mouse Aim (or Auto-Aim) · SPACE Dash · E Overdrive', genre: 'Hyper-Personalized Action Roguelite', relic: 'Quantum Pulse Core' }
      : archetype === 'shadow_heist'
        ? { label: 'Tactical Stealth Infiltration · Sentinel AI', controls: 'WASD / Arrows Move · SPACE Optical Cloak / EMP · Decrypt 4 Data Cores & Extract', genre: 'Adaptive Cyber-Noir Stealth Heist', relic: 'Sovereign Memory Key' }
        : { label: 'Atmospheric Starlight Odyssey · Boss Flight', controls: 'WASD / Arrows Drift · SPACE/Click Harmonic Pulse · E Astral Chorus', genre: 'Procedural Cosmic Flight Odyssey', relic: 'Harmonic Eclipse Shard' };

  callbacks.push(`Playable 60fps Engine compiled from Mood Intensity (${mood.intensity}%) & DNA Strategy (${user.tasteDna.strategy}%)`);
  callbacks.push(`Cross-Media Boss Cast: ${nemesis.name} synthesized as adaptive AI opponent`);

  const gameSpec: GameBlueprint = {
    archetype,
    archetypeLabel: meta.label,
    worldTitle: setting,
    missionBriefing: `${ally.name} has opened a breach into ${setting}. Pilot ${protagonist.name}, neutralize ${nemesis.name}'s security grid, and claim ${meta.relic} while our AI Director adapts live.`,
    controlsHint: meta.controls,
    protagonistName: protagonist.name,
    protagonistCallsign: `${user.name.toUpperCase().slice(0, 6)}-01`,
    nemesisName: nemesis.name,
    nemesisTitle: nemesis.role,
    nemesisTaunt: `"Welcome to ${setting}, ${user.name}. Every sentinel and boss wave adapts to how you play!"`,
    relicName: meta.relic,
    difficultyScale: Number((0.78 + (mood.intensity / 100) * 0.5).toFixed(2)),
    enemySpeedScale: Number((0.82 + (user.tasteDna.adrenaline / 100) * 0.42).toFixed(2)),
    spawnCadence: clamp(1200 - mood.intensity * 5, 580, 1200),
    targetScore: 3200,
    wavesCount: 3,
    narrativeUpgrades: UPGRADES[archetype],
    bestScore: 0,
    runsPlayed: 0,
  };
  const now = new Date().toISOString();

  return {
    id: `cre-${randomHex(6)}`,
    userId: user.id,
    dnaFingerprint,
    medium: 'game',
    title,
    tagline: '100% Unique Playable Build · Adaptive AI Director · 60fps Live Engine',
    logline: gameSpec.missionBriefing,
    genre: meta.genre,
    durationLabel: 'Playable Instant Game · Infinite Replay DNA',
    matchScore: matchScore(user, mood),
    moodSnapshot: { ...mood, customPrompt: prompt || mood.customPrompt },
    visualTheme: theme,
    cast,
    worldLore: `${setting} compiles live in-browser with bespoke shaders (${theme.primaryColor}/${theme.secondaryColor}), adaptive synth score (${theme.musicScale}), and cross-media AI memory.`,
    proof: {
      dnaFingerprint,
      uniquenessHash,
      synthesizedForUser: user.name,
      aiEngine: 'neural-local',
      moodSummary: describeMood(mood),
      dominantTraits: dominantTraits(user.tasteDna),
      historyCallbacks: callbacks,
      promptInfluence: prompt?.trim() || undefined,
    },
    gameSpec,
    choicesHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

function seedUniverse(): StoredUniverse {
  const now = new Date().toISOString();
  const users: UserProfile[] = [
    {
      id: 'user-aarav',
      name: 'Aarav',
      archetypeTitle: 'Neon Strategist',
      avatarColor: '#00f0ff',
      bio: 'Drawn to rain-drenched cyberpunk heists, morally gray anti-heroes, razor-sharp plot twists, and tactical stealth.',
      tasteDna: {
        adrenaline: 76, noir: 88, surrealism: 62, heart: 54, strategy: 91, wonder: 64,
        favoriteGenres: ['Cyber-Noir Heist', 'Interactive Thriller', 'Tactical Stealth'],
        signatureMotifs: ['Rain on holographic glass', 'Unreliable AI confidant', 'Midnight countdown'],
        rememberedCharacters: [{ name: 'Vex-9', role: 'Rogue Signal Ghost', originTitle: 'Velvet Static', bond: 72 }],
      },
      moodState: { intensity: 74, atmosphere: 84, reality: 58, emotion: 48, presetLabel: 'Late-Night Rain' },
      createdAt: now,
    },
    {
      id: 'user-zoya',
      name: 'Zoya',
      archetypeTitle: 'Cosmic Dreamer',
      avatarColor: '#c084fc',
      bio: 'Craves poetic sci-fi odysseys, bioluminescent surrealism, deeply emotional character arcs, and meditative cosmic flight.',
      tasteDna: {
        adrenaline: 38, noir: 44, surrealism: 92, heart: 89, strategy: 58, wonder: 95,
        favoriteGenres: ['Poetic Sci-Fi', 'Surreal Mystery', 'Atmospheric Odyssey'],
        signatureMotifs: ['Twin suns over glass oceans', 'Forgotten lullabies in orbit', 'Time-loop letters'],
        rememberedCharacters: [{ name: 'Noor Al-Sama', role: 'Orbital Cartographer', originTitle: 'The Luminous Meridian', bond: 86 }],
      },
      moodState: { intensity: 34, atmosphere: 42, reality: 86, emotion: 88, presetLabel: 'Cozy Cosmic' },
      createdAt: now,
    },
    {
      id: 'user-kabir',
      name: 'Kabir',
      archetypeTitle: 'Adrenaline Maverick',
      avatarColor: '#fb923c',
      bio: 'Lives for kinetic boss-rush combat, high-stakes revenge sagas, blazing desert citadels, and explosive pacing.',
      tasteDna: {
        adrenaline: 95, noir: 66, surrealism: 55, heart: 68, strategy: 74, wonder: 72,
        favoriteGenres: ['Kinetic Action', 'Boss-Rush Roguelite', 'Mythic Revenge'],
        signatureMotifs: ['Solar eclipse showdowns', 'Broken oaths', 'Overdrive synth drops'],
        rememberedCharacters: [{ name: 'Commander Mira', role: 'Exiled Vanguard Captain', originTitle: 'Cinder Protocol', bond: 64 }],
      },
      moodState: { intensity: 92, atmosphere: 58, reality: 52, emotion: 65, presetLabel: 'Pure Adrenaline' },
      createdAt: now,
    },
  ];

  const creations: Creation[] = [];
  const history: HistoryEvent[] = [];

  users.forEach((u) => {
    const mPrompt =
      u.id === 'user-aarav'
        ? 'A rain-drenched cyberpunk heist in Neo-Lahore where an AI informant hides a secret'
        : u.id === 'user-zoya'
          ? 'A bioluminescent ocean sanctuary where memories drift like constellations'
          : 'A blazing twin-sun canyon rebellion against an orbital empire';
    const sPrompt =
      u.id === 'user-aarav'
        ? 'A midnight noir detective web-series in Tokyo with shifting loyalties'
        : u.id === 'user-zoya'
          ? 'A surreal dreamlike sci-fi series aboard an orbital glass observatory'
          : 'A high-octane cyber-sanctum revenge saga with cliffhangers';
    const arch: GameArchetype = u.id === 'user-aarav' ? 'shadow_heist' : u.id === 'user-zoya' ? 'cosmic_drift' : 'neon_arena';

    const movie = synthMovie(u, u.moodState, mPrompt);
    const series = synthSeries(u, u.moodState, sPrompt);
    const game = synthGame(u, u.moodState, undefined, arch);
    creations.push(game, series, movie);
    history.push({
      id: `evt-seed-${u.id}`,
      userId: u.id,
      creationId: movie.id,
      creationTitle: movie.title,
      medium: 'movie',
      eventType: 'generated',
      summary: `Minted personal 1-of-1 universe for ${u.name} (${movie.dnaFingerprint})`,
      dnaDelta: {},
      createdAt: now,
    });
  });

  return {
    users,
    creations,
    history,
    settings: {
      provider: 'auto',
      geminiApiKey: '',
      openaiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      openaiModel: 'gpt-4o-mini',
      voiceNarrationDefault: true,
      adaptiveScoreDefault: true,
    },
  };
}

function loadStore(): StoredUniverse {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredUniverse;
      if (parsed?.users?.length) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const seeded = seedUniverse();
  saveStore(seeded);
  return seeded;
}

function saveStore(data: StoredUniverse) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

export const localEngine = {
  async getUsers() {
    return { users: loadStore().users };
  },

  async createUser(payload: { name: string; bio?: string; archetypeTitle?: string; avatarColor?: string }) {
    const store = loadStore();
    const cleanName = payload.name.trim().slice(0, 32);
    const now = new Date().toISOString();
    const user: UserProfile = {
      id: `user-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${randomHex(2)}`,
      name: cleanName,
      archetypeTitle: payload.archetypeTitle || 'Original Explorer',
      avatarColor: payload.avatarColor || '#38bdf8',
      bio: payload.bio || `Personalized AI entertainment universe for ${cleanName}.`,
      tasteDna: {
        adrenaline: 64, noir: 62, surrealism: 68, heart: 68, strategy: 64, wonder: 74,
        favoriteGenres: ['Interactive Sci-Fi', 'Neo-Noir', 'Action Roguelite'],
        signatureMotifs: ['Bespoke turning points', 'Hidden worlds', 'Cinematic redemption'],
        rememberedCharacters: [],
      },
      moodState: { intensity: 64, atmosphere: 60, reality: 66, emotion: 68, presetLabel: 'Custom Frequency' },
      createdAt: now,
    };
    const movie = synthMovie(user, user.moodState, payload.bio);
    const series = synthSeries(user, user.moodState, payload.bio);
    const game = synthGame(user, user.moodState, payload.bio);
    store.users.push(user);
    store.creations.unshift(movie, series, game);
    store.history.unshift({
      id: `evt-${randomHex(5)}`,
      userId: user.id,
      creationId: movie.id,
      creationTitle: movie.title,
      medium: 'movie',
      eventType: 'generated',
      summary: `Initialized brand-new 100% unique catalog for ${user.name}.`,
      dnaDelta: {},
      createdAt: now,
    });
    saveStore(store);
    return { user, creations: [movie, series, game] };
  },

  async updateMood(userId: string, mood: Partial<MoodState>) {
    const store = loadStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) throw new Error('User not found');
    user.moodState = { ...user.moodState, ...mood };
    saveStore(store);
    return { user };
  },

  async getFeed(userId: string) {
    const store = loadStore();
    const user = store.users.find((u) => u.id === userId) || store.users[0];
    return {
      user,
      creations: store.creations.filter((c) => c.userId === user.id),
      history: store.history.filter((h) => h.userId === user.id).slice(0, 30),
    };
  },

  async generateCreation(payload: { userId: string; medium: Medium; prompt?: string; mood?: Partial<MoodState>; gameArchetype?: GameArchetype }) {
    const store = loadStore();
    const user = store.users.find((u) => u.id === payload.userId);
    if (!user) throw new Error('User not found');
    const activeMood: MoodState = { ...user.moodState, ...(payload.mood || {}), customPrompt: payload.prompt };
    user.moodState = activeMood;
    const creation =
      payload.medium === 'movie'
        ? synthMovie(user, activeMood, payload.prompt)
        : payload.medium === 'series'
          ? synthSeries(user, activeMood, payload.prompt)
          : synthGame(user, activeMood, payload.prompt, payload.gameArchetype);

    store.creations.unshift(creation);
    store.history.unshift({
      id: `evt-${randomHex(5)}`,
      userId: user.id,
      creationId: creation.id,
      creationTitle: creation.title,
      medium: creation.medium,
      eventType: 'generated',
      summary: `Generated unique ${payload.medium.toUpperCase()} "${creation.title}" (${creation.dnaFingerprint})`,
      dnaDelta: {},
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    return { creation, user };
  },

  async advanceStory(creationId: string, payload: { choiceId?: string; customTwist?: string; moodOverride?: Partial<MoodState>; episodeNumber?: number }) {
    const store = loadStore();
    const creation = store.creations.find((c) => c.id === creationId);
    if (!creation) throw new Error('Creation not found');
    const user = store.users.find((u) => u.id === creation.userId)!;
    const activeMood: MoodState = { ...creation.moodSnapshot, ...(payload.moodOverride || {}) };

    const isSeries = creation.medium === 'series' && Boolean(creation.episodes?.length);
    const epNum = isSeries ? payload.episodeNumber || creation.activeEpisodeNumber || 1 : undefined;
    const ep = isSeries ? creation.episodes!.find((e) => e.episodeNumber === epNum)! : undefined;
    const prevScene = isSeries ? ep!.scenes[ep!.scenes.length - 1] : creation.scenes![creation.scenes!.length - 1];
    const picked = prevScene?.choices.find((c) => c.id === payload.choiceId);
    const choiceLabel = picked?.label || (payload.customTwist ? `Director Override: ${payload.customTwist}` : 'Continue');
    const dnaDelta = picked?.dnaDelta || (payload.customTwist ? { surrealism: 4, wonder: 3 } : { adrenaline: 2 });

    if (picked?.trustDelta) {
      const target = creation.cast.find((c) => c.name.toLowerCase() === picked.trustDelta!.characterName.toLowerCase());
      if (target) target.trust = clamp(target.trust + picked.trustDelta.delta, 0, 100);
    }

    const ally = creation.cast[1];
    user.tasteDna = evolveDna(user.tasteDna, dnaDelta, ally ? { name: ally.name, role: ally.role.split(' (Returning')[0], originTitle: creation.title, bondDelta: picked?.trustDelta?.delta ?? 4 } : undefined);
    user.moodState = activeMood;

    const nextNum = (isSeries ? ep!.scenes.length : creation.scenes!.length) + 1;
    const setting = creation.worldLore.split(' ')[0] || creation.title;
    const rng = createRng(`${creation.dnaFingerprint}::${nextNum}::${choiceLabel}::${Date.now()}`);
    const nextScene = buildScene({
      sceneNumber: nextNum,
      totalScenes: isSeries ? 3 : 4,
      title: creation.title,
      setting,
      artifact: 'the Sovereign Cipher',
      theme: creation.visualTheme,
      cast: creation.cast,
      mood: activeMood,
      user,
      rng,
      prevChoice: choiceLabel,
      customTwist: payload.customTwist,
      epCtx: ep ? { epNum: ep.episodeNumber, epTitle: ep.title, previouslyOn: ep.previouslyOn } : undefined,
    });

    let unlockedNextEpisode;
    if (isSeries && ep) {
      ep.scenes.push(nextScene);
      ep.choicesMade.push({ sceneId: prevScene.id, choiceLabel, customTwist: payload.customTwist });
      if (nextScene.isEnding) {
        ep.status = 'completed';
        const nextEp = creation.episodes!.find((e) => e.episodeNumber === ep.episodeNumber + 1);
        if (nextEp && nextEp.status === 'locked') {
          nextEp.status = 'ready';
          nextEp.previouslyOn = [
            `In Episode ${ep.episodeNumber} ("${ep.title}"), you chose "${choiceLabel}".`,
            `${creation.cast[1].name}'s trust reached ${creation.cast[1].trust}% as stakes escalated.`,
            ep.cliffhangerHook,
          ];
          nextEp.scenes = [
            buildScene({
              sceneNumber: 1,
              totalScenes: 3,
              title: creation.title,
              setting,
              artifact: 'the Sovereign Cipher',
              theme: creation.visualTheme,
              cast: creation.cast,
              mood: activeMood,
              user,
              rng: createRng(`${creation.dnaFingerprint}::ep${nextEp.episodeNumber}`),
              epCtx: { epNum: nextEp.episodeNumber, epTitle: nextEp.title, previouslyOn: nextEp.previouslyOn },
            }),
          ];
          unlockedNextEpisode = nextEp;
        }
      }
    } else {
      creation.scenes = [...(creation.scenes || []), nextScene];
    }

    creation.moodSnapshot = activeMood;
    creation.choicesHistory.push({ sceneNumber: nextNum, episodeNumber: epNum, choiceLabel, customTwist: payload.customTwist, timestamp: new Date().toISOString() });
    creation.updatedAt = new Date().toISOString();

    store.history.unshift({
      id: `evt-${randomHex(5)}`,
      userId: user.id,
      creationId: creation.id,
      creationTitle: creation.title,
      medium: creation.medium,
      eventType: payload.customTwist ? 'director_override' : 'scene_choice',
      summary: payload.customTwist ? `Live Director Twist in "${creation.title}": "${payload.customTwist}"` : `Chose "${choiceLabel}" in "${creation.title}"`,
      dnaDelta,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    return { creation, nextScene, unlockedNextEpisode, user };
  },

  async switchEpisode(creationId: string, episodeNumber: number) {
    const store = loadStore();
    const creation = store.creations.find((c) => c.id === creationId);
    if (!creation) throw new Error('Series not found');
    creation.activeEpisodeNumber = episodeNumber;
    saveStore(store);
    return { creation };
  },

  async recordGameRun(creationId: string, payload: { score: number; victory: boolean; durationSec: number; playstyle: string; chosenUpgradeDna?: string }) {
    const store = loadStore();
    const creation = store.creations.find((c) => c.id === creationId);
    if (!creation?.gameSpec) throw new Error('Game not found');
    const user = store.users.find((u) => u.id === creation.userId)!;

    creation.gameSpec.runsPlayed += 1;
    creation.gameSpec.bestScore = Math.max(creation.gameSpec.bestScore, Math.round(payload.score));
    creation.gameSpec.lastOutcome = {
      victory: payload.victory,
      score: Math.round(payload.score),
      playstyle: payload.playstyle,
      durationSec: payload.durationSec,
      playedAt: new Date().toISOString(),
    };

    const dnaDelta: Partial<Record<keyof TasteDNA, number>> =
      creation.gameSpec.archetype === 'neon_arena'
        ? { adrenaline: payload.victory ? 6 : 3, strategy: 2 }
        : creation.gameSpec.archetype === 'shadow_heist'
          ? { noir: 5, strategy: payload.victory ? 6 : 3 }
          : { wonder: 5, surrealism: payload.victory ? 5 : 2 };

    user.tasteDna = evolveDna(user.tasteDna, dnaDelta, {
      name: creation.gameSpec.nemesisName,
      role: payload.victory ? 'Defeated Rival' : 'Unfinished Nemesis',
      originTitle: creation.title,
      bondDelta: payload.victory ? -12 : -5,
    });

    store.history.unshift({
      id: `evt-${randomHex(5)}`,
      userId: user.id,
      creationId: creation.id,
      creationTitle: creation.title,
      medium: 'game',
      eventType: 'game_run',
      summary: `${payload.victory ? 'VICTORY' : 'RUN COMPLETE'} in "${creation.title}" — ${Math.round(payload.score).toLocaleString()} pts (${payload.playstyle})`,
      dnaDelta,
      createdAt: new Date().toISOString(),
    });
    saveStore(store);
    return { creation, user };
  },

  async rateCreation(creationId: string, rating: number) {
    const store = loadStore();
    const creation = store.creations.find((c) => c.id === creationId);
    if (!creation) throw new Error('Not found');
    creation.rating = clamp(rating, 1, 5);
    saveStore(store);
    return { creation };
  },

  async deleteCreation(creationId: string) {
    const store = loadStore();
    store.creations = store.creations.filter((c) => c.id !== creationId);
    saveStore(store);
    return { ok: true };
  },

  async getSettings(): Promise<EngineSettings> {
    const s = loadStore().settings;
    return {
      provider: s.provider,
      hasGeminiKey: Boolean(s.geminiApiKey),
      hasOpenAiKey: Boolean(s.openaiApiKey),
      geminiModel: s.geminiModel,
      openaiModel: s.openaiModel,
      voiceNarrationDefault: s.voiceNarrationDefault,
      adaptiveScoreDefault: s.adaptiveScoreDefault,
    };
  },

  async updateSettings(payload: Record<string, unknown>): Promise<EngineSettings> {
    const store = loadStore();
    if (typeof payload.provider === 'string' && ['auto', 'local', 'gemini', 'openai'].includes(payload.provider)) {
      store.settings.provider = payload.provider as any;
    }
    if (typeof payload.geminiApiKey === 'string' && payload.geminiApiKey.trim()) store.settings.geminiApiKey = payload.geminiApiKey.trim();
    if (typeof payload.openaiApiKey === 'string' && payload.openaiApiKey.trim()) store.settings.openaiApiKey = payload.openaiApiKey.trim();
    if (typeof payload.voiceNarrationDefault === 'boolean') store.settings.voiceNarrationDefault = payload.voiceNarrationDefault;
    if (typeof payload.adaptiveScoreDefault === 'boolean') store.settings.adaptiveScoreDefault = payload.adaptiveScoreDefault;
    saveStore(store);
    return this.getSettings();
  },
};
