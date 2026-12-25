use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Multipart, Path, Query, State,
    },
    http::{header, HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{Duration, Utc};
use futures_util::{SinkExt, StreamExt};
use rusqlite::{params, OptionalExtension};
use serde::Deserialize;
use std::sync::Arc;
use tokio::fs;
use tokio::io::AsyncWriteExt;
use uuid::Uuid;

use crate::auth::{create_jwt, hash_password, verify_jwt, verify_password, Claims};
use crate::db::Database;
use crate::models::*;
use crate::otp::{generate_otp_code, send_email_otp, send_phone_otp};
use crate::ws::PresenceHub;

#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    pub config: crate::config::Config,
    pub hub: PresenceHub,
}

fn extract_claims(state: &AppState, headers: &HeaderMap) -> Result<Claims, (StatusCode, Json<serde_json::Value>)> {
    let auth_header = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    let token = auth_header
        .strip_prefix("Bearer ")
        .or_else(|| auth_header.strip_prefix("bearer "))
        .unwrap_or("");

    if token.is_empty() {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Missing authentication token" })),
        ));
    }

    verify_jwt(token, &state.config.jwt_secret).ok_or_else(|| {
        (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Your session has expired. Please sign in again." })),
        )
    })
}

fn require_admin(state: &AppState, headers: &HeaderMap) -> Result<Claims, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(state, headers)?;
    if claims.role != "admin" {
        return Err((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({ "error": "Administrator privileges required for this endpoint." })),
        ));
    }
    Ok(claims)
}

pub async fn server_info(State(state): State<Arc<AppState>>) -> Json<ServerInfoResponse> {
    Json(ServerInfoResponse {
        name: "AriaPlay VPS Server".to_string(),
        version: "0.1.0".to_string(),
        online_users: state.hub.online_count(),
        dev_mode: state.config.dev_mode,
        smtp_enabled: state.config.smtp_enabled,
        sms_provider: state.config.sms_provider.clone(),
    })
}

pub async fn send_otp(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<SendOtpRequest>,
) -> Result<Json<SendOtpResponse>, (StatusCode, Json<serde_json::Value>)> {
    let channel = payload.channel.trim().to_lowercase();
    let target = payload.target.trim().to_string();
    let purpose = payload.purpose.unwrap_or_else(|| "register".to_string());

    if target.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Please enter an email address or phone number." })),
        ));
    }

    state.db.cleanup_expired_otps().ok();

    if purpose == "register" {
        let conn = state.db.conn.lock().unwrap();
        let exists: bool = if channel == "email" {
            conn.query_row("SELECT 1 FROM users WHERE email = ?1", params![&target], |_| Ok(true))
                .optional()
                .unwrap_or(None)
                .unwrap_or(false)
        } else {
            conn.query_row("SELECT 1 FROM users WHERE phone = ?1", params![&target], |_| Ok(true))
                .optional()
                .unwrap_or(None)
                .unwrap_or(false)
        };
        if exists {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": "This email address or phone number is already registered." })),
            ));
        }
    }

    let code = generate_otp_code();
    let expires_at = (Utc::now() + Duration::minutes(5)).to_rfc3339();

    if let Err(e) = state.db.save_otp(&channel, &target, &code, &purpose, &expires_at) {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": format!("Database error: {}", e) })),
        ));
    }

    let delivered = match channel.as_str() {
        "email" => {
            if !target.contains('@') {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({ "error": "Please enter a valid email address." })),
                ));
            }
            send_email_otp(&state.config, &target, &code)
                .await
                .unwrap_or(false)
        }
        "phone" => {
            let digits: String = target.chars().filter(|c| c.is_ascii_digit()).collect();
            if digits.len() < 8 {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(serde_json::json!({ "error": "Please enter a valid phone number." })),
                ));
            }
            send_phone_otp(&state.config, &target, &code)
                .await
                .unwrap_or(false)
        }
        _ => {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Invalid OTP channel. Expected 'email' or 'phone'." })),
            ));
        }
    };

    let message = if delivered {
        if channel == "email" {
            "A 6-digit verification code has been sent to your email.".to_string()
        } else {
            "A 6-digit verification code has been sent via SMS.".to_string()
        }
    } else {
        "Verification code issued in development mode.".to_string()
    };

    Ok(Json(SendOtpResponse {
        ok: true,
        message,
        expires_in_secs: 300,
        dev_otp: if state.config.dev_mode && !delivered {
            Some(code)
        } else {
            None
        },
    }))
}

