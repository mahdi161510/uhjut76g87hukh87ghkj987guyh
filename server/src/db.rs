use anyhow::Result;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;
use std::sync::{Arc, Mutex};

use crate::models::{FriendEntry, Game, UserPublic};

#[derive(Clone)]
pub struct Database {
    pub conn: Arc<Mutex<Connection>>,
}

impl Database {
    pub fn new(db_path: &str) -> Result<Self> {
        if let Some(parent) = Path::new(db_path).parent() {
            if !parent.as_os_str().is_empty() {
                std::fs::create_dir_all(parent)?;
            }
        }

        let conn = Connection::open(db_path)?;
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;

        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                phone TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                avatar_url TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'offline',
                current_game_id TEXT,
                current_game_title TEXT,
                playing_since TEXT,
                email_verified INTEGER NOT NULL DEFAULT 0,
                phone_verified INTEGER NOT NULL DEFAULT 0,
                banned INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                last_seen TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS otp_codes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel TEXT NOT NULL,
                target TEXT NOT NULL COLLATE NOCASE,
                code TEXT NOT NULL,
                purpose TEXT NOT NULL DEFAULT 'register',
                expires_at TEXT NOT NULL,
                used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS games (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                title_fa TEXT NOT NULL DEFAULT '',
                description TEXT NOT NULL,
                description_fa TEXT NOT NULL DEFAULT '',
                genre TEXT NOT NULL,
                developer TEXT NOT NULL DEFAULT 'AriaPlay Studio',
                version TEXT NOT NULL DEFAULT '1.0.0',
                exe_filename TEXT NOT NULL DEFAULT 'game.exe',
                cover_url TEXT NOT NULL DEFAULT '',
                file_path TEXT NOT NULL DEFAULT '',
                file_size_bytes INTEGER NOT NULL DEFAULT 0,
                file_type TEXT NOT NULL DEFAULT 'exe',
                is_free INTEGER NOT NULL DEFAULT 1,
                featured INTEGER NOT NULL DEFAULT 0,
                rating REAL NOT NULL DEFAULT 4.8,
                download_count INTEGER NOT NULL DEFAULT 0,
                tags_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS friendships (
                id TEXT PRIMARY KEY,
                requester_id TEXT NOT NULL,
                addressee_id TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                UNIQUE(requester_id, addressee_id),
                FOREIGN KEY(requester_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY(addressee_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS user_library (
                user_id TEXT NOT NULL,
                game_id TEXT NOT NULL,
                playtime_minutes INTEGER NOT NULL DEFAULT 0,
                last_played_at TEXT,
                PRIMARY KEY(user_id, game_id),
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
            );
            "#,
        )?;

        Ok(Self {
            conn: Arc::new(Mutex::new(conn)),
        })
    }

    pub fn cleanup_expired_otps(&self) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute("DELETE FROM otp_codes WHERE expires_at < ?1", params![now])?;
        Ok(())
    }

    pub fn save_otp(&self, channel: &str, target: &str, code: &str, purpose: &str, expires_at: &str) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE otp_codes SET used = 1 WHERE channel = ?1 AND target = ?2 AND purpose = ?3",
            params![channel, target, purpose],
        )?;
        conn.execute(
            "INSERT INTO otp_codes (channel, target, code, purpose, expires_at, used, created_at) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)",
            params![channel, target, code, purpose, expires_at, now],
        )?;
        Ok(())
    }

    pub fn verify_and_consume_otp(&self, channel: &str, target: &str, code: &str, purpose: &str) -> Result<bool> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        let id: Option<i64> = conn
            .query_row(
                "SELECT id FROM otp_codes WHERE channel = ?1 AND target = ?2 AND code = ?3 AND purpose = ?4 AND used = 0 AND expires_at >= ?5 ORDER BY id DESC LIMIT 1",
                params![channel, target, code, purpose, now],
                |row| row.get(0),
            )
            .optional()?;

