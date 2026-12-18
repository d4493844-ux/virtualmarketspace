import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Headphones, Search, UserMinus, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

type Person = { id: string; display_name: string; email: string; avatar_url: string | null; is_support?: boolean; is_admin?: boolean };

const C = { bg: '#0b0b0d', panel: '#141417', panel2: '#1b1b1f', line: '#26262b', text: '#f4f4f5', muted: '#a1a1aa', dim: '#71717a', amber: '#f5a524', teal: '#2dd4bf', red: '#f87171' };
const initials = (n?: string | null) => (n || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

export default function AdminSupportStaffPage() {
  const { user } = useAuth();
  const [staff, setStaff] = useState<Person[]>([]);
  const [results, setResults] = useState<Person[]>([]);
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [searching, setSearching] = useState(false);

  const loadStaff = useCallback(async () => {
    const { data, error } = await supabase.from('users').select('id,display_name,email,avatar_url,is_support,is_admin').eq('is_support', true).order('display_name');
    if (error) { setMsg(/is_support/.test(error.message) ? 'Run the support staff migration (20251014000004) in Supabase first.' : error.message); return; }
    setStaff((data || []) as Person[]);
  }, []);

  useEffect(() => { if (user?.is_admin) loadStaff(); }, [user?.is_admin, loadStaff]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setResults([]); return; }
    setSearching(true);
    const h = setTimeout(async () => {
      const safe = t.replace(/[%,()]/g, ' ');
      const { data } = await supabase.from('users').select('id,display_name,email,avatar_url,is_support,is_admin')
        .or(`display_name.ilike.%${safe}%,email.ilike.%${safe}%`).limit(15);
      setResults((data || []) as Person[]);
      setSearching(false);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);

  const setRole = async (p: Person, on: boolean) => {
    setBusyId(p.id);
    setMsg('');
    const { error } = await supabase.rpc('admin_set_support_staff', { p_user: p.id, p_on: on });
    if (error) setMsg(/NOT_ADMIN/.test(error.message) ? 'Only admins can change support staff.' : /function/i.test(error.message) ? 'Run the support staff migration (20251014000004) in Supabase first.' : error.message);
    else {
      setResults((r) => r.map((x) => (x.id === p.id ? { ...x, is_support: on } : x)));
      await loadStaff();
    }
    setBusyId(null);
  };

  if (!user) return null;
  if (!user.is_admin) {
    return (
      <div style={{ minHeight: '100vh', background: C.bg, color: C.text, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
        <div style={{ textAlign: 'center' }}>
          <p style={{ color: C.muted }}>Only admins can manage support staff.</p>
          <Link to="/" style={{ color: C.amber, textDecoration: 'none', fontWeight: 600 }}>Back to VMS</Link>
        </div>
      </div>
    );
  }

  const row = (p: Person, action: 'add' | 'remove') => (
    <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderBottom: `1px solid ${C.line}` }}>
      <div style={{ width: 40, height: 40, borderRadius: 12, background: C.panel2, border: `1px solid ${C.line}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 13, flexShrink: 0 }}>{initials(p.display_name)}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.display_name}</span>
          {p.is_support && action === 'add' && <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(45,212,191,.14)', color: C.teal }}>STAFF</span>}
          {p.is_admin && <span style={{ fontSize: 10.5, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(245,165,36,.15)', color: C.amber }}>ADMIN</span>}
        </div>
        <div style={{ fontSize: 12.5, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.email}</div>
      </div>
      {action === 'add' && !p.is_support && (
        <button disabled={busyId === p.id} onClick={() => setRole(p, true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, border: 0, background: C.amber, color: '#1a1203', fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: busyId === p.id ? 0.6 : 1 }}><UserPlus size={14} /> Make staff</button>
      )}
      {(action === 'remove' || p.is_support) && (
        <button disabled={busyId === p.id} onClick={() => setRole(p, false)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.line}`, background: 'transparent', color: C.red, fontWeight: 700, fontSize: 13, cursor: 'pointer', opacity: busyId === p.id ? 0.6 : 1 }}><UserMinus size={14} /> Remove</button>
      )}
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '22px 16px 60px' }}>
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: C.muted, textDecoration: 'none', fontSize: 14, marginBottom: 16 }}><ArrowLeft size={16} /> Back</Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: C.amber, color: '#1a1203', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Headphones size={20} /></div>
          <h1 style={{ fontSize: 26, margin: 0, letterSpacing: -0.4 }}>Support staff</h1>
        </div>
        <p style={{ color: C.muted, fontSize: 14, lineHeight: '22px', margin: '0 0 22px' }}>
          Staff can open the <Link to="/support" style={{ color: C.teal }}>Support desk</Link>, watch AI chats, take over, reply and resolve. They do not get the rest of admin.
        </p>

        {msg && <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(248,113,113,.12)', border: '1px solid rgba(248,113,113,.3)', color: C.red, fontSize: 13, marginBottom: 16 }}>{msg}</div>}

        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Search size={16} color={C.dim} style={{ position: 'absolute', left: 14, top: 14 }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a user by name or email to add"
            style={{ width: '100%', boxSizing: 'border-box', padding: '12px 14px 12px 40px', borderRadius: 12, border: `1px solid ${C.line}`, background: C.panel, color: C.text, fontSize: 14, outline: 'none' }} />
        </div>
        {q.trim().length >= 2 && (
          <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, marginBottom: 26, overflow: 'hidden' }}>
            {searching && <div style={{ padding: 14, color: C.dim, fontSize: 13 }}>Searching...</div>}
            {!searching && results.length === 0 && <div style={{ padding: 14, color: C.dim, fontSize: 13 }}>No users found. The person must already have a VMS account.</div>}
            {results.map((p) => row(p, 'add'))}
          </div>
        )}

        <div style={{ fontSize: 11, letterSpacing: 1, color: C.dim, fontWeight: 700, margin: '8px 0 10px' }}>CURRENT SUPPORT STAFF ({staff.length})</div>
        <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, overflow: 'hidden' }}>
          {staff.length === 0 && <div style={{ padding: 18, color: C.dim, fontSize: 13 }}>No support staff yet. Search above and tap Make staff.</div>}
          {staff.map((p) => row(p, 'remove'))}
        </div>
      </div>
    </div>
  );
}