pub async fn register(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<RegisterRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, Json<serde_json::Value>)> {
    let username = payload.username.trim().to_string();
    let email = payload.email.trim().to_lowercase();
    let phone = payload.phone.trim().to_string();
    let password = payload.password;

    if username.len() < 3 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Username must be at least 3 characters long." })),
        ));
    }
    if password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Password must be at least 6 characters long." })),
        ));
    }

    let email_ok = state
        .db
        .verify_and_consume_otp("email", &email, payload.email_code.trim(), "register")
        .unwrap_or(false);
    if !email_ok {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Email verification code is invalid or expired." })),
        ));
    }

    let phone_ok = state
        .db
        .verify_and_consume_otp("phone", &phone, payload.phone_code.trim(), "register")
        .unwrap_or(false);
    if !phone_ok {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Phone SMS verification code is invalid or expired." })),
        ));
    }

    let password_hash = hash_password(&password).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    let user_id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let avatar_url = format!(
        "https://api.dicebear.com/7.x/bottts-neutral/svg?seed={}",
        urlencoding_simple(&username)
    );

    {
        let conn = state.db.conn.lock().unwrap();
        let res = conn.execute(
            "INSERT INTO users (id, username, email, phone, password_hash, role, avatar_url, status, email_verified, phone_verified, banned, created_at, last_seen)
             VALUES (?1, ?2, ?3, ?4, ?5, 'user', ?6, 'online', 1, 1, 0, ?7, ?8)",
            params![user_id, username, email, phone, password_hash, avatar_url, now, now],
        );
        if let Err(e) = res {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": format!("Username, email, or phone already exists: {}", e) })),
            ));
        }
    }

    let token = create_jwt(&user_id, &username, "user", &state.config.jwt_secret).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    let user = state.db.find_user_by_id(&user_id).unwrap().unwrap();

    Ok(Json(AuthResponse { token, user }))
}

pub async fn login(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<LoginRequest>,
) -> Result<Json<AuthResponse>, (StatusCode, Json<serde_json::Value>)> {
    let identifier = payload.identifier.trim();
    let found = state.db.find_user_by_identifier(identifier).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e.to_string() })),
        )
    })?;

    let (mut user, password_hash, banned) = match found {
        Some(v) => v,
        None => {
            return Err((
                StatusCode::UNAUTHORIZED,
                Json(serde_json::json!({ "error": "Invalid username or password." })),
            ));
        }
    };

    if banned {
        return Err((
            StatusCode::FORBIDDEN,
            Json(serde_json::json!({ "error": "Your account has been suspended by an administrator." })),
        ));
    }

    if !verify_password(&payload.password, &password_hash) {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Invalid username or password." })),
        ));
    }

    let _ = state
        .db
        .update_user_presence(&user.id, Some("online"), None, None, None);
    user.status = "online".to_string();

    let token = create_jwt(&user.id, &user.username, &user.role, &state.config.jwt_secret).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    state.hub.broadcast(WsServerMessage::PresenceUpdate {
        user_id: user.id.clone(),
        username: user.username.clone(),
        status: user.status.clone(),
        current_game_id: user.current_game_id.clone(),
        current_game_title: user.current_game_title.clone(),
        playing_since: user.playing_since.clone(),
    });

    Ok(Json(AuthResponse { token, user }))
}

pub async fn reset_password(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<ResetPasswordRequest>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    if payload.new_password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "New password must be at least 6 characters long." })),
        ));
    }

    let channel = payload.channel.trim().to_lowercase();
    let target = payload.target.trim().to_string();

    let ok = state
        .db
        .verify_and_consume_otp(&channel, &target, payload.code.trim(), "reset")
        .unwrap_or(false);
    if !ok {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Password reset code is invalid or expired." })),
        ));
    }

    let new_hash = hash_password(&payload.new_password).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e })),
        )
    })?;

    let conn = state.db.conn.lock().unwrap();
    let changed = if channel == "email" {
        conn.execute(
            "UPDATE users SET password_hash = ?1 WHERE email = ?2",
            params![new_hash, target],
        )
    } else {
        conn.execute(
            "UPDATE users SET password_hash = ?1 WHERE phone = ?2",
            params![new_hash, target],
        )
    }
    .unwrap_or(0);

    if changed == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "No user found matching those details." })),
        ));
    }

    Ok(Json(serde_json::json!({ "ok": true, "message": "Password has been updated successfully." })))
}

