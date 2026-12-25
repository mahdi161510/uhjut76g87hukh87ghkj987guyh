import { AdminStats, FriendEntry, Game, ServerInfo, User } from '../types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export class AriaApiClient {
  private baseUrl: string;
  private token: string | null;

  constructor(baseUrl: string, token: string | null = null) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
  }

  public setBaseUrl(url: string) {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  public setToken(token: string | null) {
    this.token = token;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public resolveAssetUrl(path: string): string {
    if (!path) return '/logo.png';
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
      return path;
    }
    // In browser preview mode, relative public assets like /covers/... load directly from Vite public/
    if (typeof window !== 'undefined' && !('__TAURI_INTERNALS__' in window) && path.startsWith('/covers/')) {
      return path;
    }
    return `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }

  public getWsUrl(): string {
    const wsBase = this.baseUrl
      .replace(/^http:\/\//i, 'ws://')
      .replace(/^https:\/\//i, 'wss://');
    return `${wsBase}/ws?token=${encodeURIComponent(this.token || '')}`;
  }

  public getDownloadUrl(game: Game): string {
    if (!game.download_url) return '';
    if (game.download_url.startsWith('http://') || game.download_url.startsWith('https://')) {
      return game.download_url;
    }
    return `${this.baseUrl}${game.download_url.startsWith('/') ? game.download_url : `/${game.download_url}`}`;
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string> | undefined),
    };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      headers,
    });

    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { error: text };
    }

    if (!res.ok) {
      throw new ApiError(data?.error || `HTTP ${res.status}`, res.status);
    }
    return data as T;
  }

  // Server health & info
  public getServerInfo(): Promise<ServerInfo> {
    return this.request<ServerInfo>('/api/info');
  }

  // Auth & OTP
  public sendOtp(channel: 'email' | 'phone', target: string, purpose: 'register' | 'reset' = 'register') {
    return this.request<{ ok: boolean; message: string; expires_in_secs: number; dev_otp?: string }>(
      '/api/auth/send-otp',
      {
        method: 'POST',
        body: JSON.stringify({ channel, target, purpose }),
      }
    );
  }

  public register(payload: {
    username: string;
    password: string;
    email: string;
    phone: string;
    email_code: string;
    phone_code: string;
  }) {
    return this.request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public login(identifier: string, password: string) {
    return this.request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
  }

  public resetPassword(payload: {
    channel: 'email' | 'phone';
    target: string;
    code: string;
    new_password: string;
  }) {
    return this.request<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public me() {
    return this.request<User>('/api/auth/me');
  }

  // Presence & Now Playing
  public updateStatus(status: 'online' | 'away' | 'busy' | 'offline') {
    return this.request<User>('/api/presence/status', {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  public updatePlaying(gameId: string | null, gameTitle: string | null) {
    return this.request<User>('/api/presence/playing', {
      method: 'PUT',
      body: JSON.stringify({ game_id: gameId, game_title: gameTitle }),
    });
  }

  // Games (all free)
  public listGames() {
    return this.request<Game[]>('/api/games');
  }

  // Friends
  public listFriends() {
    return this.request<FriendEntry[]>('/api/friends');
  }

  public sendFriendRequest(target: string) {
    return this.request<{ ok: boolean; message: string }>('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
  }

  public acceptFriendRequest(friendshipId: string) {
    return this.request<{ ok: boolean }>(`/api/friends/${friendshipId}/accept`, {
      method: 'POST',
    });
  }

  public deleteFriendship(friendshipId: string) {
    return this.request<{ ok: boolean }>(`/api/friends/${friendshipId}`, {
      method: 'DELETE',
    });
  }

  public inviteFriend(friendId: string, gameId: string, gameTitle: string) {
    return this.request<{ ok: boolean; message: string }>('/api/friends/invite', {
      method: 'POST',
      body: JSON.stringify({ friend_id: friendId, game_id: gameId, game_title: gameTitle }),
    });
  }

  // Admin (Admin only!)
  public adminStats() {
    return this.request<AdminStats>('/api/admin/stats');
  }

  public adminListUsers() {
    return this.request<User[]>('/api/admin/users');
  }

  public adminCreateGame(payload: {
    title: string;
    title_fa: string;
    description: string;
    description_fa: string;
    genre: string;
    developer: string;
    version: string;
    exe_filename: string;
    cover_url: string;
    featured: boolean;
    tags: string[];
  }) {
    return this.request<Game>('/api/admin/games', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public adminDeleteGame(gameId: string) {
    return this.request<{ ok: boolean }>(`/api/admin/games/${gameId}`, {
      method: 'DELETE',
    });
  }

  public adminUploadGameFile(gameId: string, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.request<Game>(`/api/admin/games/${gameId}/upload`, {
      method: 'POST',
      body: formData,
    });
  }

  public adminGenerateSampleExe(gameId: string) {
    return this.request<Game>(`/api/admin/games/${gameId}/sample-exe`, {
      method: 'POST',
    });
  }

  public adminSetUserRole(userId: string, role: 'admin' | 'user') {
    return this.request<{ ok: boolean }>(`/api/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  }
}
