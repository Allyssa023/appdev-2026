import React, { useEffect, useRef, useState, useCallback } from "react";
import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";

/* ═══════ Helpers ═══════ */
const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🎉"];
const STAT = { SENT: "Sent", DELIVERED: "Delivered", SEEN: "Seen" };
const IMG = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp"];
const VID = [".mp4", ".webm", ".ogg", ".mov"];
const isImg = f => f && IMG.some(e => f.toLowerCase().endsWith(e));
const isVid = f => f && VID.some(e => f.toLowerCase().endsWith(e));
const fmt = d => { if (!d) return ""; const t = d instanceof Date ? d : new Date(d); return t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
const fmtTs = ts => { if (!ts) return ""; if (Array.isArray(ts)) { const [y, m, d, h, mi, s] = ts; return fmt(new Date(y, m - 1, d, h, mi, s || 0)); } return fmt(new Date(ts)); };
const ini = n => n ? n.charAt(0).toUpperCase() : "?";
const PAL = ["#7c3aed", "#6366f1", "#8b5cf6", "#a855f7", "#3b82f6", "#06b6d4", "#10b981", "#f59e0b", "#ef4444", "#ec4899"];
const aC = n => { let h = 0; for (let i = 0; i < (n || "").length; i++) h = n.charCodeAt(i) + ((h << 5) - h); return PAL[Math.abs(h) % PAL.length]; };

/* ═══════ Component ═══════ */
export default function Chat() {
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const [conn, setConn] = useState(false);
  const [msgs, setMsgs] = useState([]);
  const [input, setInput] = useState("");
  const [typ, setTyp] = useState(null);
  const [reply, setReply] = useState(null);
  const [users, setUsers] = useState([]);
  const [hov, setHov] = useState(null);
  const [emoji, setEmoji] = useState(null);
  const [edit, setEdit] = useState(null);
  const [foc, setFoc] = useState(false);
  const [tab, setTab] = useState("messages");

  const cl = useRef(null), endRef = useRef(null), fileRef = useRef(null), tt = useRef(null), lt = useRef(0);

  useEffect(() => {
    if (!joined || !name.trim()) return;
    const c = new Client({
      webSocketFactory: () => new SockJS("http://localhost:8080/ws"),
      connectHeaders: { username: name },
      onConnect: () => {
        setConn(true);
        fetch("http://localhost:8080/api/presence/online").then(r => r.json()).then(setUsers).catch(() => { });
        c.subscribe("/topic/channel1", (sm) => {
          const m = JSON.parse(sm.body);
          if (m.type === "TYPING") { if (m.sender !== name) { setTyp(m.sender); clearTimeout(tt.current); tt.current = setTimeout(() => setTyp(null), 2500); } return; }
          if (m.type === "REACTION") { setMsgs(p => p.map(x => x.messageId === m.messageId ? { ...x, reactions: m.reactions } : x)); return; }
          if (m.type === "EDIT") { setMsgs(p => p.map(x => x.messageId === m.messageId ? { ...x, content: m.content, edited: true } : x)); return; }
          if (m.type === "DELETE") { setMsgs(p => p.filter(x => x.messageId !== m.messageId)); return; }
          if (m.type === "READ_RECEIPT") { setMsgs(p => p.map(x => x.messageId === m.messageId ? { ...x, status: m.status } : x)); return; }
          if (m.type === "JOIN" || m.type === "LEAVE") fetch("http://localhost:8080/api/presence/online").then(r => r.json()).then(setUsers).catch(() => { });
          setMsgs(p => [...p, { ...m, time: new Date() }]);
        });
        c.publish({ destination: "/app/send", body: JSON.stringify({ sender: name, type: "JOIN", content: `${name} joined` }) });
      },
      onDisconnect: () => setConn(false),
    });
    c.activate(); cl.current = c;
    return () => cl.current?.deactivate();
  }, [joined, name]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, typ]);
  useEffect(() => {
    if (!cl.current?.connected) return;
    msgs.forEach(m => { if (m.sender !== name && m.status !== "SEEN" && m.messageId && m.type === "CHAT") cl.current.publish({ destination: "/app/read", body: JSON.stringify({ messageId: m.messageId, sender: name }) }); });
  }, [msgs, name]);

  const send = useCallback(() => {
    if (!input.trim() || !cl.current?.connected) return;

    if (edit) {
      cl.current.publish({
        destination: "/app/edit",
        body: JSON.stringify({ messageId: edit.messageId, sender: name, content: input }),
      });
      setEdit(null);
      setInput("");
      return;
    }

    const p = { sender: name, content: input, type: "CHAT" };

    // Attach just the id of the message being replied to;
    // the server will hydrate the full reply snapshot.
    if (reply?.messageId) {
      p.replyTo = { messageId: reply.messageId };
    }

    cl.current.publish({ destination: "/app/send", body: JSON.stringify(p) });
    setInput("");
    setReply(null);
  }, [input, name, edit, reply]);

  const onType = e => { setInput(e.target.value); if (!cl.current?.connected || Date.now() - lt.current < 1500) return; lt.current = Date.now(); cl.current.publish({ destination: "/app/typing", body: JSON.stringify({ sender: name, type: "TYPING" }) }); };
  const onFile = async e => { const f = e.target.files[0]; if (!f || !conn) return; const fd = new FormData(); fd.append("file", f); try { const r = await fetch("http://localhost:8080/api/files/upload", { method: "POST", body: fd }); const u = await r.text(); cl.current.publish({ destination: "/app/send", body: JSON.stringify({ sender: name, type: "FILE", fileName: f.name, fileUrl: u }) }); } catch { } e.target.value = null; };
  const rx = (id, em) => { if (!cl.current?.connected) return; cl.current.publish({ destination: "/app/react", body: JSON.stringify({ messageId: id, sender: name, content: em }) }); setEmoji(null); };
  const startEdit = m => { setEdit(m); setInput(m.content); setReply(null); setHov(null); };
  const cancelEdit = () => { setEdit(null); setInput(""); };
  const del = m => { if (!cl.current?.connected) return; cl.current.publish({ destination: "/app/delete", body: JSON.stringify({ messageId: m.messageId, sender: name }) }); setHov(null); };

  /* ═══ LOGIN ═══ */
  if (!joined) return (
    <div style={S.loginWrap}>
      <div style={S.loginCard}>
        <div style={S.logoIcon}>
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
        </div>
        <h1 style={S.loginTitle}>Conversa</h1>
        <p style={S.loginSub}>Real-time chat, beautifully crafted.</p>
        <label style={S.label}>Display Name</label>
        <input style={S.loginInput} placeholder="Your name…" value={name} onChange={e => setName(e.target.value)} onKeyDown={e => e.key === "Enter" && name.trim() && setJoined(true)} autoFocus />
        <button style={{ ...S.loginBtn, opacity: name.trim() ? 1 : 0.45 }} disabled={!name.trim()} onClick={() => setJoined(true)}>
          Start Chatting
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: 8 }}><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
        </button>
      </div>
    </div>
  );

  /* ═══ CHAT ═══ */
  return (
    <div style={S.shell}>

      {/* ── Left Sidebar ── */}
      <div style={S.sidebar}>

        {/* Brand */}
        <div style={S.sidebarTop}>
          <div style={S.brandRow}>
            <div style={S.brandIcon}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
            </div>
            <span style={S.brandText}>Chat</span>
          </div>
        </div>

        {/* Profile area */}
        <div style={S.profileArea}>
          <div style={S.profileAvBig}>
            <div style={{ ...S.av, width: 64, height: 64, fontSize: 24, background: aC(name) }}>{ini(name)}</div>
            <span style={S.profileOnline} />
          </div>
          <div style={S.profileDisplayName}>{name}</div>
          <div style={S.profileBadge}>
            <span style={S.badgeDot} />
            available
          </div>
        </div>

        {/* Online members list */}
        <div style={S.sidebarLabel}>Online members</div>
        <div style={S.membersList}>
          {users.map(u => (
            <div key={u} style={S.memberRow}>
              <div style={S.memberAvWrap}>
                <div style={{ ...S.av, width: 34, height: 34, fontSize: 13, background: aC(u) }}>{ini(u)}</div>
                <span style={S.onlineDot} />
              </div>
              <div style={S.memberMeta}>
                <div style={S.memberName}>{u}{u === name ? " (you)" : ""}</div>
                <div style={S.memberSub}>Active now</div>
              </div>
            </div>
          ))}
          {users.length === 0 && <div style={S.noMembers}>No one online yet</div>}
        </div>
      </div>

      {/* ── Chat Panel ── */}
      <div style={S.chatPanel}>

        {/* Header */}
        <div style={S.header}>
          <div style={S.headerLeft}>
            <h2 style={S.headerTitle}>Group Chat</h2>
          </div>
          <div style={S.headerTabs}>
            <button style={tab === "messages" ? S.tabActive : S.tabBtn} onClick={() => setTab("messages")}>Messages</button>
            <button style={tab === "participants" ? S.tabActive : S.tabBtn} onClick={() => setTab("participants")}>Participants</button>
          </div>
          <div style={S.connBadge}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: conn ? "#22c55e" : "#ef4444", display: "inline-block" }} />
            <span style={{ fontSize: 11, color: conn ? "#22c55e" : "#ef4444", fontWeight: 500 }}>{conn ? "Online" : "Offline"}</span>
          </div>
        </div>

        {/* Tab: Participants */}
        {tab === "participants" ? (
          <div style={S.participantsPanel}>
            <div style={S.partTitle}>Online — {users.length}</div>
            {users.map(u => (
              <div key={u} style={S.partRow}>
                <div style={S.memberAvWrap}>
                  <div style={{ ...S.av, width: 36, height: 36, fontSize: 14, background: aC(u) }}>{ini(u)}</div>
                  <span style={S.onlineDot} />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{u}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Active now</div>
                </div>
                {u === name && <span style={S.youTag}>you</span>}
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Messages */}
            <div style={S.feed} onClick={() => setEmoji(null)}>
              {msgs.map((msg, idx) => {
                const own = msg.sender === name;
                const sys = msg.type === "JOIN" || msg.type === "LEAVE";
                if (sys) return (
                  <div key={msg.messageId || idx} style={S.sysRow}>
                    <div style={S.sysLine} /><span style={S.sysLabel}>{msg.content}</span><div style={S.sysLine} />
                  </div>
                );

                const isH = hov === msg.messageId;
                const hasRx = msg.reactions && Object.keys(msg.reactions).length > 0;
                const timeStr = fmtTs(msg.timestamp) || fmt(msg.time);

                return (
                  <div key={msg.messageId || idx} style={{ marginBottom: 16 }}>
                    {/* Sender label + time */}
                    <div style={S.msgLabel(own)}>
                      {own ? "You" : msg.sender}, {timeStr}
                    </div>

                    <div
                      style={S.row(own)}
                      onMouseEnter={() => setHov(msg.messageId)}
                      onMouseLeave={() => { setHov(null); if (emoji === msg.messageId) setEmoji(null); }}
                    >
                      {/* Avatar for received */}
                      {!own && <div style={{ ...S.av, width: 34, height: 34, fontSize: 13, background: aC(msg.sender), flexShrink: 0 }}>{ini(msg.sender)}</div>}

                      {/* Bubble */}
                      <div style={S.bubbleCol(own)}>

                        {/* Emoji picker */}
                        {emoji === msg.messageId && (
                          <div style={S.emojiPop(own)} onClick={e => e.stopPropagation()}>
                            {EMOJIS.map(em => <button key={em} style={S.emBtn} onClick={() => rx(msg.messageId, em)}>{em}</button>)}
                          </div>
                        )}

                        <div style={S.bubble(own)}>
                          {msg.replyTo && (
                            <div style={S.quote(own)}>
                              <div style={S.quoteHeader(own)}>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h10a5 5 0 0 1 5 5v2" /><polyline points="7 6 3 10 7 14" /></svg>
                                <span>Replying to {msg.replyTo.sender}</span>
                              </div>
                              <div style={S.quoteText(own)}>{msg.replyTo.type === "FILE" ? "📎 " + msg.replyTo.fileName : msg.replyTo.content}</div>
                            </div>
                          )}

                          {msg.type === "FILE" ? (
                            isImg(msg.fileName) ? <img src={msg.fileUrl} alt={msg.fileName} style={S.imgPrev} onClick={() => window.open(msg.fileUrl, "_blank")} />
                              : isVid(msg.fileName) ? <video src={msg.fileUrl} controls style={S.vidPrev} />
                                : <a href={msg.fileUrl} target="_blank" rel="noopener noreferrer" style={S.docCard(own)}>
                                  <span style={{ fontSize: 18 }}>📄</span>
                                  <div><div style={S.docName(own)}>{msg.fileName}</div><div style={S.docHint(own)}>Click to open</div></div>
                                </a>
                          ) : <div style={S.text}>{msg.content}</div>}

                          <div style={S.meta(own)}>
                            {msg.edited && <span style={{ fontStyle: "italic" }}>edited</span>}
                            {own && msg.status && <span style={S.statusLbl(msg.status)}>{STAT[msg.status]}</span>}
                          </div>
                        </div>

                        {/* Reactions */}
                        {hasRx && (
                          <div style={S.rxStrip(own)}>
                            {Object.entries(msg.reactions).map(([em, u]) => {
                              const a = Array.isArray(u) ? u : Object.values(u || {});
                              return <span key={em} style={S.rxPill(a.includes(name))} onClick={() => rx(msg.messageId, em)} title={a.join(", ")}>{em} {a.length}</span>;
                            })}
                          </div>
                        )}
                      </div>

                      {/* Action buttons on hover */}
                      {isH && (
                        <div style={S.actions}>
                          <button style={S.actBtn} onClick={e => { e.stopPropagation(); setEmoji(emoji === msg.messageId ? null : msg.messageId); }} title="React">😊</button>
                          <button type="button" style={S.actBtn} onClick={e => { e.stopPropagation(); setReply(msg); setHov(null); }} title="Reply">↩️</button>
                          {own && <button style={S.actBtn} onClick={() => startEdit(msg)} title="Edit">✏️</button>}
                          {own && <button style={{ ...S.actBtn, color: "#ef4444" }} onClick={() => del(msg)} title="Delete">🗑️</button>}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {typ && (
                <div style={{ marginBottom: 16 }}>
                  <div style={S.msgLabel(false)}>{typ} is typing</div>
                  <div style={S.row(false)}>
                    <div style={{ ...S.av, width: 34, height: 34, fontSize: 13, background: aC(typ), flexShrink: 0 }}>{ini(typ)}</div>
                    <div style={S.typBubble}>
                      <span style={S.typDot(0)} /><span style={S.typDot(0.2)} /><span style={S.typDot(0.4)} />
                    </div>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {/* Reply/Edit Banner */}
            {(reply || edit) && (
              <div style={S.banner}>
                <div style={S.bannerInner}>
                  <div style={S.bannerAccent} />
                  <div style={{ padding: "4px 0" }}>
                    <div style={S.bannerTitle}>
                      {edit ? "✏️ Editing" : (
                        <>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 6 }}><path d="M3 10h10a5 5 0 0 1 5 5v2" /><polyline points="7 6 3 10 7 14" /></svg>
                          Replying to {reply?.sender || ""}
                        </>
                      )}
                    </div>
                    {!edit && reply && (
                      <div style={S.bannerPreview}>
                        {reply.type === "FILE"
                          ? "📎 " + (reply.fileName || "file")
                          : (reply.content || "(no text)")}
                      </div>
                    )}
                  </div>
                </div>
                <button style={S.bannerX} onClick={() => edit ? cancelEdit() : setReply(null)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
            )}

            {/* Input */}
            <div style={S.inputBar}>
              <button style={S.clipBtn} onClick={() => fileRef.current.click()}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>
              </button>
              <input type="file" ref={fileRef} style={{ display: "none" }} onChange={onFile} />
              <div style={S.inputRing(foc)}>
                <input style={S.inp} placeholder={edit ? "Edit message…" : "Write your message..."} value={input} onChange={onType} onKeyDown={e => e.key === "Enter" && send()} onFocus={() => setFoc(true)} onBlur={() => setFoc(false)} />
              </div>
              <button style={S.sendBtn(!!input.trim())} onClick={send} disabled={!input.trim()}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: edit ? 0 : -2 }}>
                  {edit ? <polyline points="20 6 9 17 4 12" /> : <><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></>}
                </svg>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════
   STYLES — Clean white, purple accents
   Reference-inspired layout
   ═══════════════════════════════════════ */
const S = {
  /* Login */
  loginWrap: {
    height: "100vh", display: "flex", alignItems: "center", justifyContent: "center",
    background: "linear-gradient(-45deg, #e0c3fc, #8ec5fc, #ffecd2, #fcb69f)",
    backgroundSize: "400% 400%",
    animation: "gradient-shift 15s ease infinite",
  },
  loginCard: {
    width: 380, borderRadius: 24, padding: "44px 36px", textAlign: "center",
    background: "rgba(255,255,255,0.92)", backdropFilter: "blur(20px)",
    boxShadow: "0 20px 60px rgba(0,0,0,0.08)",
    animation: "fadeUp 0.5s cubic-bezier(0.22,1,0.36,1)",
  },
  logoIcon: {
    width: 56, height: 56, borderRadius: 16, margin: "0 auto 20px",
    background: "linear-gradient(145deg,#8b5cf6,#7c3aed)",
    display: "flex", alignItems: "center", justifyContent: "center",
    boxShadow: "0 8px 24px rgba(124,58,237,0.3)",
  },
  loginTitle: { fontSize: 26, fontWeight: 800, color: "#1e1b2e", margin: 0, marginBottom: 4 },
  loginSub: { fontSize: 13.5, color: "#6b6580", marginBottom: 28, marginTop: 0 },
  label: { display: "block", fontSize: 10.5, fontWeight: 700, color: "#9490a6", marginBottom: 6, letterSpacing: "0.8px", textTransform: "uppercase", textAlign: "left" },
  loginInput: {
    width: "100%", padding: "13px 16px", border: "2px solid #eee", borderRadius: 12,
    fontSize: 14, fontFamily: "var(--font)", color: "#1e1b2e", background: "#fafafa",
    outline: "none", transition: "all 0.2s", marginBottom: 16,
  },
  loginBtn: {
    width: "100%", padding: "13px", border: "none", borderRadius: 12,
    fontSize: 14.5, fontWeight: 600, fontFamily: "var(--font)",
    background: "linear-gradient(135deg,#8b5cf6,#7c3aed)", color: "#fff",
    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
    boxShadow: "0 4px 16px rgba(124,58,237,0.3)", transition: "transform 0.15s",
  },

  /* Shell — full page */
  shell: {
    height: "100vh", display: "flex", background: "#f5f5f7",
  },

  /* ─── Sidebar ─── */
  sidebar: {
    width: 250, background: "#fff", borderRight: "1px solid #eee",
    display: "flex", flexDirection: "column", flexShrink: 0,
  },
  sidebarTop: {
    padding: "20px 20px 16px", borderBottom: "1px solid #f0f0f0",
  },
  brandRow: { display: "flex", alignItems: "center", gap: 10 },
  brandIcon: {
    width: 32, height: 32, borderRadius: 10,
    background: "linear-gradient(145deg,#8b5cf6,#7c3aed)",
    display: "flex", alignItems: "center", justifyContent: "center",
    boxShadow: "0 3px 10px rgba(124,58,237,0.18)",
  },
  brandText: { fontSize: 17, fontWeight: 700, color: "#1e1b2e" },

  profileArea: {
    padding: "24px 20px 18px", display: "flex", flexDirection: "column", alignItems: "center",
    borderBottom: "1px solid #f0f0f0",
  },
  profileAvBig: { position: "relative", marginBottom: 10 },
  profileOnline: {
    position: "absolute", bottom: 2, right: 2, width: 14, height: 14, borderRadius: "50%",
    background: "#22c55e", border: "3px solid #fff",
  },
  profileDisplayName: { fontSize: 15, fontWeight: 700, color: "#1e1b2e", marginBottom: 4 },
  profileBadge: {
    display: "inline-flex", alignItems: "center", gap: 5,
    fontSize: 11, color: "#22c55e", fontWeight: 500,
    background: "#f0fdf4", padding: "3px 12px", borderRadius: 20,
  },
  badgeDot: { width: 6, height: 6, borderRadius: "50%", background: "#22c55e" },

  sidebarLabel: {
    padding: "14px 20px 8px", fontSize: 10.5, fontWeight: 700, color: "#9490a6",
    textTransform: "uppercase", letterSpacing: "0.8px",
  },
  membersList: { flex: 1, overflowY: "auto", padding: "0 10px" },
  memberRow: {
    display: "flex", alignItems: "center", gap: 10, padding: "8px 10px",
    borderRadius: 10, cursor: "default", transition: "background 0.15s",
    marginBottom: 2,
  },
  memberAvWrap: { position: "relative", flexShrink: 0 },
  onlineDot: {
    position: "absolute", bottom: 0, right: 0, width: 10, height: 10, borderRadius: "50%",
    background: "#22c55e", border: "2px solid #fff",
  },
  memberMeta: { minWidth: 0, flex: 1 },
  memberName: { fontSize: 13, fontWeight: 600, color: "#1e1b2e", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  memberSub: { fontSize: 11, color: "#9490a6", marginTop: 1 },
  noMembers: { fontSize: 12, color: "#9490a6", padding: "20px 10px", textAlign: "center" },
  youTag: { fontSize: 9, color: "#7c3aed", background: "#f5f3ff", padding: "2px 8px", borderRadius: 6, fontWeight: 600, marginLeft: "auto", flexShrink: 0 },

  /* ─── Chat Panel ─── */
  chatPanel: {
    flex: 1, display: "flex", flexDirection: "column",
    background: "#f7f7f9",
    borderLeft: "1px solid #f0f0f0",
  },

  /* Header */
  header: {
    padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between",
    borderBottom: "1px solid #f0f0f0", flexShrink: 0,
  },
  headerLeft: { display: "flex", alignItems: "center", gap: 10 },
  headerTitle: { margin: 0, fontSize: 18, fontWeight: 700, color: "#1e1b2e" },
  headerTabs: { display: "flex", gap: 4, background: "#f5f5f7", borderRadius: 10, padding: 3 },
  tabBtn: {
    padding: "6px 16px", borderRadius: 8, border: "none", background: "transparent",
    fontSize: 12.5, fontWeight: 500, color: "#9490a6", cursor: "pointer", fontFamily: "var(--font)",
    transition: "all 0.15s",
  },
  tabActive: {
    padding: "6px 16px", borderRadius: 8, border: "none",
    background: "#8b5cf6", color: "#fff",
    fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font)",
    boxShadow: "0 2px 8px rgba(139,92,246,0.25)",
  },
  connBadge: { display: "flex", alignItems: "center", gap: 5 },

  /* Participants panel */
  participantsPanel: { flex: 1, padding: "20px 24px", overflowY: "auto" },
  partTitle: { fontSize: 11, fontWeight: 700, color: "#9490a6", textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 14 },
  partRow: { display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid #f8f8f8" },

  /* Avatar */
  av: {
    borderRadius: "50%", fontWeight: 700,
    color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
    userSelect: "none",
  },

  /* Feed */
  feed: { flex: 1, overflowY: "auto", padding: "20px 24px" },
  sysRow: { display: "flex", alignItems: "center", gap: 12, margin: "20px 0", animation: "fadeIn 0.3s" },
  sysLine: { flex: 1, height: 1, background: "#eee" },
  sysLabel: { fontSize: 11, color: "#9490a6", whiteSpace: "nowrap", fontWeight: 500, padding: "3px 12px", background: "#fafafa", borderRadius: 20, border: "1px solid #eee" },

  /* Message label (sender, time) */
  msgLabel: own => ({
    fontSize: 11, color: "#9490a6", fontWeight: 500,
    textAlign: own ? "right" : "left",
    marginBottom: 4,
    paddingLeft: own ? 0 : 46,
    paddingRight: own ? 0 : 0,
  }),

  /* Message row */
  row: own => ({
    display: "flex",
    flexDirection: own ? "row-reverse" : "row",
    alignItems: "flex-end",
    gap: 8,
    position: "relative",
  }),

  /* Bubble column */
  bubbleCol: own => ({
    display: "flex", flexDirection: "column",
    alignItems: own ? "flex-end" : "flex-start",
    maxWidth: "65%", position: "relative",
  }),

  /* Bubble */
  bubble: own => ({
    padding: "10px 16px",
    borderRadius: own ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
    background: own ? "linear-gradient(145deg,#8b5cf6,#7c3aed)" : "#fff",
    border: own ? "none" : "1px solid #e1e4e8",
    color: own ? "#fff" : "#1e1b2e",
    boxShadow: own ? "0 2px 12px rgba(124,58,237,0.18)" : "0 3px 14px rgba(0,0,0,0.03)",
    minWidth: 40,
    lineHeight: 1.5,
  }),
  text: { fontSize: 14, wordBreak: "break-word" },
  quote: own => ({
    padding: "6px 12px", borderRadius: 8, marginBottom: 8,
    background: own ? "rgba(255,255,255,0.15)" : "#f5f5f7",
    borderLeft: `3px solid ${own ? "rgba(255,255,255,0.4)" : "#8b5cf6"}`,
  }),
  quoteHeader: own => ({
    display: "flex", alignItems: "center", gap: 6,
    fontSize: 12, fontWeight: 700,
    color: own ? "rgba(255,255,255,0.95)" : "#8b5cf6",
    marginBottom: 2,
  }),
  quoteText: own => ({
    fontSize: 13, color: own ? "rgba(255,255,255,0.75)" : "#9490a6",
    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%",
  }),
  meta: own => ({
    display: "flex", alignItems: "center", justifyContent: "flex-end",
    gap: 5, marginTop: 3, fontSize: 10,
    color: own ? "rgba(255,255,255,0.5)" : "#bbb",
  }),
  statusLbl: s => ({
    fontWeight: 600,
    color: s === "SEEN" ? "rgba(255,255,255,0.8)" : "inherit",
  }),

  /* Media */
  imgPrev: { maxWidth: "100%", maxHeight: 220, borderRadius: 12, display: "block", cursor: "pointer", marginTop: 4 },
  vidPrev: { maxWidth: "100%", maxHeight: 220, borderRadius: 12, display: "block", marginTop: 4, outline: "none" },
  docCard: own => ({
    display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 10, marginTop: 4,
    background: own ? "rgba(255,255,255,0.1)" : "#fff",
    border: own ? "1px solid rgba(255,255,255,0.15)" : "1px solid #eee",
    textDecoration: "none", color: "inherit", maxWidth: 240,
  }),
  docName: own => ({ fontSize: 12, fontWeight: 600, color: own ? "#ede9fe" : "#1e1b2e" }),
  docHint: own => ({ fontSize: 10, color: own ? "rgba(255,255,255,0.4)" : "#9490a6", marginTop: 1 }),

  /* Actions */
  actions: {
    display: "flex", gap: 2, alignSelf: "center",
    animation: "popIn 0.12s cubic-bezier(0.22,1,0.36,1)",
  },
  actBtn: {
    width: 28, height: 28, borderRadius: 8,
    border: "1px solid #eee", background: "#fff",
    cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: 12, transition: "all 0.1s", color: "#6b6580",
    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
  },

  /* Emoji picker */
  emojiPop: own => ({
    position: "absolute", top: -42, ...(own ? { right: 0 } : { left: 0 }),
    display: "flex", gap: 2, padding: "5px 8px", borderRadius: 14,
    background: "#fff",
    boxShadow: "0 8px 28px rgba(0,0,0,0.1)", border: "1px solid #eee",
    animation: "popIn 0.15s cubic-bezier(0.22,1,0.36,1)", zIndex: 20,
  }),
  emBtn: { background: "none", border: "none", cursor: "pointer", fontSize: 17, padding: "3px 4px", borderRadius: 6 },

  /* Reactions */
  rxStrip: own => ({
    display: "flex", flexWrap: "wrap", gap: 3, marginTop: 4,
    justifyContent: own ? "flex-end" : "flex-start",
  }),
  rxPill: active => ({
    display: "inline-flex", alignItems: "center", gap: 3, padding: "2px 8px", borderRadius: 20,
    fontSize: 12, cursor: "pointer", userSelect: "none",
    background: active ? "#f5f3ff" : "#fafafa",
    border: active ? "1.5px solid #8b5cf6" : "1px solid #eee",
    transition: "all 0.1s",
  }),

  /* Typing */
  typBubble: {
    display: "flex", alignItems: "center", gap: 5, padding: "10px 16px",
    background: "#f5f5f7", borderRadius: "18px 18px 18px 4px",
  },
  typDot: d => ({ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "#8b5cf6", animation: `dotPulse 1.4s ease-in-out ${d}s infinite` }),

  /* Banner */
  banner: {
    padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between",
    background: "#fdfdff", borderTop: "1px solid #f0f0f0",
  },
  bannerInner: { display: "flex", alignItems: "stretch", gap: 14, overflow: "hidden" },
  bannerAccent: { width: 3, borderRadius: 3, background: "#8b5cf6", flexShrink: 0 },
  bannerTitle: { display: "flex", alignItems: "center", fontSize: 13, fontWeight: 700, color: "#8b5cf6", marginBottom: 3 },
  bannerPreview: { fontSize: 13, color: "#9490a6", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 400 },
  bannerX: {
    width: 32, height: 32, borderRadius: 10, background: "#fff", border: "1px solid #eee",
    color: "#9490a6", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
    transition: "all 0.15s", flexShrink: 0,
  },

  /* Input */
  inputBar: {
    padding: "16px 24px", display: "flex", alignItems: "stretch", gap: 12,
    background: "#fff", borderTop: "1px solid #f0f0f0", flexShrink: 0,
  },
  clipBtn: {
    width: 44, borderRadius: 12, border: "1px solid #eee",
    background: "#fdfdff", cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center",
    color: "#9490a6", flexShrink: 0, transition: "all 0.15s",
  },
  inputRing: f => ({
    flex: 1, display: "flex", alignItems: "center",
    border: `1px solid ${f ? "#8b5cf6" : "#e1e4e8"}`,
    borderRadius: 14, background: "#fff",
    transition: "all 0.2s",
    boxShadow: f ? "0 0 0 3px rgba(139,92,246,0.06)" : "0 2px 6px rgba(0,0,0,0.01)",
  }),
  inp: {
    flex: 1, border: "none", background: "transparent", padding: "12px 18px",
    fontSize: 14, fontFamily: "var(--font)", color: "#1e1b2e", outline: "none",
  },
  sendBtn: a => ({
    width: 44, borderRadius: 12, border: "1px solid #f0f0f0",
    background: a ? "#10b981" : "#f5f5f7",
    color: a ? "#fff" : "#ccc", cursor: a ? "pointer" : "default",
    display: "flex", alignItems: "center", justifyContent: "center",
    transition: "all 0.2s", flexShrink: 0,
  }),
};