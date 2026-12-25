import React from 'react';
import {
  Store,
  Library,
  Users,
  ShieldCheck,
  Settings,
  LogOut,
  Gamepad2,
  ChevronDown,
} from 'lucide-react';
import { ActiveTab, Language, User, UserStatus } from '../types';
import { t } from '../i18n';

interface SidebarProps {
  lang: Language;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: User;
  onlineFriendsCount: number;
  pendingRequestsCount: number;
  onChangeStatus: (status: UserStatus) => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  lang,
  activeTab,
  onSelectTab,
  user,
  onlineFriendsCount,
  pendingRequestsCount,
  onChangeStatus,
  onOpenSettings,
  onLogout,
}) => {
  const tr = t(lang);
  const isAdmin = user.role === 'admin';

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    adminOnly?: boolean;
  }[] = [
    { id: 'store', label: tr.store, icon: <Store className="w-[18px] h-[18px]" /> },
    { id: 'library', label: tr.library, icon: <Library className="w-[18px] h-[18px]" /> },
    {
      id: 'friends',
      label: tr.friends,
      icon: <Users className="w-[18px] h-[18px]" />,
      badge: pendingRequestsCount > 0 ? pendingRequestsCount : onlineFriendsCount,
    },
    {
      id: 'admin',
      label: tr.adminPanel,
      icon: <ShieldCheck className="w-[18px] h-[18px]" />,
      adminOnly: true,
    },
  ];

  const statusDotColor =
    user.status === 'online'
      ? 'bg-emerald-400'
      : user.status === 'away'
      ? 'bg-cyan-400'
      : user.status === 'busy'
      ? 'bg-amber-400'
      : 'bg-slate-500';

  return (
    <aside className="w-[230px] shrink-0 border-e border-white/[0.07] bg-[#080d19]/90 backdrop-blur-xl flex flex-col justify-between p-3.5">
      <div className="space-y-5">
        {/* User Profile Mini Card */}
        <div className="glass-card rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              <img
                src={user.avatar_url || '/logo.png'}
                alt={user.username}
                className="w-10 h-10 rounded-xl object-cover bg-slate-800 border border-white/10"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/logo.png';
                }}
              />
              <span
                className={`w-3 h-3 rounded-full ${statusDotColor} ring-2 ring-[#080d19] absolute -bottom-0.5 -end-0.5`}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-white truncate">{user.username}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                    isAdmin
                      ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/30'
                      : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/20'
                  }`}
                >
                  {isAdmin ? tr.roleAdmin : tr.roleUser}
                </span>
              </div>
            </div>
          </div>

          {/* Status Switcher */}
          <div className="relative">
            <select
              value={user.status === 'offline' ? 'online' : user.status}
              onChange={(e) => onChangeStatus(e.target.value as UserStatus)}
              className="w-full appearance-none bg-slate-950/80 border border-white/10 rounded-xl px-2.5 py-1.5 pe-7 text-xs text-slate-200 outline-none focus:border-cyan-400/50 cursor-pointer"
            >
              <option value="online">● {tr.online}</option>
              <option value="away">● {tr.away}</option>
              <option value="busy">● {tr.busy}</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 end-2 pointer-events-none" />
          </div>

          {/* Current Game Playing Badge */}
          {user.current_game_title && (
            <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px] font-semibold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 live-pulse shrink-0" />
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{user.current_game_title}</span>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="space-y-1">
          {navItems
            .filter((item) => !item.adminOnly || isAdmin)
            .map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 text-cyan-200 border border-cyan-400/30 shadow-glow'
                      : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={item.adminOnly ? 'text-indigo-400' : active ? 'text-cyan-300' : ''}>
                      {item.icon}
                    </span>
                    <span>{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        item.id === 'friends' && pendingRequestsCount > 0
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>
      </div>

      {/* Bottom actions */}
      <div className="space-y-1.5 pt-3 border-t border-white/[0.06]">
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/[0.05] transition"
        >
          <Settings className="w-4 h-4 text-cyan-400" />
          <span>{tr.settings}</span>
        </button>
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-300/80 hover:text-rose-200 hover:bg-rose-500/10 transition"
        >
          <LogOut className="w-4 h-4" />
          <span>{tr.logout}</span>
        </button>
      </div>
    </aside>
  );
};
