import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  PlusCircle,
  Upload,
  Trash2,
  Users,
  Gamepad2,
  Download,
  Wifi,
  CheckCircle2,
  FileCode2,
  Sparkles,
  Star,
} from 'lucide-react';
import { AdminStats, Game, User } from '../types';
import { AriaApiClient } from '../lib/api';

interface AdminPanelProps {
  api: AriaApiClient;
  currentUser: User;
  games: Game[];
  onGamesChanged: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', title: string, subtitle?: string) => void;
}

const PRESET_COVERS = [
  { label: 'Neon Drift', url: '/covers/neon-drift.jpg' },
  { label: 'Shadow Realms', url: '/covers/shadow-realms.jpg' },
  { label: 'Orbital Strike', url: '/covers/orbital-strike.jpg' },
  { label: 'Crimson Protocol', url: '/covers/crimson-protocol.jpg' },
  { label: 'Aether Valley', url: '/covers/aether-valley.jpg' },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  api,
  currentUser,
  games,
  onGamesChanged,
  onNotify,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const [subTab, setSubTab] = useState<'add' | 'games' | 'users'>('add');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  // Publish Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('Action');
  const [developer, setDeveloper] = useState('AriaPlay Studio');
  const [version, setVersion] = useState('1.0.0');
  const [exeFilename, setExeFilename] = useState('Game.exe');
  const [coverUrl, setCoverUrl] = useState(PRESET_COVERS[0].url);
  const [featured, setFeatured] = useState(false);
  const [exeFile, setExeFile] = useState<File | null>(null);
  const [autoSampleExe, setAutoSampleExe] = useState(true);

  const loadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [st, us] = await Promise.all([api.adminStats(), api.adminListUsers()]);
      setStats(st);
      setUsers(us);
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to load admin metrics');
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [isAdmin, games.length]);

  if (!isAdmin) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center max-w-md mx-auto my-12 space-y-3">
        <ShieldCheck className="w-12 h-12 text-rose-400 mx-auto" />
        <h3 className="text-lg font-bold text-white">Administrator Access Required</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Only the server owner account can publish games, upload executable packages, and manage users.
        </p>
      </div>
    );
  }

  const handleCreateGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setLoading(true);
    try {
      const created = await api.adminCreateGame({
        title: title.trim(),
        title_fa: title.trim(),
        description: description.trim() || 'Free PC game published on AriaPlay Launcher.',
        description_fa: description.trim() || 'Free PC game published on AriaPlay Launcher.',
        genre,
        developer: developer.trim() || 'AriaPlay Studio',
        version: version.trim() || '1.0.0',
        exe_filename: exeFilename.trim() || `${title.replace(/\s+/g, '')}.exe`,
        cover_url: coverUrl,
        featured,
        tags: [genre, 'Free'],
      });

      if (exeFile) {
        await api.adminUploadGameFile(created.id, exeFile);
      } else if (autoSampleExe) {
        await api.adminGenerateSampleExe(created.id);
      }

      onNotify('success', 'Game Published', `${created.title} (${created.exe_filename}) is now live in the Store.`);
      setTitle('');
      setDescription('');
      setExeFile(null);
      setFeatured(false);
      await onGamesChanged();
      await loadAdminData();
      setSubTab('games');
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to publish game');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadForExisting = async (gameId: string, file: File) => {
    try {
      await api.adminUploadGameFile(gameId, file);
      onNotify('success', 'Executable Uploaded', `${file.name} is now ready for player downloads.`);
      await onGamesChanged();
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message || 'Upload failed');
    }
  };

  const handleGenerateSampleForExisting = async (gameId: string) => {
    try {
      await api.adminGenerateSampleExe(gameId);
      onNotify('success', 'Sample EXE Attached', 'Players can now download this executable immediately.');
      await onGamesChanged();
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message || 'Failed to generate sample executable');
    }
  };

  const handleDeleteGame = async (game: Game) => {
    try {
      await api.adminDeleteGame(game.id);
      onNotify('info', 'Game Removed', `${game.title} has been removed from the launcher.`);
      await onGamesChanged();
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message);
    }
  };

  const handleToggleRole = async (targetUser: User) => {
    const nextRole = targetUser.role === 'admin' ? 'user' : 'admin';
    try {
      await api.adminSetUserRole(targetUser.id, nextRole);
      onNotify('success', 'Role Updated', `${targetUser.username} is now ${nextRole === 'admin' ? 'Administrator' : 'Player'}.`);
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-panel rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-indigo-500/25">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-white">Admin Studio</h2>
              <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/25 text-indigo-200 border border-indigo-400/35">
                OWNER ACCESS
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Publish free games, upload Windows .exe/.zip builds to your VPS, and manage player accounts.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-black/40 border border-white/[0.07]">
          {[
            { id: 'add' as const, label: 'Publish Game', icon: <PlusCircle className="w-3.5 h-3.5" /> },
            { id: 'games' as const, label: 'Catalog', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
            { id: 'users' as const, label: 'Users', icon: <Users className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
                subTab === tab.id
                  ? 'bg-indigo-500 text-white shadow-glow-indigo'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* KPI Stats */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            {
              label: 'Registered Users',
              value: stats.total_users,
              sub: `${stats.verified_users} OTP verified`,
              icon: <Users className="w-5 h-5 text-cyan-400" />,
            },
            {
              label: 'Players Online',
              value: stats.online_users,
              sub: 'Live WebSocket sessions',
              icon: <Wifi className="w-5 h-5 text-emerald-400" />,
            },
            {
              label: 'Published Games',
              value: stats.total_games,
              sub: 'All titles free to play',
              icon: <Gamepad2 className="w-5 h-5 text-indigo-400" />,
            },
            {
              label: 'EXE Deliveries',
              value: stats.total_downloads,
              sub: 'Packages downloaded',
              icon: <Download className="w-5 h-5 text-amber-400" />,
            },
          ].map((card, idx) => (
            <div key={idx} className="glass-card rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {card.label}
                </div>
                <div className="text-2xl font-extrabold text-white mt-1 tabular-nums">{card.value}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{card.sub}</div>
              </div>
              <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                {card.icon}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PUBLISH TAB */}
      {subTab === 'add' && (
        <form onSubmit={handleCreateGame} className="glass-panel rounded-3xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Game Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!exeFilename || exeFilename === 'Game.exe') {
                    setExeFilename(`${e.target.value.replace(/[^a-zA-Z0-9]/g, '') || 'Game'}.exe`);
                  }
                }}
                placeholder="e.g. Cyber Horizon"
                className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Genre
                </label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                >
                  <option value="Action">Action</option>
                  <option value="Racing">Racing</option>
                  <option value="RPG">RPG</option>
                  <option value="Tactical">Tactical</option>
                  <option value="Indie">Indie</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Studio
                </label>
                <input
                  type="text"
                  value={developer}
                  onChange={(e) => setDeveloper(e.target.value)}
                  className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Version
                </label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Write a concise storefront description for players..."
                className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 outline-none resize-none"
              />
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Executable Filename
                </label>
                <div className="relative">
                  <FileCode2 className="w-4 h-4 text-indigo-400 absolute top-1/2 -translate-y-1/2 left-3.5" />
                  <input
                    type="text"
                    required
                    value={exeFilename}
                    onChange={(e) => setExeFilename(e.target.value)}
                    placeholder="CyberHorizon.exe"
                    className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl py-2.5 pl-10 pr-3.5 text-sm text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                  Custom Cover URL (optional)
                </label>
                <input
                  type="text"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="/covers/neon-drift.jpg or https://..."
                  className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2 text-xs text-slate-200 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Cover Artwork Selector */}
          <div className="space-y-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Cover Artwork Preset
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {PRESET_COVERS.map((c) => (
                <button
                  type="button"
                  key={c.url}
                  onClick={() => setCoverUrl(c.url)}
                  className={`relative rounded-xl overflow-hidden h-16 border-2 transition ${
                    coverUrl === c.url ? 'border-cyan-400 shadow-glow' : 'border-white/10 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={c.url} alt={c.label} className="w-full h-full object-cover" />
                  <span className="absolute bottom-1 left-1.5 text-[10px] font-bold bg-black/75 px-1.5 py-0.5 rounded text-white">
                    {c.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Executable Package Upload */}
          <div className="p-4 rounded-2xl bg-indigo-500/[0.06] border border-indigo-400/25 space-y-3">
            <label className="block text-xs font-bold text-indigo-200 flex items-center gap-2">
              <Upload className="w-4 h-4" />
              <span>Upload Game Package (.exe, .zip, or .msi)</span>
            </label>
            <input
              type="file"
              accept=".exe,.zip,.msi"
              onChange={(e) => setExeFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-500 file:text-white hover:file:bg-indigo-400 cursor-pointer"
            />
            {!exeFile && (
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSampleExe}
                  onChange={(e) => setAutoSampleExe(e.target.checked)}
                  className="rounded accent-indigo-500"
                />
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Automatically attach a valid Windows .exe package for testing</span>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="rounded accent-cyan-500"
              />
              <Star className="w-3.5 h-3.5 text-amber-400" />
              <span>Feature on Storefront Hero Banner</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white shadow-glow-indigo flex items-center gap-2 transition disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{loading ? 'Publishing...' : 'Publish Free Game'}</span>
            </button>
          </div>
        </form>
      )}

      {/* MANAGE GAMES TAB */}
      {subTab === 'games' && (
        <div className="space-y-3">
          {games.map((game) => (
            <div
              key={game.id}
              className="glass-card rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={api.resolveAssetUrl(game.cover_url)}
                  alt={game.title}
                  className="w-20 h-14 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-bold text-sm text-white truncate">{game.title}</h4>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                      FREE
                    </span>
                    {game.featured && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        Featured
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-2 tabular-nums">
                    <span>
                      {game.developer} · v{game.version} · {game.exe_filename}
                    </span>
                    <span>•</span>
                    <span>
                      {game.download_url
                        ? `${game.file_type.toUpperCase()} (${(game.file_size_bytes / 1024).toFixed(1)} KB · ${game.download_count} downloads)`
                        : 'No executable attached'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 cursor-pointer flex items-center gap-1.5 transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload .EXE</span>
                  <input
                    type="file"
                    accept=".exe,.zip,.msi"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadForExisting(game.id, f);
                    }}
                  />
                </label>

                {!game.download_url && (
                  <button
                    onClick={() => handleGenerateSampleForExisting(game.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 transition"
                  >
                    Attach Sample EXE
                  </button>
                )}

                <button
                  onClick={() => handleDeleteGame(game)}
                  className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 transition"
                  title="Delete game"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* USERS TAB */}
      {subTab === 'users' && (
        <div className="space-y-2.5">
          {users.map((u) => (
            <div
              key={u.id}
              className="glass-card rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <img
                  src={u.avatar_url || '/logo.png'}
                  alt={u.username}
                  className="w-10 h-10 rounded-xl object-cover bg-slate-800"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white">{u.username}</span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                        u.role === 'admin'
                          ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {u.role === 'admin' ? 'Admin' : 'Player'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 flex flex-wrap gap-2.5 mt-0.5">
                    <span>{u.email}</span>
                    <span>·</span>
                    <span>{u.phone}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {u.email_verified && u.phone_verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-lg">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Verified</span>
                  </span>
                )}
                {u.id !== currentUser.id && (
                  <button
                    onClick={() => handleToggleRole(u)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 transition"
                  >
                    {u.role === 'admin' ? 'Revoke Admin' : 'Make Admin'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
