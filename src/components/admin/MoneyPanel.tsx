import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type S = Record<string, number>;
const naira = (n: number) => 'N' + Math.round(Number(n || 0)).toLocaleString();
const growth = (now: number, prev: number) => (prev > 0 ? Math.round(((now - prev) / prev) * 100) + '%' : now > 0 ? 'new' : '0%');

export default function MoneyPanel() {
  const [s, setS] = useState<S | null>(null);
  const [err, setErr] = useState('');
  const [at, setAt] = useState<Date | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_platform_stats');
    if (error) { setErr(/permission denied|JWT|not.?signed|not.?admin|401/i.test(error.message) ? 'You are not signed in properly. Sign out, sign in again with your email or Google, then reload this page.' : 'Money numbers could not load: ' + error.message); return; }
    setErr(''); setS(data as S); setAt(new Date());
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, [load]);

  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18 };
  const tile = (label: string, value: string, sub?: string, color = '#0f172a') => (
    <div style={card} key={label}>
      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color, margin: '4px 0' }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: '#94a3b8' }}>{sub}</div>}
    </div>
  );
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
        <h3 style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', margin: 0 }}>Real money</h3>
        <span style={{ fontSize: 12, color: '#94a3b8' }}>{at ? 'Updated ' + at.toLocaleTimeString('en-NG') + ', refreshes every 30s' : ''}</span>
      </div>
      {err && <div style={{ padding: '10px 12px', borderRadius: 10, background: '#fee2e2', color: '#b91c1c', fontSize: 13, marginBottom: 12 }}>{err}</div>}
      {s && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
          {tile('Platform income', naira(s.income_total), 'Verification fees and ads')}
          {tile('Income this month', naira(s.income_month), growth(s.income_month, s.income_last_month) + ' vs last month', '#10b981')}
          {tile('Deposited into wallets', naira(s.deposits_total), naira(s.deposits_month) + ' this month, ' + growth(s.deposits_month, s.deposits_last_month) + ' vs last')}
          {tile('Owed to customers', naira(s.wallet_balances), 'All wallet balances. Keep at least this in Paystack and your bank.', '#f59e0b')}
          {tile('Order value', naira(s.orders_value), Math.round(s.orders_count) + ' paid orders')}
          {tile('Held until delivery', naira(s.escrow_held), 'Paid, not yet delivered')}
          {tile('Withdrawals waiting', naira(s.withdrawals_open_amount), Math.round(s.withdrawals_open_count) + ' requests', '#ef4444')}
        </div>
      )}
    </div>
  );
}