pub async fn me(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<UserPublic>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let user = state.db.find_user_by_id(&claims.sub).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e.to_string() })),
        )
    })?;
    user.map(Json).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "User not found." })),
        )
    })
}

pub async fn update_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<UpdateStatusRequest>,
) -> Result<Json<UserPublic>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let st = match payload.status.as_str() {
        "online" | "away" | "busy" | "offline" => payload.status.as_str(),
        _ => "online",
    };
    let _ = state.db.update_user_presence(&claims.sub, Some(st), None, None, None);
    let user = state.db.find_user_by_id(&claims.sub).unwrap().unwrap();

    state.hub.broadcast(WsServerMessage::PresenceUpdate {
        user_id: user.id.clone(),
        username: user.username.clone(),
        status: user.status.clone(),
        current_game_id: user.current_game_id.clone(),
        current_game_title: user.current_game_title.clone(),
        playing_since: user.playing_since.clone(),
    });

    Ok(Json(user))
}

pub async fn update_playing(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<UpdatePresenceRequest>,
) -> Result<Json<UserPublic>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let since = if payload.game_id.is_some() {
        Some(Utc::now().to_rfc3339())
    } else {
        None
    };
    let _ = state.db.update_user_presence(
        &claims.sub,
        None,
        Some(payload.game_id.as_deref()),
        Some(payload.game_title.as_deref()),
        Some(since.as_deref()),
    );

    let user = state.db.find_user_by_id(&claims.sub).unwrap().unwrap();

    state.hub.broadcast(WsServerMessage::PresenceUpdate {
        user_id: user.id.clone(),
        username: user.username.clone(),
        status: user.status.clone(),
        current_game_id: user.current_game_id.clone(),
        current_game_title: user.current_game_title.clone(),
        playing_since: user.playing_since.clone(),
    });

    Ok(Json(user))
}

pub async fn list_games(
    State(state): State<Arc<AppState>>,
) -> Result<Json<Vec<Game>>, (StatusCode, Json<serde_json::Value>)> {
    let list = state.db.list_games().map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(serde_json::json!({ "error": e.to_string() })),
        )
    })?;
    Ok(Json(list.into_iter().map(|(g, _)| g).collect()))
}

pub async fn download_game(
    State(state): State<Arc<AppState>>,
    Path(game_id): Path<String>,
) -> Result<impl IntoResponse, (StatusCode, Json<serde_json::Value>)> {
    let row: Option<(String, String, String)> = {
        let conn = state.db.conn.lock().unwrap();
        let r = conn
            .query_row(
                "SELECT title, exe_filename, file_path FROM games WHERE id = ?1",
                params![&game_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .optional()
            .unwrap_or(None);
        let _ = conn.execute(
            "UPDATE games SET download_count = download_count + 1 WHERE id = ?1",
            params![&game_id],
        );
        r
    };

    let (_title, exe_filename, file_path) = row.ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Game not found." })),
        )
    })?;

    if file_path.is_empty() {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "No executable package has been uploaded for this game yet." })),
        ));
    }

    let bytes = fs::read(&file_path).await.map_err(|_| {
        (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Executable file not found on server." })),
        )
    })?;

    let filename = if exe_filename.is_empty() {
        "game.exe".to_string()
    } else {
        exe_filename
    };

    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        "application/octet-stream".parse().unwrap(),
    );
    headers.insert(
        header::CONTENT_DISPOSITION,
        format!("attachment; filename=\"{}\"", filename)
            .parse()
            .unwrap(),
    );

    Ok((headers, bytes))
}

pub async fn list_friends(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<FriendEntry>>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let mut friends = state.db.get_user_friends(&claims.sub).unwrap_or_default();

    // Sync live online status from PresenceHub
    for f in &mut friends {
        if !state.hub.is_online(&f.user.id) {
            f.user.status = "offline".to_string();
            f.user.current_game_id = None;
            f.user.current_game_title = None;
            f.user.playing_since = None;
        }
    }

    Ok(Json(friends))
}

