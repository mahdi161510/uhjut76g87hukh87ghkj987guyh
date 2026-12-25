use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserPublic {
    pub id: String,
    pub username: String,
    pub email: String,
    pub phone: String,
    pub role: String,
    pub avatar_url: String,
    pub status: String,
    pub current_game_id: Option<String>,
    pub current_game_title: Option<String>,
    pub playing_since: Option<String>,
    pub email_verified: bool,
    pub phone_verified: bool,
    pub created_at: String,
    pub last_seen: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: UserPublic,
}

#[derive(Debug, Deserialize)]
pub struct SendOtpRequest {
    pub channel: String, // "email" | "phone"
    pub target: String,  // email address or phone number
    pub purpose: Option<String>, // "register" | "reset"
}

#[derive(Debug, Serialize)]
pub struct SendOtpResponse {
    pub ok: bool,
    pub message: String,
    pub expires_in_secs: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub dev_otp: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub username: String,
    pub password: String,
    pub email: String,
    pub phone: String,
    pub email_code: String,
    pub phone_code: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub identifier: String, // username, email, or phone
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct ResetPasswordRequest {
    pub channel: String, // "email" | "phone"
    pub target: String,
    pub code: String,
    pub new_password: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateStatusRequest {
    pub status: String, // "online" | "away" | "busy" | "offline"
}

#[derive(Debug, Deserialize)]
pub struct UpdatePresenceRequest {
    pub game_id: Option<String>,
    pub game_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Game {
    pub id: String,
    pub title: String,
    pub title_fa: String,
    pub description: String,
    pub description_fa: String,
    pub genre: String,
    pub developer: String,
    pub version: String,
    pub exe_filename: String,
    pub cover_url: String,
    pub download_url: String,
    pub file_size_bytes: i64,
    pub file_type: String, // "exe" | "zip"
    pub is_free: bool,
    pub featured: bool,
    pub rating: f64,
    pub download_count: i64,
    pub tags: Vec<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateGameRequest {
    pub title: String,
    pub title_fa: Option<String>,
    pub description: String,
    pub description_fa: Option<String>,
    pub genre: String,
    pub developer: Option<String>,
    pub version: Option<String>,
    pub exe_filename: Option<String>,
    pub cover_url: Option<String>,
    pub featured: Option<bool>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateGameRequest {
    pub title: Option<String>,
    pub title_fa: Option<String>,
    pub description: Option<String>,
    pub description_fa: Option<String>,
    pub genre: Option<String>,
    pub developer: Option<String>,
    pub version: Option<String>,
    pub exe_filename: Option<String>,
    pub cover_url: Option<String>,
    pub featured: Option<bool>,
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FriendEntry {
    pub friendship_id: String,
    pub status: String, // "accepted" | "pending_in" | "pending_out"
    pub user: UserPublic,
}

#[derive(Debug, Deserialize)]
pub struct FriendRequestPayload {
    pub target: String, // username, email, or user_id
}

#[derive(Debug, Serialize)]
pub struct ServerInfoResponse {
    pub name: String,
    pub version: String,
    pub online_users: usize,
    pub dev_mode: bool,
    pub smtp_enabled: bool,
    pub sms_provider: String,
}

#[derive(Debug, Serialize)]
pub struct AdminStatsResponse {
    pub total_users: i64,
    pub verified_users: i64,
    pub online_users: usize,
    pub total_games: i64,
    pub total_downloads: i64,
    pub total_friends_links: i64,
}

#[derive(Debug, Deserialize)]
pub struct AdminRoleUpdate {
    pub role: String, // "admin" | "user"
}

#[derive(Debug, Deserialize)]
pub struct GameInvitePayload {
    pub friend_id: String,
    pub game_id: String,
    pub game_title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsServerMessage {
    PresenceUpdate {
        user_id: String,
        username: String,
        status: String,
        current_game_id: Option<String>,
        current_game_title: Option<String>,
        playing_since: Option<String>,
    },
    FriendRequest {
        from_user: UserPublic,
    },
    GameInvite {
        from_user_id: String,
        from_username: String,
        game_id: String,
        game_title: String,
    },
    GameUpdated {
        game_id: String,
        action: String,
    },
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsClientMessage {
    SetPlaying {
        game_id: Option<String>,
        game_title: Option<String>,
    },
    SetStatus {
        status: String,
    },
    Ping,
}
