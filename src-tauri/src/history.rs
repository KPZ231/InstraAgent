use crate::tools::ToolLog;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct HistoryEntry {
    pub role: String,   // "user" | "assistant"
    pub content: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tool_log: Vec<ToolLog>,
}

fn history_path(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .expect("no app data dir")
        .join("history.json")
}

pub fn load_history(app: &AppHandle) -> Vec<HistoryEntry> {
    std::fs::read_to_string(history_path(app))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_history(app: &AppHandle, entries: &[HistoryEntry]) {
    let path = history_path(app);
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(data) = serde_json::to_string(entries) {
        let _ = std::fs::write(path, data);
    }
}

pub fn append_exchange(app: &AppHandle, user: &str, assistant: &str, tool_log: Vec<ToolLog>) {
    let mut entries = load_history(app);
    entries.push(HistoryEntry { role: "user".into(), content: user.into(), tool_log: vec![] });
    entries.push(HistoryEntry { role: "assistant".into(), content: assistant.into(), tool_log });
    save_history(app, &entries);
}

#[tauri::command]
pub fn get_history(app: AppHandle) -> Vec<HistoryEntry> {
    load_history(&app)
}

#[tauri::command]
pub fn clear_history(app: AppHandle) {
    save_history(&app, &[]);
}
