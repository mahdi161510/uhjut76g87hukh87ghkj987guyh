import React from 'react';
import { Minus, Square, X, Wifi, WifiOff, Gamepad2, Server } from 'lucide-react';
import { ServerInfo, User } from '../types';
import { closeWindow, isTauriEnv, minimizeWindow, toggleMaximizeWindow } from '../lib/tauriBridge';

interface TitleBarProps {
  serverOnline: boolean;
  serverInfo: ServerInfo | null;
  user: User | null;
  isPlayingTitle: string | null;
  apiBaseUrl: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  serverOnline,
  serverInfo,
  user,
  isPlayingTitle,
  apiBaseUrl,
}) => {
  const inTauri = isTauriEnv();

  return (
    <header
      data-tauri-drag-region
      className="h-11 shrink-0 border-b border-white/[0.07] bg-[#070c16]/95 backdrop-blur-xl px-4 flex items-center justify-between select-none z-30"
    >
      {/* Left: Brand + VPS status + Live Now Playing */}
      <div className="flex items-center gap-3.5 min-w-0" data-tauri-drag-region>
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="AriaPlay"
            className="w-6 h-6 rounded-lg shadow-glow object-cover"
          />
          <div className="flex items-baseline gap-2">
            <span className="font-extrabold tracking-tight text-sm text-white">
              Aria<span className="text-cyan-400">Play</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 hidden sm:inline">
              Launcher v1.0
            </span>
          </div>
        </div>

        <div className="h-4 w-px bg-white/10 hidden sm:block" />

        {/* VPS Status Pill */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border tabular-nums ${
            serverOnline
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
          }`}
          title={`VPS Endpoint: ${apiBaseUrl}`}
        >
          {serverOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          <span>
            {serverOnline
              ? `VPS Online${serverInfo ? ` · ${serverInfo.online_users} Active` : ''}`
              : 'Server Disconnected'}
          </span>
        </div>

        {/* Active Playing Session Indicator */}
        {user && isPlayingTitle && (
          <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-200 border border-emerald-400/35 shadow-glow-emerald">
            <span className="w-2 h-2 rounded-full bg-emerald-400 live-pulse" />
            <Gamepad2 className="w-3.5 h-3.5 text-emerald-300" />
            <span className="truncate max-w-[240px]">
              Playing: <strong className="text-white">{isPlayingTitle}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Right: Endpoint badge & Window Controls */}
      <div className="flex items-center gap-2">
        <div
          className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.07] text-[11px] text-slate-400 max-w-[260px]"
          title={apiBaseUrl}
        >
          <Server className="w-3 h-3 text-cyan-400 shrink-0" />
          <span className="truncate font-mono text-[10px] text-slate-300">{apiBaseUrl}</span>
        </div>

        {!inTauri && (
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            Live Web Preview
          </span>
        )}

        {inTauri && (
          <div className="flex items-center ms-1 gap-0.5">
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
              className="w-8 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-rose-500/85 transition"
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
