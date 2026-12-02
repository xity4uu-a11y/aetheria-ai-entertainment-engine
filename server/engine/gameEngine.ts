import crypto from 'node:crypto';
import type {
  Creation,
  GameArchetype,
  GameBlueprint,
  GameUpgradeCard,
  MoodState,
  UserProfile,
} from '../types.ts';
import {
  clamp,
  computeMatchScore,
  createSeededRng,
  describeMood,
  extractPromptKeywords,
  getDominantTraits,
  mintDnaFingerprint,
  pick,
  synthesizeVisualTheme,
} from './dna.ts';
import { buildCastForUser } from './cinemaEngine.ts';

const ARENA_TITLES = [
  'HYPERION BREACH',
  'NEON OVERDRIVE',
  'VECTOR REQUIEM',
  'PHANTOM PULSE',
  'SYNAPSE ARENA',
  'CHROME RECKONING',
];

const HEIST_TITLES = [
  'SHADOW CIPHER',
  'SILENT SYNDICATE',
  'MIDNIGHT VAULT',
  'GHOST PROTOCOL',
  'VELVET EXTRACTION',
  'NOIR INFILTRATOR',
];

const DRIFT_TITLES = [
  'STARLIGHT DRIFT',
  'ASTRAL RESONANCE',
  'NEBULA ODYSSEY',
  'SOLARIS VOYAGER',
  'GRAVITY HYMN',
  'ECLIPSE RUNNER',
];

const UPGRADE_POOL: Record<GameArchetype, GameUpgradeCard[]> = {
  neon_arena: [
    {
      id: 'upg-plasma-split',
      title: 'Tri-Vector Resonance',
      description: 'Splits primary plasma bolts into a synchronized spread with +30% fire rate.',
      statBoost: 'firepower',
      dnaTag: 'adrenaline',
    },
    {
      id: 'upg-phase-blink',
      title: 'Chrono-Phase Thrusters',
      description: 'Increases movement agility and halves Phase-Dash cooldown.',
      statBoost: 'speed',
      dnaTag: 'strategy',
    },
    {
      id: 'upg-aegis-halo',
      title: 'Bioluminescent Aegis',
      description: 'Restores hull integrity +35 and adds a rechargeable kinetic shield.',
      statBoost: 'shield',
      dnaTag: 'heart',
    },
    {
      id: 'upg-nova-surge',
      title: 'Quantum Nova Surge',
      description: 'Supercharges your [E] Overdrive shockwave radius and boss damage.',
      statBoost: 'overdrive',
      dnaTag: 'surrealism',
    },
  ],
  shadow_heist: [
    {
      id: 'upg-ghost-veil',
      title: 'Optical Shadow Cloak',
      description: 'Extends stealth invisibility duration and drains enemy alert faster.',
      statBoost: 'stealth_cloak',
      dnaTag: 'noir',
    },
    {
      id: 'upg-silent-step',
      title: 'Zero-Echo Stride',
      description: 'Boosts infiltration sprint speed by 25% across neon corridors.',
      statBoost: 'speed',
      dnaTag: 'strategy',
    },
    {
      id: 'upg-emp-bloom',
      title: 'EMP Disruptor Wave',
      description: 'Disables nearby sentinel vision cones for 4 seconds on [Space].',
      statBoost: 'overdrive',
      dnaTag: 'adrenaline',
    },
    {
      id: 'upg-cipher-shield',
      title: 'Neural Decoy Firewall',
      description: 'Absorbs one full sentinel detection without triggering lockdown.',
      statBoost: 'shield',
      dnaTag: 'surrealism',
    },
  ],
  cosmic_drift: [
    {
      id: 'upg-star-beam',
      title: 'Harmonic Prism Lance',
      description: 'Amplifies starlight pulse width to shatter dark-matter rifts effortlessly.',
      statBoost: 'firepower',
      dnaTag: 'wonder',
    },
    {
      id: 'upg-warp-slip',
      title: 'Solar Sail Drift',
      description: 'Silky high-velocity thrust with magnetic star-shard attraction.',
      statBoost: 'speed',
      dnaTag: 'adrenaline',
    },
    {
      id: 'upg-nebula-shell',
      title: 'Celestial Sanctuary',
      description: 'Restores +40 hull resonance and reduces cosmic collision impact.',
      statBoost: 'shield',
      dnaTag: 'heart',
    },
    {
      id: 'upg-supernova',
      title: 'Astral Chorus Burst',
      description: 'Unleashes a sweeping harmonic ring that converts hazards into bonus stardust.',
      statBoost: 'overdrive',
      dnaTag: 'surrealism',
    },
  ],
};

