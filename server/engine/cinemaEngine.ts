import crypto from 'node:crypto';
import type {
  CastMember,
  CinemaScene,
  Creation,
  DialogueBeat,
  MoodState,
  SceneChoice,
  UserProfile,
  VisualBiome,
  VisualTheme,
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
  pickDistinct,
  synthesizeVisualTheme,
} from './dna.ts';

const TITLE_ADJECTIVES: Record<VisualBiome, string[]> = {
  neon_metropolis: ['Velvet', 'Chrome', 'Electric', 'Midnight', 'Static', 'Monsoon', 'Hologram', 'Phantom'],
  cosmic_void: ['Astral', 'Luminous', 'Silent', 'Orbital', 'Celestial', 'Infinite', 'Eclipse', 'Starborn'],
  noir_rain: ['Amber', 'Shattered', 'Hollow', 'Glass', 'Crimson', 'Last', 'Shadow', 'Forgotten'],
  solar_canyon: ['Gilded', 'Red', 'Mirage', 'Burning', 'Sovereign', 'Dust', 'Obsidian', 'Sunlit'],
  abyssal_ocean: ['Bioluminescent', 'Sunken', 'Tidal', 'Pelagic', 'Pearl', 'Deepwater', 'Glass', 'Cerulean'],
  cyber_sanctum: ['Runic', 'Oracle', 'Fractured', 'Sacred', 'Quantum', 'Ivory', 'Ethereal', 'Mythic'],
};

const TITLE_NOUNS: Record<VisualBiome, string[]> = {
  neon_metropolis: ['Frequency', 'Protocol', 'Skyline', 'Alibi', 'Syndicate', 'Pulse', 'Mirage', 'Requiem'],
  cosmic_void: ['Meridian', 'Drift', 'Horizon', 'Elegy', 'Paradox', 'Signal', 'Solstice', 'Odyssey'],
  noir_rain: ['Confession', 'Witness', 'Nocturne', 'Labyrinth', 'Heist', 'Verdict', 'Cipher', 'Dossier'],
  solar_canyon: ['Citadel', 'Oath', 'Empire', 'Horizon', 'Reckoning', 'Crown', 'Pilgrim', 'Vanguard'],
  abyssal_ocean: ['Cathedral', 'Archive', 'Trench', 'Memory', 'Hymn', 'Vault', 'Current', 'Sanctuary'],
  cyber_sanctum: ['Loom', 'Relic', 'Covenant', 'Echo', 'Vesper', 'Codex', 'Threshold', 'Choir'],
};

const PROTAGONIST_NAMES = [
  'Kira Vance',
  'Zayd Al-Mansoor',
  'Sora Takahashi',
  'Nadia Rostova',
  'Rohan Verma',
  'Elena Corvus',
  'Tariq Solis',
  'Maya Lindqvist',
  'Dante Okafor',
  'Aylin Demir',
];

const ALLY_NAMES = [
  'Lyra-7',
  'Inspector Aris',
  'Dr. Rhea Kapoor',
  'Juno Mercer',
  'Sami Nadir',
  'Hana Kurosawa',
  'Cassian Vale',
  'Noor Al-Khatib',
];

const ANTAGONIST_NAMES = [
  'Director Kaelen',
  'The Architect of Echoes',
  'Magistrate Vesper',
  'Sovereign Orlov',
  'Lady Seraphine',
  'Broker Zero',
  'Warden Malakor',
  'Mirza Thorne',
];

const LOCATIONS_BY_BIOME: Record<VisualBiome, string[]> = {
  neon_metropolis: [
    'Sector-9 Skybridge, Rain-Slicked Upper Tier',
    'The Glass Teahouse Overlooking Neon Transit',
    'Sub-Level Memory Exchange Vault',
    'Rooftop Relay Spire Above the Cloudline',
  ],
  cosmic_void: [
    'Observatory Deck of the Drift-Carrier Aethel',
    'Zero-Gravity Glass Atrium Facing the Eclipse',
    'The Singing Nebula Listening Post',
    'Event Horizon Lighthouse Station',
  ],
  noir_rain: [
    'Rain-Streaked Penthouse of the Velvet Syndicate',
    'Platform 13 Midnight Express Terminal',
    'The Submerged Clocktower Archives',
    'Backroom of the Amber Jazz Conservatory',
  ],
  solar_canyon: [
    'Twin-Sun Monolith Crossing',
    'The Wind-Carved Obsidian Amphitheater',
    'Solar Collector Citadel — High Parapet',
    'Sunken Caravan Oasis at Golden Dusk',
  ],
  abyssal_ocean: [
    'Bathysphere Dome 4, Mariana Glass Reef',
    'The Bioluminescent Cathedral Ruins',
    'Thermal Vent Data Sanctum',
    'Sunken Conservatory of Living Coral',
  ],
  cyber_sanctum: [
    'Hall of Suspended Quantum Mirrors',
    'The Floating Temple of Unwritten Timelines',
    'Oracle Chamber Beneath the Data Waterfall',
    'Ivory Bridge Across the Memory Chasm',
  ],
};

