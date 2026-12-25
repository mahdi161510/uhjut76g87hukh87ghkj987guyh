import { Game, LauncherConfig } from '../types';

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const DEFAULT_BROWSER_CONFIG: LauncherConfig = {
  server_url: typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:8080',
  install_dir: 'C:\\AriaPlay\\Games',
  auth_token: null,
};

export async function loadLauncherConfig(): Promise<LauncherConfig> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const cfg = await invoke<Partial<LauncherConfig>>('get_launcher_config');
      return {
        server_url: cfg.server_url || 'http://127.0.0.1:8080',
        install_dir: cfg.install_dir || 'C:\\AriaPlay\\Games',
        auth_token: cfg.auth_token ?? null,
      };
    } catch {
      return DEFAULT_BROWSER_CONFIG;
    }
  }
  try {
    const raw = localStorage.getItem('ariaplay_config');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_BROWSER_CONFIG,
        ...parsed,
        server_url: parsed.server_url || DEFAULT_BROWSER_CONFIG.server_url,
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_BROWSER_CONFIG;
}

export async function saveLauncherConfig(cfg: LauncherConfig): Promise<LauncherConfig> {
  if (isTauriEnv()) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      return await invoke<LauncherConfig>('save_launcher_config', {
        newConfig: { ...cfg, language: 'en' },
      });
    } catch {
      // fall through
    }
  }
  localStorage.setItem('ariaplay_config', JSON.stringify(cfg));
  return cfg;
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriEnv()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('window_minimize');
}

export async function toggleMaximizeWindow(): Promise<boolean> {
  if (!isTauriEnv()) return false;
  const { invoke } = await import('@tauri-apps/api/core');
  return await invoke<boolean>('window_toggle_maximize');
}

export async function closeWindow(): Promise<void> {
  if (!isTauriEnv()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('window_close');
}

export async function listenDownloadProgress(
  cb: (ev: { game_id: string; percent: number; done: boolean; error?: string }) => void
): Promise<() => void> {
  if (!isTauriEnv()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen<any>('download-progress', (e) => cb(e.payload));
  return unlisten;
}

export async function listenGameStopped(
  cb: (ev: { game_id: string; game_title: string }) => void
): Promise<() => void> {
  if (!isTauriEnv()) return () => {};
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen<any>('game-stopped', (e) => cb(e.payload));
  return unlisten;
}

export async function downloadGamePackage(
  serverUrl: string,
  installDir: string,
  game: Game
): Promise<string> {
  if (isTauriEnv()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<string>('download_game_exe', {
      serverUrl,
      installDir,
      gameId: game.id,
      exeFilename: game.exe_filename,
      downloadUrl: game.download_url,
      fileType: game.file_type,
    });
  }
  return `${installDir}\\${game.id}\\${game.exe_filename}`;
}

export async function launchGameBinary(game: Game, exePath: string): Promise<number | null> {
  if (isTauriEnv()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke<number>('launch_game_exe', {
      gameId: game.id,
      gameTitle: game.title,
      exePath,
    });
  }
  return 12345;
}

export async function uninstallGameBinary(installDir: string, gameId: string): Promise<void> {
  if (isTauriEnv()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('uninstall_game_exe', { installDir, gameId });
  }
}
