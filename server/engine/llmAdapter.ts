import type { CinemaScene, Creation, MoodState, UserProfile } from '../types.ts';

export interface LlmConfig {
  provider: 'auto' | 'local' | 'gemini' | 'openai';
  geminiApiKey?: string;
  openaiApiKey?: string;
  geminiModel: string;
  openaiModel: string;
}

export function resolveActiveProvider(cfg: LlmConfig): 'neural-local' | 'gemini' | 'openai' {
  if (cfg.provider === 'local') return 'neural-local';
  if (cfg.provider === 'gemini' && cfg.geminiApiKey) return 'gemini';
  if (cfg.provider === 'openai' && cfg.openaiApiKey) return 'openai';
  if (cfg.provider === 'auto') {
    if (cfg.geminiApiKey) return 'gemini';
    if (cfg.openaiApiKey) return 'openai';
  }
  return 'neural-local';
}

function extractJsonObject(raw: string): unknown | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function callJsonLlm(cfg: LlmConfig, systemPrompt: string, userPrompt: string): Promise<{ data: any; provider: 'gemini' | 'openai' } | null> {
  const active = resolveActiveProvider(cfg);
  if (active === 'neural-local') return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);

  try {
    if (active === 'gemini' && cfg.geminiApiKey) {
      const model = cfg.geminiModel || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: 'application/json',
          },
        }),
      });
      if (!res.ok) return null;
      const json: any = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      const parsed = typeof text === 'string' ? extractJsonObject(text) : null;
      return parsed ? { data: parsed, provider: 'gemini' } : null;
    }

    if (active === 'openai' && cfg.openaiApiKey) {
      const model = cfg.openaiModel || 'gpt-4o-mini';
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.openaiApiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.9,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) return null;
      const json: any = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      const parsed = typeof text === 'string' ? extractJsonObject(text) : null;
      return parsed ? { data: parsed, provider: 'openai' } : null;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
  return null;
}

/**
 * Optionally enhances a procedurally synthesized Movie/Series opening with live Gemini/OpenAI dialogue & titles.
 * Always falls back cleanly to the procedural engine so zero failures occur.
 */
