import React from 'react';
import { Library, Play, Square, Trash2, FileDown, Clock, Store } from 'lucide-react';
import { Game, Language, LocalGameState } from '../types';
import { t } from '../i18n';
import { AriaApiClient } from '../lib/api';

interface LibraryViewProps {
  lang: Language;
  games: Game[];
  localGames: Record<string, LocalGameState>;
  api: AriaApiClient;
  onPlayInstalled: (game: Game) => void;
  onStopPlaying: (game: Game) => void;
  onUninstall: (game: Game) => void;
  onGoStore: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  lang,
  games,
  localGames,
  api,
  onPlayInstalled,
  onStopPlaying,
  onUninstall,
  onGoStore,
}) => {
  const tr = t(lang);
  const installedGames = games.filter((g) => localGames[g.id]?.installed || localGames[g.id]?.playing);

  if (installedGames.length === 0) {
    return (
      <div className="glass-panel rounded-3xl p-12 text-center max-w-lg mx-auto my-10 space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center mx-auto text-cyan-300">
          <Library className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-white">{tr.library}</h3>
        <p className="text-sm text-slate-400">{tr.libraryEmpty}</p>
        <button
          onClick={onGoStore}
          className="px-5 py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-glow inline-flex items-center gap-2"
        >
          <Store className="w-4 h-4" />
          <span>{tr.browseStore}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2.5">
            <Library className="w-5 h-5 text-cyan-400" />
            <span>{tr.library}</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {installedGames.length} {lang === 'fa' ? 'بازی رایگان نصب شده' : 'installed free games'}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {installedGames.map((game) => {
          const st = localGames[game.id];
          const title = lang === 'fa' && game.title_fa ? game.title_fa : game.title;
          return (
            <div
              key={game.id}
              className={`glass-card rounded-2xl p-3.5 flex flex-col sm:flex-row items-center gap-4 ${
                st?.playing ? 'border-emerald-400/40 shadow-glow-emerald' : ''
              }`}
            >
              <img
                src={api.resolveAssetUrl(game.cover_url)}
                alt={game.title}
                className="w-full sm:w-40 h-24 rounded-xl object-cover shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1 text-center sm:text-start">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h3 className="text-base font-bold text-white truncate">{title}</h3>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {tr.free}
                  </span>
                  {st?.playing && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 live-pulse" />
                      {tr.playingNow}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-slate-400">
                  <span>{game.genre}</span>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    {tr.playtime}: {st?.playtimeMinutes || 0} {tr.minutes}
                  </span>
                  <span>•</span>
                  <span dir="ltr" className="text-slate-500">
                    v{game.version} · {game.exe_filename}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {game.download_url && (
                  <a
                    href={api.getDownloadUrl(game)}
                    download={game.exe_filename}
                    title={tr.downloadExe}
                    className="p-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-cyan-300 border border-white/10 transition"
                  >
                    <FileDown className="w-4 h-4" />
                  </a>
                )}

                {st?.playing ? (
                  <button
                    onClick={() => onStopPlaying(game)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-500 hover:bg-rose-400 text-white flex items-center gap-1.5 transition"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{tr.stopPlaying}</span>
                  </button>
                ) : (
                  <button
                    onClick={() => onPlayInstalled(game)}
                    className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 flex items-center gap-1.5 transition shadow-glow-emerald"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{tr.playNow}</span>
                  </button>
                )}

                <button
                  onClick={() => onUninstall(game)}
                  title={tr.uninstall}
                  className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
