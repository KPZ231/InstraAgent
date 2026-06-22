mod config;
mod history;
mod mcp;
mod memory;
mod plugins;
mod skills;
mod tools;

use config::load_config;
use history::{append_exchange, load_history};
use mcp::{call_mcp, init_mcp, init_mcp_sessions, mcp_tools, McpState};
use memory::{append_memory, load_memory};
use plugins::{plugin_tools, run_plugin};
use skills::skill_prompt;
use tools::{
    builtin_tools, execute_builtin, ChatResult, Message, OllamaChatRequest, OllamaChatResponse,
    Tool, ToolLog,
};

use tauri::{AppHandle, Manager, State};

// ─── list_models ──────────────────────────────────────────────────────────────

#[derive(serde::Deserialize)]
struct OllamaTagsResponse {
    models: Vec<OllamaModel>,
}

#[derive(serde::Deserialize)]
struct OllamaModel {
    name: String,
}

#[tauri::command]
async fn list_models(app: AppHandle) -> Result<Vec<String>, String> {
    let cfg = load_config(&app);
    let url = format!("{}/api/tags", cfg.ollama_url);
    let res = reqwest::Client::new()
        .get(&url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json::<OllamaTagsResponse>()
        .await
        .map_err(|e| e.to_string())?;
    Ok(res.models.into_iter().map(|m| m.name).collect())
}

// ─── reload_mcp ───────────────────────────────────────────────────────────────

#[tauri::command]
async fn reload_mcp(app: AppHandle, state: State<'_, McpState>) -> Result<(), String> {
    let cfg = load_config(&app);
    let new_sessions = init_mcp_sessions(&cfg).await;
    let mut sessions = state.0.lock().await;
    *sessions = new_sessions;
    Ok(())
}

// ─── ask_ollama (legacy single-shot) ─────────────────────────────────────────

#[derive(serde::Serialize)]
struct OllamaGenerateRequest {
    model: String,
    prompt: String,
    stream: bool,
}

#[derive(serde::Deserialize)]
struct OllamaGenerateResponse {
    response: String,
}

#[tauri::command]
async fn ask_ollama(app: AppHandle, model: String, prompt: String) -> Result<String, String> {
    let cfg = load_config(&app);
    let url = format!("{}/api/generate", cfg.ollama_url);
    let res = reqwest::Client::new()
        .post(&url)
        .json(&OllamaGenerateRequest { model, prompt, stream: false })
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json::<OllamaGenerateResponse>()
        .await
        .map_err(|e| e.to_string())?;
    Ok(res.response)
}

// ─── chat_with_tools — agentic loop with history + memory ────────────────────

#[tauri::command]
async fn chat_with_tools(
    app: AppHandle,
    mcp_state: State<'_, McpState>,
    user_message: String,
) -> Result<ChatResult, String> {
    // Handle /remember <fact> — append to memory.md, no LLM call needed
    if let Some(fact) = user_message.trim().strip_prefix("/remember ") {
        append_memory(&app, fact)?;
        return Ok(ChatResult {
            content: format!("Zapamiętano: {fact}"),
            tool_log: vec![],
        });
    }

    let cfg = load_config(&app);
    let client = reqwest::Client::new();
    let url = format!("{}/api/chat", cfg.ollama_url);

    // Merge tools from all three sources
    let mut all_tools: Vec<Tool> = builtin_tools();
    all_tools.extend(plugin_tools(&cfg.plugins));
    {
        let sessions = mcp_state.0.lock().await;
        all_tools.extend(mcp_tools(&sessions));
    }

    // Build system prompt: memory block + active skill (skill overrides if set)
    let mut messages: Vec<Message> = Vec::new();
    let system_prompt = build_system_prompt(&app, &cfg);
    if let Some(prompt) = system_prompt {
        messages.push(Message { role: "system".into(), content: prompt, tool_calls: None });
    }

    // Inject conversation history as context
    for entry in load_history(&app) {
        messages.push(Message {
            role: entry.role,
            content: entry.content,
            tool_calls: None,
        });
    }

    messages.push(Message { role: "user".into(), content: user_message.clone(), tool_calls: None });

    let mut tool_log: Vec<ToolLog> = Vec::new();

    for _ in 0..10 {
        let response = client
            .post(&url)
            .json(&OllamaChatRequest {
                model: cfg.model.clone(),
                messages: messages.clone(),
                stream: false,
                tools: Some(all_tools.clone()),
            })
            .send()
            .await
            .map_err(|e| e.to_string())?
            .json::<OllamaChatResponse>()
            .await
            .map_err(|e| e.to_string())?;

        let msg = response.message;
        let content = msg.content.clone();
        let tool_calls = msg.tool_calls.clone();
        messages.push(msg);

        match tool_calls {
            Some(calls) if !calls.is_empty() => {
                let mut sessions = mcp_state.0.lock().await;
                for call in calls {
                    let name = &call.function.name;
                    let args = &call.function.arguments;

                    let result = if name.starts_with("mcp__") {
                        call_mcp(&mut sessions, name, args)
                            .await
                            .unwrap_or_else(|e| format!("MCP error: {e}"))
                    } else if cfg.plugins.iter().any(|p| &p.name == name) {
                        let plugin = cfg.plugins.iter().find(|p| &p.name == name).unwrap();
                        run_plugin(plugin, args)
                            .await
                            .unwrap_or_else(|e| format!("Plugin error: {e}"))
                    } else {
                        execute_builtin(name, args)
                    };

                    tool_log.push(ToolLog {
                        name: call.function.name.clone(),
                        arguments: call.function.arguments.clone(),
                        result: result.clone(),
                    });
                    messages.push(Message { role: "tool".into(), content: result, tool_calls: None });
                }
            }
            _ => {
                // Persist this exchange to history
                append_exchange(&app, &user_message, &content, tool_log.clone());
                return Ok(ChatResult { content, tool_log });
            }
        }
    }

    Err("Reached maximum tool-call iterations (10)".into())
}

fn build_system_prompt(app: &AppHandle, cfg: &config::Config) -> Option<String> {
    let memory = load_memory(app);
    let skill = cfg.active_skill.as_deref().and_then(|n| skill_prompt(app, n));

    match (memory, skill) {
        (Some(mem), Some(sk)) => Some(format!(
            "{sk}\n\n## Twoja pamięć długoterminowa\n{mem}"
        )),
        (Some(mem), None) => Some(format!("## Twoja pamięć długoterminowa\n{mem}")),
        (None, Some(sk)) => Some(sk),
        (None, None) => None,
    }
}

// ─── Entry point ──────────────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let cfg = load_config(&app.handle());
            let mcp_state = tauri::async_runtime::block_on(init_mcp(&cfg));
            app.manage(mcp_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ask_ollama,
            chat_with_tools,
            list_models,
            reload_mcp,
            config::get_config,
            config::save_config,
            skills::list_skills_cmd,
            skills::save_skill_cmd,
            skills::delete_skill_cmd,
            skills::install_skill_cmd,
            history::get_history,
            history::clear_history,
            memory::get_memory,
            memory::save_memory,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
