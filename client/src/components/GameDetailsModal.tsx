import React from 'react';
import { X, Star, Download, Play, Square, FileDown, HardDrive, Calendar } from 'lucide-react';
import { Game, Language, LocalGameState } from '../types';
import { t } from '../i18n';
import { AriaApiClient } from '../lib/api';

interface GameDetailsModalProps {
  lang: Language;
  game: Game;
  localState?: LocalGameState;
  api: AriaApiClient;
  onClose: () => void;
  onInstallAndPlay: (game: Game) => void;
  onPlayInstalled: (game: Game) => void;
  onStopPlaying: (game: Game) => void;
}

export const GameDetailsModal: React.FC<GameDetailsModalProps> = ({
  lang,
  game,
  localState,
  api,
  onClose,
  onInstallAndPlay,
  onPlayInstalled,
  onStopPlaying,
}) => {
  const tr = t(lang);
  const title = lang === 'fa' && game.title_fa ? game.title_fa : game.title;
  const desc = lang === 'fa' && game.description_fa ? game.description_fa : game.description;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl border border-white/15">
        <div className="relative h-56 bg-slate-900">
          <img
            src={api.resolveAssetUrl(game.cover_url)}
            alt={game.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080d19] via-[#080d19]/40 to-transparent" />
          <button
            onClick={onClose}
            className="absolute top-4 end-4 w-9 h-9 rounded-xl bg-black/60 hover:bg-black/85 border border-white/15 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute bottom-4 start-6 end-6 flex items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold bg-emerald-500 text-slate-950">
                  {tr.free}
                </span>
                <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-white/10 text-white">
                  {game.genre}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {game.rating.toFixed(1)}
                </span>
              </div>
              <h2 className="text-2xl font-extrabold text-white">{title}</h2>
              <div className="text-xs text-slate-300" dir="ltr">
                {game.developer} · v{game.version}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed">{desc}</p>

          {/* Tags */}
          <div className="flex flex-wrap gap-2">
            {game.tags.map((tag, i) => (
              <span
                key={i}
                className="px-2.5 py-1 rounded-lg text-xs bg-white/[0.05] border border-white/[0.08] text-slate-300"
              >
                #{tag}
              </span>
            ))}
          </div>

          {/* File metadata */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <div className="text-slate-500 flex items-center gap-1">
                <HardDrive className="w-3.5 h-3.5" />
                <span>{lang === 'fa' ? 'فایل اجرایی' : 'Executable'}</span>
              </div>
              <div className="text-white font-bold mt-1 truncate" dir="ltr">
                {game.exe_filename}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <div className="text-slate-500 flex items-center gap-1">
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'fa' ? 'دانلودها' : 'Downloads'}</span>
              </div>
              <div className="text-white font-bold mt-1">
                {game.download_count}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <div className="text-slate-500 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>{lang === 'fa' ? 'وضعیت فایل' : 'Package'}</span>
              </div>
              <div className="text-cyan-300 font-bold mt-1">
                {game.download_url
                  ? `${game.file_type.toUpperCase()} · ${(game.file_size_bytes / 1024).toFixed(1)} KB`
                  : lang === 'fa'
                  ? 'آماده اجرا'
                  : 'Ready'}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
            {game.download_url ? (
              <a
                href={api.getDownloadUrl(game)}
                download={game.exe_filename}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white/[0.07] hover:bg-white/[0.13] border border-white/10 text-cyan-200 flex items-center gap-2 transition"
              >
                <FileDown className="w-4 h-4" />
                <span>{tr.downloadExe}</span>
              </a>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2.5">
              {localState?.playing ? (
                <button
                  onClick={() => onStopPlaying(game)}
                  className="px-6 py-2.5 rounded-xl font-bold text-sm bg-rose-500 hover:bg-rose-400 text-white flex items-center gap-2 transition"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>{tr.stopPlaying}</span>
                </button>
              ) : localState?.installed ? (
                <button
                  onClick={() => onPlayInstalled(game)}
                  className="px-6 py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 shadow-glow-emerald flex items-center gap-2 transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{tr.playNow}</span>
                </button>
              ) : (
                <button
                  disabled={localState?.downloading}
                  onClick={() => onInstallAndPlay(game)}
                  className="px-6 py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white shadow-glow flex items-center gap-2 transition disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>{localState?.downloading ? `${localState.downloadProgress || 0}%` : tr.installPlay}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
