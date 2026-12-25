use futures_util::StreamExt;
use serde::Serialize;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

#[derive(Default)]
pub struct RunningGames {
    pub children: Mutex<HashMap<String, u32>>,
}

#[derive(Clone, Serialize)]
pub struct DownloadProgressEvent {
    pub game_id: String,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub percent: u8,
    pub done: bool,
    pub error: Option<String>,
}

#[derive(Clone, Serialize)]
pub struct GameStoppedEvent {
    pub game_id: String,
    pub game_title: String,
}

pub fn game_folder(install_dir: &str, game_id: &str) -> PathBuf {
    Path::new(install_dir).join(game_id)
}

pub async fn download_and_install_game(
    app: AppHandle,
    server_url: &str,
    install_dir: &str,
    game_id: &str,
    exe_filename: &str,
    download_url: &str,
    file_type: &str,
) -> Result<String, String> {
    let base = server_url.trim_end_matches('/');
    let full_url = if download_url.starts_with("http://") || download_url.starts_with("https://") {
        download_url.to_string()
    } else {
        format!("{}{}", base, download_url)
    };

    let target_dir = game_folder(install_dir, game_id);
    fs::create_dir_all(&target_dir).map_err(|e| format!("Cannot create game folder: {}", e))?;

    let file_ext = if file_type.eq_ignore_ascii_case("zip") {
        "zip"
    } else {
        "exe"
    };
    let archive_path = target_dir.join(format!("package.{}", file_ext));

    let client = reqwest::Client::builder()
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&full_url)
        .send()
        .await
        .map_err(|e| format!("Download failed: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Server returned HTTP {}", resp.status()));
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;
    let mut last_percent: u8 = 0;
    let mut file = File::create(&archive_path).map_err(|e| e.to_string())?;
    let mut stream = resp.bytes_stream();

    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("Stream read error: {}", e))?;
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;

        let percent = if total_bytes > 0 {
            ((downloaded * 100) / total_bytes).min(100) as u8
        } else {
            50
        };

        if percent != last_percent {
            last_percent = percent;
            let _ = app.emit(
                "download-progress",
                DownloadProgressEvent {
                    game_id: game_id.to_string(),
                    downloaded_bytes: downloaded,
                    total_bytes,
                    percent,
                    done: false,
                    error: None,
                },
            );
        }
    }

    file.flush().map_err(|e| e.to_string())?;

    let final_exe_path = if file_ext == "zip" {
        extract_zip(&archive_path, &target_dir)?;
        let _ = fs::remove_file(&archive_path);
        find_or_create_exe(&target_dir, exe_filename)?
    } else {
        let clean_exe = if exe_filename.to_lowercase().ends_with(".exe") {
            exe_filename.to_string()
        } else {
            format!("{}.exe", exe_filename)
        };
        let dest_exe = target_dir.join(&clean_exe);
        if dest_exe != archive_path {
            let _ = fs::rename(&archive_path, &dest_exe);
        }
        dest_exe
    };

    let _ = app.emit(
        "download-progress",
        DownloadProgressEvent {
            game_id: game_id.to_string(),
            downloaded_bytes: downloaded,
            total_bytes: downloaded.max(total_bytes),
            percent: 100,
            done: true,
            error: None,
        },
    );

    Ok(final_exe_path.to_string_lossy().to_string())
}

fn extract_zip(zip_path: &Path, dest_dir: &Path) -> Result<(), String> {
    let file = File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| format!("Invalid zip archive: {}", e))?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let out_path = match entry.enclosed_name() {
            Some(p) => dest_dir.join(p),
            None => continue,
        };
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
        } else {
            if let Some(parent) = out_path.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut outfile = File::create(&out_path).map_err(|e| e.to_string())?;
            std::io::copy(&mut entry, &mut outfile).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn find_or_create_exe(dir: &Path, preferred_exe: &str) -> Result<PathBuf, String> {
    let preferred = dir.join(preferred_exe);
    if preferred.exists() {
        return Ok(preferred);
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                if let Some(ext) = p.extension().and_then(|s| s.to_str()) {
                    if ext.eq_ignore_ascii_case("exe") {
                        return Ok(p);
                    }
                }
            }
        }
    }
    Ok(preferred)
}

pub fn launch_game_executable(
    app: AppHandle,
    running: Arc<RunningGames>,
    game_id: String,
    game_title: String,
    exe_path: String,
) -> Result<u32, String> {
    let path = PathBuf::from(&exe_path);
    if !path.exists() {
        return Err(format!("Executable file not found: {}", exe_path));
    }

    let working_dir = path.parent().unwrap_or_else(|| Path::new("."));
    let child: Child = Command::new(&path)
        .current_dir(working_dir)
        .spawn()
        .map_err(|e| format!("Failed to launch EXE file: {}", e))?;

    let pid = child.id();
    {
        let mut map = running.children.lock().unwrap();
        map.insert(game_id.clone(), pid);
    }

    let gid_watch = game_id.clone();
    let title_watch = game_title.clone();

    std::thread::spawn(move || {
        let mut proc = child;
        let _ = proc.wait();
        {
            let mut map = running.children.lock().unwrap();
            map.remove(&gid_watch);
        }
        let _ = app.emit(
            "game-stopped",
            GameStoppedEvent {
                game_id: gid_watch,
                game_title: title_watch,
            },
        );
    });

    Ok(pid)
}

pub fn uninstall_game_files(install_dir: &str, game_id: &str) -> Result<(), String> {
    let dir = game_folder(install_dir, game_id);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("Failed to remove game folder: {}", e))?;
    }
    Ok(())
}
