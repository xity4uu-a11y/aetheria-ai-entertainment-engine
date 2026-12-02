import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Film,
  Gamepad2,
  Sliders,
  Sparkles,
  Tv,
  Wand2,
  X,
} from 'lucide-react';
import type { GameArchetype, Medium, MoodState, UserProfile } from '../types';

interface CreateStudioModalProps {
  open: boolean;
  user: UserProfile;
  initialMedium?: Medium;
  initialPrompt?: string;
  onClose: () => void;
  onGenerate: (payload: {
    medium: Medium;
    prompt: string;
    mood: MoodState;
    gameArchetype?: GameArchetype;
  }) => Promise<void>;
}

const MOOD_PRESETS: Array<{ label: string; mood: MoodState }> = [
  {
    label: 'Late-Night Rain',
    mood: { intensity: 64, atmosphere: 88, reality: 56, emotion: 62, presetLabel: 'Late-Night Rain' },
  },
  {
    label: 'Pure Adrenaline',
    mood: { intensity: 94, atmosphere: 62, reality: 48, emotion: 55, presetLabel: 'Pure Adrenaline' },
  },
  {
    label: 'Cozy Cosmic Wonder',
    mood: { intensity: 28, atmosphere: 30, reality: 88, emotion: 82, presetLabel: 'Cozy Cosmic Wonder' },
  },
  {
    label: 'Heartbreak & Healing',
    mood: { intensity: 40, atmosphere: 55, reality: 60, emotion: 95, presetLabel: 'Heartbreak & Healing' },
  },
  {
    label: 'Mind-Bending Mystery',
    mood: { intensity: 72, atmosphere: 82, reality: 92, emotion: 42, presetLabel: 'Mind-Bending Mystery' },
  },
];

const PROMPT_IDEAS: Record<Medium, string[]> = {
  movie: [
    'A rainy cyberpunk heist in Neo-Lahore where an AI informant hides a secret',
    'An emotional sci-fi romance aboard a glass train crossing an eclipsed ocean',
    'A desert twin-sun samurai thriller where every decision changes who survives',
  ],
  series: [
    'A 4-episode neo-noir detective web-series in Tokyo with an unreliable narrator',
    'A surreal bioluminescent deep-sea mystery where memories are currency',
    'A high-stakes cosmic dynasty drama with shocking episode cliffhangers',
  ],
  game: [
    'A fast-paced neon boss-rush arena game synced to my high-adrenaline mood',
    'A midnight cyber-noir stealth vault heist with laser sentinel drones',
    'A dreamy zero-gravity starlight odyssey through a singing nebula',
  ],
};

