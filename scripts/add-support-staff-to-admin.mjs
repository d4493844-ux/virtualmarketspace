// Puts "make support staff" directly in the admin dashboard (Users tab and Support tab). Safe to run twice.
import fs from 'node:fs';
const f = 'src/pages/AdminDashboardPage.tsx';
let a = fs.readFileSync(f, 'utf8');
let changed = 0;
const must = (ok, msg) => { if (!ok) { console.error('Could not patch: ' + msg + '. Tell Claude.'); process.exit(1); } };

// 1. type
if (!a.includes('is_support?: boolean')) {
  must(a.includes('is_rider?: boolean;'), 'UserRecord type');
  a = a.replace('is_rider?: boolean;', 'is_rider?: boolean; is_support?: boolean;'); changed++;
}

// 2. action handler
if (!a.includes("'make_support'")) {
  const anchor = "    await supabase.from('users').update(updates).eq('id', userId);";
  must(a.includes(anchor), 'handleUserAction');
  a = a.replace(anchor, `    if (action === 'make_support' || action === 'remove_support') {
      const { error } = await supabase.rpc('admin_set_support_staff', { p_user: userId, p_on: action === 'make_support' });
      if (error) { showToast(/function/i.test(error.message) ? 'Run the support staff SQL in Supabase first' : error.message); setActionLoading(null); return; }
      showToast(action === 'make_support' ? 'User is now support staff' : 'Support access removed');
      setActionLoading(null);
      loadAllData();
      return;
    }
${anchor}`); changed++;
}

// 3. badge
if (!a.includes('{u.is_support && <span')) {
  const badgeAnchor = /(\{u\.is_rider && <span[^\n]*RIDER<\/span>\})/;
  must(badgeAnchor.test(a), 'rider badge');
  a = a.replace(badgeAnchor, `$1
                      {u.is_support && <span style={{ background: '#ccfbf1', color: '#0f766e', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 6 }}>SUPPORT</span>}`); changed++;
}

// 4. button in the users row (text button so it is easy to find)
if (!a.includes("'remove_support' : 'make_support'")) {
  const btnAnchor = /(\s*)<button onClick=\{\(\) => handleUserAction\(u\.id, u\.is_rider \? 'remove_rider' : 'make_rider'\)\}/;
  must(btnAnchor.test(a), 'rider button');
  a = a.replace(btnAnchor, `$1<button onClick={() => handleUserAction(u.id, u.is_support ? 'remove_support' : 'make_support')} disabled={actionLoading === u.id} title={u.is_support ? 'Remove support staff access' : 'Make support staff'}
                      style={{ height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid #e2e8f0', background: u.is_support ? '#ccfbf1' : '#f1f5f9', color: u.is_support ? '#0f766e' : '#475569', fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', opacity: actionLoading === u.id ? 0.5 : 1 }}>
                      {u.is_support ? 'Remove support' : 'Make support'}
                    </button>$&`); changed++;
}

