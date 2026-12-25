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
import { AdminStats, Game, Language, User } from '../types';
import { t } from '../i18n';
import { AriaApiClient } from '../lib/api';

interface AdminPanelProps {
  lang: Language;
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
  lang,
  api,
  currentUser,
  games,
  onGamesChanged,
  onNotify,
}) => {
  const tr = t(lang);
  const isAdmin = currentUser.role === 'admin';

  const [subTab, setSubTab] = useState<'add' | 'games' | 'users'>('add');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  // Add game form
  const [title, setTitle] = useState('');
  const [titleFa, setTitleFa] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionFa, setDescriptionFa] = useState('');
  const [genre, setGenre] = useState('Action');
  const [developer, setDeveloper] = useState('AriaPlay Studio');
  const [version, setVersion] = useState('1.0.0');
  const [exeFilename, setExeFilename] = useState('MyGame.exe');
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
      onNotify('error', err.message || 'خطا در دریافت اطلاعات مدیریت');
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [isAdmin, games.length]);

  if (!isAdmin) {
    return (
      <div className="glass-panel rounded-3xl p-10 text-center max-w-md mx-auto my-12 space-y-3">
        <ShieldCheck className="w-12 h-12 text-rose-400 mx-auto" />
        <h3 className="text-lg font-bold text-white">
          {lang === 'fa' ? 'دسترسی غیرمجاز' : 'Access Denied'}
        </h3>
        <p className="text-xs text-slate-400">
          {lang === 'fa'
            ? 'فقط مدیر اصلی لانچر می‌تواند بازی جدید اضافه کند و فایل EXE آپلود کند.'
            : 'Only the server administrator can access Admin Studio.'}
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
        title_fa: titleFa.trim() || title.trim(),
        description: description.trim() || 'Free game published on AriaPlay Launcher.',
        description_fa: descriptionFa.trim() || description.trim() || 'بازی رایگان منتشر شده در لانچر آریاپلی.',
        genre,
        developer: developer.trim() || 'AriaPlay Studio',
        version: version.trim() || '1.0.0',
        exe_filename: exeFilename.trim() || `${title.replace(/\s+/g, '')}.exe`,
        cover_url: coverUrl,
        featured,
        tags: [genre, 'رایگان'],
      });

      if (exeFile) {
        await api.adminUploadGameFile(created.id, exeFile);
      } else if (autoSampleExe) {
        await api.adminGenerateSampleExe(created.id);
      }

      onNotify(
        'success',
        lang === 'fa' ? 'بازی جدید با موفقیت منتشر شد!' : 'New game published!',
        `${created.title} (${created.exe_filename})`
      );
      setTitle('');
      setTitleFa('');
      setDescription('');
      setDescriptionFa('');
      setExeFile(null);
      setFeatured(false);
      await onGamesChanged();
      await loadAdminData();
      setSubTab('games');
    } catch (err: any) {
      onNotify('error', err.message || 'خطا در ثبت بازی');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadForExisting = async (gameId: string, file: File) => {
    try {
      await api.adminUploadGameFile(gameId, file);
      onNotify(
        'success',
        lang === 'fa' ? 'فایل EXE با موفقیت آپلود شد' : 'EXE file uploaded successfully',
        file.name
      );
      await onGamesChanged();
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message || 'خطا در آپلود فایل');
    }
  };

  const handleGenerateSampleForExisting = async (gameId: string) => {
    try {
      await api.adminGenerateSampleExe(gameId);
      onNotify(
        'success',
        lang === 'fa' ? 'فایل EXE نمونه برای دانلود ساخته شد' : 'Sample EXE package generated'
      );
      await onGamesChanged();
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message || 'خطا');
    }
  };

  const handleDeleteGame = async (game: Game) => {
    try {
      await api.adminDeleteGame(game.id);
      onNotify('info', lang === 'fa' ? `بازی ${game.title} حذف شد` : `Deleted ${game.title}`);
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
      onNotify('success', lang === 'fa' ? `نقش ${targetUser.username} تغییر کرد` : `Updated role for ${targetUser.username}`);
      await loadAdminData();
    } catch (err: any) {
      onNotify('error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="glass-panel rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-indigo-500/25">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center text-indigo-300 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <span>{tr.adminOnlyTitle}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/25 text-indigo-200 border border-indigo-400/35">
                ADMIN ONLY
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">{tr.adminOnlySub}</p>
          </div>
        </div>

        {/* Admin Subtabs */}
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-black/40 border border-white/[0.07]">
          {[
            { id: 'add' as const, label: tr.adminAddGame, icon: <PlusCircle className="w-3.5 h-3.5" /> },
            { id: 'games' as const, label: tr.adminManageGames, icon: <Gamepad2 className="w-3.5 h-3.5" /> },
            { id: 'users' as const, label: tr.adminUsers, icon: <Users className="w-3.5 h-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition ${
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

      {/* Stats Bar */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: lang === 'fa' ? 'کاربران کل' : 'Total Users',
              value: stats.total_users,
              sub: `${stats.verified_users} ${lang === 'fa' ? 'تایید شده' : 'verified'}`,
              icon: <Users className="w-5 h-5 text-cyan-400" />,
            },
            {
              label: lang === 'fa' ? 'بازیکنان آنلاین' : 'Online Now',
              value: stats.online_users,
              sub: lang === 'fa' ? 'متصل به سرور VPS' : 'Live on VPS',
              icon: <Wifi className="w-5 h-5 text-emerald-400" />,
            },
            {
              label: lang === 'fa' ? 'بازی‌های رایگان' : 'Free Games',
              value: stats.total_games,
              sub: lang === 'fa' ? 'آماده اجرا' : 'Published',
              icon: <Gamepad2 className="w-5 h-5 text-indigo-400" />,
            },
            {
              label: lang === 'fa' ? 'دانلود فایل EXE' : 'EXE Downloads',
              value: stats.total_downloads,
              sub: lang === 'fa' ? 'تحویل داده شده' : 'Delivered',
              icon: <Download className="w-5 h-5 text-amber-400" />,
            },
          ].map((card, idx) => (
            <div key={idx} className="glass-card rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">{card.label}</div>
                <div className="text-2xl font-extrabold text-white mt-1">{card.value}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{card.sub}</div>
              </div>
              <div className="w-11 h-11 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center">
                {card.icon}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ADD GAME + UPLOAD EXE TAB */}
      {subTab === 'add' && (
        <form onSubmit={handleCreateGame} className="glass-panel rounded-3xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameTitleEn}</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (!exeFilename || exeFilename === 'MyGame.exe') {
                    setExeFilename(`${e.target.value.replace(/[^a-zA-Z0-9]/g, '') || 'Game'}.exe`);
                  }
                }}
                placeholder="e.g. Thunder Arena"
                dir="ltr"
                className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameTitleFa}</label>
              <input
                type="text"
                value={titleFa}
                onChange={(e) => setTitleFa(e.target.value)}
                placeholder="مثلاً: طوفان آرنا"
                className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameDescFa}</label>
              <textarea
                rows={2}
                value={descriptionFa}
                onChange={(e) => setDescriptionFa(e.target.value)}
                placeholder="توضیح کوتاه فارسی برای بازیکنان..."
                className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2 text-sm text-white outline-none resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">English Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short English description..."
                dir="ltr"
                className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl px-3.5 py-2 text-sm text-white outline-none resize-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameGenre}</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                >
                  <option value="Action">Action / اکشن</option>
                  <option value="Racing">Racing / مسابقه‌ای</option>
                  <option value="RPG">RPG / نقش‌آفرینی</option>
                  <option value="Tactical">Tactical / تاکتیکال</option>
                  <option value="Indie">Indie / مستقل</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameDeveloper}</label>
                <input
                  type="text"
                  value={developer}
                  onChange={(e) => setDeveloper(e.target.value)}
                  className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameVersion}</label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  dir="ltr"
                  className="w-full bg-slate-950/80 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">{tr.gameExeName}</label>
              <div className="relative">
                <FileCode2 className="w-4 h-4 text-indigo-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                <input
                  type="text"
                  required
                  value={exeFilename}
                  onChange={(e) => setExeFilename(e.target.value)}
                  placeholder="MyGame.exe"
                  dir="ltr"
                  className="w-full bg-slate-950/80 border border-white/10 focus:border-indigo-400/60 rounded-xl py-2.5 ps-10 pe-3 text-sm text-white outline-none"
                />
              </div>
            </div>
          </div>

          {/* Cover Picker */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-300">{tr.gameCover}</label>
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
                  <span className="absolute bottom-1 start-1.5 text-[10px] font-bold bg-black/70 px-1.5 py-0.5 rounded text-white">
                    {c.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Upload EXE / ZIP Package */}
          <div className="p-4 rounded-2xl bg-indigo-500/[0.06] border border-indigo-400/25 space-y-3">
            <label className="block text-xs font-bold text-indigo-200 flex items-center gap-2">
              <Upload className="w-4 h-4" />
              <span>{tr.uploadExeFile}</span>
            </label>
            <input
              type="file"
              accept=".exe,.zip,.msi"
              onChange={(e) => setExeFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-300 file:me-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-500 file:text-white hover:file:bg-indigo-400 cursor-pointer"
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
                <span>{tr.sampleExeBtn}</span>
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
              <span>{tr.featuredCheckbox}</span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-white shadow-glow-indigo flex items-center gap-2 transition disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{loading ? '...' : tr.createGameBtn}</span>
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
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm text-white truncate">
                      {lang === 'fa' && game.title_fa ? game.title_fa : game.title}
                    </h4>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      {tr.free}
                    </span>
                    {game.featured && (
                      <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        ★ Featured
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap gap-2">
                    <span dir="ltr">
                      v{game.version} · {game.exe_filename}
                    </span>
                    <span>•</span>
                    <span>
                      {game.download_url
                        ? `${game.file_type.toUpperCase()} (${(game.file_size_bytes / 1024).toFixed(1)} KB · ${game.download_count} DL)`
                        : lang === 'fa'
                        ? 'بدون فایل EXE'
                        : 'No EXE attached'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 cursor-pointer flex items-center gap-1.5 transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{lang === 'fa' ? 'آپلود فایل EXE' : 'Upload EXE'}</span>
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
                    {lang === 'fa' ? 'ساخت EXE نمونه' : 'Sample EXE'}
                  </button>
                )}

                <button
                  onClick={() => handleDeleteGame(game)}
                  className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 border border-rose-500/25 transition"
                  title={lang === 'fa' ? 'حذف بازی' : 'Delete game'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* USERS MANAGEMENT TAB */}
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
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        u.role === 'admin'
                          ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {u.role === 'admin' ? tr.roleAdmin : tr.roleUser}
                    </span>
                    <span
                      className={`w-2 h-2 rounded-full ${
                        u.current_game_title
                          ? 'bg-emerald-400'
                          : u.status === 'offline'
                          ? 'bg-slate-600'
                          : 'bg-cyan-400'
                      }`}
                    />
                  </div>
                  <div className="text-xs text-slate-400 flex flex-wrap gap-3 mt-0.5" dir="ltr">
                    <span>{u.email}</span>
                    <span>·</span>
                    <span>{u.phone}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {u.email_verified && u.phone_verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-lg">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{lang === 'fa' ? 'تایید ایمیل + پیامک' : 'OTP Verified'}</span>
                  </span>
                )}
                {u.id !== currentUser.id && (
                  <button
                    onClick={() => handleToggleRole(u)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 transition"
                  >
                    {u.role === 'admin'
                      ? lang === 'fa'
                        ? 'تنزل به کاربر'
                        : 'Demote to User'
                      : lang === 'fa'
                      ? 'ارتقا به مدیر'
                      : 'Promote to Admin'}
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
