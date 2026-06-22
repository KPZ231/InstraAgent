use crate::config::PluginConfig;
use crate::tools::{Tool, ToolFunctionDef};
use serde_json::Value;
use tokio::io::AsyncWriteExt;

pub fn plugin_tools(plugins: &[PluginConfig]) -> Vec<Tool> {
    plugins
        .iter()
        .map(|p| Tool {
            tool_type: "function".into(),
            function: ToolFunctionDef {
                name: p.name.clone(),
                description: p.description.clone(),
                parameters: p.parameters.clone(),
            },
        })
        .collect()
}

// ponytail: stdin-JSON → stdout-text contract. No sandbox — trusted local exec.
// Upgrade: add container isolation if untrusted plugins are ever needed.
pub async fn run_plugin(plugin: &PluginConfig, args: &Value) -> Result<String, String> {
    use tokio::process::Command;
    use tokio::time::{timeout, Duration};

    let mut child = Command::new(&plugin.command)
        .args(&plugin.args)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to start plugin '{}': {e}", plugin.name))?;

    // Send args as JSON on stdin, then close it
    if let Some(stdin) = child.stdin.as_mut() {
        let input = serde_json::to_string(args).map_err(|e| e.to_string())?;
        stdin.write_all(input.as_bytes()).await.map_err(|e| e.to_string())?;
    }
    drop(child.stdin.take());

    let output = timeout(Duration::from_secs(30), child.wait_with_output())
        .await
        .map_err(|_| format!("Plugin '{}' timed out after 30s", plugin.name))?
        .map_err(|e| e.to_string())?;

    String::from_utf8(output.stdout).map_err(|e| e.to_string())
}
