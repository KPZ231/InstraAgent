import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";

interface PluginConfig {
  name: string;
  description: string;
  command: string;
  args: string[];
  parameters: Record<string, unknown>;
}

interface McpServerConfig {
  name: string;
  command: string;
  args: string[];
}

interface Config {
  ollama_url: string;
  model: string;
  active_skill: string | null;
  plugins: PluginConfig[];
  mcp_servers: McpServerConfig[];
}

interface SkillMeta {
  name: string;
  description: string;
}

type Tab = "model" | "skills" | "plugins" | "mcp" | "memory";

const surface: React.CSSProperties = {
  background: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.75rem",
};

const input: React.CSSProperties = {
  background: "var(--color-surface-2)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.5rem",
  color: "var(--color-text)",
  fontFamily: "Jost, sans-serif",
  fontSize: "0.8125rem",
  padding: "0.375rem 0.625rem",
  width: "100%",
  outline: "none",
};

const btn = (active = false): React.CSSProperties => ({
  background: active ? "var(--color-text)" : "var(--color-surface-2)",
  color: active ? "var(--color-bg)" : "var(--color-text-muted)",
  border: "1px solid var(--color-border)",
  borderRadius: "0.5rem",
  fontFamily: "Jost, sans-serif",
  fontSize: "0.75rem",
  padding: "0.25rem 0.75rem",
  cursor: "pointer",
  letterSpacing: "0.04em",
});

const label: React.CSSProperties = {
  fontSize: "0.6875rem",
  letterSpacing: "0.15em",
  textTransform: "uppercase",
  color: "var(--color-text-muted)",
  fontFamily: "Jost, sans-serif",
};