pub async fn send_friend_request(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<FriendRequestPayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let target = payload.target.trim();
    if target.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Please enter a username or email address." })),
        ));
    }

    let target_user = state
        .db
        .find_user_by_identifier(target)
        .ok()
        .flatten()
        .map(|(u, _, _)| u)
        .ok_or_else(|| {
            (
                StatusCode::NOT_FOUND,
                Json(serde_json::json!({ "error": "No user found matching that username, email, or phone." })),
            )
        })?;

    if target_user.id == claims.sub {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "You cannot add yourself as a friend." })),
        ));
    }

    let conn = state.db.conn.lock().unwrap();
    let existing: Option<(String, String, String)> = conn
        .query_row(
            "SELECT id, requester_id, status FROM friendships WHERE (requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1)",
            params![&claims.sub, &target_user.id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .optional()
        .unwrap_or(None);

    if let Some((_fid, req_id, st)) = existing {
        if st == "accepted" {
            return Err((
                StatusCode::CONFLICT,
                Json(serde_json::json!({ "error": "This player is already in your friends list." })),
            ));
        }
        if req_id != claims.sub && st == "pending" {
            conn.execute(
                "UPDATE friendships SET status = 'accepted' WHERE (requester_id = ?1 AND addressee_id = ?2) OR (requester_id = ?2 AND addressee_id = ?1)",
                params![&claims.sub, &target_user.id],
            )
            .ok();
            return Ok(Json(serde_json::json!({ "ok": true, "message": "Friend request accepted." })));
        }
        return Err((
            StatusCode::CONFLICT,
            Json(serde_json::json!({ "error": "A friend request has already been sent to this player." })),
        ));
    }

    let fid = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO friendships (id, requester_id, addressee_id, status, created_at) VALUES (?1, ?2, ?3, 'pending', ?4)",
        params![fid, claims.sub, target_user.id, now],
    )
    .ok();
    drop(conn);

    if let Some(me) = state.db.find_user_by_id(&claims.sub).ok().flatten() {
        state.hub.broadcast(WsServerMessage::FriendRequest { from_user: me });
    }

    Ok(Json(serde_json::json!({ "ok": true, "message": "Friend request sent successfully." })))
}

pub async fn accept_friend_request(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(friendship_id): Path<String>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let conn = state.db.conn.lock().unwrap();
    let updated = conn
        .execute(
            "UPDATE friendships SET status = 'accepted' WHERE id = ?1 AND addressee_id = ?2",
            params![&friendship_id, &claims.sub],
        )
        .unwrap_or(0);
    if updated == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Friend request not found." })),
        ));
    }
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn delete_friendship(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(friendship_id): Path<String>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    let conn = state.db.conn.lock().unwrap();
    conn.execute(
        "DELETE FROM friendships WHERE id = ?1 AND (requester_id = ?2 OR addressee_id = ?2)",
        params![&friendship_id, &claims.sub],
    )
    .ok();
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn invite_friend(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<GameInvitePayload>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let claims = extract_claims(&state, &headers)?;
    state.hub.broadcast(WsServerMessage::GameInvite {
        from_user_id: claims.sub,
        from_username: claims.username,
        game_id: payload.game_id,
        game_title: payload.game_title,
    });
    Ok(Json(serde_json::json!({ "ok": true, "message": "Game invite sent." })))
}

// ==================== ADMIN ENDPOINTS (ADMIN ONLY) ====================

pub async fn admin_stats(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<AdminStatsResponse>, (StatusCode, Json<serde_json::Value>)> {
    let _admin = require_admin(&state, &headers)?;
    let conn = state.db.conn.lock().unwrap();
    let total_users: i64 = conn
        .query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))
        .unwrap_or(0);
    let verified_users: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM users WHERE email_verified = 1 AND phone_verified = 1",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);
    let total_games: i64 = conn
        .query_row("SELECT COUNT(*) FROM games", [], |r| r.get(0))
        .unwrap_or(0);
    let total_downloads: i64 = conn
        .query_row("SELECT COALESCE(SUM(download_count), 0) FROM games", [], |r| r.get(0))
        .unwrap_or(0);
    let total_friends_links: i64 = conn
        .query_row("SELECT COUNT(*) FROM friendships WHERE status = 'accepted'", [], |r| r.get(0))
        .unwrap_or(0);

    Ok(Json(AdminStatsResponse {
        total_users,
        verified_users,
        online_users: state.hub.online_count(),
        total_games,
        total_downloads,
        total_friends_links,
    }))
}

