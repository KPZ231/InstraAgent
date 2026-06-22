import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import AIOutput from "./AIOutput";

interface ToolLog {
  name: string;
  arguments: Record<string, unknown>;
  result: string;
}

interface ChatResult {
  content: string;
  tool_log: ToolLog[];
}

async function SendRequest(content: string): Promise<ChatResult> {
  return invoke<ChatResult>("chat_with_tools", { userMessage: content });
}

export default function AIInput() {
  const [text, setText] = useState('');
  const [response, setResponse] = useState('');
  const [toolLog, setToolLog] = useState<ToolLog[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async () => {
    if (!text.trim() || isLoading) return;

    setIsLoading(true);
    setResponse('');
    setToolLog([]);
    try {
      const result = await SendRequest(text);
      setResponse(result.content);
      setToolLog(result.tool_log);
    } catch (error) {
      setResponse(`Błąd: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      <div
        className="relative flex flex-col gap-0 rounded-xl overflow-hidden transition-all duration-200"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
        onFocusCapture={e => {
          (e.currentTarget as HTMLElement).style.borderColor = 'var(--color-border-hover)';
        }}
        onBlurCapture={e => {
          (e.currentTarget as HTMLElement).style.borderColor = 'var(--color-border)';
        }}
      >
        <textarea
          placeholder="Zadaj pytanie..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey) handleSubmit();
          }}
          rows={3}
          className="w-full resize-none bg-transparent px-4 pt-4 pb-2 text-sm outline-none placeholder:text-gray-600"
          style={{
            color: 'var(--color-text)',
            fontFamily: 'Jost, sans-serif',
            lineHeight: '1.6',
          }}
          aria-label="Treść zapytania"
        />

        <div className="flex items-center justify-between px-3 py-2" style={{ borderTop: '1px solid var(--color-border)' }}>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            Ctrl + Enter aby wysłać
          </span>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading || !text.trim()}
            className="px-4 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer disabled:cursor-not-allowed"
            style={{
              background: isLoading || !text.trim() ? 'var(--color-surface-2)' : 'var(--color-text)',
              color: isLoading || !text.trim() ? 'var(--color-text-muted)' : 'var(--color-bg)',
              fontFamily: 'Jost, sans-serif',
              letterSpacing: '0.05em',
            }}
            aria-label="Wyślij zapytanie"
          >
            {isLoading ? 'Myślę...' : 'Wyślij'}
          </button>
        </div>
      </div>

      <AIOutput response={response} isLoading={isLoading} toolLog={toolLog} />
    </div>
  );
}
