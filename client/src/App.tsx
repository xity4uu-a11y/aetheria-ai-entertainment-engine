import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  Dna,
  Film,
  Fingerprint,
  Gamepad2,
  Play,
  Plus,
  Settings,
  Sliders,
  Sparkles,
  Tv,
  Wand2,
} from 'lucide-react';
import type {
  Creation,
  EngineSettings,
  GameArchetype,
  HistoryEvent,
  Medium,
  MoodState,
  UserProfile,
} from './types';
import { api } from './api';
import { CinemaCanvas } from './components/CinemaCanvas';
import { CinemaPlayer } from './components/CinemaPlayer';
import { GamePlayer } from './components/GamePlayer';
import { CreationCard } from './components/CreationCard';
import { TasteDnaPanel } from './components/TasteDnaPanel';
import { CreateStudioModal } from './components/CreateStudioModal';
import { ProfileModal, SettingsModal } from './components/Modals';

type NavTab = 'all' | 'movie' | 'series' | 'game' | 'dna';

const QUICK_MOODS: Array<{ label: string; mood: MoodState }> = [
  {
    label: 'Late-Night Rain',
    mood: { intensity: 66, atmosphere: 88, reality: 56, emotion: 60, presetLabel: 'Late-Night Rain' },
  },
  {
    label: 'Pure Adrenaline',
    mood: { intensity: 94, atmosphere: 62, reality: 48, emotion: 52, presetLabel: 'Pure Adrenaline' },
  },
  {
    label: 'Cozy Cosmic',
    mood: { intensity: 28, atmosphere: 32, reality: 88, emotion: 84, presetLabel: 'Cozy Cosmic' },
  },
  {
    label: 'Mind-Bending',
    mood: { intensity: 72, atmosphere: 80, reality: 95, emotion: 45, presetLabel: 'Mind-Bending' },
  },
  {
    label: 'Heartfelt',
    mood: { intensity: 42, atmosphere: 48, reality: 62, emotion: 94, presetLabel: 'Heartfelt' },
  },
];

