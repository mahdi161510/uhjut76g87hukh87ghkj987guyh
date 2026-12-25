import React, { useMemo, useState } from 'react';
import {
  Search,
  Star,
  Download,
  Play,
  Square,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  HardDrive,
  CheckCircle2,
  FileDown,
  Info,
  Plus,
} from 'lucide-react';
import { Game, LocalGameState } from '../types';
import { AriaApiClient } from '../lib/api';

interface StoreViewProps {
  games: Game[];
  localGames: Record<string, LocalGameState>;
  api: AriaApiClient;
  onInstallAndPlay: (game: Game) => void;
  onStopPlaying: (game: Game) => void;
  onPlayInstalled: (game: Game) => void;
  onOpenDetails: (game: Game) => void;
  onOpenAdmin?: () => void;
  isAdmin: boolean;
}

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'Ready';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const StoreView: React.FC<StoreViewProps> = ({
  games,
  localGames,
  api,
  onInstallAndPlay,
  onStopPlaying,
  onPlayInstalled,
  onOpenDetails,
  onOpenAdmin,
  isAdmin,
}) => {
  const [search, setSearch] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [heroIdx, setHeroIdx] = useState(0);

  const featuredGames = useMemo(() => {
    const feat = games.filter((g) => g.featured);
    return feat.length > 0 ? feat : games.slice(0, 3);
  }, [games]);

  const genres = useMemo(() => {
    const set = new Set<string>();
    games.forEach((g) => {
      if (g.genre) set.add(g.genre);
    });
    return ['all', ...Array.from(set)];
  }, [games]);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      const genreOk = selectedGenre === 'all' || g.genre === selectedGenre;
      const searchOk =
        !q ||
        g.title.toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q) ||
        (g.genre || '').toLowerCase().includes(q) ||
        (g.developer || '').toLowerCase().includes(q);
      return genreOk && searchOk;
    });
  }, [games, search, selectedGenre]);

  const heroGame = featuredGames[heroIdx % Math.max(featuredGames.length, 1)];

  return (
    <div className="space-y-6">
      {/* Cinematic Hero Showcase */}
      {heroGame && (
        <div className="relative rounded-3xl overflow-hidden border border-white/10 min-h-[300px] sm:min-h-[330px] group shadow-2xl">
          <img
            src={api.resolveAssetUrl(heroGame.cover_url)}
            alt={heroGame.title}
            className="absolute inset-0 w-full h-full object-cover scale-[1.02] group-hover:scale-105 transition-transform duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060a14] via-[#060a14]/70 to-black/20" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#060a14]/95 via-[#060a14]/55 to-transparent" />

          <div className="relative z-10 p-6 sm:p-8 h-full flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase bg-cyan-500/20 text-cyan-200 border border-cyan-400/35 backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                <span>Featured · 100% Free</span>
              </span>

              {featuredGames.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-300 mr-1 tabular-nums">
                    {String((heroIdx % featuredGames.length) + 1).padStart(2, '0')} /{' '}
                    {String(featuredGames.length).padStart(2, '0')}
                  </span>
                  <button
                    onClick={() =>
                      setHeroIdx((prev) => (prev - 1 + featuredGames.length) % featuredGames.length)
                    }
                    className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 flex items-center justify-center text-white backdrop-blur-md transition"
                    aria-label="Previous featured game"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setHeroIdx((prev) => (prev + 1) % featuredGames.length)}
                    className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 flex items-center justify-center text-white backdrop-blur-md transition"
                    aria-label="Next featured game"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold tracking-wide">
                  FREE
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-white/10 text-slate-200 backdrop-blur-md font-medium">
                  {heroGame.genre}
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {heroGame.rating.toFixed(1)}
                </span>
                <span className="text-slate-400 font-mono text-[11px]">
                  v{heroGame.version} · {heroGame.developer}
                </span>
              </div>

              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                {heroGame.title}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed line-clamp-2 max-w-xl">
                {heroGame.description}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {(() => {
                  const st = localGames[heroGame.id];
                  if (st?.playing) {
                    return (
                      <button
                        onClick={() => onStopPlaying(heroGame)}
                        className="px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-rose-500 hover:bg-rose-400 text-white flex items-center gap-2 transition"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>Stop Playing</span>
                      </button>
                    );
                  }
                  if (st?.installed) {
                    return (
                      <button
                        onClick={() => onPlayInstalled(heroGame)}
                        className="px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 shadow-glow-emerald flex items-center gap-2 transition"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Play Now</span>
                      </button>
                    );
                  }
                  return (
                    <button
                      onClick={() => onInstallAndPlay(heroGame)}
                      disabled={st?.downloading}
                      className="px-6 py-2.5 rounded-xl font-bold text-xs sm:text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white shadow-glow flex items-center gap-2 transition disabled:opacity-60"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {st?.downloading
                          ? `Installing... ${st.downloadProgress || 0}%`
                          : 'Install & Play Free'}
                      </span>
                    </button>
                  );
                })()}

                <button
                  onClick={() => onOpenDetails(heroGame)}
                  className="px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-white/10 hover:bg-white/15 border border-white/15 text-white backdrop-blur-md flex items-center gap-2 transition"
                >
                  <Info className="w-4 h-4" />
                  <span>View Details</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section Header, Category Filters & Search */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-cyan-400">
              Free Catalog
            </div>
            <h3 className="text-lg font-extrabold text-white">
              All Free Releases{' '}
              <span className="text-xs font-semibold text-slate-500 tabular-nums ml-1">
                ({filteredGames.length})
              </span>
            </h3>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 left-3.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search games, genres, or studios..."
                className="w-full bg-slate-900/85 border border-white/10 focus:border-cyan-400/50 rounded-xl py-2 pl-10 pr-3.5 text-xs text-white placeholder:text-slate-500 outline-none transition"
              />
            </div>
            {isAdmin && onOpenAdmin && (
              <button
                onClick={onOpenAdmin}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-400/35 whitespace-nowrap flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Publish Game</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {genres.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                onClick={() => setSelectedGenre(genre)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                    : 'bg-white/[0.03] text-slate-400 border-white/[0.07] hover:text-white hover:bg-white/[0.07]'
                }`}
              >
                {genre === 'all' ? 'All Games' : genre}
              </button>
            );
          })}
        </div>
      </div>

      {/* Free Games Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredGames.map((game) => {
          const st = localGames[game.id];
          const hasFile = Boolean(game.download_url);
          return (
            <div
              key={game.id}
              className="glass-card rounded-2xl overflow-hidden flex flex-col group"
            >
              <div
                onClick={() => onOpenDetails(game)}
                className="relative h-44 cursor-pointer overflow-hidden bg-slate-900"
              >
                <img
                  src={api.resolveAssetUrl(game.cover_url)}
                  alt={game.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#080d19] via-transparent to-black/25" />
                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide bg-emerald-500 text-slate-950 shadow">
                    FREE
                  </span>
                  {st?.playing && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold tracking-wide bg-cyan-400 text-slate-950 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-950 live-pulse" />
                      IN-GAME
                    </span>
                  )}
                  {st?.installed && !st?.playing && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-950/85 text-cyan-300 border border-cyan-400/30 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Installed
                    </span>
                  )}
                </div>

                <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg bg-black/70 backdrop-blur-md text-[11px] font-bold text-amber-300 flex items-center gap-1 tabular-nums">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {game.rating.toFixed(1)}
                </div>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4
                        onClick={() => onOpenDetails(game)}
                        className="font-bold text-sm text-white group-hover:text-cyan-300 cursor-pointer transition truncate"
                      >
                        {game.title}
                      </h4>
                      <div className="text-[11px] text-slate-500 truncate">
                        {game.developer} · v{game.version}
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 shrink-0">
                      {game.genre}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {game.description}
                  </p>
                </div>

                {st?.downloading && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-cyan-300 font-semibold tabular-nums">
                      <span>Downloading {game.exe_filename}...</span>
                      <span>{st.downloadProgress || 0}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all duration-200"
                        style={{ width: `${st.downloadProgress || 0}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums">
                    <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      {hasFile
                        ? `${game.file_type.toUpperCase()} · ${formatSize(game.file_size_bytes)}`
                        : `v${game.version}`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {hasFile && (
                      <a
                        href={api.getDownloadUrl(game)}
                        download={game.exe_filename}
                        title="Download .EXE package"
                        className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-cyan-300 border border-white/[0.08] transition"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                      </a>
                    )}

                    {st?.playing ? (
                      <button
                        onClick={() => onStopPlaying(game)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white flex items-center gap-1.5 transition"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Stop</span>
                      </button>
                    ) : st?.installed ? (
                      <button
                        onClick={() => onPlayInstalled(game)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center gap-1.5 transition shadow-glow-emerald"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play</span>
                      </button>
                    ) : (
                      <button
                        disabled={st?.downloading}
                        onClick={() => onInstallAndPlay(game)}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white flex items-center gap-1.5 transition disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{st?.downloading ? `${st.downloadProgress || 0}%` : 'Install Free'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
