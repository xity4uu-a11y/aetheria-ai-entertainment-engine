import React, { useEffect, useState } from 'react';
import { Check, Cpu, KeyRound, Plus, Settings, Sparkles, User, Users, X } from 'lucide-react';
import type { EngineSettings, UserProfile } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: EngineSettings;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
}) => {
  const [provider, setProvider] = useState(settings.provider);
  const [geminiKey, setGeminiKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [voiceDefault, setVoiceDefault] = useState(settings.voiceNarrationDefault);
  const [scoreDefault, setScoreDefault] = useState(settings.adaptiveScoreDefault);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setProvider(settings.provider);
      setVoiceDefault(settings.voiceNarrationDefault);
      setScoreDefault(settings.adaptiveScoreDefault);
    }
  }, [open, settings.provider, settings.voiceNarrationDefault, settings.adaptiveScoreDefault]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        provider,
        geminiApiKey: geminiKey.trim() || undefined,
        openaiApiKey: openaiKey.trim() || undefined,
        voiceNarrationDefault: voiceDefault,
        adaptiveScoreDefault: scoreDefault,
      });
      setGeminiKey('');
      setOpenaiKey('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-4">
      <div className="w-full max-w-lg glass-panel rounded-3xl border border-white/15 overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display font-bold text-lg text-white">AI Engine & Audio Settings</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5">
          <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-400/20 text-xs text-cyan-100 leading-relaxed">
            <strong className="text-cyan-300">Zero-Key Instant Mode Active:</strong> AETHERIA&apos;s built-in Neural Synthesis Engine works 100% locally right out of the box. Optionally plug in a Gemini or OpenAI API key below to upgrade scripts & custom director twists to live frontier LLMs!
          </div>

          <div className="space-y-2">
            <label className="text-xs font-mono-code uppercase text-zinc-400 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              Active Generation Provider
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['auto', 'local', 'gemini', 'openai'] as const).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => setProvider(p)}
                  className={`py-2 rounded-xl text-xs font-mono-code uppercase border transition cursor-pointer ${
                    provider === p
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                      : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label className="text-zinc-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-violet-400" />
                  Google Gemini API Key (Optional)
                </label>
                {settings.hasGeminiKey && (
                  <span className="text-[11px] font-mono-code text-emerald-400">● Connected</span>
                )}
              </div>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder={settings.hasGeminiKey ? '•••••••• (saved — enter new to replace)' : 'AIza...'}
                className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400/60"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <label className="text-zinc-300 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                  OpenAI API Key (Optional)
                </label>
                {settings.hasOpenAiKey && (
                  <span className="text-[11px] font-mono-code text-emerald-400">● Connected</span>
                )}
              </div>
              <input
                type="password"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder={settings.hasOpenAiKey ? '•••••••• (saved — enter new to replace)' : 'sk-...'}
                className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-cyan-400/60"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <label className="flex items-center justify-between text-sm text-zinc-200 cursor-pointer">
              <span>Adaptive Procedural Film Score (Web Audio)</span>
              <input
                type="checkbox"
                checked={scoreDefault}
                onChange={(e) => setScoreDefault(e.target.checked)}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between text-sm text-zinc-200 cursor-pointer">
              <span>AI Character Voice Narration (Web Speech)</span>
              <input
                type="checkbox"
                checked={voiceDefault}
                onChange={(e) => setVoiceDefault(e.target.checked)}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ProfileModalProps {
  open: boolean;
  users: UserProfile[];
  activeUserId: string;
  onClose: () => void;
  onSelectUser: (userId: string) => void;
  onCreateUser: (payload: {
    name: string;
    bio: string;
    archetypeTitle: string;
    avatarColor: string;
  }) => Promise<void>;
}

const AVATAR_COLORS = ['#00f0ff', '#c084fc', '#fb923c', '#34d399', '#f43f5e', '#facc15'];

export const ProfileModal: React.FC<ProfileModalProps> = ({
  open,
  users,
  activeUserId,
  onClose,
  onSelectUser,
  onCreateUser,
}) => {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [archetypeTitle, setArchetypeTitle] = useState('Visionary Explorer');
  const [bio, setBio] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateUser({
        name: name.trim(),
        archetypeTitle: archetypeTitle.trim() || 'Original Explorer',
        bio: bio.trim() || `Personalized AI entertainment universe for ${name.trim()}.`,
        avatarColor,
      });
      setName('');
      setBio('');
      setCreating(false);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-4">
      <div className="w-full max-w-2xl glass-panel rounded-3xl border border-white/15 overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            <h2 className="font-display font-bold text-lg text-white">
              Switch Viewer DNA · 100% Unique Per Person
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!creating ? (
            <>
              <p className="text-xs text-zinc-400">
                Switch between profiles to witness how AETHERIA generates completely unique Movies, Web-Series, Playable Games, Soundtracks, and Cast Memories for every individual human.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {users.map((u) => {
                  const isActive = u.id === activeUserId;
                  return (
                    <button
                      key={u.id}
                      onClick={() => {
                        onSelectUser(u.id);
                        onClose();
                      }}
                      className={`text-left p-4 rounded-2xl border transition flex items-start gap-3 cursor-pointer ${
                        isActive
                          ? 'bg-white/10 border-cyan-400/60'
                          : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/10'
                      }`}
                    >
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center font-display font-bold text-black shrink-0"
                        style={{ backgroundColor: u.avatarColor }}
                      >
                        {u.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-white truncate">{u.name}</span>
                          {isActive && <Check className="w-4 h-4 text-cyan-400 shrink-0" />}
                        </div>
                        <span className="text-[11px] font-mono-code text-cyan-300 block">
                          {u.archetypeTitle}
                        </span>
                        <p className="text-xs text-zinc-400 line-clamp-2 mt-1">{u.bio}</p>
                      </div>
                    </button>
                  );
                })}

                <button
                  onClick={() => setCreating(true)}
                  className="p-4 rounded-2xl border border-dashed border-white/20 hover:border-cyan-400/60 hover:bg-cyan-500/5 transition flex flex-col items-center justify-center gap-2 text-center cursor-pointer min-h-[112px]"
                >
                  <Plus className="w-6 h-6 text-cyan-400" />
                  <span className="font-display font-bold text-sm text-white">
                    Create Your Personal Profile
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Instantly mints your own 1-of-1 catalog
                  </span>
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-zinc-300">Your Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Awais, Sara, Alex..."
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/60"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-zinc-300">Viewer Archetype</label>
                  <input
                    value={archetypeTitle}
                    onChange={(e) => setArchetypeTitle(e.target.value)}
                    placeholder="e.g. Midnight Cinephile"
                    className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/60"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-zinc-300">
                  Your Taste & Favorite Vibes (Seeds Your Initial Movies, Series & Games!)
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="e.g. I love mind-bending sci-fi mysteries, rainy Lahore/Tokyo nights, emotional twists, and fast action games."
                  className="w-full rounded-xl bg-black/50 border border-white/15 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400/60 resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-zinc-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" /> Aura Color
                </label>
                <div className="flex gap-2">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setAvatarColor(c)}
                      className={`w-8 h-8 rounded-full transition cursor-pointer ${
                        avatarColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-zinc-300 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-black font-display font-bold text-sm cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{submitting ? 'Minting Universe...' : 'Create & Mint My Catalog'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
