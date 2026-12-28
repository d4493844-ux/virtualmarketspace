import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

type W = {
  id: string; user_id: string; amount: number; charge_applied: number | null; bank_name: string; account_number: string;
  account_name: string; status: string; reference: string | null; created_at: string; processed_at: string | null;
  failure_reason: string | null; paystack_transfer_code: string | null;
  users?: { display_name: string; email: string } | null;
};

const naira = (n: number) => 'N' + Number(n || 0).toLocaleString();
const tone: Record<string, { bg: string; fg: string }> = {
  pending: { bg: '#fef3c7', fg: '#92400e' }, processing: { bg: '#dbeafe', fg: '#1d4ed8' },
  completed: { bg: '#d1fae5', fg: '#047857' }, failed: { bg: '#fee2e2', fg: '#b91c1c' },
};

export default function WithdrawalsSection() {
  const [rows, setRows] = useState<W[]>([]);
  const [filter, setFilter] = useState<'open' | 'completed' | 'failed' | 'all'>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('bank_withdrawals')
      .select('*, users(display_name, email)').order('created_at', { ascending: false }).limit(200);
    if (error) setMsg(error.message); else setRows((data || []) as any);
    setLoading(false);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);

  const act = async (id: string, kind: 'paid' | 'reject') => {
    if (kind === 'paid' && !confirm('Confirm you have already sent this money to the customer\'s bank account?')) return;
    let reason = '';
    if (kind === 'reject') {
      const r = prompt('Reason for rejecting (the customer is refunded in full):', 'Rejected by admin');
      if (r === null) return;
      reason = r;
    }
    setBusy(id); setMsg('');
    const { error } = kind === 'paid'
      ? await supabase.rpc('admin_withdrawal_mark_paid', { p_id: id })
      : await supabase.rpc('admin_withdrawal_reject', { p_id: id, p_reason: reason });
    if (error) setMsg(/function/i.test(error.message) ? 'Run the payout SQL in Supabase first.' : error.message);
    setBusy(null); load();
  };

  const retry = async (id: string) => {
    setBusy(id); setMsg('');
    const { data, error } = await supabase.functions.invoke('withdraw-payout', { body: { id } });
    if (error || !(data as any)?.ok) setMsg('Automatic payout did not go through: ' + ((data as any)?.error || error?.message || 'unknown') + '. You can pay it by hand.');
    setBusy(null); load();
  };

  const shown = rows.filter((r) => filter === 'all' ? true : filter === 'open' ? ['pending', 'processing'].includes(r.status) : r.status === filter);
  const openRows = rows.filter((r) => ['pending', 'processing'].includes(r.status));
  const openSum = openRows.reduce((s, r) => s + Number(r.amount), 0);
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 };
  const btn = (bg: string, fg: string): React.CSSProperties => ({ padding: '8px 12px', borderRadius: 9, border: 'none', background: bg, color: fg, fontWeight: 700, fontSize: 12, cursor: 'pointer' });

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>Withdrawals</h2>
      <p style={{ color: '#64748b', fontSize: 13, margin: '0 0 18px' }}>
        {openRows.length} waiting, {naira(openSum)} to pay out. Payouts go to the customer's bank automatically. Anything shown as Pending needs you.
      </p>
      {msg && <div style={{ padding: '10px 12px', borderRadius: 10, background: '#fee2e2', color: '#b91c1c', fontSize: 13, marginBottom: 14 }}>{msg}</div>}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {(['open', 'completed', 'failed', 'all'] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} style={{ ...btn(filter === f ? '#3b82f6' : '#f1f5f9', filter === f ? '#fff' : '#475569'), textTransform: 'capitalize' }}>{f === 'open' ? 'Needs action' : f}</button>
        ))}
      </div>
      {loading ? <div style={{ color: '#94a3b8' }}>Loading...</div> : shown.length === 0 ? <div style={{ ...card, color: '#94a3b8', fontSize: 14 }}>Nothing here.</div> : (
        <div style={{ display: 'grid', gap: 12 }}>
          {shown.map((r) => {
            const t = tone[r.status] || tone.pending;
            return (
              <div key={r.id} style={card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, color: '#0f172a', fontSize: 16 }}>{naira(r.amount)} <span style={{ fontWeight: 600, fontSize: 12, color: '#94a3b8' }}>fee {naira(Number(r.charge_applied || 0))}</span></div>
                    <div style={{ fontSize: 13, color: '#334155', marginTop: 4 }}>{r.users?.display_name || 'User'} <span style={{ color: '#94a3b8' }}>{r.users?.email}</span></div>
                    <div style={{ fontSize: 13, color: '#334155', marginTop: 4 }}>
                      {r.bank_name} <strong>{r.account_number}</strong> {r.account_name}
                    </div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>{new Date(r.created_at).toLocaleString('en-NG')}</div>
                    {r.failure_reason && <div style={{ fontSize: 12, color: '#b91c1c', marginTop: 6 }}>{r.failure_reason}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ background: t.bg, color: t.fg, fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 8, textTransform: 'uppercase' }}>{r.status}</span>
                  </div>
                </div>
                {['pending', 'processing'].includes(r.status) && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                    {r.status === 'pending' && <button disabled={busy === r.id} onClick={() => retry(r.id)} style={btn('#3b82f6', '#fff')}>Pay automatically</button>}
                    <button disabled={busy === r.id} onClick={() => navigator.clipboard?.writeText(r.account_number)} style={btn('#f1f5f9', '#475569')}>Copy account number</button>
                    <button disabled={busy === r.id} onClick={() => act(r.id, 'paid')} style={btn('#10b981', '#fff')}>Mark paid</button>
                    <button disabled={busy === r.id} onClick={() => act(r.id, 'reject')} style={btn('#fee2e2', '#b91c1c')}>Reject and refund</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
