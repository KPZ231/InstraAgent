import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import "./App.css";
import AIInput from "./components/AIInput";
import Settings from "./components/Settings";

function App() {
  const username: string = "Kacper";
  const [view, setView] = useState<"chat" | "settings">("chat");
  const [model, setModel] = useState<string>("");

  useEffect(() => {
    invoke<{ model: string }>("get_config").then(cfg => setModel(cfg.model));
  }, [view]); // refresh when returning from settings

  return (
    <main className="min-h-dvh flex flex-col items-center px-4 py-16" style={{ background: "var(--color-bg)" }}>
      <div className="w-full max-w-2xl flex flex-col gap-10">
        <header className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs tracking-[0.2em] uppercase" style={{ color: "var(--color-text-muted)", fontFamily: "Jost, sans-serif" }}>
              InstraAgent
            </p>
            <button
              onClick={() => setView(v => v === "chat" ? "settings" : "chat")}
              aria-label={view === "chat" ? "Otwórz ustawienia" : "Wróć do czatu"}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: view === "settings" ? "var(--color-text)" : "var(--color-text-muted)",
                padding: "0.25rem",
                lineHeight: 0,
              }}
            >
              {/* gear icon */}
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </div>

          {view === "chat" && (
            <>
              <h1 className="text-4xl font-medium leading-tight"
                style={{ fontFamily: "Bodoni Moda, serif", color: "var(--color-text)" }}>
                Witaj,{" "}
                <span style={{ color: "var(--color-text-muted)" }}>{username}</span>
              </h1>
              <p className="text-sm" style={{ color: "var(--color-text-muted)" }}>
                Co chcesz zrobić?
              </p>
              {model && (
                <p className="text-xs" style={{ color: "var(--color-text-subtle)", fontFamily: "Jost, sans-serif", letterSpacing: "0.05em" }}>
                  {model}
                </p>
              )}
            </>
          )}

          {view === "settings" && (
            <h1 className="text-4xl font-medium leading-tight"
              style={{ fontFamily: "Bodoni Moda, serif", color: "var(--color-text)" }}>
              Ustawienia
            </h1>
          )}
        </header>

        {view === "chat" ? <AIInput /> : <Settings />}
      </div>
    </main>
  );
}

export default App;
