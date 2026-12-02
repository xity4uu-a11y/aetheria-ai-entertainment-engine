import crypto from 'node:crypto';
import type {
  CinemaScene,
  Creation,
  MoodState,
  SeriesEpisode,
  UserProfile,
} from '../types.ts';
import {
  computeMatchScore,
  createSeededRng,
  describeMood,
  extractPromptKeywords,
  getDominantTraits,
  mintDnaFingerprint,
  pick,
  synthesizeVisualTheme,
} from './dna.ts';
import { buildCastForUser, synthesizeScene } from './cinemaEngine.ts';

const SERIES_TITLES = [
  'Echoes of the Ninth Meridian',
  'The Glass Frequency',
  'Sovereigns of Static',
  'Velvet Horizon',
  'Chronicles of the Unwritten',
  'Midnight Syndicate',
  'The Orbital Alibi',
  'Nocturne Protocol',
];

const EPISODE_ARC_TEMPLATES = [
  {
    title: 'The Signal That Knew My Name',
    synopsis: 'An impossible transmission shatters the stillness of the city, drawing an unlikely alliance into a hidden war.',
    cliffhanger: 'Just as the vault opens, the signal reveals a face from your own watch history.',
  },
  {
    title: 'Mirrors in the Rain',
    synopsis: 'Consequences of Episode 1 spiral outward; allegiances fracture as a mole inside the inner circle makes their move.',
    cliffhanger: 'A sudden blackout traps the team between a ticking countdown and an unthinkable betrayal.',
  },
  {
    title: 'The Architecture of Memory',
    synopsis: 'Deep inside enemy territory, hidden truths about the relic invert everything you believed about the adversary.',
    cliffhanger: 'The antagonist offers a shockingly personal truce — moments before the sky tears open.',
  },
  {
    title: 'Season Finale · Rewrite the World',
    synopsis: 'Every relationship meter, secret, and decision across the season collides in an unforgettable, one-of-a-kind finale.',
    cliffhanger: 'Season 2 seed minted directly from your finale choice.',
  },
];