export async function maybeEnhanceCreationWithLlm(
  cfg: LlmConfig,
  user: UserProfile,
  creation: Creation,
  prompt?: string
): Promise<Creation> {
  const active = resolveActiveProvider(cfg);
  if (active === 'neural-local') return creation;

  const systemPrompt = `You are AETHERIA's Real-Time AI Showrunner & Director.
Return ONLY valid JSON matching the exact schema requested. Keep prose razor-sharp, atmospheric, cinematic, and deeply personalized to the user's mood, taste DNA, and watch history.`;

  const firstScene = creation.medium === 'series' ? creation.episodes?.[0]?.scenes[0] : creation.scenes?.[0];
  const castNames = creation.cast.map((c) => `${c.name} (${c.role})`).join(', ');

  const userPrompt = JSON.stringify({
    task: `Enhance this personalized ${creation.medium} concept for user "${user.name}".`,
    userPrompt: prompt || 'Synthesize purely from user mood and taste DNA',
    mood: creation.moodSnapshot,
    tasteDna: {
      adrenaline: user.tasteDna.adrenaline,
      noir: user.tasteDna.noir,
      surrealism: user.tasteDna.surrealism,
      heart: user.tasteDna.heart,
      strategy: user.tasteDna.strategy,
      wonder: user.tasteDna.wonder,
    },
    cast: castNames,
    biome: creation.visualTheme.biome,
    currentTitle: creation.title,
    returnSchema: {
      title: 'Evocative 2-4 word cinematic title',
      tagline: 'Punchy 1-sentence theatrical tagline',
      logline: 'Compelling 2-sentence personalized synopsis',
      worldLore: 'Atmospheric 2-sentence world lore paragraph',
      openingScene: firstScene
        ? {
            actTitle: 'string',
            location: 'string',
            visualCue: 'string',
            beats: [
              { speaker: 'NARRATOR or cast name', line: 'vivid cinematic line (1-2 sentences)', emotion: 'tense|whisper|defiant|tender|awe|enigmatic' },
            ],
            choices: [
              { label: 'short action choice', sublabel: 'consequence hint', vectorTag: 'e.g. DEFIANT +Adrenaline', tone: 'defiant|empathetic|tactical|surreal' },
            ],
          }
        : undefined,
      gameBriefing: creation.gameSpec
        ? {
            worldTitle: 'string',
            missionBriefing: '2 vivid sentences',
            nemesisTaunt: '1 iconic villain quote',
          }
        : undefined,
    },
  });

  const result = await callJsonLlm(cfg, systemPrompt, userPrompt);
  if (!result?.data) return creation;

  const d = result.data;
  const updated: Creation = {
    ...creation,
    title: typeof d.title === 'string' && d.title.trim() ? d.title.trim() : creation.title,
    tagline: typeof d.tagline === 'string' && d.tagline.trim() ? d.tagline.trim() : creation.tagline,
    logline: typeof d.logline === 'string' && d.logline.trim() ? d.logline.trim() : creation.logline,
    worldLore: typeof d.worldLore === 'string' && d.worldLore.trim() ? d.worldLore.trim() : creation.worldLore,
    proof: {
      ...creation.proof,
      aiEngine: result.provider,
    },
  };

  if (d.openingScene && firstScene) {
    const colorMap = new Map(creation.cast.map((c) => [c.name.toLowerCase(), c.accentColor]));
    const enhancedBeats = Array.isArray(d.openingScene.beats) && d.openingScene.beats.length >= 2
      ? d.openingScene.beats.slice(0, 5).map((b: any, idx: number) => ({
          id: `llm-beat-${idx + 1}`,
          speaker: typeof b.speaker === 'string' ? b.speaker : 'NARRATOR',
          accentColor: colorMap.get(String(b.speaker || '').toLowerCase()) || creation.visualTheme.primaryColor,
          line: String(b.line || ''),
          emotion: ['tense', 'whisper', 'defiant', 'tender', 'awe', 'enigmatic'].includes(b.emotion)
            ? b.emotion
            : 'enigmatic',
          cameraCue: idx === 0 ? 'wide' : idx % 2 === 0 ? 'push_in' : 'closeup',
        }))
      : firstScene.beats;

    const enhancedChoices = Array.isArray(d.openingScene.choices) && d.openingScene.choices.length >= 2
      ? d.openingScene.choices.slice(0, 3).map((c: any, idx: number) => ({
          ...firstScene.choices[idx % firstScene.choices.length],
          id: `llm-choice-${idx + 1}`,
          label: String(c.label || firstScene.choices[idx % firstScene.choices.length].label),
          sublabel: String(c.sublabel || firstScene.choices[idx % firstScene.choices.length].sublabel),
          vectorTag: String(c.vectorTag || firstScene.choices[idx % firstScene.choices.length].vectorTag),
          tone: ['defiant', 'empathetic', 'tactical', 'surreal'].includes(c.tone)
            ? c.tone
            : firstScene.choices[idx % firstScene.choices.length].tone,
        }))
      : firstScene.choices;

    const patchedScene: CinemaScene = {
      ...firstScene,
      actTitle: typeof d.openingScene.actTitle === 'string' ? d.openingScene.actTitle : firstScene.actTitle,
      location: typeof d.openingScene.location === 'string' ? d.openingScene.location : firstScene.location,
      visualCue: typeof d.openingScene.visualCue === 'string' ? d.openingScene.visualCue : firstScene.visualCue,
      beats: enhancedBeats,
      choices: enhancedChoices,
    };

    if (updated.medium === 'series' && updated.episodes?.[0]) {
      updated.episodes[0].scenes[0] = patchedScene;
    } else if (updated.scenes?.[0]) {
      updated.scenes[0] = patchedScene;
    }
  }

  if (d.gameBriefing && updated.gameSpec) {
    updated.gameSpec = {
      ...updated.gameSpec,
      worldTitle: typeof d.gameBriefing.worldTitle === 'string' ? d.gameBriefing.worldTitle : updated.gameSpec.worldTitle,
      missionBriefing:
        typeof d.gameBriefing.missionBriefing === 'string'
          ? d.gameBriefing.missionBriefing
          : updated.gameSpec.missionBriefing,
      nemesisTaunt:
        typeof d.gameBriefing.nemesisTaunt === 'string' ? d.gameBriefing.nemesisTaunt : updated.gameSpec.nemesisTaunt,
    };
  }

  return updated;
}

/**
 * Live LLM scene continuation when the user picks a choice or enters a Live Director Override twist.
 */
