import axios from "axios";
import { createClient } from "@/lib/client";
import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import type { User } from "@supabase/supabase-js";

const supabase = createClient();
const BACKEND_URL = "http://localhost:4001";

type Conversation = {
  id: string;
  title: string | null;
  createdAt: string;
};

type Message = {
  role: "User" | "Assistant";
  content: string;
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [sources, setSources] = useState<{ url: string; title: string }[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // ✅ FIX 1: Read isGuest inside useEffect to avoid stale localStorage reads
  const [isGuest, setIsGuest] = useState(false);

  useEffect(() => {
    const guestFlag = localStorage.getItem("guest") === "true";
    setIsGuest(guestFlag);

    async function initialize() {
      try {
        // ✅ FIX 2: Guest users are allowed through — no redirect needed
        if (guestFlag) {
          setLoading(false);
          return;
        }

        const { data: { session } } = await supabase.auth.getSession();

        // ✅ FIX 3: Use replace: true so back button doesn't loop to dashboard
        if (!session) {
          navigate("/auth", { replace: true });
          return;
        }

        setUser(session.user);
        const res = await axios.get(`${BACKEND_URL}/conversation`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        setConversations(res.data.conversations || []);
      } catch (err) {
        console.error(err);
        // ✅ FIX 4: Redirect on error too — don't silently stay on dashboard
        navigate("/auth", { replace: true });
      } finally {
        setLoading(false);
      }
    }

    initialize();
  }, [navigate]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  async function getToken(): Promise<string | null> {
    if (isGuest) return null;
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ?? null;
  }

  function parseStream(raw: string) {
    let text = raw;
    let parsedSources: { url: string; title: string }[] = [];
    let convId: string | null = null;

    const srcMatch = text.match(/<SOURCES>([\s\S]*?)<\/SOURCES>/);
    if (srcMatch?.[1]) {
      try { parsedSources = JSON.parse(srcMatch[1]); } catch {}
      text = text.replace(/<SOURCES>[\s\S]*?<\/SOURCES>/, "");
    }

    const idMatch = text.match(/<CONVERSATION_ID>([\s\S]*?)<\/CONVERSATION_ID>/);
    if (idMatch?.[1]) {
      convId = idMatch[1].trim();
      text = text.replace(/<CONVERSATION_ID>[\s\S]*?<\/CONVERSATION_ID>/, "");
    }

    return { text: text.trim(), sources: parsedSources, convId };
  }

  async function sendQuery() {
    if (!query.trim() || streaming) return;
    const q = query.trim();
    setQuery("");
    setStreaming(true);
    setSources([]);
    setMessages(prev => [...prev, { role: "User", content: q }]);

    const token = await getToken();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const isFollowUp = !!activeConvId;
    const url = isFollowUp ? `${BACKEND_URL}/Friday_ask/follow_up` : `${BACKEND_URL}/Friday_ask`;
    const body = isFollowUp ? { conversationId: activeConvId, query: q } : { query: q };

    try {
      const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
      if (!res.body) throw new Error("No response body");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let raw = "";

      setMessages(prev => [...prev, { role: "Assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        const { text } = parseStream(raw);
        setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "Assistant", content: text };
          return updated;
        });
      }

      const { text, sources: s, convId } = parseStream(raw);
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: "Assistant", content: text };
        return updated;
      });
      setSources(s);
      if (convId && !activeConvId) {
        setActiveConvId(convId);
        setConversations(prev => [{ id: convId, title: q.slice(0, 60), createdAt: new Date().toISOString() }, ...prev]);
      }
    } catch (err) {
      console.error(err);
      setMessages(prev => [...prev, { role: "Assistant", content: "Something went wrong. Please try again." }]);
    } finally {
      setStreaming(false);
    }
  }

  async function loadConversation(conv: Conversation) {
    const token = await getToken();
    if (!token) return;
    try {
      const res = await axios.get(`${BACKEND_URL}/conversation/${conv.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const msgs = res.data.conversation.messages.map((m: any) => ({
        role: m.role as "User" | "Assistant",
        content: m.content,
      }));
      setMessages(msgs);
      setActiveConvId(conv.id);
      setSources([]);
    } catch (err) {
      console.error(err);
    }
  }

  function newChat() {
    setMessages([]);
    setSources([]);
    setActiveConvId(null);
    setQuery("");
    setTimeout(() => inputRef.current?.focus(), 50);
  }

async function logout() {
  await supabase.auth.signOut({ scope: "local" });
  localStorage.clear();
  sessionStorage.clear();
  window.location.href = "/auth";
}

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendQuery();
    }
  }

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", background: "#0c0c0e", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: 20, height: 20, border: "1.5px solid #1e1e28", borderTopColor: "#3d9e6e", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const isEmpty = messages.length === 0;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@300;400;500&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body, #root { height: 100%; }

        .dash-root {
          min-height: 100vh;
          background: #0c0c0e;
          display: flex;
          font-family: 'Inter', sans-serif;
          color: #e8e8e6;
          overflow: hidden;
        }

        /* ── Sidebar ── */
        .sidebar {
          width: ${sidebarOpen ? "240px" : "0px"};
          min-width: ${sidebarOpen ? "240px" : "0px"};
          background: #0e0e11;
          border-right: 1px solid #1a1a1f;
          display: flex;
          flex-direction: column;
          transition: width 0.2s ease, min-width 0.2s ease;
          overflow: hidden;
        }

        .sidebar-inner {
          width: 240px;
          height: 100vh;
          display: flex;
          flex-direction: column;
          padding: 20px 0;
        }

        .sidebar-logo {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 0 16px 20px;
          border-bottom: 1px solid #1a1a1f;
          margin-bottom: 16px;
        }

        .sidebar-logo-mark {
          width: 24px;
          height: 24px;
          border: 1px solid #2a2a35;
          border-radius: 5px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .sidebar-logo-mark svg {
          width: 12px;
          height: 12px;
          stroke: #3d9e6e;
          fill: none;
          stroke-width: 1.8;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .sidebar-logo-text {
          font-size: 14px;
          font-weight: 500;
          color: #e8e8e6;
        }

        .sidebar-new-btn {
          margin: 0 12px 16px;
          padding: 8px 12px;
          background: transparent;
          border: 1px solid #1e1e28;
          border-radius: 6px;
          font-family: 'Inter', sans-serif;
          font-size: 13px;
          font-weight: 400;
          color: #52526a;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: border-color 0.15s, color 0.15s;
          white-space: nowrap;
        }

        .sidebar-new-btn:hover {
          border-color: #2e2e3e;
          color: #9898a8;
        }

        .sidebar-section-label {
          font-size: 10px;
          font-weight: 500;
          color: #2a2a35;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          padding: 0 16px 8px;
        }

        .sidebar-conv-list {
          flex: 1;
          overflow-y: auto;
          padding: 0 8px;
          scrollbar-width: thin;
          scrollbar-color: #1e1e28 transparent;
        }

        .sidebar-conv-item {
          padding: 8px 10px;
          border-radius: 6px;
          cursor: pointer;
          transition: background 0.1s;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-size: 13px;
          font-weight: 300;
          color: #42424e;
          margin-bottom: 2px;
        }

        .sidebar-conv-item:hover { background: #131318; color: #9898a8; }
        .sidebar-conv-item.active { background: #131318; color: #c8c8d8; }

        .sidebar-bottom {
          padding: 16px 12px 0;
          border-top: 1px solid #1a1a1f;
          margin-top: auto;
        }

        .sidebar-user {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 8px 4px;
        }

        .sidebar-avatar {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: #1a1a2e;
          border: 1px solid #2a2a35;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 500;
          color: #3d9e6e;
          flex-shrink: 0;
        }

        .sidebar-user-info {
          flex: 1;
          min-width: 0;
        }

        .sidebar-user-email {
          font-size: 11px;
          color: #42424e;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .sidebar-logout {
          background: none;
          border: none;
          font-family: 'Inter', sans-serif;
          font-size: 11px;
          color: #2a2a35;
          cursor: pointer;
          padding: 0;
          transition: color 0.15s;
        }

        .sidebar-logout:hover { color: #52526a; }

        /* ── Main ── */
        .main {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
          position: relative;
        }

        /* Topbar */
        .topbar {
          height: 52px;
          border-bottom: 1px solid #1a1a1f;
          display: flex;
          align-items: center;
          padding: 0 24px;
          gap: 16px;
          flex-shrink: 0;
        }

        .topbar-toggle {
          background: none;
          border: none;
          color: #2a2a35;
          cursor: pointer;
          padding: 4px;
          border-radius: 4px;
          transition: color 0.15s;
          display: flex;
          align-items: center;
        }

        .topbar-toggle:hover { color: #52526a; }

        .topbar-title {
          font-size: 13px;
          font-weight: 400;
          color: #2e2e3e;
          flex: 1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Messages */
        .messages-area {
          flex: 1;
          overflow-y: auto;
          scrollbar-width: thin;
          scrollbar-color: #1e1e28 transparent;
          display: flex;
          flex-direction: column;
        }

        /* Empty state */
        .empty-state {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 48px 24px;
          text-align: center;
        }

        .empty-headline {
          font-family: 'Instrument Serif', serif;
          font-size: 36px;
          font-weight: 400;
          color: #e8e8e6;
          letter-spacing: -0.5px;
          margin-bottom: 8px;
        }

        .empty-headline em {
          font-style: italic;
          color: #3d9e6e;
        }

        .empty-sub {
          font-size: 13px;
          font-weight: 300;
          color: #2e2e3e;
        }

        /* Messages */
        .messages-inner {
          max-width: 720px;
          width: 100%;
          margin: 0 auto;
          padding: 32px 24px 0;
        }

        .msg-row {
          margin-bottom: 32px;
        }

        .msg-user {
          display: flex;
          justify-content: flex-end;
        }

        .msg-user-bubble {
          max-width: 70%;
          background: #111116;
          border: 1px solid #1e1e28;
          border-radius: 12px 12px 2px 12px;
          padding: 12px 16px;
          font-size: 14px;
          font-weight: 400;
          color: #c8c8d8;
          line-height: 1.6;
        }

        .msg-assistant-label {
          font-size: 10px;
          font-weight: 500;
          color: #3d9e6e;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          margin-bottom: 10px;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .msg-assistant-label::before {
          content: '';
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background: #3d9e6e;
          display: inline-block;
        }

        .msg-assistant-content {
          font-size: 15px;
          font-weight: 300;
          color: #9898a8;
          line-height: 1.8;
          white-space: pre-wrap;
        }

        /* Sources */
        .sources-row {
          margin-top: 20px;
          margin-bottom: 32px;
          max-width: 720px;
          width: 100%;
          margin-left: auto;
          margin-right: auto;
          padding: 0 24px;
        }

        .sources-label {
          font-size: 10px;
          font-weight: 500;
          color: #2a2a35;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          margin-bottom: 10px;
        }

        .sources-list {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .source-pill {
          padding: 4px 12px;
          background: #111116;
          border: 1px solid #1e1e28;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 300;
          color: #42424e;
          text-decoration: none;
          transition: border-color 0.15s, color 0.15s;
          white-space: nowrap;
          max-width: 200px;
          overflow: hidden;
          text-overflow: ellipsis;
          display: block;
        }

        .source-pill:hover {
          border-color: #3d9e6e;
          color: #3d9e6e;
        }

        /* Input */
        .input-area {
          flex-shrink: 0;
          padding: 20px 24px 28px;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .input-box {
          width: 100%;
          max-width: 720px;
          background: #0e0e11;
          border: 1px solid #1e1e28;
          border-radius: 12px;
          display: flex;
          align-items: flex-end;
          gap: 0;
          transition: border-color 0.15s;
          position: relative;
        }

        .input-box:focus-within {
          border-color: #3d9e6e;
        }

        .input-box:focus-within::after {
          content: '';
          position: absolute;
          inset: -1px;
          border-radius: 12px;
          box-shadow: 0 0 0 3px rgba(61, 158, 110, 0.06);
          pointer-events: none;
        }

        .input-textarea {
          flex: 1;
          background: transparent;
          border: none;
          outline: none;
          font-family: 'Inter', sans-serif;
          font-size: 14px;
          font-weight: 300;
          color: #c8c8d8;
          padding: 16px 16px 16px 20px;
          resize: none;
          min-height: 54px;
          max-height: 200px;
          line-height: 1.6;
        }

        .input-textarea::placeholder { color: #2a2a35; }

        .input-send {
          margin: 10px;
          width: 34px;
          height: 34px;
          border-radius: 8px;
          background: #3d9e6e;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: background 0.15s, opacity 0.15s;
        }

        .input-send:hover:not(:disabled) { background: #47b87f; }
        .input-send:disabled { opacity: 0.3; cursor: not-allowed; }

        .input-send svg {
          width: 16px;
          height: 16px;
          stroke: white;
          fill: none;
          stroke-width: 2;
          stroke-linecap: round;
          stroke-linejoin: round;
        }

        .input-hint {
          margin-top: 10px;
          font-size: 11px;
          color: #1e1e28;
        }

        @keyframes spin { to { transform: rotate(360deg); } }

        .typing-dot {
          display: inline-block;
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #3d9e6e;
          animation: blink 1s ease-in-out infinite;
        }

        @keyframes blink { 0%, 100% { opacity: 0.2; } 50% { opacity: 1; } }
      `}</style>

      <div className="dash-root">

        {/* ── Sidebar ── */}
        <div className="sidebar">
          <div className="sidebar-inner">
            <div className="sidebar-logo">
              <div className="sidebar-logo-mark">
                <svg viewBox="0 0 14 14">
                  <polyline points="1,7 5,3 9,7 13,3" />
                  <polyline points="1,11 5,7 9,11 13,7" />
                </svg>
              </div>
              <span className="sidebar-logo-text">Friday</span>
            </div>

            <button className="sidebar-new-btn" onClick={newChat}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <line x1="7" y1="2" x2="7" y2="12" />
                <line x1="2" y1="7" x2="12" y2="7" />
              </svg>
              New search
            </button>

            {conversations.length > 0 && (
              <>
                <p className="sidebar-section-label">History</p>
                <div className="sidebar-conv-list">
                  {conversations.map(conv => (
                    <div
                      key={conv.id}
                      className={`sidebar-conv-item${activeConvId === conv.id ? " active" : ""}`}
                      onClick={() => loadConversation(conv)}
                      title={conv.title || "Untitled"}
                    >
                      {conv.title || "Untitled"}
                    </div>
                  ))}
                </div>
              </>
            )}

            {isGuest && (
              <div className="sidebar-conv-list" style={{ padding: "0 12px" }}>
                <p style={{ fontSize: 12, color: "#2a2a35", lineHeight: 1.6, fontWeight: 300 }}>
                  Sign in to save your search history.
                </p>
              </div>
            )}

            <div className="sidebar-bottom">
              {user ? (
                <div className="sidebar-user">
                  <div className="sidebar-avatar">
                    {(user.email?.[0] ?? "U").toUpperCase()}
                  </div>
                  <div className="sidebar-user-info">
                    <p className="sidebar-user-email">{user.email}</p>
                    <button className="sidebar-logout" onClick={logout}>Sign out</button>
                  </div>
                </div>
              ) : (
                <button className="sidebar-logout" onClick={logout} style={{ padding: "8px 4px" }}>
                  Leave guest session
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── Main ── */}
        <div className="main">
          <div className="topbar">
            <button className="topbar-toggle" onClick={() => setSidebarOpen(o => !o)} aria-label="Toggle sidebar">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <line x1="2" y1="4" x2="14" y2="4" />
                <line x1="2" y1="8" x2="14" y2="8" />
                <line x1="2" y1="12" x2="14" y2="12" />
              </svg>
            </button>
            <span className="topbar-title">
              {activeConvId
                ? conversations.find(c => c.id === activeConvId)?.title ?? "Search"
                : "New search"}
            </span>
          </div>

          <div className="messages-area">
            {isEmpty ? (
              <div className="empty-state">
                <h1 className="empty-headline">What do you want to<br /><em>know?</em></h1>
                <p className="empty-sub">Ask anything — Friday searches the web and synthesizes an answer.</p>
              </div>
            ) : (
              <>
                <div className="messages-inner">
                  {messages.map((msg, i) => (
                    <div key={i} className="msg-row">
                      {msg.role === "User" ? (
                        <div className="msg-user">
                          <div className="msg-user-bubble">{msg.content}</div>
                        </div>
                      ) : (
                        <div>
                          <div className="msg-assistant-label">Friday</div>
                          <div className="msg-assistant-content">
                            {msg.content}
                            {streaming && i === messages.length - 1 && (
                              <span className="typing-dot" style={{ marginLeft: 4 }} />
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {sources.length > 0 && (
                  <div className="sources-row">
                    <p className="sources-label">Sources</p>
                    <div className="sources-list">
                      {sources.map((s, i) => (
                        <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="source-pill" title={s.title}>
                          {s.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="input-area">
            <div className="input-box">
              <textarea
                ref={inputRef}
                className="input-textarea"
                placeholder="Ask Friday anything..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                onInput={e => {
                  const t = e.target as HTMLTextAreaElement;
                  t.style.height = "auto";
                  t.style.height = Math.min(t.scrollHeight, 200) + "px";
                }}
              />
              <button
                className="input-send"
                onClick={sendQuery}
                disabled={!query.trim() || streaming}
                aria-label="Send"
              >
                {streaming ? (
                  <div style={{ width: 14, height: 14, border: "1.5px solid rgba(0, 255, 76, 0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                ) : (
                  <svg viewBox="0 0 16 16">
                    <line x1="8" y1="14" x2="8" y2="2" />
                    <polyline points="3,7 8,2 13,7" />
                  </svg>
                )}
              </button>
            </div>
            <p className="input-hint">Enter to send · Shift+Enter for new line</p>
          </div>
        </div>

      </div>
    </>
  );
}