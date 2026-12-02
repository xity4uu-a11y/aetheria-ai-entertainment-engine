import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import {
  addHistoryEvent,
  deleteCreation,
  getCreationById,
  getSetting,
  getUserById,
  listCreationsByUser,
  listHistoryByUser,
  listUsers,
  saveCreation,
  saveUser,
  seedInitialUniverseIfEmpty,
  setSetting,
} from './db.ts';
import type {
  EngineSettings,
  GameArchetype,
  Medium,
  MoodState,
  UserProfile,
} from './types.ts';
import { clamp, evolveTasteDna } from './engine/dna.ts';
import { continueMovieScene, generateInteractiveMovie } from './engine/cinemaEngine.ts';
import { continueSeriesEpisodeScene, generatePersonalizedSeries } from './engine/seriesEngine.ts';
import { generatePersonalizedGame } from './engine/gameEngine.ts';
import {
  maybeEnhanceCreationWithLlm,
  maybeGenerateNextSceneWithLlm,
  type LlmConfig,
} from './engine/llmAdapter.ts';

seedInitialUniverseIfEmpty();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

function getLlmConfig(): LlmConfig {
  const provider = (getSetting('provider') as LlmConfig['provider']) || 'auto';
  const geminiApiKey = getSetting('geminiApiKey') || process.env.GEMINI_API_KEY || '';
  const openaiApiKey = getSetting('openaiApiKey') || process.env.OPENAI_API_KEY || '';
  const geminiModel = getSetting('geminiModel') || 'gemini-2.5-flash';
  const openaiModel = getSetting('openaiModel') || 'gpt-4o-mini';
  return { provider, geminiApiKey, openaiApiKey, geminiModel, openaiModel };
}

function getPublicSettings(): EngineSettings {
  const cfg = getLlmConfig();
  return {
    provider: cfg.provider,
    hasGeminiKey: Boolean(cfg.geminiApiKey),
    hasOpenAiKey: Boolean(cfg.openaiApiKey),
    geminiModel: cfg.geminiModel,
    openaiModel: cfg.openaiModel,
    voiceNarrationDefault: getSetting('voiceNarrationDefault') !== 'false',
    adaptiveScoreDefault: getSetting('adaptiveScoreDefault') !== 'false',
  };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engine: 'AETHERIA Hyper-Personalized AI Entertainment Engine',
    settings: getPublicSettings(),
    timestamp: new Date().toISOString(),
  });
});

// Settings (Optional BYOK Gemini / OpenAI keys + Audio defaults)
app.get('/api/settings', (_req, res) => {
  res.json(getPublicSettings());
});

app.put('/api/settings', (req, res) => {
  const {
    provider,
    geminiApiKey,
    openaiApiKey,
    geminiModel,
    openaiModel,
    voiceNarrationDefault,
    adaptiveScoreDefault,
    clearGeminiKey,
    clearOpenAiKey,
  } = req.body || {};

  if (provider && ['auto', 'local', 'gemini', 'openai'].includes(provider)) {
    setSetting('provider', provider);
  }
  if (clearGeminiKey) setSetting('geminiApiKey', '');
  else if (typeof geminiApiKey === 'string' && geminiApiKey.trim()) setSetting('geminiApiKey', geminiApiKey.trim());

  if (clearOpenAiKey) setSetting('openaiApiKey', '');
  else if (typeof openaiApiKey === 'string' && openaiApiKey.trim()) setSetting('openaiApiKey', openaiApiKey.trim());

  if (typeof geminiModel === 'string' && geminiModel.trim()) setSetting('geminiModel', geminiModel.trim());
  if (typeof openaiModel === 'string' && openaiModel.trim()) setSetting('openaiModel', openaiModel.trim());
  if (typeof voiceNarrationDefault === 'boolean') setSetting('voiceNarrationDefault', String(voiceNarrationDefault));
  if (typeof adaptiveScoreDefault === 'boolean') setSetting('adaptiveScoreDefault', String(adaptiveScoreDefault));

  res.json(getPublicSettings());
});

// Users & Personal Profiles
app.get('/api/users', (_req, res) => {
  res.json({ users: listUsers() });
});

