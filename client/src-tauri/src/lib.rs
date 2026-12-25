mod config;
mod games;

use config::LauncherConfig;
use games::RunningGames;
use serde::Serialize;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

#[derive(Serialize)]
pub struct ServerHealthResult {
    pub ok: bool,
    pub message: String,
    pub version: Option<String>,
    pub online_users: Option<usize>,
}

#[tauri::command]
fn get_launcher_config() -> LauncherConfig {
    config::load_config()
}

#[tauri::command]
fn save_launcher_config(new_config: LauncherConfig) -> Result<LauncherConfig, String> {
    let cleaned = LauncherConfig {
        server_url: new_config.server_url.trim().trim_end_matches('/').to_string(),
        install_dir: new_config.install_dir.trim().to_string(),
        language: new_config.language,
        auth_token: new_config.auth_token,
    };
    config::save_config(&cleaned)?;
    Ok(cleaned)
}

#[tauri::command]
async fn test_vps_connection(server_url: String) -> ServerHealthResult {
    let url = format!("{}/api/info", server_url.trim().trim_end_matches('/'));
    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(6))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return ServerHealthResult {
                ok: false,
                message: e.to_string(),
                version: None,
                online_users: None,
            };
        }
    };

    match client.get(&url).send().await {
        Ok(resp) if resp.status().is_success() => {
            let body: serde_json::Value = resp.json().await.unwrap_or_default();
            ServerHealthResult {
                ok: true,
                message: "Connected to VPS server".to_string(),
                version: body
                    .get("version")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string()),
                online_users: body
                    .get("online_users")
                    .and_then(|v| v.as_u64())
                    .map(|n| n as usize),
            }
        }
        Ok(resp) => ServerHealthResult {
            ok: false,
            message: format!("Unexpected response from server (HTTP {})", resp.status()),
            version: None,
            online_users: None,
        },
        Err(e) => ServerHealthResult {
            ok: false,
            message: format!("Failed to connect to VPS: {}", e),
            version: None,
            online_users: None,
        },
    }
}

#[tauri::command]
async fn download_game_exe(
    app: AppHandle,
    server_url: String,
    install_dir: String,
    game_id: String,
    exe_filename: String,
    download_url: String,
    file_type: String,
) -> Result<String, String> {
    games::download_and_install_game(
        app,
        &server_url,
        &install_dir,
        &game_id,
        &exe_filename,
        &download_url,
        &file_type,
    )
    .await
}

#[tauri::command]
fn launch_game_exe(
    app: AppHandle,
    running: State<'_, Arc<RunningGames>>,
    game_id: String,
    game_title: String,
    exe_path: String,
) -> Result<u32, String> {
    games::launch_game_executable(app, running.inner().clone(), game_id, game_title, exe_path)
}

#[tauri::command]
fn uninstall_game_exe(install_dir: String, game_id: String) -> Result<(), String> {
    games::uninstall_game_files(&install_dir, &game_id)
}

#[tauri::command]
fn get_running_games(running: State<'_, Arc<RunningGames>>) -> Vec<String> {
    running.children.lock().unwrap().keys().cloned().collect()
}

#[tauri::command]
fn window_minimize(window: tauri::Window) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
fn window_toggle_maximize(window: tauri::Window) -> Result<bool, String> {
    let is_max = window.is_maximized().unwrap_or(false);
    if is_max {
        window.unmaximize().map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        window.maximize().map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
fn window_close(window: tauri::Window) -> Result<(), String> {
    window.close().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(Arc::new(RunningGames::default()))
        .invoke_handler(tauri::generate_handler![
            get_launcher_config,
            save_launcher_config,
            test_vps_connection,
            download_game_exe,
            launch_game_exe,
            uninstall_game_exe,
            get_running_games,
            window_minimize,
            window_toggle_maximize,
            window_close
        ])
        .setup(|app| {
            let _window = app.get_webview_window("main");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running AriaPlay Tauri application");
}