export async function maybeGenerateNextSceneWithLlm(
  cfg: LlmConfig,
  user: UserProfile,
  creation: Creation,
  fallbackScene: CinemaScene,
  choiceLabel: string,
  customTwist: string | undefined,
  mood: MoodState
): Promise<{ scene: CinemaScene; provider: 'neural-local' | 'gemini' | 'openai' }> {
  const active = resolveActiveProvider(cfg);
  if (active === 'neural-local') {
    return { scene: fallbackScene, provider: 'neural-local' };
  }

  const systemPrompt = `You are AETHERIA's Real-Time Interactive Cinema Director.
Generate the immediate next cinematic scene reacting dynamically to the viewer's choice and any Live Director custom twist.
Return ONLY valid JSON.`;

  const userPrompt = JSON.stringify({
    title: creation.title,
    genre: creation.genre,
    cast: creation.cast.map((c) => ({ name: c.name, role: c.role, trust: c.trust })),
    sceneNumber: fallbackScene.sceneNumber,
    isEnding: Boolean(fallbackScene.isEnding),
    viewerChoice: choiceLabel,
    liveDirectorCustomTwist: customTwist || null,
    activeMood: mood,
    viewerName: user.name,
    returnSchema: {
      actTitle: 'string',
      location: 'string',
      visualCue: 'vivid cinematography note',
      directorNote: '1 sentence explaining how this scene obeyed the viewer choice/twist',
      beats: [
        { speaker: 'NARRATOR or cast name', line: 'vivid cinematic line (1-2 sentences)', emotion: 'tense|whisper|defiant|tender|awe|enigmatic' },
      ],
      choices: fallbackScene.isEnding
        ? []
        : [
            { label: 'choice title', sublabel: 'short dramatic stake', vectorTag: 'e.g. SURREAL +Wonder', tone: 'defiant|empathetic|tactical|surreal' },
          ],
      endingTitle: fallbackScene.isEnding ? 'Poetic finale title' : undefined,
      endingSummary: fallbackScene.isEnding ? '2-sentence personalized ending epilogue' : undefined,
    },
  });

  const res = await callJsonLlm(cfg, systemPrompt, userPrompt);
  if (!res?.data) {
    return { scene: fallbackScene, provider: 'neural-local' };
  }

  const d = res.data;
  const colorMap = new Map(creation.cast.map((c) => [c.name.toLowerCase(), c.accentColor]));
  const beats =
    Array.isArray(d.beats) && d.beats.length >= 2
      ? d.beats.slice(0, 5).map((b: any, i: number) => ({
          id: `llm-s${fallbackScene.sceneNumber}-b${i + 1}`,
          speaker: String(b.speaker || 'NARRATOR'),
          accentColor: colorMap.get(String(b.speaker || '').toLowerCase()) || creation.visualTheme.primaryColor,
          line: String(b.line || ''),
          emotion: ['tense', 'whisper', 'defiant', 'tender', 'awe', 'enigmatic'].includes(b.emotion)
            ? b.emotion
            : 'tense',
          cameraCue: i === 0 ? 'wide' : i === 2 ? 'shake' : 'push_in',
        }))
      : fallbackScene.beats;

  const choices =
    !fallbackScene.isEnding && Array.isArray(d.choices) && d.choices.length >= 2
      ? d.choices.slice(0, 3).map((c: any, idx: number) => ({
          ...fallbackScene.choices[idx % fallbackScene.choices.length],
          id: `llm-s${fallbackScene.sceneNumber}-c${idx + 1}`,
          label: String(c.label || fallbackScene.choices[idx % fallbackScene.choices.length].label),
          sublabel: String(c.sublabel || fallbackScene.choices[idx % fallbackScene.choices.length].sublabel),
          vectorTag: String(c.vectorTag || fallbackScene.choices[idx % fallbackScene.choices.length].vectorTag),
          tone: ['defiant', 'empathetic', 'tactical', 'surreal'].includes(c.tone)
            ? c.tone
            : fallbackScene.choices[idx % fallbackScene.choices.length].tone,
        }))
      : fallbackScene.choices;

  return {
    provider: res.provider,
    scene: {
      ...fallbackScene,
      actTitle: typeof d.actTitle === 'string' ? d.actTitle : fallbackScene.actTitle,
      location: typeof d.location === 'string' ? d.location : fallbackScene.location,
      visualCue: typeof d.visualCue === 'string' ? d.visualCue : fallbackScene.visualCue,
      directorNote: typeof d.directorNote === 'string' ? d.directorNote : fallbackScene.directorNote,
      beats,
      choices,
      endingTitle: typeof d.endingTitle === 'string' ? d.endingTitle : fallbackScene.endingTitle,
      endingSummary: typeof d.endingSummary === 'string' ? d.endingSummary : fallbackScene.endingSummary,
    },
  };
}