const ARTIFACTS = [
  'the Resonance Key',
  'the Unwritten Memory Drive',
  'the Chrono-Glass Cipher',
  'the Sovereign Neural Ledger',
  'the Starlight Blackbox',
  'the Ghost Frequency Core',
];

export function buildCastForUser(
  user: UserProfile,
  theme: VisualTheme,
  rng: () => number,
  worldSetting: string
): { cast: CastMember[]; callbacks: string[] } {
  const callbacks: string[] = [];
  const protagonistName = pick(rng, PROTAGONIST_NAMES);

  // Pull a remembered character from user's watch/play history for true cross-media continuity!
  const remembered = user.tasteDna.rememberedCharacters[0];
  let ally: CastMember;
  if (remembered) {
    callbacks.push(
      `Cross-Media Continuity: ${remembered.name} (${remembered.role}) returns from "${remembered.originTitle}" with prior bond ${remembered.bond >= 0 ? '+' : ''}${remembered.bond}`
    );
    ally = {
      id: 'cast-ally',
      name: remembered.name,
      role: `${remembered.role} (Returning from ${remembered.originTitle})`,
      archetype: 'Familiar Confidant',
      accentColor: theme.secondaryColor,
      voicePitch: 1.08,
      voiceRate: 0.98,
      trust: clamp(55 + Math.round(remembered.bond * 0.35), 20, 95),
      isCallback: true,
      callbackOrigin: remembered.originTitle,
    };
  } else {
    ally = {
      id: 'cast-ally',
      name: pick(rng, ALLY_NAMES),
      role: 'Signal Cryptographer & Confidant',
      archetype: 'Loyal Catalyst',
      accentColor: theme.secondaryColor,
      voicePitch: 1.12,
      voiceRate: 1.0,
      trust: 62,
    };
  }

  const antagonist: CastMember = {
    id: 'cast-antagonist',
    name: pick(rng, ANTAGONIST_NAMES),
    role: `Shadow Architect of ${worldSetting}`,
    archetype: 'Brilliant Adversary',
    accentColor: theme.accentColor,
    voicePitch: 0.82,
    voiceRate: 0.92,
    trust: 22,
  };

  const protagonist: CastMember = {
    id: 'cast-protagonist',
    name: protagonistName,
    role: 'Your On-Screen Avatar / Lead',
    archetype: user.tasteDna.strategy > 65 ? 'Reluctant Mastermind' : user.tasteDna.heart > 65 ? 'Empathic Rebel' : 'Kinetic Outsider',
    accentColor: theme.primaryColor,
    voicePitch: 0.96,
    voiceRate: 1.0,
    trust: 100,
  };

  return { cast: [protagonist, ally, antagonist], callbacks };
}

