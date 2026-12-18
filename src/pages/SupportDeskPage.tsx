import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, BellOff, Bot, CheckCircle2, Headphones, Hand, RotateCcw, Search, Send, User as UserIcon } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useMediaQuery } from '../hooks/useMediaQuery';

type Session = {
  id: string;
  user_id: string;
  status: 'bot' | 'waiting' | 'active' | 'resolved' | 'closed';
  priority: string;
  topic: string | null;
  needs_human: boolean | null;
  escalation_reason: string | null;
  agent_user_id: string | null;
  created_at: string;
  updated_at: string;
  last_user_message_at: string | null;
  user?: { display_name: string; email: string; avatar_url: string | null; is_seller?: boolean; created_at?: string } | null;
};

type Msg = { id: string; session_id: string; sender_type: 'user' | 'bot' | 'agent' | 'system'; sender_id: string | null; content: string; created_at: string };
type Order = { id: string; status: string; total_amount: number; created_at: string };
type TabId = 'queue' | 'ai' | 'mine' | 'others' | 'done';

const C = { bg: '#0b0b0d', panel: '#141417', panel2: '#1b1b1f', line: '#26262b', text: '#f4f4f5', muted: '#a1a1aa', dim: '#71717a', amber: '#f5a524', teal: '#2dd4bf', red: '#f87171' };

const QUICK = [
  'Hello, thanks for contacting VMS Support. I am looking into this for you now.',
  'Could you share your order number or the email on your account so I can check?',
  'I am sorry for the trouble. Please give me a few minutes to sort this out.',
  'This has been resolved. Is there anything else I can help you with?',
];

const ago = (iso: string) => {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
};

const initials = (n?: string | null) => (n || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

const errText = (e: any) => {
  const m = String(e?.message || e || '');
  if (/ALREADY_TAKEN/.test(m)) return 'Another agent already has this chat.';
  if (/ALREADY_CLOSED/.test(m)) return 'This chat is already closed.';
  if (/NOT_YOUR_CHAT/.test(m)) return 'Take over the chat first to reply.';
  if (/NOT_STAFF/.test(m)) return 'You are not set up as support staff.';
  if (/support_take_over|support_send|function/i.test(m)) return 'Run the support staff migration (20251014000004) in Supabase first.';
  return m || 'Something went wrong.';
};

function beep() {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    const c = new AC();
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = 880;
    g.gain.value = 0.05;
    o.connect(g);
    g.connect(c.destination);
    o.start();
    setTimeout(() => { o.stop(); c.close(); }, 170);
  } catch { /* ignore */ }
}

function renderText(text: string) {
  return text.split('\n').map((line, i, arr) => (
    <span key={i}>
      {line.split(/\*\*(.*?)\*\*/g).map((p, j) => (j % 2 === 1 ? <strong key={j}>{p}</strong> : p))}
      {i < arr.length - 1 && <br />}
    </span>
  ));
}

