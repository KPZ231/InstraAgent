// Long-term memory: a single memory.md file injected into every system prompt.
// User edits it manually or via the /remember command in chat (handled in lib.rs).

use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn memory_path(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .expect("no app data dir")
        .join("memory.md")
}

pub fn load_memory(app: &AppHandle) -> Option<String> {
    let content = std::fs::read_to_string(memory_path(app)).ok()?;
    if content.trim().is_empty() { None } else { Some(content) }
}

pub fn append_memory(app: &AppHandle, fact: &str) -> Result<(), String> {
    let path = memory_path(app);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut content = std::fs::read_to_string(&path).unwrap_or_default();
    if !content.ends_with('\n') && !content.is_empty() {
        content.push('\n');
    }
    content.push_str(&format!("- {}\n", fact.trim()));
    std::fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_memory(app: AppHandle) -> String {
    load_memory(&app).unwrap_or_default()
}

#[tauri::command]
pub fn save_memory(app: AppHandle, content: String) -> Result<(), String> {
    let path = memory_path(&app);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, content).map_err(|e| e.to_string())
}
