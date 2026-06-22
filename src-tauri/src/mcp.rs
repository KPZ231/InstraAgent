// ponytail: stdio-only MCP client implemented on top of existing tokio+serde_json deps.
// No rmcp dep needed. SSE/HTTP transport = upgrade when required.

use crate::config::{Config, McpServerConfig};
use crate::tools::{Tool, ToolFunctionDef};
use serde_json::{json, Value};
use std::collections::HashMap;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::sync::Mutex;

pub struct McpSession {
    stdin: tokio::process::ChildStdin,
    reader: BufReader<tokio::process::ChildStdout>,
    next_id: u64,
    pub tools: Vec<Tool>,
}

// Tauri requires State types to be Send + Sync + 'static.
// Mutex<T> is Send+Sync when T: Send; ChildStdin/ChildStdout are Send.
pub struct McpState(pub Mutex<HashMap<String, McpSession>>);

impl McpSession {
    async fn send(&mut self, msg: Value) -> Result<(), String> {
        let mut line = serde_json::to_string(&msg).map_err(|e| e.to_string())?;
        line.push('\n');
        self.stdin.write_all(line.as_bytes()).await.map_err(|e| e.to_string())
    }

    async fn recv(&mut self) -> Result<Value, String> {
        let mut line = String::new();
        self.reader
            .read_line(&mut line)
            .await
            .map_err(|e| e.to_string())?;
        if line.is_empty() {
            return Err("MCP server closed connection".into());
        }
        serde_json::from_str(line.trim()).map_err(|e| format!("MCP parse error: {e}"))
    }

    async fn request(&mut self, method: &str, params: Value) -> Result<Value, String> {
        let id = self.next_id;
        self.next_id += 1;
        self.send(json!({
            "jsonrpc": "2.0",
            "id": id,
            "method": method,
            "params": params
        }))
        .await?;

        // Loop past any notifications (no "id") until we get our response
        loop {
            let resp = self.recv().await?;
            if resp.get("id").and_then(|v| v.as_u64()) == Some(id) {
                if let Some(err) = resp.get("error") {
                    return Err(format!("MCP error: {err}"));
                }
                return Ok(resp["result"].clone());
            }
            // else: skip notification and keep reading
        }
    }
}

async fn init_session(server: &McpServerConfig) -> Result<McpSession, String> {
    use tokio::process::Command;

    let mut child = Command::new(&server.command)
        .args(&server.args)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to start MCP server '{}': {e}", server.name))?;

    let stdin = child.stdin.take().ok_or("no stdin")?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    // child dropped here — tokio doesn't kill on drop, process keeps running

    let mut session = McpSession {
        stdin,
        reader: BufReader::new(stdout),
        next_id: 1,
        tools: vec![],
    };

    // MCP handshake
    session
        .request(
            "initialize",
            json!({
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": { "name": "InstraAgent", "version": "0.1.0" }
            }),
        )
        .await?;

    // Initialized notification (fire-and-forget, no response)
    session
        .send(json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }))
        .await?;

    // Discover tools
    let result = session.request("tools/list", json!({})).await?;
    let raw_tools = result["tools"].as_array().cloned().unwrap_or_default();
    let server_name = server.name.clone();

    session.tools = raw_tools
        .iter()
        .map(|t| Tool {
            tool_type: "function".into(),
            function: ToolFunctionDef {
                name: format!(
                    "mcp__{}__{}",
                    server_name,
                    t["name"].as_str().unwrap_or("unknown")
                ),
                description: t["description"].as_str().unwrap_or("").to_string(),
                parameters: t["inputSchema"].clone(),
            },
        })
        .collect();

    Ok(session)
}

pub async fn init_mcp_sessions(cfg: &Config) -> HashMap<String, McpSession> {
    let mut map = HashMap::new();
    for server in &cfg.mcp_servers {
        match init_session(server).await {
            Ok(session) => {
                map.insert(server.name.clone(), session);
            }
            Err(e) => eprintln!("[MCP] Server '{}' failed to init: {e}", server.name),
        }
    }
    map
}

pub async fn init_mcp(cfg: &Config) -> McpState {
    McpState(Mutex::new(init_mcp_sessions(cfg).await))
}

pub fn mcp_tools(sessions: &HashMap<String, McpSession>) -> Vec<Tool> {
    sessions.values().flat_map(|s| s.tools.clone()).collect()
}

pub async fn call_mcp(
    sessions: &mut HashMap<String, McpSession>,
    name: &str,
    args: &Value,
) -> Result<String, String> {
    // name format: mcp__<server>__<tool>
    let parts: Vec<&str> = name.splitn(3, "__").collect();
    if parts.len() != 3 {
        return Err(format!("Invalid MCP tool name: '{name}'"));
    }
    let server_name = parts[1];
    let tool_name = parts[2];

    let session = sessions
        .get_mut(server_name)
        .ok_or_else(|| format!("MCP server '{server_name}' not connected"))?;

    let result = session
        .request(
            "tools/call",
            json!({ "name": tool_name, "arguments": args }),
        )
        .await?;

    // Extract first text content block
    let text = result["content"]
        .as_array()
        .and_then(|arr| {
            arr.iter()
                .find(|c| c["type"] == "text")
                .and_then(|c| c["text"].as_str())
        })
        .unwrap_or("")
        .to_string();

    Ok(text)
}
