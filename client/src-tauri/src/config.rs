use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LauncherConfig {
    pub server_url: String,
    pub install_dir: String,
    pub language: String,
    pub auth_token: Option<String>,
}

impl Default for LauncherConfig {
    fn default() -> Self {
        let default_dir = dirs::document_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("AriaPlayGames")
            .to_string_lossy()
            .to_string();

        Self {
            server_url: "http://127.0.0.1:8080".to_string(),
            install_dir: default_dir,
            language: "fa".to_string(),
            auth_token: None,
        }
    }
}

pub fn config_file_path() -> PathBuf {
    let base = dirs::config_dir().unwrap_or_else(|| PathBuf::from("."));
    let dir = base.join("AriaPlay");
    let _ = fs::create_dir_all(&dir);
    dir.join("config.json")
}

pub fn load_config() -> LauncherConfig {
    let path = config_file_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(cfg) = serde_json::from_str::<LauncherConfig>(&content) {
            return cfg;
        }
    }
    let def = LauncherConfig::default();
    let _ = save_config(&def);
    def
}

pub fn save_config(cfg: &LauncherConfig) -> Result<(), String> {
    let path = config_file_path();
    let content = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    fs::write(path, content).map_err(|e| e.to_string())
}
