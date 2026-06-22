use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

// ─── Shared message / tool structs (used by all layers) ───────────────────────

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Message {
    pub role: String,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool_calls: Option<Vec<ToolCall>>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ToolCall {
    pub function: ToolCallFunction,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ToolCallFunction {
    pub name: String,
    pub arguments: Value,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Tool {
    #[serde(rename = "type")]
    pub tool_type: String,
    pub function: ToolFunctionDef,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ToolFunctionDef {
    pub name: String,
    pub description: String,
    pub parameters: Value,
}

#[derive(Serialize)]
pub struct OllamaChatRequest {
    pub model: String,
    pub messages: Vec<Message>,
    pub stream: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tools: Option<Vec<Tool>>,
}

#[derive(Deserialize)]
pub struct OllamaChatResponse {
    pub message: Message,
}

#[derive(Serialize)]
pub struct ChatResult {
    pub content: String,
    pub tool_log: Vec<ToolLog>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ToolLog {
    pub name: String,
    pub arguments: Value,
    pub result: String,
}

// ─── Built-in tools ───────────────────────────────────────────────────────────

pub fn builtin_tools() -> Vec<Tool> {
    vec![
        Tool {
            tool_type: "function".into(),
            function: ToolFunctionDef {
                name: "get_current_time".into(),
                description: "Returns the current system time as a Unix timestamp".into(),
                parameters: json!({ "type": "object", "properties": {}, "required": [] }),
            },
        },
        Tool {
            tool_type: "function".into(),
            function: ToolFunctionDef {
                name: "read_file".into(),
                description: "Reads and returns the text content of a file on disk".into(),
                parameters: json!({
                    "type": "object",
                    "properties": {
                        "path": { "type": "string", "description": "Absolute or relative path to the file" }
                    },
                    "required": ["path"]
                }),
            },
        },
        Tool {
            tool_type: "function".into(),
            function: ToolFunctionDef {
                name: "list_dir".into(),
                description: "Lists entries (files and folders) in a directory".into(),
                parameters: json!({
                    "type": "object",
                    "properties": {
                        "path": { "type": "string", "description": "Directory path to list" }
                    },
                    "required": ["path"]
                }),
            },
        },
    ]
}

pub fn execute_builtin(name: &str, args: &Value) -> String {
    match name {
        "get_current_time" => {
            use std::time::{SystemTime, UNIX_EPOCH};
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs().to_string())
                .unwrap_or_else(|_| "0".into())
        }
        "read_file" => match args["path"].as_str() {
            Some(path) => std::fs::read_to_string(path)
                .unwrap_or_else(|e| format!("Error reading file: {e}")),
            None => "Error: missing 'path' argument".into(),
        },
        "list_dir" => match args["path"].as_str() {
            Some(path) => std::fs::read_dir(path)
                .map(|entries| {
                    entries
                        .filter_map(|e| e.ok())
                        .map(|e| e.file_name().to_string_lossy().into_owned())
                        .collect::<Vec<_>>()
                        .join("\n")
                })
                .unwrap_or_else(|e| format!("Error: {e}")),
            None => "Error: missing 'path' argument".into(),
        },
        _ => format!("Unknown builtin tool: '{name}'"),
    }
}
