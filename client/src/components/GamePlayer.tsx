import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Crosshair,
  Dna,
  Fingerprint,
  Gamepad2,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Creation, GameUpgradeCard } from '../types';
import { GameCanvas, type GameRunSummary, type LiveHudSnapshot } from './GameCanvas';
import { soundEngine } from '../audio/soundEngine';

interface GamePlayerProps {
  creation: Creation;
  scoreDefault: boolean;
  onBack: () => void;
  onRecordRun: (payload: {
    score: number;
    victory: boolean;
    durationSec: number;
    playstyle: string;
    chosenUpgradeDna?: string;
  }) => Promise<void>;
  onSpawnMovieFromGame: () => void;
}

export const GamePlayer: React.FC<GamePlayerProps> = ({
  creation,
  scoreDefault,
  onBack,
  onRecordRun,
  onSpawnMovieFromGame,
}) => {
  const spec = creation.gameSpec!;
  const [phase, setPhase] = useState<'briefing' | 'playing' | 'upgrade' | 'summary'>('briefing');
  const [runSeed, setRunSeed] = useState(1);
  const [autoAim, setAutoAim] = useState(true);
  const [scoreEnabled, setScoreEnabled] = useState(scoreDefault);
  const [appliedUpgrades, setAppliedUpgrades] = useState<GameUpgradeCard[]>([]);
  const [lastSummary, setLastSummary] = useState<GameRunSummary | null>(null);
  const [savingResult, setSavingResult] = useState(false);

  const [hud, setHud] = useState<LiveHudSnapshot>({
    hp: 100,
    maxHp: 100,
    score: 0,
    combo: 1,
    phaseLabel: spec.archetype === 'shadow_heist' ? 'INFILTRATION · 0/4 CORES' : 'WAVE 1 / 3',
    energy: 100,
    directorMessage: `AI DIRECTOR: Ready to compile live arena for ${spec.protagonistCallsign}`,
  });

  useEffect(() => {
    if (phase === 'playing' && scoreEnabled) {
      soundEngine.startAdaptiveScore(
        creation.visualTheme.musicScale,
        Math.min(138, creation.visualTheme.tempoBpm + 14),
        76
      );
    } else if (!scoreEnabled) {
      soundEngine.stopAdaptiveScore();
    }
    return () => {
      soundEngine.stopAdaptiveScore();
    };
  }, [phase, scoreEnabled, creation.visualTheme.musicScale, creation.visualTheme.tempoBpm]);

  const startNewRun = () => {
    soundEngine.playSfx('choice');
    setAppliedUpgrades([]);
    setLastSummary(null);
    setRunSeed((s) => s + 1);
    setPhase('playing');
  };

  const handleRequestUpgrade = useCallback(() => {
    setPhase('upgrade');
  }, []);

  const handleSelectUpgrade = (card: GameUpgradeCard) => {
    soundEngine.playSfx('pickup');
    setAppliedUpgrades((prev) => [...prev, card]);
    setPhase('playing');
  };

  const handleGameEnd = useCallback(
    async (summary: GameRunSummary) => {
      setLastSummary(summary);
      setPhase('summary');
      setSavingResult(true);
      try {
        await onRecordRun({
          score: summary.score,
          victory: summary.victory,
          durationSec: summary.durationSec,
          playstyle: summary.playstyle,
          chosenUpgradeDna: appliedUpgrades[0]?.dnaTag,
        });
      } finally {
        setSavingResult(false);
      }
    },
    [onRecordRun, appliedUpgrades]
  );

  return (
    <div className="min-h-screen pb-14">
      {/* Top Arcade Bar */}
      <div className="sticky top-0 z-30 border-b border-white/10 bg-[#05060b]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => {
                soundEngine.stopAdaptiveScore();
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
                  PLAYABLE AI BUILD
                </span>
                <h1 className="font-display font-bold text-base sm:text-lg truncate text-white">
                  {creation.title}
                </h1>
              </div>
              <p className="text-xs text-zinc-400 truncate">{spec.archetypeLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {spec.archetype !== 'shadow_heist' && (
              <button
                onClick={() => setAutoAim((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                  autoAim
                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                    : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Auto-Aim: {autoAim ? 'ON' : 'OFF'}</span>
              </button>
            )}

            <button
              onClick={() => setScoreEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                scoreEnabled
                  ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                  : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
              }`}
            >
              {scoreEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Synth Score</span>
            </button>

            <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono-code bg-white/5 border border-white/10 text-cyan-300">
              <Fingerprint className="w-3.5 h-3.5" />
              {creation.dnaFingerprint}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* MAIN LIVE GAMEPLAY VIEWPORT */}
        <div className="lg:col-span-9 space-y-4">
          {/* Top Live Telemetry HUD Strip */}
          <div className="glass-panel rounded-2xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono-code text-zinc-400">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  {spec.archetype === 'shadow_heist' ? 'STEALTH INTEGRITY' : 'HULL INTEGRITY'}
                </span>
                <span className="text-white">{hud.hp}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${Math.min(100, (hud.hp / hud.maxHp) * 100)}%`,
                    backgroundColor: hud.hp > 35 ? '#34d399' : '#f43f5e',
                  }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono-code text-zinc-400">
                <span className="flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-cyan-400" />
                  {spec.archetype === 'shadow_heist' ? 'CLOAK / EMP' : 'OVERDRIVE [E]'}
                </span>
                <span className="text-cyan-300">{hud.energy}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400 transition-all duration-150"
                  style={{ width: `${hud.energy}%` }}
                />
              </div>
            </div>

            <div className="flex flex-col justify-center px-2 border-l border-white/10">
              <span className="text-[10px] font-mono-code uppercase text-zinc-400">PHASE</span>
              <span className="text-xs font-mono-code font-semibold text-white truncate">
                {hud.phaseLabel}
              </span>
            </div>

            <div className="flex flex-col justify-center items-end px-2 border-l border-white/10">
              <span className="text-[10px] font-mono-code uppercase text-zinc-400">
                SCORE · {hud.combo}x COMBO
              </span>
              <span className="font-display font-bold text-lg text-amber-300 leading-none">
                {hud.score.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Boss HP or Stealth Alert Bar */}
          {typeof hud.bossHpPct === 'number' && phase === 'playing' && (
            <div className="glass-panel rounded-xl px-4 py-2.5 border border-rose-500/40 space-y-1">
              <div className="flex justify-between text-xs font-mono-code">
                <span className="text-rose-300 font-semibold">
                  NEMESIS BOSS · {spec.nemesisName.toUpperCase()}
                </span>
                <span className="text-white">{hud.bossHpPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-150"
                  style={{ width: `${hud.bossHpPct}%` }}
                />
              </div>
            </div>
          )}

          {typeof hud.alertLevel === 'number' && phase === 'playing' && (
            <div className="glass-panel rounded-xl px-4 py-2.5 border border-amber-500/30 space-y-1">
              <div className="flex justify-between text-xs font-mono-code">
                <span className="text-amber-300 font-semibold">SECURITY ALERT LEVEL</span>
                <span className="text-white">{hud.alertLevel}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-150"
                  style={{ width: `${hud.alertLevel}%` }}
                />
              </div>
            </div>
          )}

          {/* LIVE 16:9 GAMEPLAY CANVAS STAGE */}
          <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-black aspect-video shadow-2xl">
            <GameCanvas
              creation={creation}
              isRunning={phase !== 'briefing'}
              isPaused={phase === 'upgrade' || phase === 'summary'}
              autoAim={autoAim}
              appliedUpgrades={appliedUpgrades}
              runSeed={runSeed}
              onHudUpdate={setHud}
              onRequestUpgrade={handleRequestUpgrade}
              onGameEnd={handleGameEnd}
            />

            {/* PRE-RUN BRIEFING OVERLAY */}
            {phase === 'briefing' && (
              <div className="absolute inset-0 bg-black/78 backdrop-blur-md flex items-center justify-center p-6">
                <div className="max-w-xl w-full text-center space-y-5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-mono-code text-cyan-300">
                    <Gamepad2 className="w-3.5 h-3.5" />
                    100% UNIQUE PLAYABLE BUILD · {spec.worldTitle.toUpperCase()}
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                    {creation.title}
                  </h2>
                  <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                    {spec.missionBriefing}
                  </p>
                  <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs sm:text-sm italic text-rose-200">
                    <span className="font-mono-code not-italic text-[10px] uppercase tracking-widest block text-rose-400 mb-1">
                      Incoming Transmission · {spec.nemesisName}
                    </span>
                    {spec.nemesisTaunt}
                  </div>
                  <p className="text-xs font-mono-code text-zinc-400">{spec.controlsHint}</p>
                  <div className="pt-2">
                    <button
                      onClick={startNewRun}
                      className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-gradient-to-r from-cyan-400 to-violet-500 text-black font-display font-bold text-base hover:brightness-110 transition shadow-lg shadow-cyan-500/25 cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      <span>Launch Instant Playable Game</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* MID-RUN ROGUELITE NARRATIVE UPGRADE MODAL */}
            {phase === 'upgrade' && (
              <div className="absolute inset-0 bg-black/82 backdrop-blur-md flex items-center justify-center p-5 z-20">
                <div className="max-w-2xl w-full space-y-5 text-center">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono-code uppercase tracking-widest text-amber-300">
                      <Sparkles className="w-4 h-4" />
                      Adaptive AI Director · Mid-Run Neural Evolution
                    </span>
                    <h3 className="font-display text-2xl font-bold text-white mt-1">
                      Choose Your Tactical Mutation
                    </h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      Upgrades your live rig immediately AND updates your persistent Taste DNA.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
                    {spec.narrativeUpgrades.slice(0, 3).map((card) => (
                      <button
                        key={card.id}
                        onClick={() => handleSelectUpgrade(card)}
                        className="p-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-cyan-400/60 transition flex flex-col justify-between gap-3 cursor-pointer"
                      >
                        <div className="space-y-1.5">
                          <span className="text-[10px] font-mono-code uppercase px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300">
                            +{card.dnaTag} DNA
                          </span>
                          <h4 className="font-display font-bold text-sm text-white">{card.title}</h4>
                          <p className="text-xs text-zinc-300 leading-relaxed">{card.description}</p>
                        </div>
                        <span className="text-xs font-mono-code text-cyan-300">Install Module →</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* POST-RUN DEBRIEF & CROSS-MEDIA MEMORY SYNC */}
            {phase === 'summary' && lastSummary && (
              <div className="absolute inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-6 z-20">
                <div className="max-w-lg w-full glass-panel rounded-2xl p-6 text-center space-y-5 border border-white/15">
                  <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-400/20 to-violet-500/20 border border-white/15 mx-auto">
                    <Trophy
                      className={`w-7 h-7 ${lastSummary.victory ? 'text-amber-300' : 'text-rose-400'}`}
                    />
                  </div>
                  <div>
                    <span className="text-xs font-mono-code uppercase tracking-widest text-cyan-300">
                      {lastSummary.victory ? 'MISSION ACCOMPLISHED · CANON SAVED' : 'RUN COMPLETE · DNA EVOLVED'}
                    </span>
                    <h3 className="font-display text-3xl font-extrabold text-white mt-1">
                      {lastSummary.victory ? `${spec.relicName} Secured!` : 'System Breach Terminated'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-[10px] font-mono-code text-zinc-400 block">SCORE</span>
                      <span className="font-display font-bold text-lg text-amber-300">
                        {lastSummary.score.toLocaleString()}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-[10px] font-mono-code text-zinc-400 block">PLAYSTYLE</span>
                      <span className="font-semibold text-xs text-cyan-200">{lastSummary.playstyle}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-[10px] font-mono-code text-zinc-400 block">TIME</span>
                      <span className="font-mono-code font-semibold text-sm text-white">
                        {lastSummary.durationSec}s
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
                    {savingResult
                      ? 'Syncing playstyle telemetry into your Entertainment DNA...'
                      : `Synced to SQLite Memory! ${spec.nemesisName} and your "${lastSummary.playstyle}" style will now shape your future Movies & Web-Series.`}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      onClick={startNewRun}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Play Again</span>
                    </button>
                    <button
                      onClick={onSpawnMovieFromGame}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-semibold text-sm hover:brightness-110 transition cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Turn This Run Into an Interactive Movie</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Live AI Director Ticker */}
          <div className="glass-panel rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-cyan-200 min-w-0">
              <Cpu className="w-4 h-4 text-cyan-400 shrink-0 animate-pulse" />
              <span className="font-mono-code truncate">{hud.directorMessage}</span>
            </div>
            <span className="text-[11px] font-mono-code text-zinc-400 shrink-0 hidden sm:inline">
              DIFFICULTY {spec.difficultyScale}x
            </span>
          </div>
        </div>

        {/* RIGHT SIDEBAR: CONTROLS, PERSONALIZATION DNA & STATS */}
        <div className="lg:col-span-3 space-y-5">
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white">
              Controls & Rig
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">{spec.controlsHint}</p>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
              <div className="p-2.5 rounded-xl bg-white/5">
                <span className="text-[10px] font-mono-code text-zinc-400 block">BEST SCORE</span>
                <span className="font-display font-bold text-base text-amber-300">
                  {Math.max(spec.bestScore, hud.score).toLocaleString()}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/5">
                <span className="text-[10px] font-mono-code text-zinc-400 block">RUNS PLAYED</span>
                <span className="font-display font-bold text-base text-white">{spec.runsPlayed}</span>
              </div>
            </div>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-white flex items-center gap-2">
              <Dna className="w-4 h-4 text-cyan-400" />
              Unique Build DNA
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">{creation.worldLore}</p>
            <div className="space-y-1.5 pt-1">
              {creation.proof.historyCallbacks.map((cb, idx) => (
                <div
                  key={idx}
                  className="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5"
                >
                  {cb}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