pub async fn admin_create_game(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(payload): Json<CreateGameRequest>,
) -> Result<Json<Game>, (StatusCode, Json<serde_json::Value>)> {
    let _admin = require_admin(&state, &headers)?;
    if payload.title.trim().is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "Game title is required." })),
        ));
    }

    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let title = payload.title.trim().to_string();
    let title_fa = payload.title_fa.unwrap_or_else(|| title.clone());
    let description = payload.description;
    let description_fa = payload.description_fa.unwrap_or_else(|| description.clone());
    let genre = payload.genre;
    let developer = payload.developer.unwrap_or_else(|| "AriaPlay Studio".to_string());
    let version = payload.version.unwrap_or_else(|| "1.0.0".to_string());
    let exe_filename = payload.exe_filename.unwrap_or_else(|| "game.exe".to_string());
    let cover_url = payload.cover_url.unwrap_or_else(|| "/covers/neon-drift.jpg".to_string());
    let featured = payload.featured.unwrap_or(false);
    let tags = payload.tags.unwrap_or_else(|| vec![genre.clone()]);
    let tags_json = serde_json::to_string(&tags).unwrap_or_else(|_| "[]".to_string());

    {
        let conn = state.db.conn.lock().unwrap();
        let _ = conn.execute(
            "INSERT INTO games (id, title, title_fa, description, description_fa, genre, developer, version, exe_filename, cover_url, file_path, file_size_bytes, file_type, is_free, featured, rating, download_count, tags_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, '', 0, 'exe', 1, ?11, 5.0, 0, ?12, ?13)",
            params![
                id,
                title,
                title_fa,
                description,
                description_fa,
                genre,
                developer,
                version,
                exe_filename,
                cover_url,
                if featured { 1 } else { 0 },
                tags_json,
                now
            ],
        );
    }

    state.hub.broadcast(WsServerMessage::GameUpdated {
        game_id: id.clone(),
        action: "created".to_string(),
    });

    let game = Game {
        id: id.clone(),
        title,
        title_fa,
        description,
        description_fa,
        genre,
        developer,
        version,
        exe_filename,
        cover_url,
        download_url: String::new(),
        file_size_bytes: 0,
        file_type: "exe".to_string(),
        is_free: true,
        featured,
        rating: 5.0,
        download_count: 0,
        tags,
        created_at: now,
    };

    Ok(Json(game))
}

