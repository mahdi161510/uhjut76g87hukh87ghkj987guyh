import React from 'react';
import { Minus, Square, X, Wifi, WifiOff, Gamepad2, Globe } from 'lucide-react';
import { Language, ServerInfo, User } from '../types';
import { t } from '../i18n';
import { closeWindow, isTauriEnv, minimizeWindow, toggleMaximizeWindow } from '../lib/tauriBridge';

interface TitleBarProps {
  lang: Language;
  onToggleLang: () => void;
  serverOnline: boolean;
  serverInfo: ServerInfo | null;
  user: User | null;
  isPlayingTitle: string | null;
  apiBaseUrl: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  lang,
  onToggleLang,
  serverOnline,
  serverInfo,
  user,
  isPlayingTitle,
  apiBaseUrl,
}) => {
  const tr = t(lang);
  const inTauri = isTauriEnv();

  return (
    <header
      data-tauri-drag-region
      className="h-11 shrink-0 border-b border-white/[0.07] bg-[#070c17]/95 backdrop-blur-xl px-3.5 flex items-center justify-between select-none z-30"
    >
      {/* Brand & Server Status */}
      <div className="flex items-center gap-3" data-tauri-drag-region>
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="AriaPlay"
            className="w-6 h-6 rounded-lg shadow-glow object-cover"
          />
          <span className="font-bold tracking-tight text-sm bg-gradient-to-r from-cyan-300 via-sky-200 to-indigo-300 bg-clip-text text-transparent">
            {tr.brand}
          </span>
          <span className="hidden sm:inline text-[11px] text-slate-500 font-medium">
            {tr.brandSub}
          </span>
        </div>

        <div className="h-4 w-px bg-white/10 hidden sm:block" />

        {/* VPS status pill */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
            serverOnline
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/20'
          }`}
          title={apiBaseUrl}
        >
          {serverOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span>
            {serverOnline
              ? `${tr.connectedVps}${serverInfo ? ` · ${serverInfo.online_users} ${tr.onlineCount}` : ''}`
              : tr.disconnectedVps}
          </span>
        </div>

        {/* Live Playing indicator for self */}
        {user && isPlayingTitle && (
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 shadow-glow-emerald">
            <span className="w-2 h-2 rounded-full bg-emerald-400 live-pulse" />
            <Gamepad2 className="w-3.5 h-3.5" />
            <span className="truncate max-w-[220px]">
              {tr.playingNow}: {isPlayingTitle}
            </span>
          </div>
        )}
      </div>

      {/* Right controls: language + window controls */}
      <div className="flex items-center gap-1.5">
        {!inTauri && (
          <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 me-1">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            {tr.simulatedBadge}
          </span>
        )}

        <button
          onClick={onToggleLang}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] transition"
          title="تغییر زبان / Switch Language"
        >
          <Globe className="w-3.5 h-3.5 text-cyan-400" />
          <span>{lang === 'fa' ? 'EN' : 'فارسی'}</span>
        </button>

        {inTauri && (
          <div className="flex items-center ms-2 gap-0.5">
            <button
              onClick={() => minimizeWindow()}
              className="w-8 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition"
              aria-label="Minimize"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => toggleMaximizeWindow()}
              className="w-8 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition"
              aria-label="Maximize"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              onClick={() => closeWindow()}
              className="w-8 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-500/80 transition"
              aria-label="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