export function synthesizeScene(params: {
  sceneNumber: number;
  totalScenes: number;
  title: string;
  worldSetting: string;
  artifact: string;
  theme: VisualTheme;
  cast: CastMember[];
  mood: MoodState;
  user: UserProfile;
  rng: () => number;
  previousChoice?: string;
  customTwist?: string;
  episodeContext?: { episodeNumber: number; episodeTitle: string; previouslyOn?: string[] };
}): CinemaScene {
  const {
    sceneNumber,
    totalScenes,
    title,
    worldSetting,
    artifact,
    theme,
    cast,
    mood,
    user,
    rng,
    previousChoice,
    customTwist,
    episodeContext,
  } = params;

  const [lead, ally, villain] = cast;
  const locations = LOCATIONS_BY_BIOME[theme.biome];
  const locationBase = locations[(sceneNumber - 1) % locations.length];
  const location = `${worldSetting} — ${locationBase}`;
  const isEnding = sceneNumber >= totalScenes;

  const actTitles = [
    'ACT I · THE INCITING SIGNAL',
    'ACT II · FRACTURED ALLEGIANCES',
    'ACT III · THE POINT OF NO RETURN',
    'FINALE · THE PERSONALIZED RECKONING',
  ];
  const actTitle = episodeContext
    ? `EP ${episodeContext.episodeNumber} · SCENE ${sceneNumber} · ${episodeContext.episodeTitle.toUpperCase()}`
    : actTitles[Math.min(sceneNumber - 1, actTitles.length - 1)];

  const tension = clamp(
    38 + sceneNumber * 15 + (mood.intensity - 50) * 0.45 + (mood.atmosphere - 50) * 0.25,
    25,
    98
  );

  const timeOfDays = ['02:14 AM · Rainlight', 'Twilight Eclipse', 'Midnight Meridian', 'Pre-Dawn Golden Haze'];
  const timeOfDay = timeOfDays[(sceneNumber - 1) % timeOfDays.length];

  const cameraDescriptions = [
    `Anamorphic 2.39:1 slow push-in across ${locationBase.toLowerCase()}, bathed in ${theme.lighting.replace('_', ' ')} luminescence.`,
    `Sweeping orbital crane shot tracking ${lead.name} as ${theme.weather.replace('_', ' ')} drifts through volumetric light shafts.`,
    `Intimate chiaroscuro close-up; reflections shimmer across dark glass while tension spikes to ${tension}%.`,
    `Dramatic wide tableau framing the final confrontation beneath ${worldSetting}'s shifting sky.`,
  ];

  const beats: DialogueBeat[] = [];

  if (sceneNumber === 1) {
    const openingContext = episodeContext?.previouslyOn?.length
      ? `Previously in ${title}: ${episodeContext.previouslyOn[0]} Now, the echoes converge in ${worldSetting}.`
      : `The camera glides through ${worldSetting}. Synthesized exclusively for ${user.name}'s ${mood.presetLabel.toLowerCase()} frequency, the air hums with unspoken danger around ${artifact}.`;

    beats.push(
      {
        id: `s${sceneNumber}-b1`,
        speaker: 'NARRATOR',
        accentColor: theme.primaryColor,
        line: openingContext,
        emotion: mood.reality > 60 ? 'awe' : 'enigmatic',
        cameraCue: 'wide',
      },
      {
        id: `s${sceneNumber}-b2`,
        speaker: ally.name,
        speakerRole: ally.role,
        accentColor: ally.accentColor,
        line: ally.isCallback
          ? `"I swore I wouldn't see you again after ${ally.callbackOrigin} — yet here we are, chasing ${artifact} while ${villain.name} locks down the entire grid."`
          : `"Don't look at the cameras. ${villain.name} already knows ${artifact} woke up inside ${worldSetting}, and every second we wait, our exit window collapses."`,
        emotion: 'whisper',
        cameraCue: 'closeup',
      },
      {
        id: `s${sceneNumber}-b3`,
        speaker: lead.name,
        speakerRole: lead.role,
        accentColor: lead.accentColor,
        line:
          mood.emotion > 62
            ? `"If we walk away tonight, nobody left in ${worldSetting} gets a tomorrow. Hand me the frequency key — we finish what started."`
            : `"Let ${villain.name} watch. Every system has a blind spot, and tonight we turn their own architecture inside out."`,
        emotion: mood.intensity > 60 ? 'defiant' : 'tense',
        cameraCue: 'push_in',
      },
      {
        id: `s${sceneNumber}-b4`,
        speaker: villain.name,
        speakerRole: villain.role,
        accentColor: villain.accentColor,
        line: `A holographic transmission fractures the air: "Impressive, ${lead.name}. You stepped onto my chessboard thinking this was your story. Make your first move."`,
        emotion: 'enigmatic',
        cameraCue: 'shake',
      }
    );
  } else if (customTwist && customTwist.trim().length > 0) {
    const cleanTwist = customTwist.trim();
    beats.push(
      {
        id: `s${sceneNumber}-b1`,
        speaker: 'NARRATOR',
        accentColor: theme.accentColor,
        line: `REALITY REWRITE ENGAGED — obeying your Live Director directive ("${cleanTwist}"), the camera whips across ${locationBase} as the timeline fractures in real time.`,
        emotion: 'awe',
        cameraCue: 'shake',
      },
      {
        id: `s${sceneNumber}-b2`,
        speaker: ally.name,
        speakerRole: ally.role,
        accentColor: ally.accentColor,
        line: `"Wait—did you just feel that shift? Everything we predicted just collapsed because of '${cleanTwist}'. Our entire plan has to mutate right now!"`,
        emotion: 'tense',
        cameraCue: 'closeup',
      },
      {
        id: `s${sceneNumber}-b3`,
        speaker: villain.name,
        speakerRole: villain.role,
        accentColor: villain.accentColor,
        line: `"Impossible... that variable wasn't in any simulation of ${worldSetting}! Who is rewriting the rules from behind the curtain?"`,
        emotion: 'defiant',
        cameraCue: 'push_in',
      },
      {
        id: `s${sceneNumber}-b4`,
        speaker: lead.name,
        speakerRole: lead.role,
        accentColor: lead.accentColor,
        line: `"No more scripts written by you, ${villain.name}. With ${artifact} humming in my hands, this story belongs to us now."`,
        emotion: isEnding ? 'awe' : 'defiant',
        cameraCue: 'wide',
      }
    );
  } else if (isEnding) {
    beats.push(
      {
        id: `s${sceneNumber}-b1`,
        speaker: 'NARRATOR',
        accentColor: theme.primaryColor,
        line: `Following your decisive move ("${previousChoice || 'the final gambit'}"), ${locationBase} erupts in ${theme.lighting.replace('_', ' ')} light as ${artifact} reaches harmonic resonance.`,
        emotion: 'awe',
        cameraCue: 'wide',
      },
      {
        id: `s${sceneNumber}-b2`,
        speaker: villain.name,
        speakerRole: villain.role,
        accentColor: villain.accentColor,
        line: `"You didn't just outmaneuver me, ${lead.name} — you changed what ${worldSetting} believes is possible. Even if you take ${artifact}, remember the price of rewriting fate."`,
        emotion: 'tense',
        cameraCue: 'closeup',
      },
      {
        id: `s${sceneNumber}-b3`,
        speaker: ally.name,
        speakerRole: ally.role,
        accentColor: ally.accentColor,
        line:
          ally.trust >= 60
            ? `"We actually made it through. Look out at the skyline — every frequency is singing back to us. Wherever the next chapter leads, count me in."`
            : `"You pulled it off — on your own ruthless terms. I'm not sure if I fear you or admire you, ${lead.name}, but I'll never forget tonight."`,
        emotion: ally.trust >= 60 ? 'tender' : 'enigmatic',
        cameraCue: 'push_in',
      },
      {
        id: `s${sceneNumber}-b4`,
        speaker: lead.name,
        speakerRole: lead.role,
        accentColor: lead.accentColor,
        line: `"This wasn't just an escape. It was a signal. Let whoever watches from the shadows know — our timeline is no longer for sale."`,
        emotion: 'awe',
        cameraCue: 'wide',
      }
    );
  } else {
    beats.push(
      {
        id: `s${sceneNumber}-b1`,
        speaker: 'NARRATOR',
        accentColor: theme.primaryColor,
        line: `Consequence ripples across ${worldSetting}: after choosing to "${previousChoice || 'push deeper'}", the atmosphere tightens inside ${locationBase}.`,
        emotion: 'tense',
        cameraCue: 'pan',
      },
      {
        id: `s${sceneNumber}-b2`,
        speaker: ally.name,
        speakerRole: ally.role,
        accentColor: ally.accentColor,
        line:
          mood.emotion > 58
            ? `"That move just saved lives, even if it exposed our location. Tell me honestly — are you protecting ${artifact}, or are you protecting the memory attached to it?"`
            : `"Clever gambit. We bypassed ${villain.name}'s inner firewall, but the encrypted logs reveal a twist: ${artifact} is synced directly to your biometric signature."`,
        emotion: mood.emotion > 58 ? 'tender' : 'whisper',
        cameraCue: 'closeup',
      },
      {
        id: `s${sceneNumber}-b3`,
        speaker: villain.name,
        speakerRole: villain.role,
        accentColor: villain.accentColor,
        line: `Footsteps echo through the ${theme.weather.replace('_', ' ')}. "${lead.name}, surrender the signal and ${ally.name} walks free. Refuse, and watch ${worldSetting} dissolve into static."`,
        emotion: 'tense',
        cameraCue: 'push_in',
      },
      {
        id: `s${sceneNumber}-b4`,
        speaker: lead.name,
        speakerRole: lead.role,
        accentColor: lead.accentColor,
        line: `"Every door you close just reveals a higher ledge. Look closely at ${artifact} — the countdown isn't yours anymore."`,
        emotion: 'defiant',
        cameraCue: 'shake',
      }
    );
  }

  const choiceTemplates: SceneChoice[][] = [
    [
      {
        id: `s${sceneNumber}-c1`,
        label: `Overload ${artifact} and shatter ${villain.name}'s lockdown`,
        sublabel: 'High-stakes kinetic breach — escalates tension & adrenaline',
        vectorTag: 'KINETIC +Adrenaline',
        tone: 'defiant',
        dnaDelta: { adrenaline: 5, noir: 2 },
        trustDelta: { characterName: ally.name, delta: 6 },
      },
      {
        id: `s${sceneNumber}-c2`,
        label: `Shield ${ally.name} and reveal the hidden truth behind the signal`,
        sublabel: 'Deepens emotional bond & unlocks a secret confession',
        vectorTag: 'INTIMATE +Heart',
        tone: 'empathetic',
        dnaDelta: { heart: 6, wonder: 2 },
        trustDelta: { characterName: ally.name, delta: 14 },
      },
      {
        id: `s${sceneNumber}-c3`,
        label: `Bend the simulation rules and step into the mirrored timeline`,
        sublabel: 'Surreal reality-bending twist that destabilizes the enemy',
        vectorTag: 'SURREAL +Surrealism',
        tone: 'surreal',
        dnaDelta: { surrealism: 6, wonder: 4 },
        trustDelta: { characterName: villain.name, delta: -10 },
      },
    ],
    [
      {
        id: `s${sceneNumber}-c1`,
        label: `Out-bluff ${villain.name} with a false extraction cipher`,
        sublabel: 'Ice-cold tactical play — flips the adversary’s own trap',
        vectorTag: 'TACTICAL +Strategy',
        tone: 'tactical',
        dnaDelta: { strategy: 6, noir: 3 },
        trustDelta: { characterName: ally.name, delta: 8 },
      },
      {
        id: `s${sceneNumber}-c2`,
        label: `Launch a midnight rooftop escape through the ${theme.weather.replace('_', ' ')}`,
        sublabel: 'Pure cinema momentum with dynamic camera acceleration',
        vectorTag: 'DEFIANT +Adrenaline',
        tone: 'defiant',
        dnaDelta: { adrenaline: 6, heart: 1 },
        trustDelta: { characterName: ally.name, delta: 5 },
      },
      {
        id: `s${sceneNumber}-c3`,
        label: `Merge your consciousness with ${artifact} to rewrite the city's memory`,
        sublabel: 'High-concept transcendence — permanently alters world lore',
        vectorTag: 'COSMIC +Wonder',
        tone: 'surreal',
        dnaDelta: { wonder: 6, surrealism: 5 },
        trustDelta: { characterName: ally.name, delta: 10 },
      },
    ],
  ];

  const chosenPool = pick(rng, choiceTemplates);
  const endingTitles = [
    'Ending · The Sovereign Frequency',
    'Ending · Dawn Over the Unwritten City',
    'Ending · The Mirror Beyond Static',
    'Ending · Echoes Remembered Forever',
  ];

  return {
    id: `scene-${sceneNumber}-${crypto.randomBytes(3).toString('hex')}`,
    sceneNumber,
    actTitle,
    location,
    timeOfDay,
    visualCue: cameraDescriptions[Math.min(sceneNumber - 1, cameraDescriptions.length - 1)],
    tension,
    directorNote: customTwist
      ? `Live Director Override applied: "${customTwist}" — scene visuals, dialogue & soundtrack adapted in real time.`
      : previousChoice
        ? `Branched dynamically from your decision: "${previousChoice}".`
        : `Synthesized live from ${user.name}'s Taste DNA and ${mood.presetLabel} mood matrix.`,
    beats,
    choices: isEnding ? [] : chosenPool,
    isEnding,
    endingTitle: isEnding ? pick(rng, endingTitles) : undefined,
    endingSummary: isEnding
      ? `Unique Finale unlocked exclusively for ${user.name}. Your choices reshaped ${worldSetting}, evolved your Taste DNA, and saved ${ally.name} into your permanent Cross-Media Memory for future movies, series, and games.`
      : undefined,
  };
}

