import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Users, X } from 'lucide-react';
import {
  ActiveTab,
  FriendEntry,
  Game,
  LauncherConfig,
  LocalGameState,
  ServerInfo,
  ToastMessage,
  User,
  UserStatus,
} from './types';
import { AriaApiClient } from './lib/api';
import {
  downloadGamePackage,
  launchGameBinary,
  listenDownloadProgress,
  listenGameStopped,
  loadLauncherConfig,
  saveLauncherConfig,
  uninstallGameBinary,
} from './lib/tauriBridge';
import { TitleBar } from './components/TitleBar';
import { AuthScreen } from './components/AuthScreen';
import { Sidebar } from './components/Sidebar';
import { StoreView } from './components/StoreView';
import { LibraryView } from './components/LibraryView';
import { FriendsPanel } from './components/FriendsPanel';
import { AdminPanel } from './components/AdminPanel';
import { SettingsModal } from './components/SettingsModal';
import { GameDetailsModal } from './components/GameDetailsModal';
import { Toasts } from './components/Toasts';

export default function App() {
  const [config, setConfig] = useState<LauncherConfig>({
    server_url: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8080',
    install_dir: 'C:\\AriaPlay\\Games',
    auth_token: null,
  });
  const [configLoaded, setConfigLoaded] = useState(false);

  const [serverOnline, setServerOnline] = useState(false);
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);

  const [token, setToken] = useState<string | null>(() => localStorage.getItem('ariaplay_token'));
  const [user, setUser] = useState<User | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [localGames, setLocalGames] = useState<Record<string, LocalGameState>>(() => {
    try {
      const raw = localStorage.getItem('ariaplay_library');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>('store');
  const [showSettings, setShowSettings] = useState(false);
  const [showFriendsDock, setShowFriendsDock] = useState(false);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const activePlayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const api = useMemo(() => new AriaApiClient(config.server_url, token), [config.server_url, token]);

  useEffect(() => {
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
  }, []);

  const notify = useCallback((type: ToastMessage['type'], title: string, subtitle?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, title, subtitle }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    loadLauncherConfig().then((cfg) => {
      setConfig(cfg);
      if (cfg.auth_token && !localStorage.getItem('ariaplay_token')) {
        setToken(cfg.auth_token);
      }
      setConfigLoaded(true);
    });
  }, []);

  useEffect(() => {
    localStorage.setItem('ariaplay_library', JSON.stringify(localGames));
  }, [localGames]);

  const refreshServerAndGames = useCallback(async () => {
    try {
      const info = await api.getServerInfo();
      setServerInfo(info);
      setServerOnline(true);
      const list = await api.listGames();
      setGames(list);
    } catch {
      setServerOnline(false);
    }
  }, [api]);

  useEffect(() => {
    if (!configLoaded) return;
    refreshServerAndGames();
    const interval = setInterval(refreshServerAndGames, 25000);
    return () => clearInterval(interval);
  }, [configLoaded, refreshServerAndGames]);

  useEffect(() => {
    if (!configLoaded) return;
    if (!token) {
      setUser(null);
      setFriends([]);
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        setServerOnline(true);
      })
      .catch(() => {
        setToken(null);
        localStorage.removeItem('ariaplay_token');
        setUser(null);
      });
  }, [api, token, configLoaded]);

  const refreshFriends = useCallback(async () => {
    if (!token) return;
    try {
      const list = await api.listFriends();
      setFriends(list);
    } catch {
      // ignore
    }
  }, [api, token]);

  useEffect(() => {
    if (user) {
      refreshFriends();
    }
  }, [user?.id, refreshFriends]);

  useEffect(() => {
    if (!user || !token) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

    const connectWs = () => {
      if (cancelled) return;
      try {
        const ws = new WebSocket(api.getWsUrl());
        wsRef.current = ws;

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'presence_update') {
              setFriends((prev) =>
                prev.map((entry) =>
                  entry.user.id === msg.user_id
                    ? {
                        ...entry,
                        user: {
                          ...entry.user,
                          status: msg.status,
                          current_game_id: msg.current_game_id,
                          current_game_title: msg.current_game_title,
                          playing_since: msg.playing_since,
                        },
                      }
                    : entry
                )
              );
            } else if (msg.type === 'friend_request') {
              notify('info', 'New Friend Request', `${msg.from_user?.username} sent you a friend request.`);
              refreshFriends();
            } else if (msg.type === 'game_invite') {
              if (msg.from_user_id !== user.id) {
                notify('invite', `${msg.from_username} invited you to play!`, msg.game_title);
              }
            } else if (msg.type === 'game_updated') {
              refreshServerAndGames();
            }
          } catch {
            // ignore malformed message
          }
        };

        ws.onclose = () => {
          if (!cancelled) {
            reconnectTimeout = setTimeout(connectWs, 3000);
          }
        };
      } catch {
        if (!cancelled) {
          reconnectTimeout = setTimeout(connectWs, 3500);
        }
      }
    };

    connectWs();

    return () => {
      cancelled = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [api, user?.id, token, notify, refreshFriends, refreshServerAndGames]);

  useEffect(() => {
    let unlistenDl: (() => void) | null = null;
    let unlistenStop: (() => void) | null = null;

    listenDownloadProgress((ev) => {
      setLocalGames((prev) => ({
        ...prev,
        [ev.game_id]: {
          ...(prev[ev.game_id] || { gameId: ev.game_id, installed: false, playtimeMinutes: 0 }),
          downloadProgress: ev.percent,
          downloading: !ev.done,
          installed: ev.done ? true : prev[ev.game_id]?.installed || false,
        },
      }));
      if (ev.error) {
        notify('error', 'Download Failed', ev.error);
      }
    }).then((fn) => (unlistenDl = fn));

    listenGameStopped((ev) => {
      setLocalGames((prev) => {
        const cur = prev[ev.game_id];
        const addedMin = cur?.startedAt ? Math.max(1, Math.round((Date.now() - cur.startedAt) / 60000)) : 1;
        return {
          ...prev,
          [ev.game_id]: {
            ...(cur || { gameId: ev.game_id, installed: true, playtimeMinutes: 0 }),
            playing: false,
            startedAt: undefined,
            playtimeMinutes: (cur?.playtimeMinutes || 0) + addedMin,
          },
        };
      });
      if (user) {
        api.updatePlaying(null, null).then(setUser).catch(() => {});
      }
    }).then((fn) => (unlistenStop = fn));

    return () => {
      unlistenDl?.();
      unlistenStop?.();
    };
  }, [api, notify, user?.id]);

  const activePlayingGame = useMemo(
    () => games.find((g) => localGames[g.id]?.playing) || null,
    [games, localGames]
  );

  useEffect(() => {
    if (activePlayingGame) {
      setElapsedSeconds(0);
      activePlayTimerRef.current = setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);
    } else {
      setElapsedSeconds(0);
      if (activePlayTimerRef.current) {
        clearInterval(activePlayTimerRef.current);
        activePlayTimerRef.current = null;
      }
    }
    return () => {
      if (activePlayTimerRef.current) {
        clearInterval(activePlayTimerRef.current);
        activePlayTimerRef.current = null;
      }
    };
  }, [activePlayingGame?.id]);

  const handleAuthSuccess = async (newToken: string, newUser: User) => {
    setToken(newToken);
    localStorage.setItem('ariaplay_token', newToken);
    setUser(newUser);
    setActiveTab('store');
    const nextCfg = { ...config, auth_token: newToken };
    setConfig(nextCfg);
    await saveLauncherConfig(nextCfg);
    notify(
      'success',
      `Welcome back, ${newUser.username}`,
      newUser.role === 'admin'
        ? 'Administrator privileges active — Admin Studio unlocked.'
        : 'Connected to AriaPlay VPS.'
    );
  };

  const handleLogout = async () => {
    if (user) {
      api.updatePlaying(null, null).catch(() => {});
      api.updateStatus('offline').catch(() => {});
    }
    setToken(null);
    setUser(null);
    setFriends([]);
    localStorage.removeItem('ariaplay_token');
    const nextCfg = { ...config, auth_token: null };
    setConfig(nextCfg);
    await saveLauncherConfig(nextCfg);
  };

  const handleSaveSettings = async (nextCfg: LauncherConfig) => {
    setConfig(nextCfg);
    await saveLauncherConfig(nextCfg);
    notify('success', 'Settings Saved', `VPS Endpoint: ${nextCfg.server_url}`);
  };

  const handleChangeStatus = async (status: UserStatus) => {
    try {
      const updated = await api.updateStatus(status);
      setUser(updated);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const startPlayingSession = async (game: Game, exePath: string) => {
    setLocalGames((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((id) => {
        if (next[id].playing) {
          const added = next[id].startedAt ? Math.max(1, Math.round((Date.now() - next[id].startedAt!) / 60000)) : 1;
          next[id] = {
            ...next[id],
            playing: false,
            startedAt: undefined,
            playtimeMinutes: (next[id].playtimeMinutes || 0) + added,
          };
        }
      });
      next[game.id] = {
        ...(next[game.id] || { gameId: game.id, installed: true, playtimeMinutes: 0 }),
        installed: true,
        exePath,
        playing: true,
        startedAt: Date.now(),
        lastPlayedAt: new Date().toISOString(),
      };
      return next;
    });

    try {
      await launchGameBinary(game, exePath);
    } catch (err: any) {
      notify('error', 'Failed to Launch Executable', err.message);
      return;
    }

    if (user) {
      api
        .updatePlaying(game.id, game.title)
        .then((u) => setUser(u))
        .catch(() => {});
    }

    notify('success', `Now Playing ${game.title}`, 'Live In-Game status is visible to your friends.');
  };

  const handleInstallAndPlay = async (game: Game) => {
    setLocalGames((prev) => ({
      ...prev,
      [game.id]: {
        ...(prev[game.id] || { gameId: game.id, installed: false, playtimeMinutes: 0 }),
        downloading: true,
        downloadProgress: 5,
      },
    }));

    try {
      const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
      if (!inTauri) {
        for (const pct of [24, 52, 80, 100]) {
          await new Promise((r) => setTimeout(r, 140));
          setLocalGames((prev) => ({
            ...prev,
            [game.id]: {
              ...(prev[game.id] || { gameId: game.id, installed: false, playtimeMinutes: 0 }),
              downloading: pct < 100,
              downloadProgress: pct,
            },
          }));
        }
      }
      const exePath = await downloadGamePackage(config.server_url, config.install_dir, game);
      await startPlayingSession(game, exePath);
    } catch (err: any) {
      setLocalGames((prev) => ({
        ...prev,
        [game.id]: {
          ...(prev[game.id] || { gameId: game.id, installed: false, playtimeMinutes: 0 }),
          downloading: false,
          downloadProgress: undefined,
        },
      }));
      notify('error', 'Installation Failed', err.message);
    }
  };

  const handlePlayInstalled = async (game: Game) => {
    const existingPath =
      localGames[game.id]?.exePath || `${config.install_dir}\\${game.id}\\${game.exe_filename}`;
    await startPlayingSession(game, existingPath);
  };

  const handleStopPlaying = async (game: Game) => {
    setLocalGames((prev) => {
      const cur = prev[game.id];
      const added = cur?.startedAt ? Math.max(1, Math.round((Date.now() - cur.startedAt) / 60000)) : 1;
      return {
        ...prev,
        [game.id]: {
          ...(cur || { gameId: game.id, installed: true, playtimeMinutes: 0 }),
          playing: false,
          startedAt: undefined,
          playtimeMinutes: (cur?.playtimeMinutes || 0) + added,
        },
      };
    });
    if (user) {
      api.updatePlaying(null, null).then((u) => setUser(u)).catch(() => {});
    }
    notify('info', `Stopped ${game.title}`);
  };

  const handleUninstall = async (game: Game) => {
    try {
      await uninstallGameBinary(config.install_dir, game.id);
      if (localGames[game.id]?.playing) {
        await handleStopPlaying(game);
      }
      setLocalGames((prev) => {
        const next = { ...prev };
        delete next[game.id];
        return next;
      });
      notify('info', 'Game Uninstalled', `${game.title} removed from local library.`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleSendFriendRequest = async (target: string) => {
    try {
      const res = await api.sendFriendRequest(target);
      notify('success', res.message);
      await refreshFriends();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleAcceptFriend = async (id: string) => {
    try {
      await api.acceptFriendRequest(id);
      notify('success', 'Friend Request Accepted');
      await refreshFriends();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleDeleteFriendship = async (id: string) => {
    try {
      await api.deleteFriendship(id);
      await refreshFriends();
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const handleInviteFriend = async (friendId: string, game: Game) => {
    try {
      await api.inviteFriend(friendId, game.id, game.title);
      notify('success', 'Game Invite Sent', `Invited friend to play ${game.title}.`);
    } catch (err: any) {
      notify('error', err.message);
    }
  };

  const installedCount = useMemo(
    () => Object.values(localGames).filter((g) => g.installed || g.playing).length,
    [localGames]
  );
  const onlineFriendsCount = useMemo(
    () =>
      friends.filter(
        (f) => f.status === 'accepted' && (f.user.status !== 'offline' || f.user.current_game_title)
      ).length,
    [friends]
  );
  const pendingRequestsCount = useMemo(
    () => friends.filter((f) => f.status === 'pending_in').length,
    [friends]
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#060911] text-slate-100 overflow-hidden relative">
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_top_left,rgba(56,189,248,0.09),transparent_45%),radial-gradient(ellipse_at_bottom_right,rgba(99,102,241,0.09),transparent_45%)]" />

      <TitleBar
        serverOnline={serverOnline}
        serverInfo={serverInfo}
        user={user}
        isPlayingTitle={activePlayingGame ? activePlayingGame.title : null}
        apiBaseUrl={config.server_url}
      />

      {!user ? (
        <AuthScreen api={api} serverInfo={serverInfo} onSuccess={handleAuthSuccess} />
      ) : (
        <div className="flex-1 flex min-h-0 relative z-10">
          <Sidebar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            user={user}
            installedCount={installedCount}
            onlineFriendsCount={onlineFriendsCount}
            pendingRequestsCount={pendingRequestsCount}
            onChangeStatus={handleChangeStatus}
            onOpenSettings={() => setShowSettings(true)}
            onLogout={handleLogout}
          />

          <main className="flex-1 min-w-0 overflow-y-auto p-5 lg:p-6">
            {activeTab === 'store' && (
              <StoreView
                games={games}
                localGames={localGames}
                api={api}
                onInstallAndPlay={handleInstallAndPlay}
                onStopPlaying={handleStopPlaying}
                onPlayInstalled={handlePlayInstalled}
                onOpenDetails={setSelectedGame}
                onOpenAdmin={() => setActiveTab('admin')}
                isAdmin={user.role === 'admin'}
              />
            )}

            {activeTab === 'library' && (
              <LibraryView
                games={games}
                localGames={localGames}
                api={api}
                onPlayInstalled={handlePlayInstalled}
                onStopPlaying={handleStopPlaying}
                onUninstall={handleUninstall}
                onGoStore={() => setActiveTab('store')}
              />
            )}

            {activeTab === 'friends' && (
              <FriendsPanel
                friends={friends}
                currentUser={user}
                activePlayingGame={activePlayingGame}
                elapsedSeconds={elapsedSeconds}
                onSendRequest={handleSendFriendRequest}
                onAcceptRequest={handleAcceptFriend}
                onDeleteFriendship={handleDeleteFriendship}
                onInviteFriend={handleInviteFriend}
              />
            )}

            {activeTab === 'admin' && (
              <AdminPanel
                api={api}
                currentUser={user}
                games={games}
                onGamesChanged={refreshServerAndGames}
                onNotify={notify}
              />
            )}
          </main>

          {showFriendsDock && (activeTab === 'store' || activeTab === 'library') && (
            <aside className="w-[300px] shrink-0 border-l border-white/[0.07] bg-[#070c17]/92 backdrop-blur-xl p-3.5 overflow-y-auto">
              <div className="flex justify-end mb-1">
                <button
                  onClick={() => setShowFriendsDock(false)}
                  className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <FriendsPanel
                friends={friends}
                currentUser={user}
                activePlayingGame={activePlayingGame}
                elapsedSeconds={elapsedSeconds}
                compactDock
                onSendRequest={handleSendFriendRequest}
                onAcceptRequest={handleAcceptFriend}
                onDeleteFriendship={handleDeleteFriendship}
                onInviteFriend={handleInviteFriend}
              />
            </aside>
          )}

          {!showFriendsDock && (activeTab === 'store' || activeTab === 'library') && (
            <button
              onClick={() => setShowFriendsDock(true)}
              className="fixed bottom-5 left-[254px] z-30 px-4 py-2.5 rounded-2xl glass-panel hover:border-cyan-400/45 text-xs font-semibold text-slate-200 flex items-center gap-2.5 shadow-xl transition"
            >
              <Users className="w-4 h-4 text-emerald-400" />
              <span>Friends & Activity</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold tabular-nums">
                {onlineFriendsCount}
              </span>
            </button>
          )}
        </div>
      )}

      {showSettings && (
        <SettingsModal
          config={config}
          serverInfo={serverInfo}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}

      {selectedGame && (
        <GameDetailsModal
          game={selectedGame}
          localState={localGames[selectedGame.id]}
          api={api}
          onClose={() => setSelectedGame(null)}
          onInstallAndPlay={handleInstallAndPlay}
          onPlayInstalled={handlePlayInstalled}
          onStopPlaying={handleStopPlaying}
        />
      )}

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