export function generatePersonalizedGame(
  user: UserProfile,
  mood: MoodState,
  prompt?: string,
  forcedArchetype?: GameArchetype
): Creation {
  const { dnaFingerprint, uniquenessHash, seedKey } = mintDnaFingerprint(user.id, 'game', mood, prompt);
  const rng = createSeededRng(seedKey);
  const hints = extractPromptKeywords(prompt);
  const visualTheme = synthesizeVisualTheme(user.tasteDna, mood, rng, prompt);

  // Pick optimal playable game archetype from user prompt, mood & Taste DNA
  let archetype: GameArchetype;
  if (forcedArchetype) {
    archetype = forcedArchetype;
  } else if (hints.archetypeHint) {
    archetype = hints.archetypeHint;
  } else {
    const arenaScore = mood.intensity * 0.8 + user.tasteDna.adrenaline * 0.7 + rng() * 15;
    const heistScore = mood.atmosphere * 0.7 + user.tasteDna.noir * 0.6 + user.tasteDna.strategy * 0.6 + rng() * 15;
    const driftScore = (100 - mood.intensity) * 0.55 + user.tasteDna.wonder * 0.8 + mood.reality * 0.55 + rng() * 15;
    if (arenaScore >= heistScore && arenaScore >= driftScore) archetype = 'neon_arena';
    else if (heistScore >= driftScore) archetype = 'shadow_heist';
    else archetype = 'cosmic_drift';
  }

  const worldSetting =
    hints.cityOrSetting ||
    (archetype === 'neon_arena'
      ? pick(rng, ['Sector-Zero Arena', 'Neo-Tokyo Spire', 'Synth Grid IX', 'Hyperion Core'])
      : archetype === 'shadow_heist'
        ? pick(rng, ['The Velvet Vault', 'Obsidian Syndicate Tower', 'Midnight Archive 7', 'Noir Rail Citadel'])
        : pick(rng, ['The Singing Nebula', 'Lyra Wormhole', 'Aether Eclipse Field', 'Celestial Horizon']));

  const { cast, callbacks } = buildCastForUser(user, visualTheme, rng, worldSetting);
  const [protagonist, ally, nemesis] = cast;

  const titlePool =
    archetype === 'neon_arena'
      ? ARENA_TITLES
      : archetype === 'shadow_heist'
        ? HEIST_TITLES
        : DRIFT_TITLES;
  const title = hints.cityOrSetting
    ? `${pick(rng, titlePool).split(' ')[0]} ${hints.cityOrSetting.toUpperCase()}`
    : pick(rng, titlePool);

  const archetypeMeta: Record<GameArchetype, { label: string; controls: string; genre: string; relic: string }> = {
    neon_arena: {
      label: 'Kinetic Vector Arena · Real-Time Boss Action',
      controls: 'WASD / Arrows to Move · Mouse Aim & Click (or Auto-Aim) · SPACE Phase-Dash · E Nova Overdrive',
      genre: 'Hyper-Personalized Action Roguelite',
      relic: 'Quantum Pulse Core',
    },
    shadow_heist: {
      label: 'Tactical Stealth Infiltration · Sentinel AI',
      controls: 'WASD / Arrows to Infiltrate · SPACE Optical Cloak / EMP · Hack all 4 Data Cores & Reach Extraction',
      genre: 'Adaptive Cyber-Noir Stealth Heist',
      relic: 'Sovereign Memory Key',
    },
    cosmic_drift: {
      label: 'Atmospheric Starlight Odyssey · Boss Flight',
      controls: 'WASD / Arrows to Drift · Click / SPACE Harmonic Pulse · E Astral Chorus · Shatter Rifts & Collect Star-Shards',
      genre: 'Procedural Cosmic Flight & Boss Odyssey',
      relic: 'Harmonic Eclipse Shard',
    },
  };

  const meta = archetypeMeta[archetype];
  const difficultyScale = Number((0.78 + (mood.intensity / 100) * 0.52).toFixed(2));
  const enemySpeedScale = Number((0.82 + (user.tasteDna.adrenaline / 100) * 0.45).toFixed(2));
  const spawnCadence = clamp(1200 - mood.intensity * 5, 580, 1200);

  callbacks.push(`Playable Mechanics compiled directly from Mood Intensity (${mood.intensity}%) & DNA Strategy (${user.tasteDna.strategy}%)`);
  callbacks.push(`Cross-Media Boss Cast: ${nemesis.name} synthesized as adaptive AI opponent`);

  const gameSpec: GameBlueprint = {
    archetype,
    archetypeLabel: meta.label,
    worldTitle: worldSetting,
    missionBriefing: hints.customSubject
      ? `Compiled live from your prompt ("${hints.customSubject}"). Pilot ${protagonist.name} through ${worldSetting}, outsmart ${nemesis.name}, and recover ${meta.relic} while our AI Director mutates the arena to your reflexes.`
      : `${ally.name} has opened a 90-second breach into ${worldSetting}. As ${protagonist.name}, neutralize ${nemesis.name}'s security lattice and claim ${meta.relic} — every move feeds back into your Taste DNA.`,
    controlsHint: meta.controls,
    protagonistName: protagonist.name,
    protagonistCallsign: `${user.name.toUpperCase().slice(0, 6)}-01`,
    nemesisName: nemesis.name,
    nemesisTitle: nemesis.role,
    nemesisTaunt:
      archetype === 'shadow_heist'
        ? `"My optical sentinels scan every heartbeat in ${worldSetting}. Let's see how silent you really are, ${user.name}."`
        : archetype === 'cosmic_drift'
          ? `"The eclipse swallows reckless pilots. Prove your resonance can outshine the void."`
          : `"Welcome to ${worldSetting}, ${user.name}. Every wave adapts to how you fight — survive my final protocol!"`,
    relicName: meta.relic,
    difficultyScale,
    enemySpeedScale,
    spawnCadence,
    targetScore: archetype === 'shadow_heist' ? 4000 : 3200,
    wavesCount: 3,
    narrativeUpgrades: UPGRADE_POOL[archetype],
    bestScore: 0,
    runsPlayed: 0,
  };

  const now = new Date().toISOString();

  return {
    id: `cre-${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    dnaFingerprint,
    medium: 'game',
    title,
    tagline: `100% Unique Playable Build · Adaptive AI Director · 60fps Live Engine`,
    logline: gameSpec.missionBriefing,
    genre: meta.genre,
    durationLabel: 'Playable Instant Game · Infinite Replay DNA',
    matchScore: computeMatchScore(user, mood),
    moodSnapshot: { ...mood, customPrompt: prompt || mood.customPrompt },
    visualTheme,
    cast,
    worldLore: `${worldSetting} runs on AETHERIA's Live Playable Game Compiler. Enemy trajectories, shader palette (${visualTheme.primaryColor}/${visualTheme.secondaryColor}), adaptive synth score (${visualTheme.musicScale} @ ${visualTheme.tempoBpm} BPM), and boss AI are uniquely synthesized for ${user.name}.`,
    proof: {
      dnaFingerprint,
      uniquenessHash,
      synthesizedForUser: user.name,
      aiEngine: 'neural-local',
      moodSummary: describeMood(mood),
      dominantTraits: getDominantTraits(user.tasteDna),
      historyCallbacks: callbacks,
      promptInfluence: prompt?.trim() || undefined,
    },
    gameSpec,
    choicesHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}
