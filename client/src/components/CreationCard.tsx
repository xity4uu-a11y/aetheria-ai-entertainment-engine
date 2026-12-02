import React from 'react';
import { Film, Fingerprint, Gamepad2, Play, Sparkles, Trash2, Tv } from 'lucide-react';
import type { Creation } from '../types';

interface CreationCardProps {
  creation: Creation;
  onOpen: (creation: Creation) => void;
  onDelete: (id: string) => void;
}

export const CreationCard: React.FC<CreationCardProps> = ({ creation, onOpen, onDelete }) => {
  const { visualTheme: t, medium } = creation;

  const MediumIcon = medium === 'movie' ? Film : medium === 'series' ? Tv : Gamepad2;
  const mediumLabel =
    medium === 'movie' ? 'Interactive Movie' : medium === 'series' ? 'AI Web-Series' : 'Playable Game';

  return (
    <div
      onClick={() => onOpen(creation)}
      className="group glass-card rounded-2xl overflow-hidden flex flex-col cursor-pointer relative"
    >
      {/* Procedural Poster Art Header */}
      <div
        className="relative h-44 p-4 flex flex-col justify-between overflow-hidden"
        style={{
          background: `radial-gradient(circle at 75% 25%, ${t.primaryColor}44, transparent 58%), radial-gradient(circle at 20% 80%, ${t.secondaryColor}35, transparent 60%), linear-gradient(155deg, ${t.bgColor} 0%, #090b16 100%)`,
        }}
      >
        {/* Subtle geometric biome motif */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full opacity-25 group-hover:opacity-45 transition-opacity"
          viewBox="0 0 320 180"
          preserveAspectRatio="none"
        >
          <circle cx="245" cy="48" r="54" fill="none" stroke={t.primaryColor} strokeWidth="1" />
          <circle cx="245" cy="48" r="78" fill="none" stroke={t.secondaryColor} strokeWidth="0.7" strokeDasharray="4 4" />
          <line x1="0" y1="145" x2="320" y2="145" stroke={t.primaryColor} strokeWidth="0.8" />
        </svg>

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 text-[10px] font-mono-code uppercase tracking-wider px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border"
            style={{ borderColor: `${t.primaryColor}55`, color: t.primaryColor }}
          >
            <MediumIcon className="w-3 h-3" />
            {mediumLabel}
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono-code font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
              {creation.matchScore}% Match
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(creation.id);
              }}
              title="Remove from library"
              className="p-1.5 rounded-full bg-black/45 hover:bg-rose-500/30 text-zinc-400 hover:text-rose-200 transition opacity-0 group-hover:opacity-100 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative z-10">
          <div className="text-[10px] font-mono-code uppercase tracking-widest text-zinc-300/80 mb-0.5">
            {creation.genre}
          </div>
          <h3 className="font-display font-bold text-xl text-white leading-tight group-hover:text-cyan-200 transition-colors">
            {creation.title}
          </h3>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
        <div className="space-y-2">
          <p className="text-xs text-zinc-300 leading-relaxed line-clamp-3">{creation.logline}</p>
          <div className="flex items-center gap-1.5 text-[10px] font-mono-code text-zinc-400">
            <Fingerprint className="w-3 h-3 text-cyan-400 shrink-0" />
            <span className="truncate">{creation.dnaFingerprint}</span>
          </div>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="text-[11px] text-zinc-400 truncate">
            {creation.medium === 'game' && creation.gameSpec
              ? creation.gameSpec.bestScore > 0
                ? `Best: ${creation.gameSpec.bestScore.toLocaleString()} pts`
                : 'Ready to Play · 60fps'
              : creation.medium === 'series' && creation.episodes
                ? `${creation.episodes.filter((e) => e.status === 'completed').length}/${creation.episodes.length} Episodes`
                : `${creation.scenes?.length || 1}/4 Acts Unlocked`}
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-black font-semibold text-xs group-hover:bg-cyan-300 transition">
            {medium === 'game' ? (
              <>
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Watch</span>
              </>
            )}
          </span>
        </div>
      </div>

      {creation.proof.aiEngine !== 'neural-local' && (
        <div className="absolute top-14 right-3 text-[9px] font-mono-code uppercase px-2 py-0.5 rounded-full bg-violet-500/30 border border-violet-300/40 text-violet-100 flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5" />
          {creation.proof.aiEngine}
        </div>
      )}
    </div>
  );
};
