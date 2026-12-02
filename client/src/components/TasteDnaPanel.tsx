import React from 'react';
import { Activity, Dna, Film, Gamepad2, History, Sparkles, Tv, Users } from 'lucide-react';
import type { HistoryEvent, UserProfile } from '../types';

interface TasteDnaPanelProps {
  user: UserProfile;
  history: HistoryEvent[];
  totalCreations: number;
}

const AXES: Array<{ key: keyof UserProfile['tasteDna']; label: string }> = [
  { key: 'adrenaline', label: 'Adrenaline' },
  { key: 'noir', label: 'Noir' },
  { key: 'strategy', label: 'Strategy' },
  { key: 'surrealism', label: 'Surrealism' },
  { key: 'wonder', label: 'Wonder' },
  { key: 'heart', label: 'Heart' },
];

export const TasteDnaPanel: React.FC<TasteDnaPanelProps> = ({ user, history, totalCreations }) => {
  const cx = 140;
  const cy = 140;
  const radius = 92;

  const getPoint = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / AXES.length - Math.PI / 2;
    const r = (pct / 100) * radius;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const polygonPoints = AXES.map((axis, idx) => {
    const val = Number(user.tasteDna[axis.key]) || 50;
    const pt = getPoint(idx, val);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 6-Axis Interactive SVG Taste DNA Radar */}
        <div className="lg:col-span-5 glass-panel rounded-3xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono-code uppercase tracking-widest text-cyan-300">
                <Dna className="w-3.5 h-3.5" />
                Live Neural Taste Graph
              </span>
              <h2 className="font-display text-2xl font-bold text-white mt-1">
                {user.name}&apos;s Entertainment DNA
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">{user.archetypeTitle}</p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-mono-code bg-white/5 border border-white/10 text-zinc-300 whitespace-nowrap shrink-0">
              {totalCreations} Unique Worlds
            </span>
          </div>

          <div className="my-4 flex justify-center">
            <svg viewBox="0 0 280 280" className="w-full max-w-[280px] overflow-visible">
              <defs>
                <linearGradient id="dnaRadarFill" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={user.avatarColor} stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#a855f7" stopOpacity="0.32" />
                </linearGradient>
              </defs>

              {/* Concentric rings */}
              {[25, 50, 75, 100].map((ring) => {
                const ringPts = AXES.map((_, idx) => {
                  const pt = getPoint(idx, ring);
                  return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                }).join(' ');
                return (
                  <polygon
                    key={ring}
                    points={ringPts}
                    fill="none"
                    stroke="rgba(255,255,255,0.09)"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Radial axis lines + labels */}
              {AXES.map((axis, idx) => {
                const edge = getPoint(idx, 100);
                const lbl = getPoint(idx, 123);
                const val = Number(user.tasteDna[axis.key]) || 50;
                return (
                  <g key={axis.key}>
                    <line
                      x1={cx}
                      y1={cy}
                      x2={edge.x}
                      y2={edge.y}
                      stroke="rgba(255,255,255,0.09)"
                      strokeWidth="1"
                    />
                    <text
                      x={lbl.x}
                      y={lbl.y}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      className="fill-zinc-300 text-[10px] font-mono-code"
                    >
                      {axis.label} ({val})
                    </text>
                  </g>
                );
              })}

              {/* User DNA Polygon */}
              <polygon
                points={polygonPoints}
                fill="url(#dnaRadarFill)"
                stroke={user.avatarColor}
                strokeWidth="2.2"
              />

              {AXES.map((axis, idx) => {
                const pt = getPoint(idx, Number(user.tasteDna[axis.key]) || 50);
                return (
                  <circle
                    key={axis.key}
                    cx={pt.x}
                    cy={pt.y}
                    r="4"
                    fill="#ffffff"
                    stroke={user.avatarColor}
                    strokeWidth="2"
                  />
                );
              })}
            </svg>
          </div>

          <div className="space-y-2">
            <span className="text-[11px] font-mono-code uppercase tracking-wider text-zinc-400">
              Signature Story Motifs Woven Into Your Worlds
            </span>
            <div className="flex flex-wrap gap-2">
              {user.tasteDna.signatureMotifs.map((motif, i) => (
                <span
                  key={i}
                  className="text-xs px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-200"
                >
                  ✦ {motif}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Cross-Media Character Memory & Live Evolution Feed */}
        <div className="lg:col-span-7 space-y-6">
          {/* Cross-Media Character Continuity */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-violet-400" />
                  Cross-Media Character Memory
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Characters from movies, series, and games you&apos;ve interacted with dynamically cameo in future creations.
                </p>
              </div>
            </div>

            {user.tasteDna.rememberedCharacters.length === 0 ? (
              <p className="text-xs text-zinc-400 bg-white/[0.03] border border-white/10 rounded-xl p-4">
                Make choices in any interactive movie, web-series, or finish a game run to forge permanent cross-media character memories.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user.tasteDna.rememberedCharacters.map((char, idx) => (
                  <div
                    key={`${char.name}-${idx}`}
                    className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white">{char.name}</span>
                      <span
                        className={`text-[11px] font-mono-code px-2 py-0.5 rounded-full ${
                          char.bond >= 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        Bond {char.bond >= 0 ? `+${char.bond}` : char.bond}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-300">{char.role}</p>
                    <p className="text-[11px] font-mono-code text-zinc-500">
                      Origin: {char.originTitle}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Telemetry & Evolution History */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-400" />
                Real-Time Evolution Timeline
              </h3>
              <span className="text-xs font-mono-code text-zinc-400 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                Live SQLite Sync
              </span>
            </div>

            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {history.length === 0 ? (
                <p className="text-xs text-zinc-400">No events logged yet.</p>
              ) : (
                history.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                      {evt.medium === 'movie' ? (
                        <Film className="w-4 h-4 text-cyan-400" />
                      ) : evt.medium === 'series' ? (
                        <Tv className="w-4 h-4 text-violet-400" />
                      ) : (
                        <Gamepad2 className="w-4 h-4 text-amber-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-zinc-200 leading-relaxed">{evt.summary}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                        <span className="text-[10px] font-mono-code uppercase text-zinc-500">
                          {new Date(evt.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {Object.entries(evt.dnaDelta || {})
                          .filter(([, v]) => typeof v === 'number' && v !== 0)
                          .map(([k, v]) => (
                            <span
                              key={k}
                              className="text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300"
                            >
                              <Sparkles className="w-2.5 h-2.5 inline mr-0.5" />
                              {k} {(v as number) > 0 ? `+${v}` : v}
                            </span>
                          ))}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