export function generatePersonalizedSeries(
  user: UserProfile,
  mood: MoodState,
  prompt?: string
): Creation {
  const { dnaFingerprint, uniquenessHash, seedKey } = mintDnaFingerprint(user.id, 'series', mood, prompt);
  const rng = createSeededRng(seedKey);
  const hints = extractPromptKeywords(prompt);
  const visualTheme = synthesizeVisualTheme(user.tasteDna, mood, rng, prompt);

  const worldSetting =
    hints.cityOrSetting ||
    pick(rng, ['Neo-Lahore', 'Orbital Tokyo', 'New Alexandria', 'Aether Spire', 'Vespera City', 'Cinder Bay']);

  const title = hints.cityOrSetting
    ? `Chronicles of ${hints.cityOrSetting}`
    : pick(rng, SERIES_TITLES);

  const artifact = pick(rng, [
    'the Blackbox Covenant',
    'the Memory Loom',
    'the Prism Core',
    'the Sovereign Cipher',
  ]);

  const { cast, callbacks } = buildCastForUser(user, visualTheme, rng, worldSetting);
  callbacks.push(`4-Episode Persistent Continuity Engine enabled — every choice rewrites future episodes`);
  if (user.tasteDna.signatureMotifs.length > 0) {
    callbacks.push(`Season Showrunner anchored to motif: "${pick(rng, user.tasteDna.signatureMotifs)}"`);
  }

  const ep1Opening = synthesizeScene({
    sceneNumber: 1,
    totalScenes: 3,
    title,
    worldSetting,
    artifact,
    theme: visualTheme,
    cast,
    mood,
    user,
    rng,
    episodeContext: {
      episodeNumber: 1,
      episodeTitle: EPISODE_ARC_TEMPLATES[0].title,
    },
  });

  const episodes: SeriesEpisode[] = EPISODE_ARC_TEMPLATES.map((tpl, idx) => ({
    episodeNumber: idx + 1,
    title: tpl.title,
    synopsis: tpl.synopsis,
    previouslyOn: idx === 0 ? [] : ['Awaiting your choices from the previous episode...'],
    cliffhangerHook: tpl.cliffhanger,
    status: idx === 0 ? 'ready' : 'locked',
    scenes: idx === 0 ? [ep1Opening] : [],
    choicesMade: [],
  }));

  const genre =
    hints.genreHint ||
    (mood.atmosphere > 65
      ? 'Original Prestige Cyber-Noir Series'
      : mood.reality > 65
        ? 'Serialized Surreal Sci-Fi Mystery'
        : 'Bespoke Interactive Drama Series');

  const now = new Date().toISOString();

  return {
    id: `cre-${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    dnaFingerprint,
    medium: 'series',
    title,
    tagline: `Season 1 · 4 Adaptive Episodes · Written live as you watch.`,
    logline: hints.customSubject
      ? `A 4-episode original web-series forged from your prompt ("${hints.customSubject}"). Inside ${worldSetting}, ${cast[0].name} and ${cast[1].name} confront ${cast[2].name} while every episode remembers your exact betrayals and alliances.`
      : `An exclusive 4-episode AI web-series set in ${worldSetting}. As ${cast[2].name} tightens control over ${artifact}, ${cast[0].name} and ${cast[1].name} navigate shifting loyalties that permanently mutate future episodes.`,
    genre,
    durationLabel: 'Season 1 · 4 Episodes · Persistent Canon',
    matchScore: computeMatchScore(user, mood),
    moodSnapshot: { ...mood, customPrompt: prompt || mood.customPrompt },
    visualTheme,
    cast,
    worldLore: `${worldSetting} is a living serialized universe built solely for ${user.name}. Every episode generates a fresh "Previously On..." recap from your exact prior choices and carries forward live character trust meters.`,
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
    episodes,
    activeEpisodeNumber: 1,
    choicesHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function continueSeriesEpisodeScene(
  creation: Creation,
  episodeNumber: number,
  user: UserProfile,
  choiceLabel: string,
  customTwist: string | undefined,
  mood: MoodState
): { nextScene: CinemaScene; unlockedNextEpisode?: SeriesEpisode } {
  const episodes = creation.episodes || [];
  const episode = episodes.find((e) => e.episodeNumber === episodeNumber);
  if (!episode) {
    throw new Error(`Episode ${episodeNumber} not found`);
  }

  const nextSceneNum = episode.scenes.length + 1;
  const rng = createSeededRng(
    `${creation.dnaFingerprint}::ep${episodeNumber}::sc${nextSceneNum}::${choiceLabel}::${customTwist || ''}::${Date.now()}`
  );
  const worldSetting = creation.worldLore.split(' is a living')[0] || creation.title;
  const artifact = 'the Sovereign Cipher';

  const nextScene = synthesizeScene({
    sceneNumber: nextSceneNum,
    totalScenes: 3, // 3 tight dramatic acts per episode so binge progression feels snappy & thrilling!
    title: creation.title,
    worldSetting,
    artifact,
    theme: creation.visualTheme,
    cast: creation.cast,
    mood,
    user,
    rng,
    previousChoice: choiceLabel,
    customTwist,
    episodeContext: {
      episodeNumber,
      episodeTitle: episode.title,
      previouslyOn: episode.previouslyOn,
    },
  });

  let unlockedNextEpisode: SeriesEpisode | undefined;
  if (nextScene.isEnding) {
    episode.status = 'completed';
    const nextEp = episodes.find((e) => e.episodeNumber === episodeNumber + 1);
    if (nextEp && nextEp.status === 'locked') {
      const recapLines = [
        `In Episode ${episodeNumber} ("${episode.title}"), you chose to "${choiceLabel}".`,
        customTwist
          ? `Your Live Director twist ("${customTwist}") permanently altered the power balance in ${worldSetting}.`
          : `${creation.cast[1].name}'s trust shifted to ${creation.cast[1].trust}% as ${creation.cast[2].name} escalated the stakes.`,
        episode.cliffhangerHook,
      ];
      nextEp.status = 'ready';
      nextEp.previouslyOn = recapLines;
      const opening = synthesizeScene({
        sceneNumber: 1,
        totalScenes: 3,
        title: creation.title,
        worldSetting,
        artifact,
        theme: creation.visualTheme,
        cast: creation.cast,
        mood,
        user,
        rng: createSeededRng(`${creation.dnaFingerprint}::ep${nextEp.episodeNumber}::open`),
        episodeContext: {
          episodeNumber: nextEp.episodeNumber,
          episodeTitle: nextEp.title,
          previouslyOn: recapLines,
        },
      });
      nextEp.scenes = [opening];
      unlockedNextEpisode = nextEp;
    }
  }

  return { nextScene, unlockedNextEpisode };
}