        if let Some(otp_id) = id {
            conn.execute("UPDATE otp_codes SET used = 1 WHERE id = ?1", params![otp_id])?;
            Ok(true)
        } else {
            Ok(false)
        }
    }

    pub fn find_user_by_identifier(&self, identifier: &str) -> Result<Option<(UserPublic, String, bool)>> {
        let conn = self.conn.lock().unwrap();
        let user = conn
            .query_row(
                "SELECT id, username, email, phone, password_hash, role, avatar_url, status, current_game_id, current_game_title, playing_since, email_verified, phone_verified, banned, created_at, last_seen
                 FROM users WHERE username = ?1 OR email = ?1 OR phone = ?1 LIMIT 1",
                params![identifier],
                |row| {
                    Ok((
                        UserPublic {
                            id: row.get(0)?,
                            username: row.get(1)?,
                            email: row.get(2)?,
                            phone: row.get(3)?,
                            role: row.get(5)?,
                            avatar_url: row.get(6)?,
                            status: row.get(7)?,
                            current_game_id: row.get(8)?,
                            current_game_title: row.get(9)?,
                            playing_since: row.get(10)?,
                            email_verified: row.get::<_, i64>(11)? != 0,
                            phone_verified: row.get::<_, i64>(12)? != 0,
                            created_at: row.get(14)?,
                            last_seen: row.get(15)?,
                        },
                        row.get::<_, String>(4)?,
                        row.get::<_, i64>(13)? != 0,
                    ))
                },
            )
            .optional()?;
        Ok(user)
    }

    pub fn find_user_by_id(&self, id: &str) -> Result<Option<UserPublic>> {
        let conn = self.conn.lock().unwrap();
        let user = conn
            .query_row(
                "SELECT id, username, email, phone, role, avatar_url, status, current_game_id, current_game_title, playing_since, email_verified, phone_verified, created_at, last_seen
                 FROM users WHERE id = ?1 LIMIT 1",
                params![id],
                |row| {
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
                },
            )
            .optional()?;
        Ok(user)
    }

    pub fn update_user_presence(
        &self,
        user_id: &str,
        status: Option<&str>,
        current_game_id: Option<Option<&str>>,
        current_game_title: Option<Option<&str>>,
        playing_since: Option<Option<&str>>,
    ) -> Result<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        if let Some(st) = status {
            conn.execute(
                "UPDATE users SET status = ?1, last_seen = ?2 WHERE id = ?3",
                params![st, now, user_id],
            )?;
        }
        if let Some(gid) = current_game_id {
            conn.execute(
                "UPDATE users SET current_game_id = ?1, current_game_title = ?2, playing_since = ?3, last_seen = ?4 WHERE id = ?5",
                params![gid, current_game_title.flatten(), playing_since.flatten(), now, user_id],
            )?;
        }
        Ok(())
    }

    pub fn get_user_friends(&self, user_id: &str) -> Result<Vec<FriendEntry>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            r#"
            SELECT f.id, f.requester_id, f.addressee_id, f.status,
                   u.id, u.username, u.email, u.phone, u.role, u.avatar_url, u.status,
                   u.current_game_id, u.current_game_title, u.playing_since,
                   u.email_verified, u.phone_verified, u.created_at, u.last_seen
            FROM friendships f
            JOIN users u ON (
                (f.requester_id = ?1 AND u.id = f.addressee_id)
                OR (f.addressee_id = ?1 AND u.id = f.requester_id)
            )
            WHERE f.requester_id = ?1 OR f.addressee_id = ?1
            ORDER BY f.created_at DESC
            "#,
        )?;

        let rows = stmt.query_map(params![user_id], |row| {
            let friendship_id: String = row.get(0)?;
            let requester_id: String = row.get(1)?;
            let status_raw: String = row.get(3)?;
            let entry_status = if status_raw == "accepted" {
                "accepted".to_string()
            } else if requester_id == user_id {
                "pending_out".to_string()
            } else {
                "pending_in".to_string()
            };

            Ok(FriendEntry {
                friendship_id,
                status: entry_status,
                user: UserPublic {
                    id: row.get(4)?,
                    username: row.get(5)?,
                    email: row.get(6)?,
                    phone: row.get(7)?,
                    role: row.get(8)?,
                    avatar_url: row.get(9)?,
                    status: row.get(10)?,
                    current_game_id: row.get(11)?,
                    current_game_title: row.get(12)?,
                    playing_since: row.get(13)?,
                    email_verified: row.get::<_, i64>(14)? != 0,
                    phone_verified: row.get::<_, i64>(15)? != 0,
                    created_at: row.get(16)?,
                    last_seen: row.get(17)?,
                },
            })
        })?;

        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }

    pub fn list_games(&self) -> Result<Vec<(Game, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, title, title_fa, description, description_fa, genre, developer, version, exe_filename, cover_url, file_path, file_size_bytes, file_type, is_free, featured, rating, download_count, tags_json, created_at FROM games ORDER BY featured DESC, created_at DESC",
        )?;
        let rows = stmt.query_map([], |row| {
            let id: String = row.get(0)?;
            let file_path: String = row.get(10)?;
            let tags_json: String = row.get(17)?;
            let tags: Vec<String> = serde_json::from_str(&tags_json).unwrap_or_default();
            let download_url = if file_path.is_empty() {
                String::new()
            } else {
                format!("/api/games/{}/download", id)
            };
            Ok((
                Game {
                    id,
                    title: row.get(1)?,
                    title_fa: row.get(2)?,
                    description: row.get(3)?,
                    description_fa: row.get(4)?,
                    genre: row.get(5)?,
                    developer: row.get(6)?,
                    version: row.get(7)?,
                    exe_filename: row.get(8)?,
                    cover_url: row.get(9)?,
                    download_url,
                    file_size_bytes: row.get(11)?,
                    file_type: row.get(12)?,
                    is_free: row.get::<_, i64>(13)? != 0,
                    featured: row.get::<_, i64>(14)? != 0,
                    rating: row.get(15)?,
                    download_count: row.get(16)?,
                    tags,
                    created_at: row.get(18)?,
                },
                file_path,
            ))
        })?;

        let mut out = Vec::new();
        for r in rows {
            out.push(r?);
        }
        Ok(out)
    }
}