pub async fn admin_update_game(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
    Json(payload): Json<UpdateGameRequest>,
) -> Result<Json<Game>, (StatusCode, Json<serde_json::Value>)> {
    let _admin = require_admin(&state, &headers)?;
    {
        let conn = state.db.conn.lock().unwrap();
        if let Some(v) = &payload.title {
            conn.execute("UPDATE games SET title = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.title_fa {
            conn.execute("UPDATE games SET title_fa = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.description {
            conn.execute("UPDATE games SET description = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.description_fa {
            conn.execute("UPDATE games SET description_fa = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.genre {
            conn.execute("UPDATE games SET genre = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.developer {
            conn.execute("UPDATE games SET developer = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.version {
            conn.execute("UPDATE games SET version = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.exe_filename {
            conn.execute("UPDATE games SET exe_filename = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = &payload.cover_url {
            conn.execute("UPDATE games SET cover_url = ?1 WHERE id = ?2", params![v, &game_id]).ok();
        }
        if let Some(v) = payload.featured {
            conn.execute("UPDATE games SET featured = ?1 WHERE id = ?2", params![if v { 1 } else { 0 }, &game_id]).ok();
        }
        if let Some(v) = &payload.tags {
            let tj = serde_json::to_string(v).unwrap_or_else(|_| "[]".to_string());
            conn.execute("UPDATE games SET tags_json = ?1 WHERE id = ?2", params![tj, &game_id]).ok();
        }
    }

    state.hub.broadcast(WsServerMessage::GameUpdated {
        game_id: game_id.clone(),
        action: "updated".to_string(),
    });

    let games = state.db.list_games().unwrap_or_default();
    let found = games.into_iter().find(|(g, _)| g.id == game_id).map(|(g, _)| g);
    found.map(Json).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Game not found." })),
        )
    })
}

pub async fn admin_delete_game(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let _admin = require_admin(&state, &headers)?;
    let conn = state.db.conn.lock().unwrap();
    let _ = conn.execute("DELETE FROM games WHERE id = ?1", params![&game_id]);
    drop(conn);

    state.hub.broadcast(WsServerMessage::GameUpdated {
        game_id,
        action: "deleted".to_string(),
    });

    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn admin_upload_game_exe(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(game_id): Path<String>,
    mut multipart: Multipart,
) -> Result<Json<Game>, (StatusCode, Json<serde_json::Value>)> {
    let _admin = require_admin(&state, &headers)?;

    fs::create_dir_all(&state.config.uploads_dir).await.ok();

    let mut saved_path = String::new();
    let mut file_size: i64 = 0;
    let mut detected_type = "exe".to_string();

    while let Ok(Some(field)) = multipart.next_field().await {
        let orig_name = field.file_name().unwrap_or("game.exe").to_string();
        let ext = orig_name
            .rsplit('.')
            .next()
            .unwrap_or("exe")
            .to_lowercase();

        if ext != "exe" && ext != "zip" && ext != "msi" {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "error": "Only .exe, .zip, or .msi files are allowed." })),
            ));
        }

        detected_type = ext.clone();
        let dest_path = std::path::Path::new(&state.config.uploads_dir).join(format!("{}.{}", game_id, ext)).to_string_lossy().to_string();
        let data = field.bytes().await.map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": format!("Upload error: {}", e) })),
            )
        })?;

        file_size = data.len() as i64;
        let mut f = fs::File::create(&dest_path).await.map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(serde_json::json!({ "error": e.to_string() })),
            )
        })?;
        f.write_all(&data).await.ok();
        saved_path = dest_path;
    }

    if saved_path.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "No file was uploaded." })),
        ));
    }

    {
        let conn = state.db.conn.lock().unwrap();
        let _ = conn.execute(
            "UPDATE games SET file_path = ?1, file_size_bytes = ?2, file_type = ?3 WHERE id = ?4",
            params![saved_path, file_size, detected_type, game_id],
        );
    }

    state.hub.broadcast(WsServerMessage::GameUpdated {
        game_id: game_id.clone(),
        action: "uploaded".to_string(),
    });

    let games = state.db.list_games().unwrap_or_default();
    let found = games.into_iter().find(|(g, _)| g.id == game_id).map(|(g, _)| g);
    found.map(Json).ok_or_else(|| {
        (
            StatusCode::NOT_FOUND,
            Json(serde_json::json!({ "error": "Game not found." })),
        )
    })
}

pub async fn admin_list_users(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> Result<Json<Vec<UserPublic>>, (StatusCode, Json<serde_json::Value>)> {
    let _admin = require_admin(&state, &headers)?;
    let conn = state.db.conn.lock().unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT id, username, email, phone, role, avatar_url, status, current_game_id, current_game_title, playing_since, email_verified, phone_verified, created_at, last_seen FROM users ORDER BY created_at DESC",
        )
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e.to_string() }))))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(UserPublic {
                id: row.get(0)?,
                username: row.get(1)?,
                email: row.get(2)?,
                phone: row.get(3)?,
                role: row.get(4)?,
                avatar_url: row.get(5)?,
                status: row.get(6)?,
                current_game_id: row.get(7)?,
                current_game_title: row.get(8)?,
                playing_since: row.get(9)?,
                email_verified: row.get::<_, i64>(10)? != 0,
                phone_verified: row.get::<_, i64>(11)? != 0,
                created_at: row.get(12)?,
                last_seen: row.get(13)?,
            })
        })
        .map_err(|e| (StatusCode::INTERNAL_SERVER_ERROR, Json(serde_json::json!({ "error": e.to_string() }))))?;

    let mut out = Vec::new();
    for r in rows.flatten() {
        out.push(r);
    }
    Ok(Json(out))
}