export default function App() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activeUser, setActiveUser] = useState<UserProfile | null>(null);
  const [creations, setCreations] = useState<Creation[]>([]);
  const [history, setHistory] = useState<HistoryEvent[]>([]);
  const [settings, setSettings] = useState<EngineSettings>({
    provider: 'auto',
    hasGeminiKey: false,
    hasOpenAiKey: false,
    geminiModel: 'gemini-2.5-flash',
    openaiModel: 'gpt-4o-mini',
    voiceNarrationDefault: true,
    adaptiveScoreDefault: true,
  });

  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [navTab, setNavTab] = useState<NavTab>('all');
  const [activeCreationId, setActiveCreationId] = useState<string | null>(null);

  // Modals & Dream Bar
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioMedium, setStudioMedium] = useState<Medium>('movie');
  const [studioInitialPrompt, setStudioInitialPrompt] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickMedium, setQuickMedium] = useState<Medium>('movie');
  const [quickGenerating, setQuickGenerating] = useState(false);

  const loadFeedForUser = useCallback(async (userId: string) => {
    const feed = await api.getFeed(userId);
    setActiveUser(feed.user);
    setCreations(feed.creations);
    setHistory(feed.history);
    setUsers((prev) => prev.map((u) => (u.id === feed.user.id ? feed.user : u)));
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [{ users: fetchedUsers }, fetchedSettings] = await Promise.all([
          api.getUsers(),
          api.getSettings(),
        ]);
        if (!mounted) return;
        setUsers(fetchedUsers);
        setSettings(fetchedSettings);
        if (fetchedUsers.length > 0) {
          await loadFeedForUser(fetchedUsers[0].id);
        }
      } catch (err: any) {
        if (mounted) setErrorBanner(err?.message || 'Failed to connect to AETHERIA engine.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadFeedForUser]);

  // Scroll cleanly to top when switching views or launching a movie/series/game
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeCreationId, navTab]);

  // Dynamically mutate global ambient CSS lighting variables to match active user's mood & aura!
  useEffect(() => {
    if (!activeUser) return;
    const root = document.documentElement;
    const m = activeUser.moodState;
    const primary =
      m.intensity > 75
        ? '#fb923c'
        : m.atmosphere > 75
          ? '#00f0ff'
          : m.reality > 75
            ? '#c084fc'
            : activeUser.avatarColor;
    const secondary = m.emotion > 72 ? '#f472b6' : m.atmosphere > 65 ? '#6366f1' : '#38bdf8';
    const accent = m.intensity > 70 ? '#f43f5e' : '#a855f7';
    root.style.setProperty('--mood-primary', primary);
    root.style.setProperty('--mood-secondary', secondary);
    root.style.setProperty('--mood-accent', accent);
  }, [activeUser]);

  const activeCreation = useMemo(
    () => creations.find((c) => c.id === activeCreationId) || null,
    [creations, activeCreationId]
  );

  const heroCreation = useMemo(() => {
    if (!creations.length) return null;
    if (navTab === 'movie' || navTab === 'series' || navTab === 'game') {
      return creations.find((c) => c.medium === navTab) || creations[0];
    }
    return creations[0];
  }, [creations, navTab]);

  const filteredCreations = useMemo(() => {
    if (navTab === 'movie' || navTab === 'series' || navTab === 'game') {
      return creations.filter((c) => c.medium === navTab);
    }
    return creations;
  }, [creations, navTab]);

  const handleGenerate = async (payload: {
    medium: Medium;
    prompt: string;
    mood: MoodState;
    gameArchetype?: GameArchetype;
  }) => {
    if (!activeUser) return;
    setErrorBanner(null);
    const { creation, user } = await api.generateCreation({
      userId: activeUser.id,
      medium: payload.medium,
      prompt: payload.prompt,
      mood: payload.mood,
      gameArchetype: payload.gameArchetype,
    });
    setActiveUser(user);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
    setCreations((prev) => [creation, ...prev]);
    const feed = await api.getFeed(user.id);
    setHistory(feed.history);
    setActiveCreationId(creation.id);
  };

  const handleQuickDreamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser || quickGenerating) return;
    setQuickGenerating(true);
    try {
      await handleGenerate({
        medium: quickMedium,
        prompt: quickPrompt.trim(),
        mood: activeUser.moodState,
      });
      setQuickPrompt('');
    } catch (err: any) {
      setErrorBanner(err?.message || 'Generation failed.');
    } finally {
      setQuickGenerating(false);
    }
  };

  const handleQuickMoodSelect = async (mood: MoodState) => {
    if (!activeUser) return;
    const { user } = await api.updateMood(activeUser.id, mood);
    setActiveUser(user);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
  };

  const handleAdvanceStory = async (payload: {
    choiceId?: string;
    customTwist?: string;
    moodOverride?: Partial<MoodState>;
    episodeNumber?: number;
  }) => {
    if (!activeCreation) return;
    const { creation, user } = await api.advanceStory(activeCreation.id, payload);
    setCreations((prev) => prev.map((c) => (c.id === creation.id ? creation : c)));
    setActiveUser(user);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
    const feed = await api.getFeed(user.id);
    setHistory(feed.history);
  };

  const handleSwitchEpisode = async (episodeNumber: number) => {
    if (!activeCreation) return;
    const { creation } = await api.switchEpisode(activeCreation.id, episodeNumber);
    setCreations((prev) => prev.map((c) => (c.id === creation.id ? creation : c)));
  };

  const handleRecordGameRun = async (payload: {
    score: number;
    victory: boolean;
    durationSec: number;
    playstyle: string;
    chosenUpgradeDna?: string;
  }) => {
    if (!activeCreation) return;
    const { creation, user } = await api.recordGameRun(activeCreation.id, payload);
    setCreations((prev) => prev.map((c) => (c.id === creation.id ? creation : c)));
    setActiveUser(user);
    setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
    const feed = await api.getFeed(user.id);
    setHistory(feed.history);
  };

  const handleDeleteCreation = async (id: string) => {
    await api.deleteCreation(id);
    setCreations((prev) => prev.filter((c) => c.id !== id));
    if (activeCreationId === id) setActiveCreationId(null);
  };

  const handleCreateUser = async (payload: {
    name: string;
    bio: string;
    archetypeTitle: string;
    avatarColor: string;
  }) => {
    const { user } = await api.createUser(payload);
    setUsers((prev) => [...prev, user]);
    setActiveCreationId(null);
    await loadFeedForUser(user.id);
  };

  const handleSelectUser = async (userId: string) => {
    setActiveCreationId(null);
    await loadFeedForUser(userId);
  };

  const handleSaveSettings = async (payload: Record<string, unknown>) => {
    const updated = await api.updateSettings(payload);
    setSettings(updated);
  };

  if (loading) {
    return (
      <div className="min-h-screen aether-ambient-bg flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
        <p className="font-display text-lg font-bold tracking-wide text-white">
          Initializing AETHERIA Neural Entertainment Engine...
        </p>
      </div>
    );
  }

  // FULLSCREEN THEATER VIEW (Interactive Movie / AI Web-Series)
  if (activeCreation && (activeCreation.medium === 'movie' || activeCreation.medium === 'series')) {
    return (
      <div className="min-h-screen aether-ambient-bg text-zinc-100">
        <CinemaPlayer
          creation={activeCreation}
          voiceDefault={settings.voiceNarrationDefault}
          scoreDefault={settings.adaptiveScoreDefault}
          onBack={() => setActiveCreationId(null)}
          onAdvance={handleAdvanceStory}
          onSwitchEpisode={handleSwitchEpisode}
          onCreateNextFromMood={(medium) => {
            setActiveCreationId(null);
            setStudioMedium(medium);
            setStudioInitialPrompt(
              `Spin-off ${medium} continuing the universe of "${activeCreation.title}" featuring ${activeCreation.cast[1]?.name || 'our ally'}`
            );
            setStudioOpen(true);
          }}
        />
      </div>
    );
  }

  // FULLSCREEN PLAYABLE GAME ARCADE VIEW
  if (activeCreation && activeCreation.medium === 'game' && activeCreation.gameSpec) {
    return (
      <div className="min-h-screen aether-ambient-bg text-zinc-100">
        <GamePlayer
          creation={activeCreation}
          scoreDefault={settings.adaptiveScoreDefault}
          onBack={() => setActiveCreationId(null)}
          onRecordRun={handleRecordGameRun}
          onSpawnMovieFromGame={() => {
            setActiveCreationId(null);
            setStudioMedium('movie');
            setStudioInitialPrompt(
              `Interactive cinema adaptation of my battle against ${activeCreation.gameSpec!.nemesisName} in ${activeCreation.gameSpec!.worldTitle}`
            );
            setStudioOpen(true);
          }}
        />
      </div>
    );
  }

  const aiBadgeLabel =
    settings.provider === 'local'
      ? 'Local Neural'
      : settings.hasGeminiKey
        ? 'Gemini Live'
        : settings.hasOpenAiKey
          ? 'OpenAI Live'
          : 'Local Neural';

  return (
    <div className="min-h-screen aether-ambient-bg text-zinc-100 pb-24">
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#05060b]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <button
            onClick={() => setNavTab('all')}
            className="flex items-center gap-2.5 cursor-pointer shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-violet-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-5 h-5 text-black" />
            </div>
            <div className="text-left">
              <span className="font-display font-extrabold text-lg tracking-wider text-white block leading-none">
                AETHERIA
              </span>
              <span className="text-[10px] font-mono-code text-cyan-300/90 uppercase tracking-widest">
                Infinite Personal Cinema & Play
              </span>
            </div>
          </button>

          {/* Center Nav Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-white/[0.04] p-1 rounded-full border border-white/10">
            {(
              [
                { id: 'all', label: 'My Universe', icon: Sparkles },
                { id: 'movie', label: 'Movies', icon: Film },
                { id: 'series', label: 'Web-Series', icon: Tv },
                { id: 'game', label: 'Playable Games', icon: Gamepad2 },
                { id: 'dna', label: 'Taste DNA', icon: Dna },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = navTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setNavTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-white text-black font-semibold shadow'
                      : 'text-zinc-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                setStudioInitialPrompt('');
                setStudioOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 text-black font-display font-bold text-xs hover:brightness-110 transition shadow-lg shadow-cyan-500/20 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Synthesize</span>
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              title="Configure Live AI Engine & Audio"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-300 transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden lg:inline font-mono-code text-[11px]">{aiBadgeLabel}</span>
            </button>

            {activeUser && (
              <button
                onClick={() => setProfileOpen(true)}
                className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/15 transition cursor-pointer"
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center font-display font-bold text-xs text-black"
                  style={{ backgroundColor: activeUser.avatarColor }}
                >
                  {activeUser.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="text-xs font-semibold text-white hidden sm:inline">
                  {activeUser.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Universe' },
              { id: 'movie', label: 'Movies' },
              { id: 'series', label: 'Series' },
              { id: 'game', label: 'Games' },
              { id: 'dna', label: 'Taste DNA' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setNavTab(t.id)}
              className={`px-3 py-1 rounded-full text-xs whitespace-nowrap cursor-pointer ${
                navTab === t.id ? 'bg-white text-black font-semibold' : 'bg-white/5 text-zinc-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {errorBanner && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-sm text-rose-200 flex items-center justify-between">
            <span>{errorBanner}</span>
            <button onClick={() => setErrorBanner(null)} className="text-xs underline cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-8">
        {navTab === 'dna' && activeUser ? (
          <TasteDnaPanel
            user={activeUser}
            history={history}
            totalCreations={creations.length}
          />
        ) : (
          <>
            {/* FULL-BLEED THEATRICAL SPOTLIGHT HERO */}
            {heroCreation && activeUser && (
              <section className="relative rounded-3xl overflow-hidden border border-white/15 shadow-2xl min-h-[380px] sm:min-h-[430px] flex items-end">
                {/* Live Procedural Cinema Backdrop */}
                <div className="absolute inset-0 opacity-75 pointer-events-none">
                  <CinemaCanvas
                    theme={heroCreation.visualTheme}
                    tension={activeUser.moodState.intensity}
                    cast={heroCreation.cast}
                    isPlaying={true}
                    sceneKey={`hero-${heroCreation.id}`}
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-[#05060b] via-[#05060b]/65 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-[#05060b]/92 via-[#05060b]/45 to-transparent" />

                <div className="relative z-10 p-6 sm:p-10 max-w-3xl space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-code uppercase tracking-widest px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200">
                      <Sparkles className="w-3 h-3" />
                      100% Unique · Synthesized Exclusively For {activeUser.name}
                    </span>
                    <span className="text-[11px] font-mono-code px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
                      {heroCreation.matchScore}% DNA Match
                    </span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono-code px-2.5 py-1 rounded-full bg-black/50 border border-white/10 text-zinc-300">
                      <Fingerprint className="w-3 h-3 text-cyan-400" />
                      {heroCreation.dnaFingerprint}
                    </span>
                  </div>

                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.06]">
                    {heroCreation.title}
                  </h1>

                  <p className="text-sm sm:text-base text-zinc-200/95 leading-relaxed max-w-2xl">
                    {heroCreation.logline}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      onClick={() => setActiveCreationId(heroCreation.id)}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-black font-display font-bold text-sm hover:bg-cyan-300 transition shadow-lg cursor-pointer"
                    >
                      {heroCreation.medium === 'game' ? (
                        <>
                          <Gamepad2 className="w-4 h-4" />
                          <span>Play Instant Build</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          <span>Enter Interactive {heroCreation.medium === 'series' ? 'Series' : 'Movie'}</span>
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => {
                        setStudioInitialPrompt('');
                        setStudioMedium('movie');
                        setStudioOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white/10 hover:bg-white/15 backdrop-blur-md border border-white/15 text-sm font-medium text-white transition cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4 text-cyan-300" />
                      <span>Open Mood Matrix Studio</span>
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* INLINE REAL-TIME DREAM BAR & LIVE MOOD TUNER */}
            {activeUser && (
              <section className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4 border border-white/12">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                      <Wand2 className="w-4 h-4 text-cyan-400" />
                      Generate Anything in Real Time
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Describe your mood or story idea — AETHERIA compiles a 1-of-1 Interactive Movie, Web-Series, or Playable Game in seconds.
                    </p>
                  </div>

                  {/* Quick Live Mood Shift Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-mono-code text-zinc-500 mr-1 flex items-center gap-1">
                      <Sliders className="w-3 h-3" /> MOOD:
                    </span>
                    {QUICK_MOODS.map((qm) => {
                      const active = activeUser.moodState.presetLabel === qm.label;
                      return (
                        <button
                          key={qm.label}
                          onClick={() => handleQuickMoodSelect(qm.mood)}
                          className={`text-[11px] px-2.5 py-1 rounded-full border transition cursor-pointer ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                              : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {qm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <form
                  onSubmit={handleQuickDreamSubmit}
                  className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5"
                >
                  <div className="flex items-center gap-1 bg-black/50 p-1 rounded-2xl border border-white/10 shrink-0">
                    {(
                      [
                        { id: 'movie', label: 'Movie', icon: Film },
                        { id: 'series', label: 'Series', icon: Tv },
                        { id: 'game', label: 'Game', icon: Gamepad2 },
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          type="button"
                          key={m.id}
                          onClick={() => setQuickMedium(m.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                            quickMedium === m.id
                              ? 'bg-white text-black font-semibold'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={quickPrompt}
                    onChange={(e) => setQuickPrompt(e.target.value)}
                    placeholder={`e.g. "A rainy cyberpunk heist in Neo-Lahore tailored to ${activeUser.name}'s mood" (or leave empty for pure Taste DNA!)`}
                    className="flex-1 rounded-2xl bg-black/50 border border-white/15 focus:border-cyan-400/60 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none"
                  />

                  <button
                    type="submit"
                    disabled={quickGenerating}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-black font-display font-bold text-sm hover:brightness-110 disabled:opacity-50 transition cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{quickGenerating ? 'Synthesizing...' : 'Generate 1-of-1'}</span>
                  </button>
                </form>
              </section>
            )}

            {/* PERSONALIZED CATALOG GRID */}
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <span className="text-[11px] font-mono-code uppercase tracking-widest text-cyan-300">
                    {activeUser?.name}&apos;s Exclusive Library · Zero Shared Templates
                  </span>
                  <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                    {navTab === 'all'
                      ? 'Your 100% Unique Worlds'
                      : navTab === 'movie'
                        ? 'Your Interactive Movies'
                        : navTab === 'series'
                          ? 'Your Original AI Web-Series'
                          : 'Your Playable Procedural Games'}
                  </h2>
                </div>
                <button
                  onClick={() => setProfileOpen(true)}
                  className="text-xs font-mono-code text-zinc-400 hover:text-cyan-300 transition cursor-pointer"
                >
                  Switch user to compare unique feeds →
                </button>
              </div>

              {filteredCreations.length === 0 ? (
                <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
                  <p className="text-sm text-zinc-300">
                    No {navTab} worlds synthesized yet for {activeUser?.name}.
                  </p>
                  <button
                    onClick={() => {
                      setStudioMedium(navTab === 'movie' || navTab === 'series' || navTab === 'game' ? navTab : 'movie');
                      setStudioOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black font-semibold text-sm cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Synthesize One Now</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {filteredCreations.map((creation) => (
                    <CreationCard
                      key={creation.id}
                      creation={creation}
                      onOpen={(c) => setActiveCreationId(c.id)}
                      onDelete={handleDeleteCreation}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* MODALS */}
      {activeUser && (
        <CreateStudioModal
          open={studioOpen}
          user={activeUser}
          initialMedium={studioMedium}
          initialPrompt={studioInitialPrompt}
          onClose={() => setStudioOpen(false)}
          onGenerate={handleGenerate}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      {activeUser && (
        <ProfileModal
          open={profileOpen}
          users={users}
          activeUserId={activeUser.id}
          onClose={() => setProfileOpen(false)}
          onSelectUser={handleSelectUser}
          onCreateUser={handleCreateUser}
        />
      )}
    </div>
  );
}
