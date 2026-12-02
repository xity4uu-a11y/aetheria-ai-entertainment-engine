import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clapperboard,
  Dna,
  FastForward,
  Fingerprint,
  Heart,
  Layers,
  Lock,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Tv,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { CinemaScene, Creation, MoodState, SceneChoice } from '../types';
import { CinemaCanvas } from './CinemaCanvas';
import { soundEngine } from '../audio/soundEngine';

interface CinemaPlayerProps {
  creation: Creation;
  voiceDefault: boolean;
  scoreDefault: boolean;
  onBack: () => void;
  onAdvance: (payload: {
    choiceId?: string;
    customTwist?: string;
    moodOverride?: Partial<MoodState>;
    episodeNumber?: number;
  }) => Promise<void>;
  onSwitchEpisode: (episodeNumber: number) => Promise<void>;
  onCreateNextFromMood: (medium: 'movie' | 'series' | 'game') => void;
}

export const CinemaPlayer: React.FC<CinemaPlayerProps> = ({
  creation,
  voiceDefault,
  scoreDefault,
  onBack,
  onAdvance,
  onSwitchEpisode,
  onCreateNextFromMood,
}) => {
  const isSeries = creation.medium === 'series' && Boolean(creation.episodes?.length);
  const activeEpisode = useMemo(() => {
    if (!isSeries || !creation.episodes) return null;
    return (
      creation.episodes.find((e) => e.episodeNumber === (creation.activeEpisodeNumber || 1)) ||
      creation.episodes[0]
    );
  }, [isSeries, creation.episodes, creation.activeEpisodeNumber]);

  const scenesList: CinemaScene[] = isSeries ? activeEpisode?.scenes || [] : creation.scenes || [];
  const [sceneIdx, setSceneIdx] = useState(Math.max(0, scenesList.length - 1));
  const [beatIdx, setBeatIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [scoreEnabled, setScoreEnabled] = useState(scoreDefault);
  const [voiceEnabled, setVoiceEnabled] = useState(voiceDefault);
  const [isGeneratingNext, setIsGeneratingNext] = useState(false);

  // Live Director Console state
  const [directorTwist, setDirectorTwist] = useState('');
  const [liveTensionMood, setLiveTensionMood] = useState(creation.moodSnapshot.intensity);
  const [liveSurrealMood, setLiveSurrealMood] = useState(creation.moodSnapshot.reality);
  const [showDnaDrawer, setShowDnaDrawer] = useState(false);

  // Jump cleanly to newest generated scene whenever scenesList grows or episode switches
  useEffect(() => {
    setSceneIdx(Math.max(0, scenesList.length - 1));
    setBeatIdx(0);
    setIsPlaying(true);
  }, [scenesList.length, activeEpisode?.episodeNumber, creation.id]);

  const activeScene = scenesList[sceneIdx] || scenesList[0];
  const activeBeat = activeScene?.beats[beatIdx];
  const isAtSceneClimax = activeScene ? beatIdx >= activeScene.beats.length - 1 : false;
  const isLatestScene = sceneIdx === scenesList.length - 1;

  // Adaptive Web Audio score synced to current scene tension & visual theme
  useEffect(() => {
    if (!activeScene) return;
    if (scoreEnabled) {
      soundEngine.startAdaptiveScore(
        creation.visualTheme.musicScale,
        creation.visualTheme.tempoBpm + Math.round((liveTensionMood - 50) * 0.25),
        Math.max(activeScene.tension, liveTensionMood)
      );
    } else {
      soundEngine.stopAdaptiveScore();
    }
    return () => {
      soundEngine.stopAdaptiveScore();
    };
  }, [scoreEnabled, creation.visualTheme.musicScale, creation.visualTheme.tempoBpm, activeScene?.id, liveTensionMood]);

  // Speak current dialogue beat when voice narration is enabled
  useEffect(() => {
    if (!voiceEnabled || !activeBeat || !isPlaying) {
      soundEngine.stopSpeech();
      return;
    }
    const speakerMember = creation.cast.find(
      (c) => c.name.toLowerCase() === activeBeat.speaker.toLowerCase()
    );
    soundEngine.speakLine(
      activeBeat.line,
      speakerMember?.voicePitch ?? 0.96,
      speakerMember?.voiceRate ?? 1.0
    );
    return () => soundEngine.stopSpeech();
  }, [voiceEnabled, activeBeat?.id, isPlaying]);

  // Auto-advance dialogue beats while playing
  useEffect(() => {
    if (!isPlaying || !activeScene || isAtSceneClimax) return;
    const ms = Math.max(4200, Math.min(7200, (activeBeat?.line.length || 60) * 48));
    const timer = window.setTimeout(() => {
      setBeatIdx((prev) => Math.min(prev + 1, activeScene.beats.length - 1));
    }, ms);
    return () => window.clearTimeout(timer);
  }, [isPlaying, beatIdx, activeScene?.id, isAtSceneClimax, activeBeat?.line.length]);

  const handleChoose = async (choice: SceneChoice) => {
    if (isGeneratingNext) return;
    soundEngine.playSfx('choice');
    soundEngine.stopSpeech();
    setIsGeneratingNext(true);
    try {
      await onAdvance({
        choiceId: choice.id,
        moodOverride: {
          intensity: liveTensionMood,
          reality: liveSurrealMood,
        },
        episodeNumber: activeEpisode?.episodeNumber,
      });
    } finally {
      setIsGeneratingNext(false);
    }
  };

  const handleDirectorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directorTwist.trim() || isGeneratingNext) return;
    soundEngine.playSfx('nova');
    soundEngine.stopSpeech();
    setIsGeneratingNext(true);
    const twist = directorTwist.trim();
    setDirectorTwist('');
    try {
      await onAdvance({
        customTwist: twist,
        moodOverride: {
          intensity: liveTensionMood,
          reality: liveSurrealMood,
        },
        episodeNumber: activeEpisode?.episodeNumber,
      });
    } finally {
      setIsGeneratingNext(false);
    }
  };

  if (!activeScene) return null;

  const nextUnlockedEpisode =
    isSeries && creation.episodes && activeEpisode
      ? creation.episodes.find(
          (ep) => ep.episodeNumber === activeEpisode.episodeNumber + 1 && ep.status !== 'locked'
        )
      : null;

  return (
    <div className="min-h-screen pb-16">
      {/* Top Theater Control Header */}
      <div className="sticky top-0 z-30 border-b border-white/10 bg-[#05060b]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                soundEngine.stopAdaptiveScore();
                soundEngine.stopSpeech();
                onBack();
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-zinc-200 transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Library</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] font-mono-code uppercase tracking-widest px-2 py-0.5 rounded-full border"
                  style={{
                    color: creation.visualTheme.primaryColor,
                    borderColor: `${creation.visualTheme.primaryColor}44`,
                    backgroundColor: `${creation.visualTheme.primaryColor}14`,
                  }}
                >
                  {isSeries ? `S1 · EP ${activeEpisode?.episodeNumber}` : 'INTERACTIVE CINEMA'}
                </span>
                <h1 className="font-display font-bold text-base sm:text-lg truncate text-white">
                  {creation.title}
                </h1>
              </div>
              <p className="text-xs text-zinc-400 truncate">
                {activeScene.actTitle} · {activeScene.location}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setScoreEnabled((v) => !v)}
              title="Toggle Adaptive Procedural Film Score"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                scoreEnabled
                  ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {scoreEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">Score</span>
            </button>

            <button
              onClick={() => setVoiceEnabled((v) => !v)}
              title="Toggle AI Voice Narration"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                voiceEnabled
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {voiceEnabled ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">Voice</span>
            </button>

            <button
              onClick={() => setShowDnaDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono-code bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 transition cursor-pointer"
            >
              <Fingerprint className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden lg:inline">{creation.dnaFingerprint}</span>
              <span className="lg:hidden">DNA</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MAIN WIDESCREEN CINEMA STAGE */}
        <div className="lg:col-span-8 space-y-5">
          {/* Dynamic "Previously On..." Banner for Web-Series Episodes 2+ */}
          {isSeries && activeEpisode && activeEpisode.previouslyOn.length > 0 && activeEpisode.episodeNumber > 1 && (
            <div className="glass-panel rounded-2xl p-4 border-l-2 border-l-cyan-400">
              <div className="flex items-center gap-2 text-xs font-mono-code uppercase tracking-widest text-cyan-300 mb-2">
                <Tv className="w-3.5 h-3.5" />
                Previously On {creation.title} (Generated from Your Exact Choices)
              </div>
              <ul className="space-y-1 text-sm text-zinc-300">
                {activeEpisode.previouslyOn.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-cyan-400 mt-0.5">•</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 2.39:1 Procedural Cinema Canvas Container */}
          <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-black aspect-[16/9] sm:aspect-[21/10]">
            <CinemaCanvas
              theme={creation.visualTheme}
              tension={Math.max(activeScene.tension, liveTensionMood)}
              activeBeat={activeBeat}
              cast={creation.cast}
              isPlaying={isPlaying}
              sceneKey={`${creation.id}-${activeScene.id}`}
            />

            {/* Vignette + Top Telemetry Overlay */}
            <div className="pointer-events-none absolute inset-0 cinema-vignette" />
            <div className="absolute top-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono-code text-zinc-300/90">
              <div className="flex items-center gap-2 bg-black/55 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>LIVE RENDER · {creation.visualTheme.biome.replace('_', ' ').toUpperCase()}</span>
              </div>
              <div className="hidden sm:flex items-center gap-2 bg-black/55 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                <Music className="w-3 h-3 text-violet-400" />
                <span>
                  {creation.visualTheme.musicScale.toUpperCase()} · {creation.visualTheme.tempoBpm} BPM · TENSION{' '}
                  {activeScene.tension}%
                </span>
              </div>
            </div>

            {/* Live Cinema Subtitle Overlay */}
            {activeBeat && (
              <div className="absolute bottom-5 left-4 right-4 sm:left-8 sm:right-8">
                <div className="bg-black/75 backdrop-blur-xl border border-white/15 rounded-2xl p-4 sm:p-5 shadow-2xl">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: activeBeat.accentColor }}
                      />
                      <span
                        className="text-xs font-mono-code font-semibold tracking-wider uppercase"
                        style={{ color: activeBeat.accentColor }}
                      >
                        {activeBeat.speaker}
                      </span>
                      {activeBeat.speakerRole && (
                        <span className="text-[11px] text-zinc-400 hidden sm:inline">
                          · {activeBeat.speakerRole}
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-mono-code text-zinc-500 uppercase">
                      Beat {beatIdx + 1}/{activeScene.beats.length} · {activeBeat.emotion}
                    </span>
                  </div>
                  <p className="text-sm sm:text-base md:text-lg leading-relaxed text-zinc-50 font-normal">
                    {activeBeat.line}
                  </p>
                </div>
              </div>
            )}

            {/* Generating Next Scene Overlay */}
            {isGeneratingNext && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center gap-3 z-20">
                <div className="w-12 h-12 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
                <p className="font-display text-lg font-bold text-white">
                  Synthesizing Next Scene in Real Time...
                </p>
                <p className="text-xs font-mono-code text-cyan-300">
                  Weaving your choice + Taste DNA + soundtrack modulation
                </p>
              </div>
            )}
          </div>

          {/* Playback & Scene Transport Controls */}
          <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-black font-semibold text-xs hover:bg-zinc-200 transition cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? 'Pause' : 'Resume'}
              </button>
              <button
                onClick={() => setBeatIdx((b) => Math.max(0, b - 1))}
                disabled={beatIdx === 0}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-zinc-200 border border-white/10 transition cursor-pointer"
                title="Previous dialogue beat"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => setBeatIdx((b) => Math.min(activeScene.beats.length - 1, b + 1))}
                disabled={isAtSceneClimax}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-zinc-200 text-xs border border-white/10 transition cursor-pointer"
              >
                <span>Next Beat</span>
                <FastForward className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Scene Timeline Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {scenesList.map((sc, i) => (
                <button
                  key={sc.id}
                  onClick={() => {
                    setSceneIdx(i);
                    setBeatIdx(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono-code border transition cursor-pointer ${
                    i === sceneIdx
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  Act {sc.sceneNumber}
                </button>
              ))}
            </div>
          </div>

          {/* Director Cinematography Note */}
          {activeScene.directorNote && (
            <div className="flex items-center gap-2.5 text-xs text-zinc-300 bg-white/[0.03] border border-white/10 rounded-xl px-4 py-2.5">
              <Clapperboard className="w-4 h-4 text-violet-400 shrink-0" />
              <span>
                <strong className="text-white">AI Director:</strong> {activeScene.directorNote}{' '}
                <span className="text-zinc-400">({activeScene.visualCue})</span>
              </span>
            </div>
          )}

          {/* INTERACTIVE BRANCHING CHOICES OR FINALE CARD */}
          {isLatestScene && !activeScene.isEnding && (
            <div className="glass-panel rounded-2xl p-5 space-y-4 border border-cyan-400/20">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-cyan-400" />
                    Shape What Happens Next — Real-Time Branching
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Every choice immediately synthesizes the next scene, shifts character trust, and evolves your Taste DNA.
                  </p>
                </div>
                {!isAtSceneClimax && (
                  <button
                    onClick={() => setBeatIdx(activeScene.beats.length - 1)}
                    className="text-xs text-cyan-300 hover:text-cyan-200 underline cursor-pointer shrink-0"
                  >
                    Skip to climax
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {activeScene.choices.map((choice) => (
                  <button
                    key={choice.id}
                    disabled={isGeneratingNext}
                    onClick={() => handleChoose(choice)}
                    className="group text-left p-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-cyan-400/50 transition flex flex-col justify-between gap-3 cursor-pointer disabled:opacity-50"
                  >
                    <div className="space-y-1.5">
                      <span className="inline-block text-[10px] font-mono-code uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-cyan-300">
                        {choice.vectorTag}
                      </span>
                      <p className="text-sm font-semibold text-white group-hover:text-cyan-200 leading-snug">
                        {choice.label}
                      </p>
                      <p className="text-xs text-zinc-400 leading-relaxed">{choice.sublabel}</p>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono-code text-zinc-400 group-hover:text-white pt-1 border-t border-white/5">
                      <span>Execute Branch</span>
                      <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                ))}
              </div>

              {/* LIVE DIRECTOR OVERRIDE CONSOLE */}
              <form
                onSubmit={handleDirectorSubmit}
                className="pt-3 border-t border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <label className="text-xs font-mono-code uppercase tracking-wider text-violet-300 flex items-center gap-1.5">
                    <Wand2 className="w-3.5 h-3.5" />
                    Live Director Override — Rewrite the Plot Yourself
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    Type any twist & the engine mutates live
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={directorTwist}
                    onChange={(e) => setDirectorTwist(e.target.value)}
                    placeholder='e.g. "Make the ally reveal they are my future self" or "Trigger a city-wide blackout"'
                    className="flex-1 bg-black/50 border border-white/15 focus:border-violet-400/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!directorTwist.trim() || isGeneratingNext}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 hover:brightness-110 disabled:opacity-40 text-white font-semibold text-sm transition cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span>Direct Twist</span>
                  </button>
                </div>

                {/* Live Mood Steering Dials */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono-code text-zinc-400">
                      <span>LIVE TENSION & PACE</span>
                      <span className="text-cyan-300">{liveTensionMood}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={liveTensionMood}
                      onChange={(e) => setLiveTensionMood(Number(e.target.value))}
                      className="mood-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono-code text-zinc-400">
                      <span>SURREALISM & TWIST FACTOR</span>
                      <span className="text-violet-300">{liveSurrealMood}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={liveSurrealMood}
                      onChange={(e) => setLiveSurrealMood(Number(e.target.value))}
                      className="mood-slider"
                    />
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* FINALE / EPISODE COMPLETION CARD */}
          {activeScene.isEnding && (
            <div className="glass-panel rounded-2xl p-6 border border-emerald-400/30 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-code uppercase tracking-widest text-emerald-300 mb-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {isSeries ? `Episode ${activeEpisode?.episodeNumber} Complete` : '100% Unique Finale Unlocked'}
                  </span>
                  <h2 className="font-display text-2xl font-bold text-white">
                    {activeScene.endingTitle || 'Finale · Your Personal Canon'}
                  </h2>
                </div>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed">{activeScene.endingSummary}</p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {nextUnlockedEpisode && (
                  <button
                    onClick={() => onSwitchEpisode(nextUnlockedEpisode.episodeNumber)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-semibold text-sm hover:brightness-110 transition cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    <span>
                      Binge Episode {nextUnlockedEpisode.episodeNumber}: {nextUnlockedEpisode.title}
                    </span>
                  </button>
                )}
                <button
                  onClick={() => onCreateNextFromMood('game')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-white transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Spawn Playable Spin-Off Game From This World</span>
                </button>
                <button
                  onClick={onBack}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-zinc-300 transition cursor-pointer"
                >
                  Back to Personal Feed
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR: CAST RELATIONSHIPS, WEB-SERIES EPISODE GUIDE & DNA PROOF */}
        <div className="lg:col-span-4 space-y-5">
          {/* Web-Series Season Episode Guide */}
          {isSeries && creation.episodes && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  Season 1 · Adaptive Episodes
                </h3>
                <span className="text-[11px] font-mono-code text-zinc-400">
                  {creation.episodes.filter((e) => e.status === 'completed').length}/{creation.episodes.length} Done
                </span>
              </div>
              <div className="space-y-2">
                {creation.episodes.map((ep) => {
                  const isCurrent = ep.episodeNumber === activeEpisode?.episodeNumber;
                  const locked = ep.status === 'locked';
                  return (
                    <button
                      key={ep.episodeNumber}
                      disabled={locked}
                      onClick={() => onSwitchEpisode(ep.episodeNumber)}
                      className={`w-full text-left p-3 rounded-xl border transition flex items-start justify-between gap-2 ${
                        isCurrent
                          ? 'bg-cyan-500/15 border-cyan-400/50'
                          : locked
                            ? 'bg-white/[0.02] border-white/5 opacity-55 cursor-not-allowed'
                            : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono-code text-cyan-300">
                            EP 0{ep.episodeNumber}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">{ep.title}</span>
                        </div>
                        <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5">{ep.synopsis}</p>
                      </div>
                      <div className="shrink-0 mt-0.5">
                        {locked ? (
                          <Lock className="w-3.5 h-3.5 text-zinc-500" />
                        ) : ep.status === 'completed' ? (
                          <span className="text-[10px] font-mono-code text-emerald-400">DONE</span>
                        ) : (
                          <Play className="w-3.5 h-3.5 text-cyan-300" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dynamic Cast & Live Relationship Trust Meters */}
          <div className="glass-panel rounded-2xl p-5 space-y-3.5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-400" />
              Cast & Live Trust Dynamics
            </h3>
            <div className="space-y-3">
              {creation.cast.map((member) => (
                <div
                  key={member.id}
                  className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: member.accentColor }}
                      />
                      <span className="text-sm font-semibold text-white truncate">{member.name}</span>
                    </div>
                    <span className="text-[11px] font-mono-code text-zinc-400">
                      Trust {member.trust}%
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400">{member.role}</p>
                  <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${member.trust}%`,
                        backgroundColor: member.accentColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 100% Unique Personalization Proof Panel */}
          <div
            className={`glass-panel rounded-2xl p-5 space-y-3 border ${
              showDnaDrawer ? 'border-cyan-400/50 ring-1 ring-cyan-400/30' : 'border-white/10'
            }`}
          >
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white flex items-center gap-2">
              <Dna className="w-4 h-4 text-cyan-400" />
              Why This Exists Only For You
            </h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-zinc-400">Unique Fingerprint</span>
                <span className="font-mono-code text-cyan-300">{creation.dnaFingerprint}</span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-white/5">
                <span className="text-zinc-400">AI Synthesis Engine</span>
                <span className="font-mono-code uppercase text-violet-300">
                  {creation.proof.aiEngine}
                </span>
              </div>
              <div className="py-1">
                <span className="text-zinc-400 block mb-1">Mood Vector Snapshot</span>
                <span className="text-zinc-200">{creation.proof.moodSummary}</span>
              </div>
              {creation.proof.historyCallbacks.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <span className="text-zinc-400 block">Personal Memory & History Woven In:</span>
                  {creation.proof.historyCallbacks.map((cb, idx) => (
                    <div
                      key={idx}
                      className="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5"
                    >
                      {cb}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
