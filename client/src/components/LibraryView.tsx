import React, { useEffect, useState } from 'react';
import {
  Library,
  Play,
  Square,
  Trash2,
  FileDown,
  Clock,
  Store,
  HardDrive,
  Gamepad2,
  FolderOpen,
} from 'lucide-react';
import { Game, LocalGameState } from '../types';
import { AriaApiClient } from '../lib/api';

interface LibraryViewProps {
  games: Game[];
  localGames: Record<string, LocalGameState>;
  api: AriaApiClient;
  onPlayInstalled: (game: Game) => void;
  onStopPlaying: (game: Game) => void;
  onUninstall: (game: Game) => void;
  onGoStore: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  games,
  localGames,
  api,
  onPlayInstalled,
  onStopPlaying,
  onUninstall,
  onGoStore,
}) => {
  const installedGames = games.filter(
    (g) => localGames[g.id]?.installed || localGames[g.id]?.playing
  );
  const [selectedId, setSelectedId] = useState<string | null>(installedGames[0]?.id || null);

  useEffect(() => {
    if (installedGames.length > 0 && !installedGames.some((g) => g.id === selectedId)) {
      setSelectedId(installedGames[0].id);
    }
  }, [installedGames, selectedId]);

  if (installedGames.length === 0) {
    return (
      <div className="glass-panel rounded-3xl p-12 text-center max-w-lg mx-auto my-12 space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center mx-auto text-cyan-300">
          <Library className="w-8 h-8" />
        </div>
        <h3 className="text-xl font-extrabold text-white">Your Library is Empty</h3>
        <p className="text-sm text-slate-400 leading-relaxed">
          Install any free title from the Store to launch games directly and share your live In-Game status with friends.
        </p>
        <button
          onClick={onGoStore}
          className="px-5 py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-glow inline-flex items-center gap-2"
        >
          <Store className="w-4 h-4" />
          <span>Browse Free Store</span>
        </button>
      </div>
    );
  }

  const activeGame = installedGames.find((g) => g.id === selectedId) || installedGames[0];
  const activeState = localGames[activeGame.id];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[540px]">
      {/* Left Master List (Steam Style) */}
      <div className="lg:col-span-4 space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-cyan-400">
              Collection
            </div>
            <h3 className="text-lg font-extrabold text-white">
              Installed Games{' '}
              <span className="text-xs text-slate-500 font-semibold tabular-nums">
                ({installedGames.length})
              </span>
            </h3>
          </div>
        </div>

        <div className="space-y-2">
          {installedGames.map((game) => {
            const st = localGames[game.id];
            const selected = game.id === activeGame.id;
            return (
              <button
                key={game.id}
                onClick={() => setSelectedId(game.id)}
                className={`w-full text-left p-2.5 rounded-2xl border flex items-center gap-3 transition ${
                  selected
                    ? 'bg-cyan-500/15 border-cyan-400/40 shadow-glow'
                    : 'bg-slate-900/60 border-white/[0.07] hover:bg-white/[0.05]'
                }`}
              >
                <img
                  src={api.resolveAssetUrl(game.cover_url)}
                  alt={game.title}
                  className="w-14 h-11 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">{game.title}</div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5 tabular-nums">
                    {st?.playing ? (
                      <span className="text-emerald-300 font-bold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 live-pulse" />
                        Playing
                      </span>
                    ) : (
                      <span>{game.genre}</span>
                    )}
                    <span>·</span>
                    <span>{st?.playtimeMinutes || 0}m</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Detail Hero Stage */}
      <div className="lg:col-span-8">
        <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 flex flex-col h-full">
          <div className="relative h-60 bg-slate-900">
            <img
              src={api.resolveAssetUrl(activeGame.cover_url)}
              alt={activeGame.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080d19] via-[#080d19]/50 to-transparent" />
            <div className="absolute bottom-5 left-6 right-6 flex items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-500 text-slate-950">
                    FREE TO PLAY
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-white/10 text-white">
                    {activeGame.genre}
                  </span>
                  {activeState?.playing && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 live-pulse" />
                      Active Session
                    </span>
                  )}
                </div>
                <h2 className="text-3xl font-extrabold text-white">{activeGame.title}</h2>
                <div className="text-xs text-slate-300 mt-0.5">
                  {activeGame.developer} · Version {activeGame.version}
                </div>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6 flex-1 flex flex-col justify-between">
            <div className="space-y-5">
              <p className="text-sm text-slate-300 leading-relaxed">{activeGame.description}</p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Playtime</span>
                  </div>
                  <div className="text-white font-bold mt-1 text-sm tabular-nums">
                    {activeState?.playtimeMinutes || 0} min
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Executable</span>
                  </div>
                  <div className="text-white font-bold mt-1 text-sm truncate">
                    {activeGame.exe_filename}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <Gamepad2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Presence</span>
                  </div>
                  <div className="text-emerald-300 font-bold mt-1 text-sm">
                    {activeState?.playing ? 'Broadcasting' : 'Ready'}
                  </div>
                </div>

                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/[0.07]">
                  <div className="text-slate-500 flex items-center gap-1.5">
                    <FolderOpen className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Version</span>
                  </div>
                  <div className="text-white font-bold mt-1 text-sm tabular-nums">
                    v{activeGame.version}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
              <div className="flex items-center gap-2">
                {activeGame.download_url && (
                  <a
                    href={api.getDownloadUrl(activeGame)}
                    download={activeGame.exe_filename}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 flex items-center gap-2 transition"
                  >
                    <FileDown className="w-4 h-4 text-cyan-400" />
                    <span>Download .EXE Package</span>
                  </a>
                )}
                <button
                  onClick={() => onUninstall(activeGame)}
                  className="px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 flex items-center gap-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Uninstall</span>
                </button>
              </div>

              {activeState?.playing ? (
                <button
                  onClick={() => onStopPlaying(activeGame)}
                  className="px-7 py-3 rounded-xl text-sm font-extrabold bg-rose-500 hover:bg-rose-400 text-white flex items-center gap-2 transition"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Stop Playing</span>
                </button>
              ) : (
                <button
                  onClick={() => onPlayInstalled(activeGame)}
                  className="px-8 py-3 rounded-xl text-sm font-extrabold bg-gradient-to-r from-emerald-400 to-cyan-400 hover:from-emerald-300 hover:to-cyan-300 text-slate-950 shadow-glow-emerald flex items-center gap-2 transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Launch Game</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