pub async fn admin_set_role(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(user_id): Path<String>,
    Json(payload): Json<AdminRoleUpdate>,
) -> Result<Json<serde_json::Value>, (StatusCode, Json<serde_json::Value>)> {
    let admin = require_admin(&state, &headers)?;
    if user_id == admin.sub {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({ "error": "You cannot change your own administrator role." })),
        ));
    }
    let role = if payload.role == "admin" { "admin" } else { "user" };
    let conn = state.db.conn.lock().unwrap();
    conn.execute("UPDATE users SET role = ?1 WHERE id = ?2", params![role, &user_id])
        .ok();
    Ok(Json(serde_json::json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct WsQuery {
    pub token: Option<String>,
}

pub async fn ws_handler(
    ws: WebSocketUpgrade,
    Query(query): Query<WsQuery>,
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ws_socket(socket, query.token.unwrap_or_default(), state))
}

async fn handle_ws_socket(socket: WebSocket, token: String, state: Arc<AppState>) {
    let claims = match verify_jwt(&token, &state.config.jwt_secret) {
        Some(c) => c,
        None => return,
    };

    let user_id = claims.sub.clone();
    let became_online = state.hub.user_connected(&user_id);
    let _ = state
        .db
        .update_user_presence(&user_id, Some("online"), None, None, None);

    if became_online {
        if let Some(u) = state.db.find_user_by_id(&user_id).ok().flatten() {
            state.hub.broadcast(WsServerMessage::PresenceUpdate {
                user_id: u.id,
                username: u.username,
                status: u.status,
                current_game_id: u.current_game_id,
                current_game_title: u.current_game_title,
                playing_since: u.playing_since,
            });
        }
    }

    let mut rx = state.hub.tx.subscribe();
    let (mut sender, mut receiver) = socket.split();

    let send_task = tokio::spawn(async move {
        loop {
            match rx.recv().await {
                Ok(msg) => {
                    if let Ok(text) = serde_json::to_string(&msg) {
                        if sender.send(Message::Text(text)).await.is_err() {
                            break;
                        }
                    }
                }
                Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                Err(_) => break,
            }
        }
    });

    let state_clone = state.clone();
    let uid_clone = user_id.clone();

    let recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = receiver.next().await {
            if let Message::Text(txt) = msg {
                if let Ok(parsed) = serde_json::from_str::<WsClientMessage>(&txt) {
                    match parsed {
                        WsClientMessage::SetPlaying { game_id, game_title } => {
                            let since = if game_id.is_some() {
                                Some(Utc::now().to_rfc3339())
                            } else {
                                None
                            };
                            let _ = state_clone.db.update_user_presence(
                                &uid_clone,
                                None,
                                Some(game_id.as_deref()),
                                Some(game_title.as_deref()),
                                Some(since.as_deref()),
                            );
                            if let Some(u) = state_clone.db.find_user_by_id(&uid_clone).ok().flatten() {
                                state_clone.hub.broadcast(WsServerMessage::PresenceUpdate {
                                    user_id: u.id,
                                    username: u.username,
                                    status: u.status,
                                    current_game_id: u.current_game_id,
                                    current_game_title: u.current_game_title,
                                    playing_since: u.playing_since,
                                });
                            }
                        }
                        WsClientMessage::SetStatus { status } => {
                            let _ = state_clone.db.update_user_presence(
                                &uid_clone,
                                Some(&status),
                                None,
                                None,
                                None,
                            );
                            if let Some(u) = state_clone.db.find_user_by_id(&uid_clone).ok().flatten() {
                                state_clone.hub.broadcast(WsServerMessage::PresenceUpdate {
                                    user_id: u.id,
                                    username: u.username,
                                    status: u.status,
                                    current_game_id: u.current_game_id,
                                    current_game_title: u.current_game_title,
                                    playing_since: u.playing_since,
                                });
                            }
                        }
                        WsClientMessage::Ping => {}
                    }
                }
            }
        }
    });

    tokio::select! {
        _ = send_task => {},
        _ = recv_task => {},
    }

    if state.hub.user_disconnected(&user_id) {
        let _ = state.db.update_user_presence(
            &user_id,
            Some("offline"),
            Some(None),
            Some(None),
            Some(None),
        );
        state.hub.broadcast(WsServerMessage::PresenceUpdate {
            user_id: user_id.clone(),
            username: claims.username,
            status: "offline".to_string(),
            current_game_id: None,
            current_game_title: None,
            playing_since: None,
        });
    }
}

fn urlencoding_simple(s: &str) -> String {
    s.chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect()
}