app.post('/api/users', (req, res) => {
  const { name, bio, archetypeTitle, avatarColor, tasteDna, moodState } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Name is required' });
  }
  const cleanName = name.trim().slice(0, 32);
  const id = `user-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  const user: UserProfile = {
    id,
    name: cleanName,
    archetypeTitle: (archetypeTitle || 'Original Explorer').trim(),
    avatarColor: avatarColor || '#38bdf8',
    bio: (bio || `Custom entertainment profile forged for ${cleanName}.`).trim(),
    tasteDna: {
      adrenaline: clamp(tasteDna?.adrenaline ?? 64),
      noir: clamp(tasteDna?.noir ?? 60),
      surrealism: clamp(tasteDna?.surrealism ?? 66),
      heart: clamp(tasteDna?.heart ?? 68),
      strategy: clamp(tasteDna?.strategy ?? 62),
      wonder: clamp(tasteDna?.wonder ?? 72),
      favoriteGenres:
        Array.isArray(tasteDna?.favoriteGenres) && tasteDna.favoriteGenres.length
          ? tasteDna.favoriteGenres
          : ['Interactive Sci-Fi', 'Neo-Noir', 'Action Roguelite'],
      signatureMotifs:
        Array.isArray(tasteDna?.signatureMotifs) && tasteDna.signatureMotifs.length
          ? tasteDna.signatureMotifs
          : ['Bespoke turning points', 'Hidden worlds', 'Cinematic redemption'],
      rememberedCharacters: [],
    },
    moodState: {
      intensity: clamp(moodState?.intensity ?? 62),
      atmosphere: clamp(moodState?.atmosphere ?? 58),
      reality: clamp(moodState?.reality ?? 65),
      emotion: clamp(moodState?.emotion ?? 66),
      presetLabel: moodState?.presetLabel || 'Custom Frequency',
    },
    createdAt: now,
  };

  saveUser(user);

  // Immediately mint 3 100%-unique starter experiences for the brand new user!
  const movie = generateInteractiveMovie(user, user.moodState, bio || undefined);
  const series = generatePersonalizedSeries(user, user.moodState, bio || undefined);
  const game = generatePersonalizedGame(user, user.moodState, bio || undefined);
  saveCreation(movie);
  saveCreation(series);
  saveCreation(game);

  addHistoryEvent({
    id: `evt-${crypto.randomBytes(5).toString('hex')}`,
    userId: user.id,
    creationId: movie.id,
    creationTitle: movie.title,
    medium: 'movie',
    eventType: 'generated',
    summary: `Initialized brand-new 100% unique entertainment catalog for ${user.name}.`,
    dnaDelta: {},
    createdAt: now,
  });

  res.status(201).json({ user, creations: [movie, series, game] });
});

app.patch('/api/users/:id/mood', (req, res) => {
  const user = getUserById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const mood: MoodState = {
    intensity: clamp(req.body?.intensity ?? user.moodState.intensity),
    atmosphere: clamp(req.body?.atmosphere ?? user.moodState.atmosphere),
    reality: clamp(req.body?.reality ?? user.moodState.reality),
    emotion: clamp(req.body?.emotion ?? user.moodState.emotion),
    presetLabel: req.body?.presetLabel || user.moodState.presetLabel || 'Live Custom Mood',
    customPrompt: typeof req.body?.customPrompt === 'string' ? req.body.customPrompt : user.moodState.customPrompt,
  };

  user.moodState = mood;
  saveUser(user);
  res.json({ user });
});

// Personalized Feed + History
app.get('/api/users/:id/feed', (req, res) => {
  const user = getUserById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const creations = listCreationsByUser(user.id);
  const history = listHistoryByUser(user.id, 30);
  res.json({ user, creations, history });
});

// Real-Time Generation of a 100% Unique Movie, Web-Series, or Playable Game
app.post('/api/generate', async (req, res) => {
  try {
    const { userId, medium, prompt, mood, gameArchetype } = req.body as {
      userId: string;
      medium: Medium;
      prompt?: string;
      mood?: Partial<MoodState>;
      gameArchetype?: GameArchetype;
    };

    const user = getUserById(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!['movie', 'series', 'game'].includes(medium)) {
      return res.status(400).json({ error: 'Medium must be movie, series, or game' });
    }

    const activeMood: MoodState = {
      intensity: clamp(mood?.intensity ?? user.moodState.intensity),
      atmosphere: clamp(mood?.atmosphere ?? user.moodState.atmosphere),
      reality: clamp(mood?.reality ?? user.moodState.reality),
      emotion: clamp(mood?.emotion ?? user.moodState.emotion),
      presetLabel: mood?.presetLabel || user.moodState.presetLabel || 'Live Synthesis',
      customPrompt: prompt?.trim() || undefined,
    };

    // Persist user's updated mood
    user.moodState = activeMood;
    saveUser(user);

    let creation =
      medium === 'movie'
        ? generateInteractiveMovie(user, activeMood, prompt)
        : medium === 'series'
          ? generatePersonalizedSeries(user, activeMood, prompt)
          : generatePersonalizedGame(user, activeMood, prompt, gameArchetype);

    // Optionally enrich with live Gemini or OpenAI if user configured an API key
    creation = await maybeEnhanceCreationWithLlm(getLlmConfig(), user, creation, prompt);

    saveCreation(creation);

    addHistoryEvent({
      id: `evt-${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      creationId: creation.id,
      creationTitle: creation.title,
      medium: creation.medium,
      eventType: 'generated',
      summary: `Generated unique ${medium.toUpperCase()} "${creation.title}" (${creation.dnaFingerprint})${prompt ? ` from prompt "${prompt.slice(0, 60)}"` : ''}`,
      dnaDelta: {},
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({ creation, user });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Generation failed' });
  }
});

