import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";

interface ToolLog {
  name: string;
  arguments: Record<string, unknown>;
  result: string;
}

interface ChatResult {
  content: string;
  tool_log: ToolLog[];
}

interface HistoryEntry {
  role: "user" | "assistant";
  content: string;
  tool_log: ToolLog[];
}

export default function AIInput() {
  const [text, setText] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    invoke<HistoryEntry[]>("get_history").then(setHistory);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, isLoading]);

  const handleSubmit = async () => {
    if (!text.trim() || isLoading) return;
    const userMsg = text.trim();
    setText("");
    setIsLoading(true);

    // Optimistically add user message
    setHistory(h => [...h, { role: "user", content: userMsg, tool_log: [] }]);

    try {
      const result = await invoke<ChatResult>("chat_with_tools", { userMessage: userMsg });
      setHistory(h => [...h, { role: "assistant", content: result.content, tool_log: result.tool_log }]);
    } catch (error) {
      setHistory(h => [...h, { role: "assistant", content: `Błąd: ${error}`, tool_log: [] }]);
    } finally {
      setIsLoading(false);
    }
  };

  const newConversation = async () => {
    await invoke("clear_history");
    setHistory([]);
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Conversation thread */}
      {history.length > 0 && (
        <div className="flex flex-col gap-3">
          {history.map((entry, i) => (
            <div key={i} className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}>
              {entry.role === "user" ? (
                <div
                  className="max-w-[80%] rounded-xl px-4 py-2.5 text-sm"
                  style={{
                    background: "var(--color-surface-2)",
                    border: "1px solid var(--color-border)",
                    color: "var(--color-text)",
                    fontFamily: "Jost, sans-serif",
                    lineHeight: "1.6",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {entry.content}
                </div>
              ) : (
                <div className="w-full flex flex-col gap-2">
                  {entry.tool_log.length > 0 && (
                    <div
                      className="rounded-lg flex flex-col gap-1 px-3 py-2"
                      style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}
                    >
                      {entry.tool_log.map((t, j) => (
                        <div key={j} className="flex items-baseline gap-2">
                          <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.6875rem", color: "var(--color-text-muted)", letterSpacing: "0.05em" }}>
                            ⚙ {t.name}
                          </span>
                          <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.6875rem", color: "var(--color-text-subtle)" }}>
                            {Object.entries(t.arguments).map(([k, v]) => `${k}=${v}`).join(" ") || "—"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p
                    className="text-sm leading-relaxed whitespace-pre-wrap"
                    style={{ color: "var(--color-text)", fontFamily: "Jost, sans-serif" }}
                  >
                    {entry.content}
                  </p>
                </div>
              )}
            </div>
          ))}

          {/* Loading indicator */}
          {isLoading && (
            <div className="flex gap-1 py-1">
              {[0, 1, 2].map(i => (
                <span key={i} className="block w-1.5 h-1.5 rounded-full"
                  style={{ background: "var(--color-text-muted)", animation: `pulse 1.4s ease-in-out ${i * 0.2}s infinite` }} />
              ))}
              <style>{`@keyframes pulse{0%,80%,100%{opacity:.2;transform:scale(.8)}40%{opacity:1;transform:scale(1)}}`}</style>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {history.length === 0 && !isLoading && (
        <div
          className="rounded-xl px-4 py-8 flex flex-col items-center gap-2 text-center"
          style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)" }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
            style={{ color: "var(--color-text-subtle)" }} aria-hidden="true">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <p className="text-xs" style={{ color: "var(--color-text-muted)", fontFamily: "Jost, sans-serif" }}>
            Wyślij wiadomość, aby rozpocząć
          </p>
        </div>
      )}

      <div ref={bottomRef} />

      {/* Input box */}
      <div
        className="relative flex flex-col gap-0 rounded-xl overflow-hidden"
        style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)" }}
        onFocusCapture={e => { (e.currentTarget as HTMLElement).style.borderColor = "var(--color-border-hover)"; }}
        onBlurCapture={e => { (e.currentTarget as HTMLElement).style.borderColor = "var(--color-border)"; }}
      >
        <textarea
          placeholder="Zadaj pytanie... (/remember fakt — zapisuje do pamięci)"
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && e.ctrlKey) handleSubmit(); }}
          rows={3}
          className="w-full resize-none bg-transparent px-4 pt-4 pb-2 text-sm outline-none placeholder:text-gray-600"
          style={{ color: "var(--color-text)", fontFamily: "Jost, sans-serif", lineHeight: "1.6" }}
          aria-label="Treść zapytania"
        />
        <div className="flex items-center justify-between px-3 py-2" style={{ borderTop: "1px solid var(--color-border)" }}>
          <div className="flex items-center gap-3">
            <span className="text-xs" style={{ color: "var(--color-text-muted)" }}>Ctrl + Enter</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={newConversation}
                className="text-xs cursor-pointer"
                style={{ background: "none", border: "none", color: "var(--color-text-subtle)", fontFamily: "Jost, sans-serif", padding: 0 }}
                aria-label="Nowa rozmowa"
              >
                Nowa rozmowa
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading || !text.trim()}
            className="px-4 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer disabled:cursor-not-allowed"
            style={{
              background: isLoading || !text.trim() ? "var(--color-surface-2)" : "var(--color-text)",
              color: isLoading || !text.trim() ? "var(--color-text-muted)" : "var(--color-bg)",
              fontFamily: "Jost, sans-serif",
              letterSpacing: "0.05em",
            }}
            aria-label="Wyślij zapytanie"
          >
            {isLoading ? "Myślę..." : "Wyślij"}
          </button>
        </div>
      </div>
    </div>
  );
}
