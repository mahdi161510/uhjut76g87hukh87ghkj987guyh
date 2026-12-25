mod auth;
mod config;
mod db;
mod models;
mod otp;
mod routes;
mod ws;

use axum::{
    routing::{delete, get, post, put},
    Json, Router,
};
use chrono::Utc;
use rusqlite::params;
use std::sync::Arc;
use tokio::net::TcpListener;
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::ServeDir;
use tracing::info;
use uuid::Uuid;

use crate::auth::hash_password;
use crate::config::Config;
use crate::db::Database;
use crate::routes::AppState;
use crate::ws::PresenceHub;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "ariaplay_server=info,tower_http=info".into()),
        )
        .init();

    let config = Config::from_env();
    std::fs::create_dir_all(&config.uploads_dir)?;
    std::fs::create_dir_all(&config.covers_dir)?;

    let db = Database::new(&config.database_path)?;
    bootstrap_seed(&db, &config)?;

    let bind_addr = format!("{}:{}", config.host, config.port);
    let uploads_dir = config.uploads_dir.clone();

    let state = Arc::new(AppState {
        db,
        config: config.clone(),
        hub: PresenceHub::new(),
    });

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route(
            "/",
            get(|| async {
                Json(serde_json::json!({
                    "service": "AriaPlay VPS Server",
                    "version": "0.1.0",
                    "status": "online",
                    "health": "/api/info"
                }))
            }),
        )
        .route("/api/info", get(routes::server_info))
        .route("/api/auth/send-otp", post(routes::send_otp))
        .route("/api/auth/register", post(routes::register))
        .route("/api/auth/login", post(routes::login))
        .route("/api/auth/reset-password", post(routes::reset_password))
        .route("/api/auth/me", get(routes::me))
        .route("/api/presence/status", put(routes::update_status))
        .route("/api/presence/playing", put(routes::update_playing))
        .route("/api/games", get(routes::list_games))
        .route("/api/games/:id/download", get(routes::download_game))
        .route("/api/friends", get(routes::list_friends))
        .route("/api/friends/request", post(routes::send_friend_request))
        .route("/api/friends/:id/accept", post(routes::accept_friend_request))
        .route("/api/friends/:id", delete(routes::delete_friendship))
        .route("/api/friends/invite", post(routes::invite_friend))
        .route("/api/admin/stats", get(routes::admin_stats))
        .route("/api/admin/games", post(routes::admin_create_game))
        .route("/api/admin/games/:id", put(routes::admin_update_game).delete(routes::admin_delete_game))
        .route("/api/admin/games/:id/upload", post(routes::admin_upload_game_exe))
        .route("/api/admin/users", get(routes::admin_list_users))
        .route("/api/admin/users/:id/role", put(routes::admin_set_role))
        .route("/ws", get(routes::ws_handler))
        .nest_service("/files/games", ServeDir::new(uploads_dir))
        .layer(cors)
        .with_state(state);

    info!("=============================================");
    info!("  AriaPlay VPS Server running on http://{}", bind_addr);
    info!("  Admin account: {} ({})", config.admin_username, config.admin_email);
    info!("  Dev Mode OTP: {}", config.dev_mode);
    info!("  SMTP Email OTP: {}", config.smtp_enabled);
    info!("  SMS OTP Provider: {}", config.sms_provider);
    info!("=============================================");

    let listener = TcpListener::bind(&bind_addr).await?;
    axum::serve(listener, app).await?;
    Ok(())
}

