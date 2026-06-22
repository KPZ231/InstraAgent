# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Context

InstraAgent jest platformą AI, której celem jest ułatwienie postowania, tworzenia kampanii oraz generowania treści marketingowych.

## Commands

```bash
# Frontend dev server only (Vite, port 1420)
npm run dev

# Full Tauri app (desktop window) — runs frontend + Rust backend
npm run tauri dev

# Type-check + Vite build (frontend only)
npm run build

# Full Tauri production build
npm run tauri build

# Type check only
npx tsc --noEmit

# Compile Rust only (from src-tauri/)
cd src-tauri && cargo build
cd src-tauri && cargo check
```

Tauri requires the Rust toolchain (`rustup`, `cargo`) and platform build deps installed.

## Architecture

This is a **Tauri 2 desktop app** — a thin React/TypeScript frontend that calls Rust backend commands via Tauri's IPC bridge.

### Frontend → Backend boundary

`invoke()` from `@tauri-apps/api/core` is the only way the frontend talks to the backend. Every call maps to a `#[tauri::command]` in Rust.

Currently exposed commands (registered in `src-tauri/src/lib.rs` → `run()`):
- `ask_ollama(model, prompt)` — single-shot `/api/generate` call to local Ollama
- `chat_with_tools(model, userMessage)` — agentic loop: sends to `/api/chat` with tool definitions, executes tools in Rust, loops up to 10 rounds, returns `{ content, tool_log }`

### Agentic loop (Rust)

`chat_with_tools` in `lib.rs` implements the full tool-calling cycle:
1. Sends user message + tool definitions to `http://localhost:11434/api/chat`
2. If the model returns `tool_calls`, executes them via `execute_tool()` and appends results as `role: "tool"` messages
3. Repeats until no tool calls or 10 iterations reached

**Adding a new tool:** add a `Tool` entry in `builtin_tools()` and a match arm in `execute_tool()`. No other registration needed.

### Frontend structure

- `App.tsx` — shell layout, hardcoded username, renders `<AIInput />`
- `AIInput.tsx` — owns all state (text, response, toolLog, isLoading), calls `chat_with_tools` via `invoke`, passes results down to `<AIOutput />`
- `AIOutput.tsx` — pure display component: loading dots → tool log entries → final response text

### Styling

Tailwind v4 (via `@tailwindcss/vite` plugin, no config file needed). Design tokens are CSS custom properties defined in `App.css` under `:root` — dark theme only (`--color-bg`, `--color-surface`, `--color-text`, etc.). Fonts: Bodoni Moda (headings) + Jost (body/UI), loaded from Google Fonts.

### Model

Hardcoded to `"gemma4:latest"` in `AIInput.tsx:36`. Ollama must be running locally on port 11434.
