import { useState, useEffect, useRef } from "react";

// ─── Storage helpers ────────────────────────────────────────────────────────
const STORAGE_KEY = "mindpalace-data";

async function loadData() {
  try {
    const r = await window.storage.get(STORAGE_KEY);
    return r ? JSON.parse(r.value) : { ideas: [], threads: [] };
  } catch {
    return { ideas: [], threads: [] };
  }
}

async function saveData(data) {
  try {
    await window.storage.set(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Save failed", e);
  }
}

// ─── Compression / prompt builder ───────────────────────────────────────────
function compressThread(thread) {
  const lines = thread.messages.map(
    (m) => `[${m.role.toUpperCase()}] ${m.content.trim()}`
  );
  return lines.join("\n\n");
}

function buildContinuationPrompt(thread, targetLLM = "any LLM") {
  const compressed = compressThread(thread);
  return `You are continuing a brainstorming conversation about: "${thread.title}".

CONTEXT & TAGS: ${thread.tags?.join(", ") || "none"}

COMPRESSED THREAD:
---
${compressed}
---

Pick up naturally from where we left off. The key ideas explored so far:
${thread.summary || "(no summary yet — infer from the thread above)"}

Continue the conversation, adding new angles or deepening existing ones.`;
}

// ─── Icons (inline SVG components) ──────────────────────────────────────────
const Icon = {
  Brain: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20">
      <path d="M9.5 2a2.5 2.5 0 0 1 5 0v.5a2.5 2.5 0 0 1-5 0V2zM4 9.5a2.5 2.5 0 0 0 0 5H4a6 6 0 0 0 6 6h4a6 6 0 0 0 6-6 2.5 2.5 0 0 0 0-5 2.5 2.5 0 0 0-2.5 2.5v.5a3.5 3.5 0 0 1-7 0V12A2.5 2.5 0 0 0 4 9.5z" strokeLinejoin="round"/>
    </svg>
  ),
  Chat: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="20" height="20">
      <path d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 0 1-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  Plus: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
      <path d="M12 5v14M5 12h14" strokeLinecap="round"/>
    </svg>
  ),
  Copy: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="16" height="16">
      <rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" strokeLinecap="round"/>
    </svg>
  ),
  Trash: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="16" height="16">
      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  Export: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="16" height="16">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6M9 15l3 3 3-3" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  Bolt: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>
    </svg>
  ),
  Tag: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="14" height="14">
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><circle cx="7" cy="7" r="1.5" fill="currentColor" stroke="none"/>
    </svg>
  ),
  Back: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
      <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  Star: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
    </svg>
  ),
};

// ─── Colour palette & shared styles ─────────────────────────────────────────
const C = {
  bg: "#0a0a0f",
  surface: "#12121a",
  card: "#1a1a26",
  border: "#2a2a3d",
  accent: "#6c63ff",
  accentDim: "#3d3880",
  amber: "#f5a623",
  teal: "#00d4aa",
  red: "#ff4d6d",
  textPrimary: "#e8e6ff",
  textSecondary: "#8884aa",
  textMuted: "#4a486a",
};

const fonts = `
  @import url('https://fonts.googleapis.com/css2?family=Space+Mono:ital,wght@0,400;0,700;1,400&family=Syne:wght@400;600;700;800&display=swap');
`;

const globalStyle = `
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
  body { background: ${C.bg}; color: ${C.textPrimary}; font-family: 'Space Mono', monospace; font-size: 13px; overflow-x: hidden; }
  ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: ${C.accentDim}; border-radius: 2px; }
  textarea, input { font-family: inherit; color: inherit; background: transparent; border: none; outline: none; resize: none; }
  button { cursor: pointer; font-family: inherit; }
  .fade-in { animation: fadeIn 0.25s ease; }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:.4; } }
  .shimmer { background: linear-gradient(90deg, ${C.card} 25%, ${C.border} 50%, ${C.card} 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }
  @keyframes shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }
`;

// ─── Tag pill ────────────────────────────────────────────────────────────────
function TagPill({ label, color = C.accentDim, onRemove }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      padding: "2px 8px", borderRadius: 999, fontSize: 11,
      background: color + "40", border: `1px solid ${color}`,
      color: C.textSecondary,
    }}>
      {label}
      {onRemove && (
        <button onClick={onRemove} style={{ background: "none", border: "none", color: C.textMuted, fontSize: 13, lineHeight: 1, padding: 0 }}>×</button>
      )}
    </span>
  );
}