fn bootstrap_seed(db: &Database, config: &Config) -> anyhow::Result<()> {
    let conn = db.conn.lock().unwrap();
    let user_count: i64 = conn.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))?;

    if user_count == 0 {
        let now = Utc::now().to_rfc3339();
        let admin_id = Uuid::new_v4().to_string();
        let admin_hash = hash_password(&config.admin_password)
            .map_err(|e| anyhow::anyhow!(e))?;

        conn.execute(
            "INSERT INTO users (id, username, email, phone, password_hash, role, avatar_url, status, email_verified, phone_verified, banned, created_at, last_seen)
             VALUES (?1, ?2, ?3, ?4, ?5, 'admin', '/logo.png', 'offline', 1, 1, 0, ?6, ?7)",
            params![
                admin_id,
                config.admin_username,
                config.admin_email,
                config.admin_phone,
                admin_hash,
                now,
                now
            ],
        )?;
        info!("Created initial admin account: {}", config.admin_username);

        // Seed 5 sleek free starter games
        let games = vec![
            (
                Uuid::new_v4().to_string(),
                "Neon Drift",
                "Neon Drift",
                "High-speed cyberpunk street racing across rain-soaked midnight highways with neon boosts and drifting physics.",
                "High-speed cyberpunk street racing across rain-soaked midnight highways with neon boosts and drift physics.",
                "Racing",
                "AriaPlay Labs",
                "1.2.0",
                "NeonDrift.exe",
                "/covers/neon-drift.jpg",
                1,
                4.9_f64,
                r#"["Racing","Cyberpunk","Multiplayer","Free"]"#,
            ),
            (
                Uuid::new_v4().to_string(),
                "Shadow Realms",
                "Shadow Realms",
                "Dark fantasy action RPG in a forgotten kingdom of misty citadels, ancient rune blades, and epic boss battles.",
                "Dark fantasy action RPG in a forgotten kingdom of misty citadels, glowing rune blades, and epic boss battles.",
                "RPG",
                "Obsidian Forge",
                "2.0.4",
                "ShadowRealms.exe",
                "/covers/shadow-realms.jpg",
                1,
                4.8_f64,
                r#"["Action","RPG","Fantasy","Free"]"#,
            ),
            (
                Uuid::new_v4().to_string(),
                "Orbital Strike",
                "Orbital Strike",
                "Tactical space dogfighter through colossal orbital stations above Earth with precision plasma combat.",
                "Tactical space dogfighter through colossal orbital stations above Earth with precision plasma combat.",
                "Action",
                "Nova Interactive",
                "1.5.1",
                "OrbitalStrike.exe",
                "/covers/orbital-strike.jpg",
                1,
                4.7_f64,
                r#"["Sci-Fi","Shooter","Tactical","Free"]"#,
            ),
            (
                Uuid::new_v4().to_string(),
                "Crimson Protocol",
                "Crimson Protocol",
                "Atmospheric stealth espionage in a neon metropolis. Infiltrate high-security towers and outsmart AI guards.",
                "Atmospheric stealth espionage in a neon metropolis. Infiltrate high-security towers and outsmart AI guards.",
                "Tactical",
                "Cipher Works",
                "1.0.8",
                "CrimsonProtocol.exe",
                "/covers/crimson-protocol.jpg",
                0,
                4.8_f64,
                r#"["Stealth","Tactical","Story-Rich","Free"]"#,
            ),
            (
                Uuid::new_v4().to_string(),
                "Aether Valley",
                "Aether Valley",
                "Cozy glowing exploration adventure across floating islands, ancient waterfalls, and twilight secrets.",
                "Cozy glowing exploration adventure across floating islands, ancient waterfalls, and twilight secrets.",
                "Indie",
                "Lumen Studio",
                "1.3.2",
                "AetherValley.exe",
                "/covers/aether-valley.jpg",
                0,
                4.9_f64,
                r#"["Indie","Adventure","Cozy","Free"]"#,
            ),
        ];

        for g in games {
            conn.execute(
                "INSERT INTO games (id, title, title_fa, description, description_fa, genre, developer, version, exe_filename, cover_url, file_path, file_size_bytes, file_type, is_free, featured, rating, download_count, tags_json, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, '', 0, 'exe', 1, ?11, ?12, 0, ?13, ?14)",
                params![g.0, g.1, g.2, g.3, g.4, g.5, g.6, g.7, g.8, g.9, g.10, g.11, g.12, now],
            )?;
        }
        info!("Seeded 5 free starter games");
    }

    Ok(())
}