export function generateInteractiveMovie(
  user: UserProfile,
  mood: MoodState,
  prompt?: string
): Creation {
  const { dnaFingerprint, uniquenessHash, seedKey } = mintDnaFingerprint(user.id, 'movie', mood, prompt);
  const rng = createSeededRng(seedKey);
  const hints = extractPromptKeywords(prompt);
  const visualTheme = synthesizeVisualTheme(user.tasteDna, mood, rng, prompt);

  const titleAdj = pick(rng, TITLE_ADJECTIVES[visualTheme.biome]);
  const titleNoun = pick(rng, TITLE_NOUNS[visualTheme.biome]);
  const title = hints.cityOrSetting
    ? `${titleAdj} ${hints.cityOrSetting}`
    : `${titleAdj} ${titleNoun}`;

  const worldSetting =
    hints.cityOrSetting ||
    pick(rng, [
      'Neo-Veridia',
      'Sector-9 Kyoto',
      'The Solaris Meridian',
      'New Alhambra',
      'Aether Prime',
      'Onyx Harbor',
    ]);

  const artifact = pick(rng, ARTIFACTS);
  const genre =
    hints.genreHint ||
    (mood.atmosphere > 68
      ? 'Interactive Neo-Noir Sci-Fi'
      : mood.reality > 68
        ? 'Surreal Mind-Bending Cinema'
        : mood.intensity > 68
          ? 'Kinetic Cyber-Thriller'
          : 'Atmospheric Poetic Sci-Fi');

  const { cast, callbacks } = buildCastForUser(user, visualTheme, rng, worldSetting);

  if (user.tasteDna.signatureMotifs.length > 0) {
    callbacks.push(`Wove your signature Taste DNA motif: "${pick(rng, user.tasteDna.signatureMotifs)}"`);
  }

  const openingScene = synthesizeScene({
    sceneNumber: 1,
    totalScenes: 4,
    title,
    worldSetting,
    artifact,
    theme: visualTheme,
    cast,
    mood,
    user,
    rng,
  });

  const now = new Date().toISOString();

  return {
    id: `cre-${crypto.randomBytes(6).toString('hex')}`,
    userId: user.id,
    dnaFingerprint,
    medium: 'movie',
    title,
    tagline: `Every frame bent to ${user.name}'s pulse — one choice rewrites ${worldSetting}.`,
    logline: hints.customSubject
      ? `Inspired by your vision ("${hints.customSubject}"), ${cast[0].name} and ${cast[1].name} collide with ${cast[2].name} over ${artifact} in ${worldSetting} — an interactive feature film that exists for you alone.`
      : `In the ${visualTheme.lighting.replace('_', ' ')} shadows of ${worldSetting}, ${cast[0].name} joins ${cast[1].name} to outwit ${cast[2].name} before ${artifact} erases their reality.`,
    genre,
    durationLabel: 'Interactive Feature · 4 Dynamic Acts',
    matchScore: computeMatchScore(user, mood),
    moodSnapshot: { ...mood, customPrompt: prompt || mood.customPrompt },
    visualTheme,
    cast,
    worldLore: `${worldSetting} pulses under ${visualTheme.weather.replace('_', ' ')} and ${visualTheme.musicScale} harmonies. At its heart lies ${artifact} — a relic whose allegiance shifts with every decision you make.`,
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
    scenes: [openingScene],
    choicesHistory: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function continueMovieScene(
  creation: Creation,
  user: UserProfile,
  choiceLabel: string,
  customTwist: string | undefined,
  mood: MoodState
): CinemaScene {
  const existing = creation.scenes || [];
  const nextNumber = existing.length + 1;
  const rng = createSeededRng(`${creation.dnaFingerprint}::scene-${nextNumber}::${choiceLabel}::${customTwist || ''}::${Date.now()}`);

  const artifact = pick(rng, ARTIFACTS);
  const worldSetting = creation.worldLore.split(' pulses')[0] || creation.title;

  return synthesizeScene({
    sceneNumber: nextNumber,
    totalScenes: 4,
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
  });
}

export function pickStarterTitles(rng: () => number, count: number): string[] {
  return pickDistinct(rng, ARTIFACTS, count);
}