export default function Settings() {
  const [tab, setTab] = useState<Tab>("model");
  const [cfg, setCfg] = useState<Config | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [skills, setSkills] = useState<SkillMeta[]>([]);
  const [skillName, setSkillName] = useState("");
  const [skillContent, setSkillContent] = useState("");
  const [editingSkill, setEditingSkill] = useState<string | null>(null);
  const [installSource, setInstallSource] = useState("");
  const [installing, setInstalling] = useState(false);
  const [newPlugin, setNewPlugin] = useState<Partial<PluginConfig>>({});
  const [pluginParamsError, setPluginParamsError] = useState("");
  const [newMcp, setNewMcp] = useState<Partial<McpServerConfig>>({});
  const [memoryContent, setMemoryContent] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    invoke<Config>("get_config").then(setCfg);
    invoke<string[]>("list_models").catch(() => []).then(m => Array.isArray(m) ? setModels(m) : null);
    invoke<SkillMeta[]>("list_skills_cmd").then(setSkills);
    invoke<string>("get_memory").then(setMemoryContent);
  }, []);

  const save = async (updated: Config) => {
    setCfg(updated);
    await invoke("save_config", { config: updated });
    setStatus("Zapisano ✓");
    setTimeout(() => setStatus(""), 2000);
  };

  if (!cfg) {
    return (
      <div className="py-8 text-center" style={{ color: "var(--color-text-muted)", fontFamily: "Jost, sans-serif", fontSize: "0.875rem" }}>
        Ładowanie...
      </div>
    );
  }

  // ── Model tab ──────────────────────────────────────────────────────────────
  const ModelTab = () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span style={label}>Adres Ollama</span>
        <input
          style={input}
          value={cfg.ollama_url}
          onChange={e => setCfg({ ...cfg, ollama_url: e.target.value })}
          onBlur={() => save(cfg)}
          placeholder="http://localhost:11434"
        />
      </div>
      <div className="flex flex-col gap-2">
        <span style={label}>Model</span>
        {models.length > 0 ? (
          <select
            style={{ ...input, appearance: "none" }}
            value={cfg.model}
            onChange={e => save({ ...cfg, model: e.target.value })}
          >
            {models.map(m => <option key={m} value={m}>{m}</option>)}
          </select>
        ) : (
          <input
            style={input}
            value={cfg.model}
            onChange={e => setCfg({ ...cfg, model: e.target.value })}
            onBlur={() => save(cfg)}
            placeholder="gemma3:latest"
          />
        )}
        <span style={{ ...label, fontSize: "0.625rem" }}>
          {models.length > 0 ? `${models.length} modeli dostępnych` : "Nie połączono z Ollama"}
        </span>
      </div>
    </div>
  );

  // ── Skills tab ─────────────────────────────────────────────────────────────
  const doInstall = async () => {
    if (!installSource.trim()) return;
    setInstalling(true);
    try {
      const meta = await invoke<SkillMeta>("install_skill_cmd", { source: installSource.trim() });
      setSkills(await invoke<SkillMeta[]>("list_skills_cmd"));
      setInstallSource("");
      setStatus(`Zainstalowano: ${meta.name} ✓`);
      setTimeout(() => setStatus(""), 3000);
    } catch (e) {
      setStatus(`Błąd: ${e}`);
      setTimeout(() => setStatus(""), 5000);
    } finally {
      setInstalling(false);
    }
  };

  const saveSkill = async () => {
    if (!skillName.trim()) return;
    await invoke("save_skill_cmd", { name: skillName, content: skillContent });
    const updated = await invoke<SkillMeta[]>("list_skills_cmd");
    setSkills(updated);
    setEditingSkill(null);
    setSkillName("");
    setSkillContent("");
    setStatus("Skill zapisany ✓");
    setTimeout(() => setStatus(""), 2000);
  };

  const deleteSkill = async (name: string) => {
    await invoke("delete_skill_cmd", { name });
    setSkills(skills.filter(s => s.name !== name));
    if (cfg.active_skill === name) save({ ...cfg, active_skill: null });
  };

  const SkillsTab = () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {skills.length === 0 && (
          <p style={{ color: "var(--color-text-muted)", fontFamily: "Jost, sans-serif", fontSize: "0.8125rem" }}>
            Brak skilli. Dodaj pierwszy poniżej.
          </p>
        )}
        {skills.map(sk => (
          <div key={sk.name} className="flex items-center justify-between rounded-lg px-3 py-2 gap-2"
            style={{ background: "var(--color-surface-2)", border: `1px solid ${cfg.active_skill === sk.name ? "var(--color-text)" : "var(--color-border)"}` }}>
            <div className="flex flex-col">
              <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.8125rem", color: "var(--color-text)" }}>{sk.name}</span>
              {sk.description && <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.6875rem", color: "var(--color-text-muted)" }}>{sk.description}</span>}
            </div>
            <div className="flex gap-2">
              <button style={btn(cfg.active_skill === sk.name)} onClick={() => save({ ...cfg, active_skill: cfg.active_skill === sk.name ? null : sk.name })}>
                {cfg.active_skill === sk.name ? "Aktywny" : "Ustaw"}
              </button>
              <button style={btn()} onClick={() => deleteSkill(sk.name)}>Usuń</button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2" style={{ ...surface, padding: "1rem" }}>
        <span style={label}>Zainstaluj z URL lub npx</span>
        <div className="flex gap-2">
          <input style={{ ...input, flex: 1 }}
            placeholder="https://skills.sh/... lub nazwa-pakietu-npx"
            value={installSource}
            onChange={e => setInstallSource(e.target.value)}
            onKeyDown={async e => { if (e.key === "Enter") await doInstall(); }}
          />
          <button style={btn(true)} disabled={installing || !installSource.trim()} onClick={doInstall}>
            {installing ? "..." : "Instaluj"}
          </button>
        </div>
        <span style={{ ...label, fontSize: "0.625rem" }}>
          http(s):// → fetch pliku .md · inaczej → npx -y &lt;pakiet&gt;
        </span>
      </div>

      <div className="flex flex-col gap-2" style={{ ...surface, padding: "1rem" }}>
        <span style={label}>{editingSkill ? `Edytuj: ${editingSkill}` : "Nowy skill"}</span>
        <input style={input} placeholder="Nazwa (slug, bez spacji)" value={skillName}
          onChange={e => setSkillName(e.target.value.replace(/\s+/g, "-").toLowerCase())} />
        <textarea style={{ ...input, height: "8rem", resize: "vertical" }}
          placeholder={`---\nname: instagram-posty\ndescription: Specjalista od Instagrama\n---\n\nJesteś ekspertem od Instagrama. Piszesz angażujące posty...`}
          value={skillContent} onChange={e => setSkillContent(e.target.value)} />
        <div className="flex gap-2">
          <button style={btn(true)} onClick={saveSkill}>Zapisz skill</button>
          {editingSkill && <button style={btn()} onClick={() => { setEditingSkill(null); setSkillName(""); setSkillContent(""); }}>Anuluj</button>}
        </div>
      </div>
    </div>
  );

  // ── Plugins tab ────────────────────────────────────────────────────────────
  const addPlugin = async () => {
    if (!newPlugin.name || !newPlugin.command) return;
    let parameters: Record<string, unknown> = { type: "object", properties: {}, required: [] };
    if (newPlugin.parameters) {
      try {
        parameters = JSON.parse(newPlugin.parameters as unknown as string);
        setPluginParamsError("");
      } catch {
        setPluginParamsError("Nieprawidłowy JSON w parameters");
        return;
      }
    }
    const plugin: PluginConfig = {
      name: newPlugin.name,
      description: newPlugin.description || "",
      command: newPlugin.command,
      args: (newPlugin.args as unknown as string || "").split(" ").filter(Boolean),
      parameters,
    };
    await save({ ...cfg, plugins: [...cfg.plugins, plugin] });
    setNewPlugin({});
  };

  const PluginsTab = () => (
    <div className="flex flex-col gap-4">
      {cfg.plugins.map(p => (
        <div key={p.name} className="flex items-center justify-between rounded-lg px-3 py-2"
          style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
          <div>
            <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.8125rem", color: "var(--color-text)" }}>{p.name}</span>
            <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.6875rem", color: "var(--color-text-muted)", marginLeft: "0.5rem" }}>
              {p.command} {p.args.join(" ")}
            </span>
          </div>
          <button style={btn()} onClick={() => save({ ...cfg, plugins: cfg.plugins.filter(x => x.name !== p.name) })}>Usuń</button>
        </div>
      ))}

      <div className="flex flex-col gap-2" style={{ ...surface, padding: "1rem" }}>
        <span style={label}>Dodaj plugin</span>
        <input style={input} placeholder="Nazwa narzędzia (np. weather)" value={newPlugin.name || ""} onChange={e => setNewPlugin({ ...newPlugin, name: e.target.value })} />
        <input style={input} placeholder="Opis dla modelu" value={newPlugin.description || ""} onChange={e => setNewPlugin({ ...newPlugin, description: e.target.value })} />
        <input style={input} placeholder="Komenda (np. python)" value={newPlugin.command || ""} onChange={e => setNewPlugin({ ...newPlugin, command: e.target.value })} />
        <input style={input} placeholder="Argumenty oddzielone spacją (np. C:/scripts/weather.py)" value={(newPlugin.args as unknown as string) || ""} onChange={e => setNewPlugin({ ...newPlugin, args: e.target.value as unknown as string[] })} />
        <textarea style={{ ...input, height: "4rem", resize: "vertical" }}
          placeholder={'JSON Schema parameters (opcjonalne, domyślnie: {"type":"object","properties":{},"required":[]})'}
          value={(newPlugin.parameters as unknown as string) || ""}
          onChange={e => setNewPlugin({ ...newPlugin, parameters: e.target.value as unknown as Record<string, unknown> })} />
        {pluginParamsError && <span style={{ color: "#f87171", fontFamily: "Jost, sans-serif", fontSize: "0.6875rem" }}>{pluginParamsError}</span>}
        <button style={btn(true)} onClick={addPlugin}>Dodaj plugin</button>
      </div>
    </div>
  );

  // ── MCP tab ────────────────────────────────────────────────────────────────
  const addMcp = async () => {
    if (!newMcp.name || !newMcp.command) return;
    const server: McpServerConfig = {
      name: newMcp.name,
      command: newMcp.command,
      args: (newMcp.args as unknown as string || "").split(" ").filter(Boolean),
    };
    await save({ ...cfg, mcp_servers: [...cfg.mcp_servers, server] });
    setNewMcp({});
    await invoke("reload_mcp");
    setStatus("Serwer MCP dodany i połączony ✓");
    setTimeout(() => setStatus(""), 3000);
  };

  const McpTab = () => (
    <div className="flex flex-col gap-4">
      {cfg.mcp_servers.map(s => (
        <div key={s.name} className="flex items-center justify-between rounded-lg px-3 py-2"
          style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)" }}>
          <div>
            <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.8125rem", color: "var(--color-text)" }}>{s.name}</span>
            <span style={{ fontFamily: "Jost, sans-serif", fontSize: "0.6875rem", color: "var(--color-text-muted)", marginLeft: "0.5rem" }}>
              {s.command} {s.args.join(" ")}
            </span>
          </div>
          <button style={btn()} onClick={async () => {
            await save({ ...cfg, mcp_servers: cfg.mcp_servers.filter(x => x.name !== s.name) });
            await invoke("reload_mcp");
          }}>Usuń</button>
        </div>
      ))}

      <div className="flex flex-col gap-2" style={{ ...surface, padding: "1rem" }}>
        <span style={label}>Dodaj serwer MCP (stdio)</span>
        <input style={input} placeholder="Nazwa (np. filesystem)" value={newMcp.name || ""} onChange={e => setNewMcp({ ...newMcp, name: e.target.value })} />
        <input style={input} placeholder="Komenda (np. npx)" value={newMcp.command || ""} onChange={e => setNewMcp({ ...newMcp, command: e.target.value })} />
        <input style={input} placeholder="Argumenty (np. -y @modelcontextprotocol/server-filesystem C:/Users/...)" value={(newMcp.args as unknown as string) || ""} onChange={e => setNewMcp({ ...newMcp, args: e.target.value as unknown as string[] })} />
        <button style={btn(true)} onClick={addMcp}>Dodaj i połącz</button>
      </div>
    </div>
  );

  // ── Memory tab ─────────────────────────────────────────────────────────────
  const MemoryTab = () => (
    <div className="flex flex-col gap-4">
      <p style={{ fontFamily: "Jost, sans-serif", fontSize: "0.8125rem", color: "var(--color-text-muted)" }}>
        Fakty wstrzykiwane do każdej rozmowy jako pamięć długoterminowa.
        Możesz też dopisać z czatu: <code style={{ color: "var(--color-text)" }}>/remember treść faktu</code>
      </p>
      <textarea
        style={{ ...input, height: "16rem", resize: "vertical" }}
        placeholder={"- Używam Instagrama głównie do promocji odzieży\n- Preferuję krótkie posty max 3 zdania\n- Piszę po polsku"}
        value={memoryContent}
        onChange={e => setMemoryContent(e.target.value)}
      />
      <button style={btn(true)} onClick={async () => {
        await invoke("save_memory", { content: memoryContent });
        setStatus("Pamięć zapisana ✓");
        setTimeout(() => setStatus(""), 2000);
      }}>
        Zapisz pamięć
      </button>
    </div>
  );

  // ── Layout ─────────────────────────────────────────────────────────────────
  const tabs: { key: Tab; label: string }[] = [
    { key: "model", label: "Model" },
    { key: "skills", label: "Skille" },
    { key: "plugins", label: "Pluginy" },
    { key: "mcp", label: "MCP" },
    { key: "memory", label: "Pamięć" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex gap-2">
        {tabs.map(t => (
          <button key={t.key} style={btn(tab === t.key)} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
        {status && (
          <span style={{ marginLeft: "auto", fontFamily: "Jost, sans-serif", fontSize: "0.75rem", color: "var(--color-text-muted)", alignSelf: "center" }}>
            {status}
          </span>
        )}
      </div>

      <div>
        {tab === "model" && <ModelTab />}
        {tab === "skills" && <SkillsTab />}
        {tab === "plugins" && <PluginsTab />}
        {tab === "mcp" && <McpTab />}
        {tab === "memory" && <MemoryTab />}
      </div>
    </div>
  );
}