export default function SupportDeskPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const isDesktop = useMediaQuery('(min-width: 1100px)');
  const isWide = useMediaQuery('(min-width: 760px)');
  const allowed = !!user && ((user as any).is_support || user.is_admin);

  const [sessions, setSessions] = useState<Session[]>([]);
  const [lastMsg, setLastMsg] = useState<Record<string, Msg>>({});
  const [agentNames, setAgentNames] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<TabId>('queue');
  const [q, setQ] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [sound, setSound] = useState(() => { try { return localStorage.getItem('vms-desk-sound') !== 'off'; } catch { return true; } });
  const [loaded, setLoaded] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<string | null>(null);
  const soundRef = useRef(sound);
  const reloadTimer = useRef<any>(null);
  activeRef.current = activeId;
  soundRef.current = sound;

  const loadSessions = useCallback(async () => {
    const { data, error } = await supabase
      .from('support_sessions')
      .select('*, user:users!support_sessions_user_id_fkey(display_name,email,avatar_url,is_seller,created_at)')
      .order('updated_at', { ascending: false })
      .limit(300);
    if (error) { setNotice(errText(error)); setLoaded(true); return; }
    const list = (data || []) as Session[];
    setSessions(list);
    setLoaded(true);

    const ids = list.map((s) => s.id);
    if (ids.length) {
      const { data: ms } = await supabase.from('support_messages').select('*').in('session_id', ids).order('created_at', { ascending: false }).limit(600);
      const map: Record<string, Msg> = {};
      (ms || []).forEach((m: any) => { if (!map[m.session_id]) map[m.session_id] = m as Msg; });
      setLastMsg(map);
    }
    const agentIds = Array.from(new Set(list.map((s) => s.agent_user_id).filter(Boolean))) as string[];
    if (agentIds.length) {
      const { data: us } = await supabase.from('users').select('id,display_name').in('id', agentIds);
      const nm: Record<string, string> = {};
      (us || []).forEach((u: any) => { nm[u.id] = u.display_name; });
      setAgentNames(nm);
    }
  }, []);

  const scheduleReload = useCallback(() => {
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(loadSessions, 350);
  }, [loadSessions]);

  useEffect(() => {
    if (!allowed) return;
    loadSessions();
    const poll = setInterval(loadSessions, 30000);
    const ch = supabase
      .channel('support-desk')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_sessions' }, (p: any) => {
        if (p.eventType === 'UPDATE' && p.new?.status === 'waiting' && p.old?.status !== 'waiting' && soundRef.current) beep();
        scheduleReload();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages' }, (p: any) => {
        const m = p.new as Msg;
        if (m.session_id === activeRef.current) {
          setMessages((prev) => (prev.find((x) => x.id === m.id) ? prev : [...prev, m]));
        }
        if (m.sender_type === 'user' && soundRef.current) beep();
        scheduleReload();
      })
      .subscribe();
    return () => { clearInterval(poll); supabase.removeChannel(ch); clearTimeout(reloadTimer.current); };
  }, [allowed, loadSessions, scheduleReload]);

  const active = useMemo(() => sessions.find((s) => s.id === activeId) || null, [sessions, activeId]);

  useEffect(() => {
    if (!activeId) { setMessages([]); setOrders([]); return; }
    let alive = true;
    (async () => {
      const { data } = await supabase.from('support_messages').select('*').eq('session_id', activeId).order('created_at', { ascending: true });
      if (alive) setMessages((data || []) as Msg[]);
    })();
    return () => { alive = false; };
  }, [activeId]);

  useEffect(() => {
    const uid = active?.user_id;
    if (!uid) return;
    let alive = true;
    (async () => {
      const { data } = await supabase.from('orders').select('id,status,total_amount,created_at').eq('buyer_id', uid).order('created_at', { ascending: false }).limit(5);
      if (alive) setOrders((data || []) as Order[]);
    })();
    return () => { alive = false; };
  }, [active?.user_id]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length, activeId]);

  useEffect(() => {
    const n = sessions.filter((s) => s.status === 'waiting').length;
    document.title = n ? `(${n}) Support desk` : 'Support desk';
    return () => { document.title = 'VMS'; };
  }, [sessions]);

  const myId = user?.id;
  const counts = useMemo(() => ({
    queue: sessions.filter((s) => s.status === 'waiting').length,
    ai: sessions.filter((s) => s.status === 'bot').length,
    mine: sessions.filter((s) => s.status === 'active' && s.agent_user_id === myId).length,
    others: sessions.filter((s) => s.status === 'active' && s.agent_user_id !== myId).length,
    done: sessions.filter((s) => s.status === 'resolved' || s.status === 'closed').length,
  }), [sessions, myId]);

  const visible = useMemo(() => {
    let l = sessions.filter((s) => {
      if (tab === 'queue') return s.status === 'waiting';
      if (tab === 'ai') return s.status === 'bot';
      if (tab === 'mine') return s.status === 'active' && s.agent_user_id === myId;
      if (tab === 'others') return s.status === 'active' && s.agent_user_id !== myId;
      return s.status === 'resolved' || s.status === 'closed';
    });
    const t = q.trim().toLowerCase();
    if (t) l = l.filter((s) => (s.user?.display_name || '').toLowerCase().includes(t) || (s.user?.email || '').toLowerCase().includes(t));
    if (tab === 'queue') l = [...l].sort((a, b) => (a.priority === 'urgent' ? -1 : 0) - (b.priority === 'urgent' ? -1 : 0) || new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime());
    return l;
  }, [sessions, tab, q, myId]);

  const run = async (fn: () => Promise<any>) => {
    setBusy(true);
    setNotice('');
    try {
      const r = await fn();
      if (r?.error) throw r.error;
      await loadSessions();
      if (activeRef.current) {
        const { data } = await supabase.from('support_messages').select('*').eq('session_id', activeRef.current).order('created_at', { ascending: true });
        setMessages((data || []) as Msg[]);
      }
    } catch (e) {
      setNotice(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const takeOver = () => active && run(() => supabase.rpc('support_take_over', { p_session: active.id }));
  const handBack = () => active && run(() => supabase.rpc('support_hand_back', { p_session: active.id }));
  const resolve = () => active && run(() => supabase.rpc('support_resolve', { p_session: active.id }));
  const send = async (text?: string) => {
    const t = (text ?? input).trim();
    if (!t || !active) return;
    setInput('');
    await run(() => supabase.rpc('support_send', { p_session: active.id, p_text: t }));
  };

  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    try { localStorage.setItem('vms-desk-sound', v ? 'on' : 'off'); } catch { /* ignore */ }
    if (v) beep();
  };

  if (!user) return null;
  if (!allowed) {
    return (
      <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
        <div style={{ maxWidth: 380, textAlign: 'center' }}>
          <Headphones size={34} color={C.amber} />
          <h1 style={{ fontSize: 22, margin: '12px 0 6px' }}>Support desk</h1>
          <p style={{ color: C.muted, fontSize: 14, lineHeight: '22px' }}>This page is for VMS support staff. Ask an admin to give your account support access.</p>
          <Link to="/" style={{ color: C.amber, fontWeight: 600, textDecoration: 'none' }}>Back to VMS</Link>
        </div>
      </div>
    );
  }

  const mine = !!active && active.status === 'active' && (active.agent_user_id === myId || user.is_admin);
  const showList = isWide || !activeId;
  const showChat = isWide || !!activeId;

  const tabs: { id: TabId; label: string }[] = [
    { id: 'queue', label: 'Needs a person' },
    { id: 'ai', label: 'AI handling' },
    { id: 'mine', label: 'Mine' },
    { id: 'others', label: 'Others' },
    { id: 'done', label: 'Resolved' },
  ];

  const badge = (s: Session) => {
    if (s.status === 'waiting') return { t: s.priority === 'urgent' ? 'URGENT' : 'WAITING', bg: s.priority === 'urgent' ? 'rgba(248,113,113,.15)' : 'rgba(245,165,36,.15)', c: s.priority === 'urgent' ? C.red : C.amber };
    if (s.status === 'bot') return { t: 'AI', bg: 'rgba(45,212,191,.14)', c: C.teal };
    if (s.status === 'active') return { t: (s.agent_user_id === myId ? 'YOU' : (agentNames[s.agent_user_id || ''] || 'AGENT')).toUpperCase().slice(0, 12), bg: 'rgba(255,255,255,.08)', c: C.text };
    return { t: 'DONE', bg: 'rgba(255,255,255,.06)', c: C.dim };
  };

  const btn = (primary = false): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.6 : 1,
    border: primary ? 0 : `1px solid ${C.line}`, background: primary ? C.amber : 'transparent', color: primary ? '#1a1203' : C.text,
  });

  return (
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: C.bg, color: C.text, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: `1px solid ${C.line}`, background: C.panel }}>
        <button onClick={() => nav('/')} aria-label="Back" style={{ background: 'none', border: 0, color: C.muted, display: 'flex' }}><ArrowLeft size={18} /></button>
        <div style={{ width: 32, height: 32, borderRadius: 10, background: C.amber, color: '#1a1203', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12 }}>VMS</div>
        <div style={{ fontWeight: 700, fontSize: 16 }}>Support desk</div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {counts.queue > 0 && <span style={{ background: C.amber, color: '#1a1203', borderRadius: 20, padding: '3px 10px', fontSize: 12, fontWeight: 800 }}>{counts.queue} waiting</span>}
          <button onClick={toggleSound} aria-label="Toggle alert sound" style={{ background: 'none', border: 0, color: sound ? C.amber : C.dim, display: 'flex' }}>{sound ? <Bell size={18} /> : <BellOff size={18} />}</button>
        </div>
      </header>

      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: isDesktop ? '340px 1fr 300px' : isWide ? '320px 1fr' : '1fr' }}>
        {showList && (
          <aside style={{ borderRight: `1px solid ${C.line}`, display: 'flex', flexDirection: 'column', minHeight: 0, background: C.panel }}>
            <div style={{ padding: 12 }}>
              <div style={{ position: 'relative' }}>
                <Search size={15} color={C.dim} style={{ position: 'absolute', left: 12, top: 12 }} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px 10px 34px', borderRadius: 10, border: `1px solid ${C.line}`, background: C.bg, color: C.text, fontSize: 14, outline: 'none' }} />
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 10, overflowX: 'auto' }}>
                {tabs.map((t) => (
                  <button key={t.id} onClick={() => setTab(t.id)}
                    style={{ whiteSpace: 'nowrap', padding: '7px 11px', borderRadius: 20, fontSize: 12.5, fontWeight: 700, border: 0, cursor: 'pointer', background: tab === t.id ? C.amber : C.panel2, color: tab === t.id ? '#1a1203' : C.muted }}>
                    {t.label} <span style={{ opacity: 0.75 }}>{counts[t.id]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {!loaded && <div style={{ padding: 20, color: C.dim, fontSize: 13 }}>Loading chats...</div>}
              {loaded && visible.length === 0 && <div style={{ padding: 24, color: C.dim, fontSize: 13, textAlign: 'center' }}>Nothing here right now.</div>}
              {visible.map((s) => {
                const b = badge(s);
                const lm = lastMsg[s.id];
                return (
                  <button key={s.id} onClick={() => setActiveId(s.id)}
                    style={{ display: 'flex', gap: 10, width: '100%', textAlign: 'left', padding: '12px 14px', border: 0, borderBottom: `1px solid ${C.line}`, cursor: 'pointer', background: s.id === activeId ? C.panel2 : 'transparent', color: C.text }}>
                    <div style={{ width: 38, height: 38, borderRadius: 12, background: C.panel2, border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{initials(s.user?.display_name)}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.user?.display_name || 'Customer'}</span>
                        <span style={{ marginLeft: 'auto', fontSize: 11.5, color: C.dim }}>{ago(s.updated_at)}</span>
                      </div>
                      <div style={{ fontSize: 12.5, color: C.muted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: '2px 0 5px' }}>
                        {lm ? `${lm.sender_type === 'user' ? '' : lm.sender_type === 'bot' ? 'AI: ' : lm.sender_type === 'agent' ? 'Agent: ' : ''}${lm.content.replace(/\*\*/g, '')}` : 'No messages yet'}
                      </div>
                      <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: b.bg, color: b.c }}>{b.t}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {showChat && (
          <section style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
            {!active ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.dim, textAlign: 'center', padding: 24 }}>
                <div>
                  <Headphones size={32} color={C.amber} />
                  <div style={{ marginTop: 10, fontSize: 15, color: C.muted }}>Pick a chat to read it. You can watch the AI at work and take over any time.</div>
                </div>
              </div>
            ) : (
              <>
                <div style={{ padding: '12px 16px', borderBottom: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {!isWide && <button onClick={() => setActiveId(null)} aria-label="Back to list" style={{ background: 'none', border: 0, color: C.muted, display: 'flex' }}><ArrowLeft size={18} /></button>}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{active.user?.display_name || 'Customer'}</div>
                    <div style={{ fontSize: 12, color: C.dim }}>
                      {active.status === 'bot' ? 'Handled by the AI assistant' : active.status === 'waiting' ? `Waiting for a person since ${ago(active.updated_at)}` : active.status === 'active' ? `With ${active.agent_user_id === myId ? 'you' : agentNames[active.agent_user_id || ''] || 'an agent'}` : 'Resolved'}
                    </div>
                  </div>
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(active.status === 'bot' || active.status === 'waiting' || (active.status === 'active' && !mine)) && (
                      <button style={btn(true)} disabled={busy} onClick={takeOver}><Hand size={14} /> {active.status === 'active' ? 'Take over' : 'Take over chat'}</button>
                    )}
                    {mine && <button style={btn()} disabled={busy} onClick={handBack}><RotateCcw size={14} /> Hand back to AI</button>}
                    {(active.status === 'bot' || active.status === 'waiting' || active.status === 'active') && <button style={btn()} disabled={busy} onClick={resolve}><CheckCircle2 size={14} /> Resolve</button>}
                  </div>
                </div>
                {active.needs_human && active.escalation_reason && active.status === 'waiting' && (
                  <div style={{ margin: '10px 16px 0', padding: '9px 12px', borderRadius: 10, background: 'rgba(245,165,36,.12)', border: '1px solid rgba(245,165,36,.3)', color: C.amber, fontSize: 13 }}>Why it came to you: {active.escalation_reason}</div>
                )}
                {notice && <div style={{ margin: '10px 16px 0', padding: '9px 12px', borderRadius: 10, background: 'rgba(248,113,113,.12)', border: '1px solid rgba(248,113,113,.3)', color: C.red, fontSize: 13 }}>{notice}</div>}

                <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {messages.map((m) => {
                    if (m.sender_type === 'system') {
                      return <div key={m.id} style={{ alignSelf: 'center', maxWidth: '85%', textAlign: 'center', fontSize: 12, color: C.dim, background: C.panel, border: `1px solid ${C.line}`, padding: '6px 12px', borderRadius: 20 }}>{renderText(m.content)}</div>;
                    }
                    const isUser = m.sender_type === 'user';
                    const isBot = m.sender_type === 'bot';
                    return (
                      <div key={m.id} style={{ alignSelf: isUser ? 'flex-start' : 'flex-end', maxWidth: '78%' }}>
                        <div style={{ fontSize: 11, color: C.dim, margin: '0 6px 3px', textAlign: isUser ? 'left' : 'right', display: 'flex', gap: 5, justifyContent: isUser ? 'flex-start' : 'flex-end', alignItems: 'center' }}>
                          {isBot ? <><Bot size={11} color={C.teal} /> AI assistant</> : isUser ? <><UserIcon size={11} /> {active.user?.display_name || 'Customer'}</> : <><Headphones size={11} color={C.amber} /> {m.sender_id === myId ? 'You' : agentNames[m.sender_id || ''] || 'Agent'}</>}
                          <span>{ago(m.created_at)}</span>
                        </div>
                        <div style={{ padding: '10px 13px', borderRadius: 14, fontSize: 14, lineHeight: '21px', background: isUser ? C.panel2 : isBot ? 'rgba(45,212,191,.12)' : C.amber, color: isUser || isBot ? C.text : '#1a1203', border: isBot ? '1px solid rgba(45,212,191,.28)' : isUser ? `1px solid ${C.line}` : 0, wordBreak: 'break-word' }}>
                          {renderText(m.content)}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {active.status === 'resolved' || active.status === 'closed' ? (
                  <div style={{ padding: 14, borderTop: `1px solid ${C.line}`, color: C.dim, fontSize: 13, textAlign: 'center' }}>This chat is resolved.</div>
                ) : mine ? (
                  <div style={{ borderTop: `1px solid ${C.line}`, padding: 12, background: C.panel }}>
                    <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginBottom: 8 }}>
                      {QUICK.map((t, i) => (
                        <button key={i} onClick={() => setInput(t)} style={{ whiteSpace: 'nowrap', padding: '6px 11px', borderRadius: 20, border: `1px solid ${C.line}`, background: C.panel2, color: C.muted, fontSize: 12, cursor: 'pointer' }}>{t.length > 34 ? t.slice(0, 34) + '...' : t}</button>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} placeholder="Type your reply"
                        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                        style={{ flex: 1, resize: 'none', padding: '11px 13px', borderRadius: 12, border: `1px solid ${C.line}`, background: C.bg, color: C.text, fontSize: 14, outline: 'none', fontFamily: 'inherit', maxHeight: 120 }} />
                      <button onClick={() => send()} disabled={busy || !input.trim()} aria-label="Send"
                        style={{ width: 46, borderRadius: 12, border: 0, background: C.amber, color: '#1a1203', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: busy || !input.trim() ? 0.5 : 1, cursor: 'pointer' }}><Send size={17} /></button>
                    </div>
                  </div>
                ) : (
                  <div style={{ borderTop: `1px solid ${C.line}`, padding: 14, background: C.panel, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13, color: C.muted, flex: 1, minWidth: 200 }}>
                      {active.status === 'bot' ? 'You are watching the AI assistant. Take over when you want to reply as a person.' : active.status === 'waiting' ? 'This customer is waiting for a person.' : 'Another agent has this chat.'}
                    </span>
                    <button style={btn(true)} disabled={busy} onClick={takeOver}><Hand size={14} /> Take over chat</button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {isDesktop && (
          <aside style={{ borderLeft: `1px solid ${C.line}`, background: C.panel, padding: 16, overflowY: 'auto' }}>
            {active ? (
              <>
                <div style={{ fontSize: 11, letterSpacing: 1, color: C.dim, fontWeight: 700, marginBottom: 10 }}>CUSTOMER</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <div style={{ width: 44, height: 44, borderRadius: 14, background: C.panel2, border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{initials(active.user?.display_name)}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700 }}>{active.user?.display_name}</div>
                    <div style={{ fontSize: 12, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis' }}>{active.user?.email}</div>
                  </div>
                </div>
                <div style={{ fontSize: 13, color: C.muted, lineHeight: '22px' }}>
                  <div>Account: {active.user?.is_seller ? 'Seller' : 'Buyer'}</div>
                  {active.user?.created_at && <div>Joined: {new Date(active.user.created_at).toLocaleDateString()}</div>}
                  <div>Chat started: {new Date(active.created_at).toLocaleString()}</div>
                </div>
                <div style={{ fontSize: 11, letterSpacing: 1, color: C.dim, fontWeight: 700, margin: '20px 0 10px' }}>RECENT ORDERS</div>
                {orders.length === 0 && <div style={{ fontSize: 13, color: C.dim }}>No orders as a buyer.</div>}
                {orders.map((o) => (
                  <div key={o.id} style={{ padding: '10px 12px', borderRadius: 12, background: C.panel2, border: `1px solid ${C.line}`, marginBottom: 8, fontSize: 13 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>N{Number(o.total_amount || 0).toLocaleString()}</strong><span style={{ color: C.amber, textTransform: 'capitalize' }}>{o.status}</span></div>
                    <div style={{ color: C.dim, fontSize: 11.5, marginTop: 2 }}>#{o.id.slice(0, 8)} on {new Date(o.created_at).toLocaleDateString()}</div>
                  </div>
                ))}
              </>
            ) : <div style={{ color: C.dim, fontSize: 13 }}>Customer details appear here.</div>}
          </aside>
        )}
      </div>
    </div>
  );
}
