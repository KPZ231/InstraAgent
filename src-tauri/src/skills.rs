use serde::Serialize;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Serialize, Clone)]
pub struct SkillMeta {
    pub name: String,
    pub description: String,
}

fn skills_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .expect("no app data dir")
        .join("skills")
}

/// Parses YAML-ish frontmatter (---...---) for `name:` and `description:`.
/// Returns (meta, body). No external dep — just string scanning.
fn parse_frontmatter(content: &str) -> (SkillMeta, String) {
    let mut name = String::new();
    let mut description = String::new();
    let mut body_start = 0;

    if content.starts_with("---") {
        if let Some(rel) = content[3..].find("---") {
            let front = &content[3..rel + 3];
            body_start = rel + 6; // skip past closing ---
            for line in front.lines() {
                if let Some(v) = line.strip_prefix("name:") {
                    name = v.trim().to_string();
                } else if let Some(v) = line.strip_prefix("description:") {
                    description = v.trim().to_string();
                }
            }
        }
    }

    let body = content[body_start..].trim().to_string();
    if name.is_empty() {
        name = "unnamed".into();
    }

    (SkillMeta { name, description }, body)
}

pub fn list_skills(app: &AppHandle) -> Vec<SkillMeta> {
    let dir = skills_dir(app);
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return vec![];
    };
    entries
        .filter_map(|e| e.ok())
        .filter(|e| e.path().extension().map(|x| x == "md").unwrap_or(false))
        .filter_map(|e| std::fs::read_to_string(e.path()).ok())
        .map(|content| parse_frontmatter(&content).0)
        .collect()
}

pub fn skill_prompt(app: &AppHandle, name: &str) -> Option<String> {
    let path = skills_dir(app).join(format!("{name}.md"));
    let content = std::fs::read_to_string(path).ok()?;
    Some(parse_frontmatter(&content).1)
}

#[tauri::command]
pub fn list_skills_cmd(app: AppHandle) -> Vec<SkillMeta> {
    list_skills(&app)
}

#[tauri::command]
pub fn save_skill_cmd(app: AppHandle, name: String, content: String) -> Result<(), String> {
    let dir = skills_dir(&app);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(format!("{name}.md")), content).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_skill_cmd(app: AppHandle, name: String) -> Result<(), String> {
    std::fs::remove_file(skills_dir(&app).join(format!("{name}.md")))
        .map_err(|e| e.to_string())
}

/// Install a skill from a URL (HTTP GET) or an npx package (stdout = skill .md).
/// source: "https://..." → fetch; anything else → `npx -y <source>` stdout.
#[tauri::command]
pub async fn install_skill_cmd(app: AppHandle, source: String) -> Result<SkillMeta, String> {
    let content = if source.starts_with("http://") || source.starts_with("https://") {
        reqwest::Client::new()
            .get(&source)
            .send()
            .await
            .map_err(|e| format!("Fetch error: {e}"))?
            .text()
            .await
            .map_err(|e| e.to_string())?
    } else {
        // npx package — capture stdout as skill content
        use tokio::process::Command;
        let output = Command::new("npx")
            .args(["-y", &source])
            .output()
            .await
            .map_err(|e| format!("npx error: {e}"))?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(format!("npx failed: {stderr}"));
        }
        String::from_utf8(output.stdout).map_err(|e| e.to_string())?
    };

    let (meta, _) = parse_frontmatter(&content);
    if meta.name == "unnamed" {
        return Err("Skill nie zawiera pola `name:` w frontmatter".into());
    }

    let dir = skills_dir(&app);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(format!("{}.md", meta.name)), &content)
        .map_err(|e| e.to_string())?;

    Ok(meta)
}