// 5. replace the Support tab body with a full staff manager
const marker = 'function SupportSection()';
const start = a.indexOf(marker);
must(start >= 0, 'SupportSection');
if (!a.includes('vms-support-manager')) {
  const rest = a.slice(start + marker.length);
  const m = rest.search(/\n(?:export default |function |const [A-Z]\w* = )/);
  const end = m === -1 ? a.length : start + marker.length + m + 1;
  const section = `function SupportSection() {
  // vms-support-manager
  const navigate = useNavigate();
  type P = { id: string; display_name: string; email: string; is_support?: boolean; is_admin?: boolean };
  const [staff, setStaff] = useState<P[]>([]);
  const [results, setResults] = useState<P[]>([]);
  const [q, setQ] = useState('');
  const [waiting, setWaiting] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const loadStaff = async () => {
    const s = await supabase.from('users').select('id,display_name,email,is_support,is_admin').eq('is_support', true).order('display_name');
    if (s.error) { setMsg(/is_support/.test(s.error.message) ? 'Run the support staff SQL in Supabase first.' : s.error.message); return; }
    setStaff((s.data || []) as P[]);
    const w = await supabase.from('support_sessions').select('id', { count: 'exact', head: true }).eq('status', 'waiting');
    if (!w.error) setWaiting(w.count ?? 0);
  };
  useEffect(() => { loadStaff(); }, []);
  useEffect(() => {
    const t = q.trim().replace(/[%,()]/g, ' ');
    if (t.length < 2) { setResults([]); return; }
    const h = setTimeout(async () => {
      const r = await supabase.from('users').select('id,display_name,email,is_support,is_admin').or('display_name.ilike.%' + t + '%,email.ilike.%' + t + '%').limit(15);
      setResults((r.data || []) as P[]);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const setRole = async (p: P, on: boolean) => {
    setBusy(p.id); setMsg('');
    const { error } = await supabase.rpc('admin_set_support_staff', { p_user: p.id, p_on: on });
    if (error) setMsg(/function/i.test(error.message) ? 'Run the support staff SQL in Supabase first.' : error.message);
    else { setResults((r) => r.map((x) => (x.id === p.id ? { ...x, is_support: on } : x))); await loadStaff(); }
    setBusy(null);
  };

  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 };
  const btn: React.CSSProperties = { padding: '10px 16px', borderRadius: 10, border: 'none', background: '#3b82f6', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' };
  const row = (p: P) => (
    <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>{p.display_name} {p.is_support && <span style={{ background: '#ccfbf1', color: '#0f766e', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 6 }}>SUPPORT</span>}</div>
        <div style={{ fontSize: 12, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.email}</div>
      </div>
      <button disabled={busy === p.id} onClick={() => setRole(p, !p.is_support)}
        style={{ ...btn, background: p.is_support ? '#fee2e2' : '#3b82f6', color: p.is_support ? '#b91c1c' : '#fff', opacity: busy === p.id ? 0.5 : 1 }}>
        {p.is_support ? 'Remove' : 'Make support staff'}
      </button>
    </div>
  );

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginBottom: 24 }}>Customer Support</h2>
      {msg && <div style={{ padding: '10px 12px', borderRadius: 10, background: '#fee2e2', color: '#b91c1c', fontSize: 13, marginBottom: 16 }}>{msg}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 16 }}>
        <div style={card}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Chats waiting for a person</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#0f172a', margin: '6px 0 14px' }}>{waiting === null ? '...' : waiting}</div>
          <button style={btn} onClick={() => navigate('/support')}>Open support desk</button>
        </div>
        <div style={card}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Support staff</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#0f172a', margin: '6px 0 14px' }}>{staff.length}</div>
          <div style={{ fontSize: 12, color: '#64748b' }}>Staff open the desk at /support</div>
        </div>
      </div>
      <div style={{ ...card, marginBottom: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 10 }}>Add support staff</div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a user by name or email"
          style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 14, outline: 'none' }} />
        {q.trim().length >= 2 && (results.length === 0
          ? <div style={{ padding: '12px 0', color: '#94a3b8', fontSize: 13 }}>No users found. The person must already have a VMS account.</div>
          : <div style={{ marginTop: 6 }}>{results.map(row)}</div>)}
      </div>
      <div style={card}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>Current support staff</div>
        {staff.length === 0 ? <div style={{ padding: '12px 0', color: '#94a3b8', fontSize: 13 }}>No support staff yet. Search above and tap Make support staff.</div> : staff.map(row)}
      </div>
    </div>
  );
}
`;
  a = a.slice(0, start) + section + a.slice(end); changed++;
}
if (!/import React\b/.test(a) && a.includes('React.CSSProperties')) {
  a = a.replace("import { useState, useEffect } from 'react';", "import React, { useState, useEffect } from 'react';");
}
fs.writeFileSync(f, a);
console.log(changed ? 'Support staff controls added to the admin dashboard.' : 'Already applied.');