export const CreateStudioModal: React.FC<CreateStudioModalProps> = ({
  open,
  user,
  initialMedium = 'movie',
  initialPrompt = '',
  onClose,
  onGenerate,
}) => {
  const [medium, setMedium] = useState<Medium>(initialMedium);
  const [prompt, setPrompt] = useState(initialPrompt);
  const [mood, setMood] = useState<MoodState>(user.moodState);
  const [gameArchetype, setGameArchetype] = useState<GameArchetype | 'auto'>('auto');
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [stageIdx, setStageIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setMedium(initialMedium);
      setPrompt(initialPrompt);
      setMood(user.moodState);
      setGameArchetype('auto');
    }
  }, [open, initialMedium, initialPrompt, user.id, user.moodState]);

  if (!open) return null;

  const synthesisStages = [
    `Sampling ${user.name}'s 6-Axis Taste DNA & cross-media memory...`,
    `Composing bespoke ${mood.presetLabel} visual biome & adaptive synth score...`,
    medium === 'game'
      ? 'Compiling 60fps playable HTML5 Canvas engine & adaptive boss AI...'
      : medium === 'series'
        ? 'Writing 4-episode persistent season bible & character trust web...'
        : 'Directing interactive cinema acts & branching consequence graph...',
    'Minting 100% unique cryptographic DNA fingerprint...',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSynthesizing) return;
    setIsSynthesizing(true);
    setStageIdx(0);
    const interval = window.setInterval(() => {
      setStageIdx((s) => Math.min(s + 1, synthesisStages.length - 1));
    }, 360);

    try {
      await onGenerate({
        medium,
        prompt: prompt.trim(),
        mood,
        gameArchetype: medium === 'game' && gameArchetype !== 'auto' ? gameArchetype : undefined,
      });
      onClose();
    } finally {
      window.clearInterval(interval);
      setIsSynthesizing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-4 overflow-y-auto">
      <div className="relative w-full max-w-3xl glass-panel rounded-3xl border border-white/15 shadow-2xl overflow-hidden my-auto">
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center text-black">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Real-Time Neural Synthesis Studio
              </h2>
              <p className="text-xs text-zinc-400">
                Synthesizing 100% unique entertainment exclusively for {user.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Synthesizing Choreography Overlay */}
        {isSynthesizing ? (
          <div className="p-10 text-center space-y-6">
            <div className="relative w-20 h-20 mx-auto">
              <div className="absolute inset-0 rounded-full border-2 border-cyan-400/25 border-t-cyan-400 animate-spin" />
              <div className="absolute inset-2 rounded-full border-2 border-violet-400/25 border-b-violet-400 animate-spin" />
              <div className="absolute inset-0 flex items-center justify-center">
                <Cpu className="w-7 h-7 text-cyan-300 animate-pulse" />
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-2xl font-bold text-white">
                Generating Your 1-of-1 Universe...
              </h3>
              <p className="text-sm font-mono-code text-cyan-300">{synthesisStages[stageIdx]}</p>
            </div>
            <div className="max-w-md mx-auto h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-violet-400 to-pink-400 transition-all duration-300"
                style={{ width: `${((stageIdx + 1) / synthesisStages.length) * 100}%` }}
              />
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {/* Step 1: Choose Medium */}
            <div className="space-y-2">
              <label className="text-xs font-mono-code uppercase tracking-wider text-zinc-400">
                1. Select Experience Medium
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'movie',
                      label: 'Interactive Movie',
                      desc: '4-Act Branching Cinema + Live Director',
                      icon: Film,
                    },
                    {
                      id: 'series',
                      label: 'AI Web-Series',
                      desc: '4-Episode Season + Dynamic Recaps',
                      icon: Tv,
                    },
                    {
                      id: 'game',
                      label: 'Playable Video Game',
                      desc: 'Instant 60fps Canvas Game + Boss AI',
                      icon: Gamepad2,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = medium === item.id;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => setMedium(item.id)}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400/60 shadow-lg shadow-cyan-500/10'
                          : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon
                        className={`w-5 h-5 mb-2 ${active ? 'text-cyan-300' : 'text-zinc-400'}`}
                      />
                      <div className="font-display font-bold text-sm text-white">{item.label}</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">{item.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Game Archetype Picker when Medium = Game */}
            {medium === 'game' && (
              <div className="space-y-2">
                <label className="text-xs font-mono-code uppercase tracking-wider text-zinc-400">
                  Playable Engine Blueprint
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Auto-Match Mood' },
                      { id: 'neon_arena', label: 'Vector Arena Action' },
                      { id: 'shadow_heist', label: 'Noir Stealth Heist' },
                      { id: 'cosmic_drift', label: 'Starlight Drift' },
                    ] as const
                  ).map((arch) => (
                    <button
                      type="button"
                      key={arch.id}
                      onClick={() => setGameArchetype(arch.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                        gameArchetype === arch.id
                          ? 'bg-violet-500/20 border-violet-400/60 text-violet-200'
                          : 'bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {arch.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 2: Natural Language Desire / Dream Bar */}
            <div className="space-y-2">
              <label className="text-xs font-mono-code uppercase tracking-wider text-zinc-400">
                2. Describe Your Dream World (Optional — Leave Blank for Pure Taste DNA Magic)
              </label>
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. Generate a rainy cyberpunk heist set in Neo-Lahore with an unforgettable betrayal..."
                className="w-full rounded-2xl bg-black/50 border border-white/15 focus:border-cyan-400/60 px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none resize-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {PROMPT_IDEAS[medium].map((idea, idx) => (
                  <button
                    type="button"
                    key={idx}
                    onClick={() => setPrompt(idea)}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 transition cursor-pointer text-left"
                  >
                    + {idea}
                  </button>
                ))}
              </div>
            </div>

            {/* Step 3: Live Mood Matrix */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-mono-code uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-cyan-400" />
                  3. Real-Time Mood Matrix
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MOOD_PRESETS.map((preset) => (
                    <button
                      type="button"
                      key={preset.label}
                      onClick={() => setMood(preset.mood)}
                      className={`text-[11px] px-2.5 py-1 rounded-full border transition cursor-pointer ${
                        mood.presetLabel === preset.label
                          ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                          : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-black/30 rounded-2xl p-4 border border-white/5">
                {(
                  [
                    { key: 'intensity', left: 'Meditative', right: 'Adrenaline' },
                    { key: 'atmosphere', left: 'Luminous', right: 'Shadow Noir' },
                    { key: 'reality', left: 'Grounded', right: 'Surreal' },
                    { key: 'emotion', left: 'Cerebral', right: 'Heartfelt' },
                  ] as const
                ).map((slider) => (
                  <div key={slider.key} className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-mono-code text-zinc-400">
                      <span>{slider.left}</span>
                      <span className="text-cyan-300">{mood[slider.key]}%</span>
                      <span>{slider.right}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={mood[slider.key]}
                      onChange={(e) =>
                        setMood((prev) => ({
                          ...prev,
                          [slider.key]: Number(e.target.value),
                          presetLabel: 'Custom Mood Vector',
                        }))
                      }
                      className="mood-slider"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-zinc-300 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-black font-display font-bold text-sm hover:brightness-110 transition shadow-lg shadow-cyan-500/20 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Synthesize & Launch Now</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