// ─── Toast ───────────────────────────────────────────────────────────────────
function Toast({ msg, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div style={{
      position: "fixed", bottom: 90, left: "50%", transform: "translateX(-50%)",
      background: C.teal, color: "#000", padding: "8px 18px", borderRadius: 20,
      fontSize: 12, fontWeight: 700, zIndex: 999, animation: "fadeIn .2s ease",
    }}>{msg}</div>
  );
}

// ─── Modal wrapper ───────────────────────────────────────────────────────────
function Modal({ onClose, children }) {
  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,.75)", zIndex: 50,
      display: "flex", alignItems: "flex-end",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        width: "100%", maxHeight: "90vh", overflowY: "auto",
        background: C.surface, borderRadius: "20px 20px 0 0",
        padding: "24px 20px", animation: "slideUp .25s ease",
      }}>
        {children}
      </div>
      <style>{`@keyframes slideUp { from { transform: translateY(60px); opacity:0; } to { transform:none; opacity:1; } }`}</style>
    </div>
  );
}

// ─── Ideas screen ────────────────────────────────────────────────────────────
function IdeasScreen({ ideas, onAdd, onDelete }) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState([]);
  const [status, setStatus] = useState("spark"); // spark | growing | shipped | parked

  const statusColors = { spark: C.amber, growing: C.teal, shipped: C.accent, parked: C.textMuted };
  const statusLabels = { spark: "⚡ Spark", growing: "🌱 Growing", shipped: "🚀 Shipped", parked: "📦 Parked" };

  function addTag() {
    const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
  }

  function submit() {
    if (!title.trim()) return;
    onAdd({ id: Date.now(), title: title.trim(), body: body.trim(), tags, status, createdAt: Date.now() });
    setTitle(""); setBody(""); setTags([]); setStatus("spark");
    setShowForm(false);
  }

  const statusOrder = ["spark","growing","shipped","parked"];
  const grouped = statusOrder.reduce((acc, s) => {
    const g = ideas.filter(i => i.status === s);
    if (g.length) acc[s] = g;
    return acc;
  }, {});

  return (
    <div style={{ padding: "20px 16px 100px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h2 style={{ fontFamily: "Syne", fontSize: 22, fontWeight: 800 }}>Mind Palace</h2>
          <p style={{ color: C.textMuted, fontSize: 11, marginTop: 2 }}>{ideas.length} idea{ideas.length !== 1 ? "s" : ""} captured</p>
        </div>
        <button onClick={() => setShowForm(true)} style={{
          background: C.accent, border: "none", color: "#fff", borderRadius: 12,
          padding: "8px 14px", display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700,
        }}>
          <Icon.Plus /> New idea
        </button>
      </div>

      {ideas.length === 0 && (
        <div style={{ textAlign: "center", color: C.textMuted, marginTop: 60, lineHeight: 2 }}>
          <div style={{ fontSize: 40 }}>🧠</div>
          <div style={{ fontFamily: "Syne", fontSize: 15, marginTop: 8 }}>Your palace is empty.</div>
          <div style={{ fontSize: 12 }}>Tap "New idea" to plant the first seed.</div>
        </div>
      )}

      {Object.entries(grouped).map(([s, items]) => (
        <div key={s} style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: statusColors[s] }}>{statusLabels[s]}</span>
            <div style={{ flex: 1, height: 1, background: statusColors[s] + "30" }} />
          </div>
          {items.map(idea => (
            <div key={idea.id} className="fade-in" style={{
              background: C.card, border: `1px solid ${C.border}`, borderRadius: 14,
              padding: "14px 16px", marginBottom: 10, position: "relative",
              borderLeft: `3px solid ${statusColors[idea.status]}`,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ fontFamily: "Syne", fontWeight: 700, fontSize: 14, flex: 1, paddingRight: 8, lineHeight: 1.4 }}>{idea.title}</div>
                <button onClick={() => onDelete(idea.id)} style={{ background: "none", border: "none", color: C.textMuted, padding: 2 }}>
                  <Icon.Trash />
                </button>
              </div>
              {idea.body && <p style={{ color: C.textSecondary, marginTop: 6, fontSize: 12, lineHeight: 1.6 }}>{idea.body}</p>}
              {idea.tags?.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>
                  {idea.tags.map(t => <TagPill key={t} label={t} />)}
                </div>
              )}
              <div style={{ color: C.textMuted, fontSize: 10, marginTop: 8 }}>
                {new Date(idea.createdAt).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      ))}

      {showForm && (
        <Modal onClose={() => setShowForm(false)}>
          <h3 style={{ fontFamily: "Syne", fontSize: 18, fontWeight: 800, marginBottom: 16 }}>New Idea</h3>

          <label style={{ color: C.textMuted, fontSize: 11 }}>TITLE *</label>
          <input value={title} onChange={e => setTitle(e.target.value)}
            placeholder="The idea in one line..."
            style={{ width: "100%", background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", marginTop: 4, marginBottom: 14, fontSize: 14 }} />

          <label style={{ color: C.textMuted, fontSize: 11 }}>NOTES</label>
          <textarea value={body} onChange={e => setBody(e.target.value)} rows={3}
            placeholder="Expand on it... features, inspiration, problems it solves..."
            style={{ width: "100%", background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", marginTop: 4, marginBottom: 14, fontSize: 13, lineHeight: 1.6 }} />

          <label style={{ color: C.textMuted, fontSize: 11 }}>STATUS</label>
          <div style={{ display: "flex", gap: 6, marginTop: 4, marginBottom: 14, flexWrap: "wrap" }}>
            {Object.entries(statusLabels).map(([s, l]) => (
              <button key={s} onClick={() => setStatus(s)} style={{
                padding: "5px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700,
                border: `1px solid ${statusColors[s]}`,
                background: status === s ? statusColors[s] : "transparent",
                color: status === s ? "#000" : statusColors[s],
              }}>{l}</button>
            ))}
          </div>

          <label style={{ color: C.textMuted, fontSize: 11 }}>TAGS</label>
          <div style={{ display: "flex", gap: 6, marginTop: 4, marginBottom: 6 }}>
            <input value={tagInput} onChange={e => setTagInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } }}
              placeholder="type tag, press Enter"
              style={{ flex: 1, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "8px 12px", fontSize: 12 }} />
            <button onClick={addTag} style={{ background: C.accentDim, border: "none", color: C.textPrimary, borderRadius: 10, padding: "8px 12px", fontSize: 12 }}>Add</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 20 }}>
            {tags.map(t => <TagPill key={t} label={t} onRemove={() => setTags(tags.filter(x => x !== t))} />)}
          </div>

          <button onClick={submit} style={{
            width: "100%", background: C.accent, border: "none", color: "#fff", borderRadius: 12,
            padding: "13px", fontFamily: "Syne", fontWeight: 800, fontSize: 14,
          }}>Save to Palace</button>
        </Modal>
      )}
    </div>
  );
}

// ─── Thread detail screen ─────────────────────────────────────────────────────
function ThreadDetail({ thread, onBack, onExport, toast }) {
  const [showPrompt, setShowPrompt] = useState(false);
  const [targetLLM, setTargetLLM] = useState("ChatGPT");
  const prompt = buildContinuationPrompt(thread, targetLLM);
  const llms = ["ChatGPT", "Gemini", "Mistral", "Grok", "Llama", "Claude"];

  function copy(text) {
    navigator.clipboard?.writeText(text).catch(() => {});
    toast("Copied to clipboard!");
  }

  return (
    <div style={{ padding: "16px 16px 100px" }} className="fade-in">
      <button onClick={onBack} style={{ background: "none", border: "none", color: C.textSecondary, display: "flex", alignItems: "center", gap: 6, marginBottom: 16, fontSize: 12 }}>
        <Icon.Back /> Back
      </button>

      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: "Syne", fontSize: 18, fontWeight: 800, lineHeight: 1.3 }}>{thread.title}</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>
          {thread.tags?.map(t => <TagPill key={t} label={t} />)}
        </div>
        <p style={{ color: C.textMuted, fontSize: 11, marginTop: 6 }}>
          {thread.messages.length} turns · saved {new Date(thread.createdAt).toLocaleDateString()}
        </p>
      </div>

      {thread.summary && (
        <div style={{ background: C.accentDim + "30", border: `1px solid ${C.accentDim}`, borderRadius: 12, padding: "10px 14px", marginBottom: 16 }}>
          <div style={{ fontSize: 10, color: C.accent, fontWeight: 700, marginBottom: 4 }}>AI SUMMARY</div>
          <p style={{ fontSize: 12, lineHeight: 1.7, color: C.textSecondary }}>{thread.summary}</p>
        </div>
      )}

      <div style={{ marginBottom: 20 }}>
        {thread.messages.map((m, i) => (
          <div key={i} style={{
            marginBottom: 10,
            display: "flex",
            justifyContent: m.role === "user" ? "flex-end" : "flex-start",
          }}>
            <div style={{
              maxWidth: "88%", padding: "10px 14px", borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
              background: m.role === "user" ? C.accentDim : C.card,
              border: `1px solid ${m.role === "user" ? C.accent + "60" : C.border}`,
              fontSize: 12, lineHeight: 1.7, color: C.textPrimary,
            }}>
              <div style={{ fontSize: 9, fontWeight: 700, color: m.role === "user" ? C.accent : C.teal, marginBottom: 4, textTransform: "uppercase", letterSpacing: 1 }}>
                {m.role}
              </div>
              {m.content}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <button onClick={() => setShowPrompt(!showPrompt)} style={{
          flex: 1, background: C.teal + "20", border: `1px solid ${C.teal}`, color: C.teal,
          borderRadius: 12, padding: "10px 14px", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        }}>
          <Icon.Bolt /> Continue on another LLM
        </button>
        <button onClick={() => copy(compressThread(thread))} style={{
          background: C.card, border: `1px solid ${C.border}`, color: C.textSecondary,
          borderRadius: 12, padding: "10px 14px", fontSize: 12,
        }}>
          <Icon.Copy />
        </button>
      </div>

      {showPrompt && (
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }} className="fade-in">
          <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 8 }}>TARGET LLM</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
            {llms.map(l => (
              <button key={l} onClick={() => setTargetLLM(l)} style={{
                padding: "5px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700,
                border: `1px solid ${C.accent}`,
                background: targetLLM === l ? C.accent : "transparent",
                color: targetLLM === l ? "#fff" : C.textSecondary,
              }}>{l}</button>
            ))}
          </div>
          <div style={{ background: C.bg, borderRadius: 10, padding: 12, fontSize: 11, lineHeight: 1.8, color: C.textSecondary, whiteSpace: "pre-wrap", maxHeight: 200, overflowY: "auto", marginBottom: 10 }}>
            {prompt}
          </div>
          <button onClick={() => copy(prompt)} style={{
            width: "100%", background: C.accent, border: "none", color: "#fff",
            borderRadius: 10, padding: "10px", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          }}>
            <Icon.Copy /> Copy continuation prompt
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Threads screen ──────────────────────────────────────────────────────────
function ThreadsScreen({ threads, onAdd, onDelete, onSelect }) {
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState([]);
  const [messages, setMessages] = useState([{ role: "user", content: "" }]);
  const [summary, setSummary] = useState("");

  function addMessage() {
    const last = messages[messages.length - 1].role;
    setMessages([...messages, { role: last === "user" ? "assistant" : "user", content: "" }]);
  }

  function updateMsg(i, field, val) {
    const m = [...messages];
    m[i] = { ...m[i], [field]: val };
    setMessages(m);
  }

  function addTag() {
    const t = tagInput.trim().toLowerCase().replace(/\s+/g, "-");
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagInput("");
  }

  function submit() {
    const valid = messages.filter(m => m.content.trim());
    if (!title.trim() || valid.length === 0) return;
    onAdd({ id: Date.now(), title: title.trim(), tags, messages: valid, summary: summary.trim(), createdAt: Date.now() });
    setTitle(""); setTags([]); setMessages([{ role: "user", content: "" }]); setSummary("");
    setShowForm(false);
  }

  return (
    <div style={{ padding: "20px 16px 100px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h2 style={{ fontFamily: "Syne", fontSize: 22, fontWeight: 800 }}>Threads</h2>
          <p style={{ color: C.textMuted, fontSize: 11, marginTop: 2 }}>{threads.length} saved conversation{threads.length !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={() => setShowForm(true)} style={{
          background: C.teal + "20", border: `1px solid ${C.teal}`, color: C.teal,
          borderRadius: 12, padding: "8px 14px", display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700,
        }}>
          <Icon.Plus /> Save thread
        </button>
      </div>

      {threads.length === 0 && (
        <div style={{ textAlign: "center", color: C.textMuted, marginTop: 60, lineHeight: 2 }}>
          <div style={{ fontSize: 40 }}>💬</div>
          <div style={{ fontFamily: "Syne", fontSize: 15, marginTop: 8 }}>No threads saved yet.</div>
          <div style={{ fontSize: 12 }}>Paste in a good brainstorm and keep it forever.</div>
        </div>
      )}

      {threads.map(thread => (
        <div key={thread.id} className="fade-in" onClick={() => onSelect(thread)}
          style={{
            background: C.card, border: `1px solid ${C.border}`, borderRadius: 14,
            padding: "14px 16px", marginBottom: 10, cursor: "pointer",
            borderLeft: `3px solid ${C.teal}`,
            transition: "border-color .15s",
          }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ fontFamily: "Syne", fontWeight: 700, fontSize: 14, flex: 1, paddingRight: 8, lineHeight: 1.4 }}>{thread.title}</div>
            <button onClick={e => { e.stopPropagation(); onDelete(thread.id); }} style={{ background: "none", border: "none", color: C.textMuted, padding: 2 }}>
              <Icon.Trash />
            </button>
          </div>
          {thread.summary && <p style={{ color: C.textSecondary, marginTop: 6, fontSize: 12, lineHeight: 1.5 }}>{thread.summary.slice(0, 100)}{thread.summary.length > 100 ? "…" : ""}</p>}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
              {thread.tags?.map(t => <TagPill key={t} label={t} />)}
            </div>
            <span style={{ color: C.textMuted, fontSize: 10 }}>{thread.messages.length} turns</span>
          </div>
        </div>
      ))}

      {showForm && (
        <Modal onClose={() => setShowForm(false)}>
          <h3 style={{ fontFamily: "Syne", fontSize: 18, fontWeight: 800, marginBottom: 16 }}>Save Thread</h3>

          <label style={{ color: C.textMuted, fontSize: 11 }}>TITLE *</label>
          <input value={title} onChange={e => setTitle(e.target.value)}
            placeholder="What was this convo about?"
            style={{ width: "100%", background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", marginTop: 4, marginBottom: 14, fontSize: 13 }} />

          <label style={{ color: C.textMuted, fontSize: 11 }}>SUMMARY (optional — helps prompt generation)</label>
          <textarea value={summary} onChange={e => setSummary(e.target.value)} rows={2}
            placeholder="Key insights, decisions, open questions..."
            style={{ width: "100%", background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "10px 12px", marginTop: 4, marginBottom: 14, fontSize: 12, lineHeight: 1.6 }} />

          <label style={{ color: C.textMuted, fontSize: 11 }}>TAGS</label>
          <div style={{ display: "flex", gap: 6, marginTop: 4, marginBottom: 6 }}>
            <input value={tagInput} onChange={e => setTagInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(); } }}
              placeholder="type tag, press Enter"
              style={{ flex: 1, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "8px 12px", fontSize: 12 }} />
            <button onClick={addTag} style={{ background: C.accentDim, border: "none", color: C.textPrimary, borderRadius: 10, padding: "8px 12px", fontSize: 12 }}>Add</button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 14 }}>
            {tags.map(t => <TagPill key={t} label={t} onRemove={() => setTags(tags.filter(x => x !== t))} />)}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <label style={{ color: C.textMuted, fontSize: 11 }}>MESSAGES *</label>
            <button onClick={addMessage} style={{ background: C.card, border: `1px solid ${C.border}`, color: C.textSecondary, borderRadius: 8, padding: "4px 8px", fontSize: 11 }}>+ message</button>
          </div>

          <div style={{ maxHeight: 240, overflowY: "auto", marginBottom: 16 }}>
            {messages.map((m, i) => (
              <div key={i} style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 3, alignItems: "center" }}>
                  <button onClick={() => updateMsg(i, "role", m.role === "user" ? "assistant" : "user")}
                    style={{
                      fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 20,
                      border: `1px solid ${m.role === "user" ? C.accent : C.teal}`,
                      background: "transparent", color: m.role === "user" ? C.accent : C.teal, cursor: "pointer",
                    }}>{m.role.toUpperCase()}</button>
                  <span style={{ color: C.textMuted, fontSize: 10 }}>tap to toggle</span>
                </div>
                <textarea value={m.content} onChange={e => updateMsg(i, "content", e.target.value)} rows={2}
                  placeholder={`${m.role === "user" ? "Your message" : "LLM response"}...`}
                  style={{ width: "100%", background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "8px 10px", fontSize: 12, lineHeight: 1.6 }} />
              </div>
            ))}
          </div>

          <button onClick={submit} style={{
            width: "100%", background: C.teal, border: "none", color: "#000", borderRadius: 12,
            padding: "13px", fontFamily: "Syne", fontWeight: 800, fontSize: 14,
          }}>Save Thread</button>
        </Modal>
      )}
    </div>
  );
}

// ─── Root ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [tab, setTab] = useState("ideas");
  const [data, setData] = useState(null);
  const [selectedThread, setSelectedThread] = useState(null);
  const [toastMsg, setToastMsg] = useState(null);

  useEffect(() => {
    loadData().then(setData);
  }, []);

  async function update(next) {
    setData(next);
    await saveData(next);
  }

  function addIdea(idea) { update({ ...data, ideas: [idea, ...data.ideas] }); }
  function deleteIdea(id) { update({ ...data, ideas: data.ideas.filter(i => i.id !== id) }); }
  function addThread(t) { update({ ...data, threads: [t, ...data.threads] }); }
  function deleteThread(id) { update({ ...data, threads: data.threads.filter(t => t.id !== id) }); }

  if (!data) return (
    <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 40, height: 40, borderRadius: "50%", border: `2px solid ${C.border}`, borderTopColor: C.accent, animation: "spin .8s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  const tabs = [
    { id: "ideas", label: "Ideas", icon: <Icon.Brain /> },
    { id: "threads", label: "Threads", icon: <Icon.Chat /> },
  ];

  return (
    <>
      <style>{fonts}{globalStyle}</style>
      <div style={{ background: C.bg, minHeight: "100vh", maxWidth: 480, margin: "0 auto", position: "relative" }}>

        {/* Header bar */}
        <div style={{
          position: "sticky", top: 0, zIndex: 10, background: C.bg + "ee",
          backdropFilter: "blur(12px)", borderBottom: `1px solid ${C.border}`,
          padding: "12px 20px 0",
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div style={{ width: 28, height: 28, background: `linear-gradient(135deg, ${C.accent}, ${C.teal})`, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontSize: 14 }}>🧠</span>
              </div>
              <span style={{ fontFamily: "Syne", fontWeight: 800, fontSize: 15, letterSpacing: "-0.3px" }}>
                VibePalace
              </span>
            </div>
            <span style={{ fontSize: 10, color: C.textMuted }}>
              {data.ideas.length + data.threads.length} items
            </span>
          </div>

          {!selectedThread && (
            <div style={{ display: "flex", gap: 0, borderRadius: 10, overflow: "hidden", background: C.card, border: `1px solid ${C.border}` }}>
              {tabs.map(t => (
                <button key={t.id} onClick={() => setTab(t.id)} style={{
                  flex: 1, padding: "8px 12px", border: "none", fontSize: 12, fontWeight: 700,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                  background: tab === t.id ? C.accent : "transparent",
                  color: tab === t.id ? "#fff" : C.textSecondary,
                  transition: "all .15s",
                }}>
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          )}
          <div style={{ height: 12 }} />
        </div>

        {/* Content */}
        {selectedThread ? (
          <ThreadDetail thread={selectedThread} onBack={() => setSelectedThread(null)} toast={setToastMsg} />
        ) : tab === "ideas" ? (
          <IdeasScreen ideas={data.ideas} onAdd={addIdea} onDelete={deleteIdea} />
        ) : (
          <ThreadsScreen threads={data.threads} onAdd={addThread} onDelete={deleteThread} onSelect={setSelectedThread} />
        )}

        {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
      </div>
    </>
  );
}
