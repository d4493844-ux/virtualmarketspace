import { useState } from 'react';
import { Store, Bike, User } from 'lucide-react';
import '../styles/floor.css';

export type AccountType = 'buyer' | 'seller' | 'rider';

export const ACCOUNT_TYPES: { type: AccountType; label: string; sub: string; icon: typeof User }[] = [
  { type: 'buyer', label: 'Buyer', sub: 'Browse and shop from sellers near you', icon: User },
  { type: 'seller', label: 'Seller', sub: 'Put your stall on the floor and sell', icon: Store },
  { type: 'rider', label: 'Rider', sub: 'Deliver orders and earn (reviewed by our team)', icon: Bike },
];

export function RoleOptions({ value, onChange }: { value: AccountType; onChange: (t: AccountType) => void }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {ACCOUNT_TYPES.map(({ type, label, sub, icon: Icon }) => {
        const on = value === type;
        return (
          <button key={type} type="button" onClick={() => onChange(type)}
            style={{
              display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', padding: '11px 12px', borderRadius: 14,
              background: on ? 'rgba(245,165,36,0.12)' : '#1a1a1a',
              border: `1.5px solid ${on ? '#f5a524' : 'rgba(255,255,255,0.08)'}`, color: '#f5f5f4',
            }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: on ? '#f5a524' : 'rgba(255,255,255,0.06)', color: on ? '#1a1203' : '#a1a1aa', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={17} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{label}</div>
              <div style={{ fontSize: 12, color: '#a1a1aa' }}>{sub}</div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default function RoleChoiceScreen({ name, onPick }: { name?: string; onPick: (t: AccountType) => Promise<void> }) {
  const [type, setType] = useState<AccountType>('buyer');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="mf-root" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div className="mf-logo-mark" style={{ width: 52, height: 52, borderRadius: 16, fontSize: 15, marginBottom: 18 }}>VMS</div>
        <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-.02em' }}>Welcome{name ? `, ${name.split(' ')[0]}` : ''}</div>
        <div className="mf-muted" style={{ fontSize: 14, margin: '6px 0 18px' }}>How will you use Virtual Market Space? You can add more later.</div>
        <RoleOptions value={type} onChange={setType} />
        {err && <div style={{ color: '#f87171', fontSize: 13, marginTop: 12 }}>{err}</div>}
        <button className="mf-btn amber" style={{ width: '100%', marginTop: 18, padding: 14 }} disabled={busy}
          onClick={async () => { setBusy(true); setErr(''); try { await onPick(type); } catch (e: any) { setErr(e?.message || 'Could not save. Try again.'); } finally { setBusy(false); } }}>
          {busy ? 'Saving...' : 'Continue'}
        </button>
      </div>
    </div>
  );
}
