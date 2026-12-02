export type Medium = 'movie' | 'series' | 'game';

export type VisualBiome =
  | 'neon_metropolis'
  | 'cosmic_void'
  | 'noir_rain'
  | 'solar_canyon'
  | 'abyssal_ocean'
  | 'cyber_sanctum';

export type GameArchetype = 'neon_arena' | 'shadow_heist' | 'cosmic_drift';

export type MusicScale = 'dorian' | 'phrygian' | 'lydian' | 'aeolian' | 'pentatonic';

export interface TasteDNA {
  adrenaline: number; // 0-100
  noir: number;       // 0-100
  surrealism: number; // 0-100
  heart: number;      // 0-100
  strategy: number;   // 0-100
  wonder: number;     // 0-100
  favoriteGenres: string[];
  signatureMotifs: string[];
  rememberedCharacters: Array<{
    name: string;
    role: string;
    originTitle: string;
    bond: number; // -100 to 100
  }>;
}

export interface MoodState {
  intensity: number;  // 0-100 (Meditative -> Adrenaline)
  atmosphere: number; // 0-100 (Luminous -> Noir)
  reality: number;    // 0-100 (Grounded -> Surreal)
  emotion: number;    // 0-100 (Cerebral -> Heartfelt)
  presetLabel: string;
  customPrompt?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  archetypeTitle: string;
  avatarColor: string;
  bio: string;
  tasteDna: TasteDNA;
  moodState: MoodState;
  createdAt: string;
}

export interface VisualTheme {
  biome: VisualBiome;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  bgColor: string;
  weather: 'rain' | 'embers' | 'stardust' | 'fog' | 'spores' | 'data_streams';
  lighting: 'chiaroscuro' | 'neon_bloom' | 'golden_hour' | 'bioluminescent' | 'eclipse';
  cameraStyle: 'anamorphic_slow' | 'kinetic_handheld' | 'orbital_sweep' | 'noir_dolly';
  musicScale: MusicScale;
  tempoBpm: number;
}

export interface CastMember {
  id: string;
  name: string;
  role: string;
  archetype: string;
  accentColor: string;
  voicePitch: number;
  voiceRate: number;
  trust: number; // 0-100
  isCallback?: boolean;
  callbackOrigin?: string;
}

export interface DialogueBeat {
  id: string;
  speaker: string; // Character name or 'NARRATOR'
  speakerRole?: string;
  accentColor: string;
  line: string;
  emotion: 'tense' | 'whisper' | 'defiant' | 'tender' | 'awe' | 'enigmatic';
  cameraCue: 'wide' | 'closeup' | 'push_in' | 'pan' | 'shake';
}

export interface SceneChoice {
  id: string;
  label: string;
  sublabel: string;
  vectorTag: string;
  tone: 'defiant' | 'empathetic' | 'tactical' | 'surreal';
  dnaDelta: Partial<Pick<TasteDNA, 'adrenaline' | 'noir' | 'surrealism' | 'heart' | 'strategy' | 'wonder'>>;
  trustDelta?: { characterName: string; delta: number };
}

export interface CinemaScene {
  id: string;
  sceneNumber: number;
  actTitle: string;
  location: string;
  timeOfDay: string;
  visualCue: string;
  tension: number; // 0-100
  biomeOverride?: VisualBiome;
  directorNote?: string;
  beats: DialogueBeat[];
  choices: SceneChoice[];
  isEnding?: boolean;
  endingTitle?: string;
  endingSummary?: string;
}

export interface SeriesEpisode {
  episodeNumber: number;
  title: string;
  synopsis: string;
  previouslyOn: string[];
  cliffhangerHook: string;
  status: 'locked' | 'ready' | 'completed';
  scenes: CinemaScene[];
  choicesMade: Array<{ sceneId: string; choiceLabel: string; customTwist?: string }>;
}

export interface GameUpgradeCard {
  id: string;
  title: string;
  description: string;
  statBoost: 'firepower' | 'speed' | 'shield' | 'overdrive' | 'stealth_cloak';
  dnaTag: keyof Pick<TasteDNA, 'adrenaline' | 'noir' | 'surrealism' | 'heart' | 'strategy' | 'wonder'>;
}

export interface GameBlueprint {
  archetype: GameArchetype;
  archetypeLabel: string;
  worldTitle: string;
  missionBriefing: string;
  controlsHint: string;
  protagonistName: string;
  protagonistCallsign: string;
  nemesisName: string;
  nemesisTitle: string;
  nemesisTaunt: string;
  relicName: string;
  difficultyScale: number; // 0.7 - 1.5
  enemySpeedScale: number;
  spawnCadence: number;
  targetScore: number;
  wavesCount: number;
  narrativeUpgrades: GameUpgradeCard[];
  bestScore: number;
  runsPlayed: number;
  lastOutcome?: {
    victory: boolean;
    score: number;
    playstyle: string;
    durationSec: number;
    playedAt: string;
  };
}

export interface PersonalizationProof {
  dnaFingerprint: string;
  uniquenessHash: string;
  synthesizedForUser: string;
  aiEngine: 'neural-local' | 'gemini' | 'openai';
  moodSummary: string;
  dominantTraits: Array<{ trait: string; weight: number }>;
  historyCallbacks: string[];
  promptInfluence?: string;
}

export interface Creation {
  id: string;
  userId: string;
  dnaFingerprint: string;
  medium: Medium;
  title: string;
  tagline: string;
  logline: string;
  genre: string;
  durationLabel: string;
  matchScore: number; // 94-99%
  moodSnapshot: MoodState;
  visualTheme: VisualTheme;
  cast: CastMember[];
  worldLore: string;
  proof: PersonalizationProof;
  scenes?: CinemaScene[];
  episodes?: SeriesEpisode[];
  activeEpisodeNumber?: number;
  gameSpec?: GameBlueprint;
  choicesHistory: Array<{
    sceneNumber: number;
    episodeNumber?: number;
    choiceLabel: string;
    customTwist?: string;
    timestamp: string;
  }>;
  rating?: number;
  createdAt: string;
  updatedAt: string;
}

export interface HistoryEvent {
  id: string;
  userId: string;
  creationId: string;
  creationTitle: string;
  medium: Medium;
  eventType: 'generated' | 'scene_choice' | 'director_override' | 'episode_complete' | 'game_run' | 'rated';
  summary: string;
  dnaDelta: Partial<Record<keyof TasteDNA, number>>;
  createdAt: string;
}

export interface EngineSettings {
  provider: 'auto' | 'local' | 'gemini' | 'openai';
  hasGeminiKey: boolean;
  hasOpenAiKey: boolean;
  geminiModel: string;
  openaiModel: string;
  voiceNarrationDefault: boolean;
  adaptiveScoreDefault: boolean;
}