// Interactive Movie / Web-Series Choice OR Live Director Override
app.post('/api/creations/:id/advance', async (req, res) => {
  try {
    const creation = getCreationById(req.params.id);
    if (!creation) return res.status(404).json({ error: 'Creation not found' });
    const user = getUserById(creation.userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { choiceId, customTwist, moodOverride, episodeNumber } = req.body as {
      choiceId?: string;
      customTwist?: string;
      moodOverride?: Partial<MoodState>;
      episodeNumber?: number;
    };

    const activeMood: MoodState = {
      ...creation.moodSnapshot,
      ...(moodOverride || {}),
    };

    let currentScene;
    let targetEpisodeNum: number | undefined;
    if (creation.medium === 'series' && creation.episodes) {
      targetEpisodeNum = episodeNumber || creation.activeEpisodeNumber || 1;
      const ep = creation.episodes.find((e) => e.episodeNumber === targetEpisodeNum);
      if (!ep) return res.status(404).json({ error: 'Episode not found' });
      currentScene = ep.scenes[ep.scenes.length - 1];
    } else if (creation.scenes) {
      currentScene = creation.scenes[creation.scenes.length - 1];
    }

    const pickedChoice = currentScene?.choices.find((c) => c.id === choiceId);
    const choiceLabel = pickedChoice?.label || (customTwist ? `Director Override: ${customTwist}` : 'Continue story');

    // Update character trust + Taste DNA based on the user's real-time choice!
    const dnaDelta: Partial<Record<keyof UserProfile['tasteDna'], number>> = pickedChoice?.dnaDelta
      ? { ...pickedChoice.dnaDelta }
      : customTwist
        ? { surrealism: 4, wonder: 3 }
        : { adrenaline: 2 };

    if (pickedChoice?.trustDelta) {
      const targetChar = creation.cast.find(
        (c) => c.name.toLowerCase() === pickedChoice.trustDelta!.characterName.toLowerCase()
      );
      if (targetChar) {
        targetChar.trust = clamp(targetChar.trust + pickedChoice.trustDelta.delta, 0, 100);
      }
    }

    const ally = creation.cast[1];
    user.tasteDna = evolveTasteDna(
      user.tasteDna,
      dnaDelta as any,
      ally
        ? {
            name: ally.name,
            role: ally.role.split(' (Returning')[0],
            originTitle: creation.title,
            bondDelta: pickedChoice?.trustDelta?.delta ?? 4,
          }
        : undefined
    );
    user.moodState = activeMood;
    saveUser(user);

    let unlockedNextEpisode;
    let nextScene;
    if (creation.medium === 'series' && targetEpisodeNum) {
      const result = continueSeriesEpisodeScene(
        creation,
        targetEpisodeNum,
        user,
        choiceLabel,
        customTwist,
        activeMood
      );
      const llmRes = await maybeGenerateNextSceneWithLlm(
        getLlmConfig(),
        user,
        creation,
        result.nextScene,
        choiceLabel,
        customTwist,
        activeMood
      );
      nextScene = llmRes.scene;
      creation.proof.aiEngine = llmRes.provider;
      const ep = creation.episodes!.find((e) => e.episodeNumber === targetEpisodeNum)!;
      ep.scenes.push(nextScene);
      ep.choicesMade.push({
        sceneId: currentScene?.id || 'scene',
        choiceLabel,
        customTwist: customTwist?.trim() || undefined,
      });
      unlockedNextEpisode = result.unlockedNextEpisode;
    } else {
      const fallback = continueMovieScene(creation, user, choiceLabel, customTwist, activeMood);
      const llmRes = await maybeGenerateNextSceneWithLlm(
        getLlmConfig(),
        user,
        creation,
        fallback,
        choiceLabel,
        customTwist,
        activeMood
      );
      nextScene = llmRes.scene;
      creation.proof.aiEngine = llmRes.provider;
      creation.scenes = [...(creation.scenes || []), nextScene];
    }

    creation.moodSnapshot = activeMood;
    creation.choicesHistory.push({
      sceneNumber: nextScene.sceneNumber,
      episodeNumber: targetEpisodeNum,
      choiceLabel,
      customTwist: customTwist?.trim() || undefined,
      timestamp: new Date().toISOString(),
    });
    creation.updatedAt = new Date().toISOString();
    saveCreation(creation);

    addHistoryEvent({
      id: `evt-${crypto.randomBytes(5).toString('hex')}`,
      userId: user.id,
      creationId: creation.id,
      creationTitle: creation.title,
      medium: creation.medium,
      eventType: customTwist ? 'director_override' : 'scene_choice',
      summary: customTwist
        ? `Rewrote "${creation.title}" live with Director Twist: "${customTwist.slice(0, 70)}"`
        : `Chose "${choiceLabel}" in "${creation.title}"`,
      dnaDelta,
      createdAt: new Date().toISOString(),
    });

    res.json({
      creation,
      nextScene,
      unlockedNextEpisode,
      user,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to advance scene' });
  }
});

// Switch active episode in a Web-Series
app.post('/api/creations/:id/episode', (req, res) => {
  const creation = getCreationById(req.params.id);
  if (!creation || !creation.episodes) return res.status(404).json({ error: 'Series not found' });
  const epNum = Number(req.body?.episodeNumber || 1);
  const ep = creation.episodes.find((e) => e.episodeNumber === epNum);
  if (!ep || ep.status === 'locked') {
    return res.status(400).json({ error: 'Episode is locked until you complete the prior episode' });
  }
  creation.activeEpisodeNumber = epNum;
  creation.updatedAt = new Date().toISOString();
  saveCreation(creation);
  res.json({ creation });
});

// Record Playable Game Run Telemetry -> Evolves User Taste DNA & Cross-Media Memory!
app.post('/api/creations/:id/game-run', (req, res) => {
  const creation = getCreationById(req.params.id);
  if (!creation || !creation.gameSpec) return res.status(404).json({ error: 'Game creation not found' });
  const user = getUserById(creation.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { score, victory, durationSec, playstyle, chosenUpgradeDna } = req.body as {
    score: number;
    victory: boolean;
    durationSec: number;
    playstyle: string;
    chosenUpgradeDna?: keyof UserProfile['tasteDna'];
  };

  const cleanScore = Math.max(0, Math.round(Number(score) || 0));
  creation.gameSpec.runsPlayed += 1;
  creation.gameSpec.bestScore = Math.max(creation.gameSpec.bestScore, cleanScore);
  creation.gameSpec.lastOutcome = {
    victory: Boolean(victory),
    score: cleanScore,
    playstyle: playstyle || 'Adaptive',
    durationSec: Math.max(1, Math.round(Number(durationSec) || 1)),
    playedAt: new Date().toISOString(),
  };
  creation.updatedAt = new Date().toISOString();
  saveCreation(creation);

  const dnaDelta: Partial<Record<keyof UserProfile['tasteDna'], number>> =
    creation.gameSpec.archetype === 'neon_arena'
      ? { adrenaline: victory ? 6 : 3, strategy: 2 }
      : creation.gameSpec.archetype === 'shadow_heist'
        ? { noir: 5, strategy: victory ? 6 : 3 }
        : { wonder: 5, surrealism: victory ? 5 : 2 };

  if (chosenUpgradeDna && typeof dnaDelta[chosenUpgradeDna] === 'number') {
    (dnaDelta as any)[chosenUpgradeDna] += 3;
  } else if (chosenUpgradeDna) {
    (dnaDelta as any)[chosenUpgradeDna] = 3;
  }

  user.tasteDna = evolveTasteDna(user.tasteDna, dnaDelta as any, {
    name: creation.gameSpec.nemesisName,
    role: victory ? 'Defeated Rival' : 'Unfinished Nemesis',
    originTitle: creation.title,
    bondDelta: victory ? -12 : -5,
  });
  saveUser(user);

  addHistoryEvent({
    id: `evt-${crypto.randomBytes(5).toString('hex')}`,
    userId: user.id,
    creationId: creation.id,
    creationTitle: creation.title,
    medium: 'game',
    eventType: 'game_run',
    summary: `${victory ? 'VICTORY' : 'RUN COMPLETE'} in "${creation.title}" — Score ${cleanScore.toLocaleString()} (${playstyle || 'Adaptive'})`,
    dnaDelta,
    createdAt: new Date().toISOString(),
  });

  res.json({ creation, user });
});

// Rate or delete a creation
app.post('/api/creations/:id/rate', (req, res) => {
  const creation = getCreationById(req.params.id);
  if (!creation) return res.status(404).json({ error: 'Creation not found' });
  creation.rating = clamp(Number(req.body?.rating) || 5, 1, 5);
  creation.updatedAt = new Date().toISOString();
  saveCreation(creation);
  res.json({ creation });
});

app.delete('/api/creations/:id', (req, res) => {
  deleteCreation(req.params.id);
  res.json({ ok: true });
});

// Serve built production frontend if present
const distClientDir = path.resolve(process.cwd(), 'dist/client');
if (fs.existsSync(distClientDir)) {
  app.use(express.static(distClientDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distClientDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 4040;
app.listen(PORT, () => {
  console.log(`\n✨ AETHERIA Neural Entertainment Engine API listening on http://localhost:${PORT}\n`);
});
