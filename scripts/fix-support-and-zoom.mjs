// 1) Defines the missing SupportSection in AdminDashboardPage and removes duplicate Support tab lines
// 2) Stops the basket page zooming and overflowing on phones. Safe to run twice.
import fs from 'node:fs';

// ---------- Admin dashboard ----------
const af = 'src/pages/AdminDashboardPage.tsx';
let a = fs.readFileSync(af, 'utf8');
const tabLine = /^[ \t]*\{ id: 'support', label: 'Support', icon: MessageCircle, badge: 0 \},\r?\n/gm;
let seen = 0; a = a.replace(tabLine, (m) => (++seen > 1 ? '' : m));
const renderLine = /^[ \t]*\{activeSection === 'support' && <SupportSection \/>\}\r?\n(\r?\n)?/gm;
seen = 0; a = a.replace(renderLine, (m) => (++seen > 1 ? '' : m));
if (!/function SupportSection\s*\(/.test(a)) {
  a += `

function SupportSection() {
  const navigate = useNavigate();
  const [staff, setStaff] = useState<{ id: string; display_name: string; email: string }[]>([]);
  const [waiting, setWaiting] = useState<number | null>(null);
  useEffect(() => {
    (async () => {
      const s = await supabase.from('users').select('id,display_name,email').eq('is_support', true).order('display_name');
      if (!s.error) setStaff((s.data || []) as any);
      const w = await supabase.from('support_sessions').select('id', { count: 'exact', head: true }).eq('status', 'waiting');
      if (!w.error) setWaiting(w.count ?? 0);
    })();
  }, []);
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 20 };
  const btn: React.CSSProperties = { padding: '10px 16px', borderRadius: 10, border: 'none', background: '#3b82f6', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' };
  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginBottom: 24 }}>Customer Support</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <div style={card}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Chats waiting for a person</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#0f172a', margin: '6px 0 14px' }}>{waiting === null ? '...' : waiting}</div>
          <button style={btn} onClick={() => navigate('/support')}>Open support desk</button>
        </div>
        <div style={card}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Support staff</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#0f172a', margin: '6px 0 14px' }}>{staff.length}</div>
          <button style={btn} onClick={() => navigate('/admin/support-staff')}>Manage staff</button>
        </div>
      </div>
      {staff.length > 0 && (
        <div style={{ ...card, marginTop: 16 }}>
          {staff.map((p) => (
            <div key={p.id} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 14 }}>
              <strong>{p.display_name}</strong> <span style={{ color: '#64748b' }}>{p.email}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
`;
}
if (!/import React\b|import type \{[^}]*CSSProperties/.test(a) && a.includes('React.CSSProperties')) {
  a = a.replace("import { useState, useEffect } from 'react';", "import React, { useState, useEffect } from 'react';");
}
fs.writeFileSync(af, a);
console.log('Admin support section fixed.');

// ---------- Mobile zoom / overflow ----------
const cf = 'src/styles/floor.css';
let c = fs.readFileSync(cf, 'utf8');
if (!c.includes('vms-mobile-fit')) {
  c += `

/* vms-mobile-fit: stop phones zooming into inputs and sliding sideways */
html, body { overflow-x: hidden; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
.mf-input, .mf-input:focus, input, select, textarea { font-size: 16px; }
.mf-card, .mf-row { max-width: 100%; box-sizing: border-box; }
.mf-row > div { min-width: 0; }
`;
  fs.writeFileSync(cf, c);
}
const hf = 'index.html';
let h = fs.readFileSync(hf, 'utf8');
h = h.replace(/<meta name="viewport" content="[^"]*"\s*\/>/, '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover" />');
fs.writeFileSync(hf, h);
console.log('Mobile fit applied.');
