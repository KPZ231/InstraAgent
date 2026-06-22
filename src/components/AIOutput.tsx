interface ToolLog {
  name: string;
  arguments: Record<string, unknown>;
  result: string;
}

interface AIOutputProps {
  response: string;
  isLoading: boolean;
  toolLog: ToolLog[];
}

export default function AIOutput({ response, isLoading, toolLog }: AIOutputProps) {
  if (isLoading) {
    return (
      <div
        className="rounded-xl px-4 py-5"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        aria-live="polite"
        aria-label="Ładowanie odpowiedzi"
      >
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="block w-1.5 h-1.5 rounded-full"
                style={{
                  background: 'var(--color-text-muted)',
                  animation: `pulse 1.4s ease-in-out ${i * 0.2}s infinite`,
                }}
              />
            ))}
          </div>
          <span className="text-xs" style={{ color: 'var(--color-text-muted)', fontFamily: 'Jost, sans-serif' }}>
            Generuję odpowiedź...
          </span>
        </div>
        <style>{`
          @keyframes pulse {
            0%, 80%, 100% { opacity: 0.2; transform: scale(0.8); }
            40% { opacity: 1; transform: scale(1); }
          }
        `}</style>
      </div>
    );
  }

  if (response) {
    return (
      <div
        className="rounded-xl flex flex-col gap-0 overflow-hidden"
        style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        aria-live="polite"
      >
        {toolLog.length > 0 && (
          <div className="flex flex-col gap-0" style={{ borderBottom: '1px solid var(--color-border)' }}>
            <div className="flex items-center gap-2 px-4 pt-4 pb-2">
              <span
                className="text-xs tracking-widest uppercase"
                style={{ color: 'var(--color-text-muted)', fontFamily: 'Jost, sans-serif' }}
              >
                Kroki agenta
              </span>
              <div className="flex-1 h-px" style={{ background: 'var(--color-border)' }} />
            </div>
            <div className="flex flex-col gap-1 px-4 pb-4">
              {toolLog.map((entry, i) => (
                <div
                  key={i}
                  className="rounded-lg px-3 py-2 flex flex-col gap-1"
                  style={{ background: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--color-text)', fontFamily: 'Jost, sans-serif' }}
                    >
                      {entry.name}
                    </span>
                    <span
                      className="text-xs"
                      style={{ color: 'var(--color-text-muted)', fontFamily: 'Jost, sans-serif' }}
                    >
                      ({Object.entries(entry.arguments).map(([k, v]) => `${k}: ${v}`).join(', ') || '—'})
                    </span>
                  </div>
                  <p
                    className="text-xs leading-relaxed whitespace-pre-wrap line-clamp-3"
                    style={{ color: 'var(--color-text-muted)', fontFamily: 'Jost, sans-serif' }}
                  >
                    {entry.result}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 px-4 py-4">
          <div className="flex items-center gap-2">
            <span
              className="text-xs tracking-widest uppercase"
              style={{ color: 'var(--color-text-muted)', fontFamily: 'Jost, sans-serif' }}
            >
              Odpowiedź
            </span>
            <div className="flex-1 h-px" style={{ background: 'var(--color-border)' }} />
          </div>
          <p
            className="text-sm leading-relaxed whitespace-pre-wrap"
            style={{ color: 'var(--color-text)', fontFamily: 'Jost, sans-serif' }}
          >
            {response}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-xl px-4 py-8 flex flex-col items-center gap-2 text-center"
      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
    >
      <svg
        width="24" height="24" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
        style={{ color: 'var(--color-text-subtle)' }}
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)', fontFamily: 'Jost, sans-serif' }}>
        Wyślij wiadomość, aby rozpocząć
      </p>
    </div>
  );
}
