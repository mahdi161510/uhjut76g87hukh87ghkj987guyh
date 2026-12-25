import React, { useMemo, useState } from 'react';
import {
  Users,
  UserPlus,
  Check,
  X,
  Gamepad2,
  Send,
  Clock,
  Activity,
} from 'lucide-react';
import { FriendEntry, Game, User } from '../types';

interface FriendsPanelProps {
  friends: FriendEntry[];
  currentUser: User;
  activePlayingGame: Game | null;
  elapsedSeconds: number;
  compactDock?: boolean;
  onSendRequest: (target: string) => Promise<void>;
  onAcceptRequest: (id: string) => Promise<void>;
  onDeleteFriendship: (id: string) => Promise<void>;
  onInviteFriend: (friendId: string, game: Game) => Promise<void>;
}

function formatPlayingDuration(sinceIso: string | null): string {
  if (!sinceIso) return '';
  const diffMin = Math.max(1, Math.floor((Date.now() - new Date(sinceIso).getTime()) / 60000));
  if (diffMin >= 60) return `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`;
  return `${diffMin}m`;
}

export const FriendsPanel: React.FC<FriendsPanelProps> = ({
  friends,
  currentUser,
  activePlayingGame,
  elapsedSeconds,
  compactDock = false,
  onSendRequest,
  onAcceptRequest,
  onDeleteFriendship,
  onInviteFriend,
}) => {
  const [targetInput, setTargetInput] = useState('');
  const [sending, setSending] = useState(false);

  const pendingIn = useMemo(() => friends.filter((f) => f.status === 'pending_in'), [friends]);
  const pendingOut = useMemo(() => friends.filter((f) => f.status === 'pending_out'), [friends]);
  const accepted = useMemo(() => friends.filter((f) => f.status === 'accepted'), [friends]);

  const inGameFriends = useMemo(
    () => accepted.filter((f) => Boolean(f.user.current_game_title)),
    [accepted]
  );
  const onlineFriends = useMemo(
    () => accepted.filter((f) => !f.user.current_game_title && f.user.status !== 'offline'),
    [accepted]
  );
  const offlineFriends = useMemo(
    () => accepted.filter((f) => !f.user.current_game_title && f.user.status === 'offline'),
    [accepted]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetInput.trim()) return;
    setSending(true);
    try {
      await onSendRequest(targetInput.trim());
      setTargetInput('');
    } finally {
      setSending(false);
    }
  };

  const renderFriendRow = (entry: FriendEntry) => {
    const f = entry.user;
    const isPlaying = Boolean(f.current_game_title);
    const isOnline = isPlaying || f.status !== 'offline';

    return (
      <div
        key={entry.friendship_id}
        className={`rounded-2xl transition ${
          compactDock
            ? 'p-2.5 bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.06]'
            : 'glass-card p-3.5 flex items-center justify-between gap-3'
        } ${isPlaying ? 'border-emerald-400/35 bg-emerald-500/[0.06]' : ''}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <img
              src={f.avatar_url || '/logo.png'}
              alt={f.username}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/logo.png';
              }}
              className={`w-10 h-10 rounded-xl object-cover bg-slate-800 border ${
                isPlaying ? 'border-emerald-400/60' : 'border-white/10'
              }`}
            />
            <span
              className={`w-3 h-3 rounded-full ring-2 ring-[#080d19] absolute -bottom-0.5 -right-0.5 ${
                isPlaying
                  ? 'bg-emerald-400 live-pulse'
                  : isOnline
                  ? 'bg-cyan-400'
                  : 'bg-slate-600'
              }`}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white truncate">{f.username}</span>
              {isPlaying && (
                <span className="text-[10px] font-extrabold tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 shrink-0">
                  IN-GAME
                </span>
              )}
            </div>

            {isPlaying ? (
              <div className="flex items-center gap-1.5 mt-0.5 text-xs text-emerald-300 font-medium truncate">
                <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  Playing <strong className="text-white">{f.current_game_title}</strong>
                </span>
                {f.playing_since && (
                  <span className="text-[11px] text-emerald-400/80 shrink-0 tabular-nums">
                    · {formatPlayingDuration(f.playing_since)}
                  </span>
                )}
              </div>
            ) : isOnline ? (
              <div className="text-[11px] text-cyan-300/90 mt-0.5 font-medium">
                {f.status === 'away' ? 'Away' : f.status === 'busy' ? 'Do Not Disturb' : 'Online'}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 mt-0.5">Offline</div>
            )}
          </div>
        </div>

        {!compactDock && (
          <div className="flex items-center gap-1.5 shrink-0">
            {activePlayingGame && isOnline && (
              <button
                onClick={() => onInviteFriend(f.id, activePlayingGame)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border border-cyan-400/30 flex items-center gap-1.5 transition"
              >
                <Send className="w-3 h-3" />
                <span>Invite</span>
              </button>
            )}
            <button
              onClick={() => onDeleteFriendship(entry.friendship_id)}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-300 hover:bg-rose-500/10 transition"
              title="Remove friend"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const minutesElapsed = Math.floor(elapsedSeconds / 60);
  const secondsRem = elapsedSeconds % 60;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-cyan-400">
            Social & Presence
          </div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2.5 mt-0.5">
            <Users className="w-5 h-5 text-cyan-400" />
            <span>{compactDock ? 'Friends Activity' : 'Friends & Live Status'}</span>
          </h2>
          {!compactDock && (
            <p className="text-xs text-slate-400 mt-0.5">
              Real-time WebSocket presence showing who is online and what game friends are playing.
            </p>
          )}
        </div>
        {!compactDock && (
          <div className="flex items-center gap-2 text-xs tabular-nums">
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 font-bold">
              {inGameFriends.length} In-Game
            </span>
            <span className="px-3 py-1 rounded-full bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 font-bold">
              {inGameFriends.length + onlineFriends.length} Online
            </span>
          </div>
        )}
      </div>

      {/* Self Live Presence Banner */}
      {!compactDock && (
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <img
              src={currentUser.avatar_url || '/logo.png'}
              alt={currentUser.username}
              className="w-11 h-11 rounded-xl object-cover border border-cyan-400/40"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-white">{currentUser.username}</span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                  Your Status
                </span>
              </div>
              {activePlayingGame ? (
                <div className="text-xs text-emerald-300 font-semibold flex items-center gap-2 mt-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 live-pulse" />
                  <span>
                    Playing <strong className="text-white">{activePlayingGame.title}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-400/80 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {String(minutesElapsed).padStart(2, '0')}:{String(secondsRem).padStart(2, '0')}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Online — launch any free game to broadcast live In-Game status to friends.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Friend Form */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <UserPlus className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 left-3.5" />
          <input
            type="text"
            value={targetInput}
            onChange={(e) => setTargetInput(e.target.value)}
            placeholder="Add friend by username or email..."
            className="w-full bg-slate-900/85 border border-white/10 focus:border-cyan-400/50 rounded-xl py-2.5 pl-10 pr-3.5 text-xs text-white placeholder:text-slate-500 outline-none transition"
          />
        </div>
        <button
          type="submit"
          disabled={sending}
          className="px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-indigo-500 hover:from-cyan-400 hover:to-indigo-400 text-white shrink-0 transition disabled:opacity-50"
        >
          Add Friend
        </button>
      </form>

      {/* Incoming Friend Requests */}
      {pendingIn.length > 0 && (
        <div className="rounded-2xl p-3.5 bg-amber-500/[0.07] border border-amber-400/30 space-y-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
            Incoming Friend Requests ({pendingIn.length})
          </div>
          <div className="space-y-2">
            {pendingIn.map((req) => (
              <div
                key={req.friendship_id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/75 border border-white/10"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={req.user.avatar_url || '/logo.png'}
                    alt={req.user.username}
                    className="w-8 h-8 rounded-lg object-cover bg-slate-800"
                  />
                  <span className="text-xs font-bold text-white truncate">{req.user.username}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => onAcceptRequest(req.friendship_id)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Accept</span>
                  </button>
                  <button
                    onClick={() => onDeleteFriendship(req.friendship_id)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-rose-500/30 text-slate-300 hover:text-rose-200 text-xs font-semibold"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Outgoing Pending */}
      {!compactDock && pendingOut.length > 0 && (
        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
          <span className="font-semibold">Pending Sent:</span>
          {pendingOut.map((p) => (
            <span
              key={p.friendship_id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/10 text-slate-300"
            >
              <span>{p.user.username}</span>
              <button
                onClick={() => onDeleteFriendship(p.friendship_id)}
                className="text-slate-500 hover:text-rose-300"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Categorized Friends List */}
      <div className="space-y-4">
        {inGameFriends.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-400 px-1">
              In-Game — {inGameFriends.length}
            </div>
            <div className={compactDock ? 'space-y-2' : 'grid grid-cols-1 gap-2.5'}>
              {inGameFriends.map(renderFriendRow)}
            </div>
          </div>
        )}

        {onlineFriends.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-cyan-400 px-1">
              Online — {onlineFriends.length}
            </div>
            <div className={compactDock ? 'space-y-2' : 'grid grid-cols-1 gap-2.5'}>
              {onlineFriends.map(renderFriendRow)}
            </div>
          </div>
        )}

        {offlineFriends.length > 0 && (
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 px-1">
              Offline — {offlineFriends.length}
            </div>
            <div className={compactDock ? 'space-y-2' : 'grid grid-cols-1 gap-2.5'}>
              {offlineFriends.map(renderFriendRow)}
            </div>
          </div>
        )}

        {accepted.length === 0 && pendingIn.length === 0 && (
          <div className="rounded-2xl p-8 text-center bg-white/[0.02] border border-white/[0.06] text-xs text-slate-400">
            No friends in your list yet. Search by username above to connect with players.
          </div>
        )}
      </div>
    </div>
  );
};
