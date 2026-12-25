export type Language = 'fa' | 'en';

export type UserRole = 'user' | 'admin';
export type UserStatus = 'online' | 'away' | 'busy' | 'offline';

export interface User {
  id: string;
  username: string;
  email: string;
  phone: string;
  role: UserRole;
  avatar_url: string;
  status: UserStatus;
  current_game_id: string | null;
  current_game_title: string | null;
  playing_since: string | null;
  email_verified: boolean;
  phone_verified: boolean;
  created_at: string;
  last_seen: string;
  banned?: boolean;
}

export interface Game {
  id: string;
  title: string;
  title_fa: string;
  description: string;
  description_fa: string;
  genre: string;
  developer: string;
  version: string;
  exe_filename: string;
  cover_url: string;
  download_url: string;
  file_size_bytes: number;
  file_type: 'exe' | 'zip';
  is_free: boolean;
  featured: boolean;
  rating: number;
  download_count: number;
  tags: string[];
  created_at: string;
}

export interface LocalGameState {
  gameId: string;
  installed: boolean;
  exePath?: string;
  downloadProgress?: number; // 0..100
  downloading?: boolean;
  playtimeMinutes: number;
  lastPlayedAt?: string;
  playing?: boolean;
  startedAt?: number;
}

export interface FriendEntry {
  friendship_id: string;
  status: 'accepted' | 'pending_in' | 'pending_out';
  user: User;
}

export interface ServerInfo {
  name: string;
  version: string;
  online_users: number;
  dev_mode: boolean;
  smtp_enabled: boolean;
  sms_provider: string;
  demo_accounts?: {
    admin: { identifier: string; password: string };
    player: { identifier: string; password: string };
  };
}

export interface AdminStats {
  total_users: number;
  verified_users: number;
  online_users: number;
  total_games: number;
  total_downloads: number;
  total_friends_links: number;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'invite';
  title: string;
  subtitle?: string;
}

export type ActiveTab = 'store' | 'library' | 'friends' | 'admin';

export interface LauncherConfig {
  server_url: string;
  install_dir: string;
  language: Language;
  auth_token: string | null;
}
