import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2, MapPin, CheckCircle2 } from 'lucide-react';
import FloorShell from '../components/floor/FloorShell';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useBasket } from '../contexts/BasketContext';
import { useLocationCtx } from '../contexts/LocationContext';
import { useWallet } from '../hooks/useWallet';
import { estimateDelivery } from '../components/floor/FloorRail';
import { naira } from '../lib/geo';
import { useDeliveryZones } from '../hooks/useDeliveryZones';

function friendly(msg: string): string {
  if (msg.includes('NOT_SIGNED_IN')) return 'Please sign out and sign in again with your email and password to pay from your wallet.';
  if (msg.includes('INSUFFICIENT_FUNDS')) return 'Your wallet balance is too low for this basket. Top up and try again.';
  if (msg.includes('OUT_OF_STOCK')) return msg.split('OUT_OF_STOCK:')[1]?.trim() ? `Out of stock: ${msg.split('OUT_OF_STOCK:')[1].trim()}` : 'An item in your basket is out of stock.';
  if (msg.includes('OWN_PRODUCT')) return 'You cannot buy from your own stall.';
  if (msg.includes('ADDRESS_REQUIRED')) return 'Add a delivery address first.';
  if (msg.includes('pay_basket') && msg.includes('not find')) return 'Payments are not set up yet. Run the Market Floor migration in Supabase.';
  return msg || 'Payment failed. Nothing was charged.';
}

export default function BasketPage() {
  const nav = useNavigate();
  const { user } = useAuth();
  const { items, subtotal, setQty, remove, clear } = useBasket();
  const { coords, label } = useLocationCtx();
  const { balance, refresh } = useWallet(user?.id);
  const zones = useDeliveryZones();
  const [address, setAddress] = useState(() => {
    try { return localStorage.getItem('vms-last-address') || ''; } catch { return ''; }
  });
  const [phone, setPhone] = useState(() => {
    try { return localStorage.getItem('vms-last-phone') || ''; } catch { return ''; }
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ total: number; orderId: string } | null>(null);

  useEffect(() => {
    if (!address && label) setAddress(label);
  }, [label]); // eslint-disable-line react-hooks/exhaustive-deps

  const fee = items.length ? estimateDelivery(items, coords, zones) : 0;
  const total = subtotal + fee;
  const short = balance !== null && total > balance;

  const pay = async () => {
    setError('');
    if (!address.trim()) { setError('Add a delivery address first.'); return; }
    setBusy(true);
    try {
      const { data, error: err } = await supabase.rpc('pay_basket', {
        p_items: items.map((i) => ({ product_id: i.productId, qty: i.qty })),
        p_delivery_address: address.trim(),
        p_buyer_lat: coords?.lat ?? null,
        p_buyer_lng: coords?.lng ?? null,
        p_buyer_phone: phone.trim() || null,
      });
      if (err) throw new Error(err.message);
      try { localStorage.setItem('vms-last-address', address.trim()); localStorage.setItem('vms-last-phone', phone.trim()); } catch { /* ignore */ }
      clear();
      refresh();
      setDone({ total: Number(data?.total || total), orderId: (data?.order_ids || [])[0] });
    } catch (e: any) {
      setError(friendly(String(e?.message || e)));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <FloorShell>
        <div className="mf-empty" style={{ paddingTop: 70 }}>
          <CheckCircle2 size={54} color="#2dd4bf" />
          <div style={{ fontSize: 22, fontWeight: 700, color: '#f5f5f4', marginTop: 14 }}>Paid {naira(done.total)}</div>
          <div style={{ marginTop: 6, fontSize: 14, maxWidth: 360, marginInline: 'auto' }}>
            Your money is held safely and is released to the seller when you confirm your order arrived.
          </div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 20, flexWrap: 'wrap' }}>
            {done.orderId && <button className="mf-btn amber" onClick={() => nav(`/delivery/${done.orderId}`)}>Track rider</button>}
            <button className="mf-btn ghost" onClick={() => nav('/')}>Back to the floor</button>
          </div>
        </div>
      </FloorShell>
    );
  }

  return (
    <FloorShell>
      <div style={{ padding: '4px 0 14px' }}>
        <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-.02em' }}>Basket and pay</div>
        <div className="mf-muted" style={{ fontSize: 13 }}>{items.length ? 'Check your items, then pay from your VMS wallet' : 'Your basket is empty'}</div>
      </div>

      {items.length === 0 ? (
        <div className="mf-empty">
          <div>Nothing here yet. Tap + on a post to add it.</div>
          <button className="mf-btn amber" style={{ marginTop: 16 }} onClick={() => nav('/')}>Go to the floor</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, maxWidth: 640, width: '100%' }}>
          <div className="mf-card" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {items.map((i) => (
              <div className="mf-row" key={i.productId}>
                <div className="mf-thumb" style={{ backgroundImage: i.image ? `url(${i.image})` : undefined }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.title}</div>
                  <div className="mf-muted" style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.sellerName}</div>
                  <div className="mf-amber" style={{ fontWeight: 700, fontSize: 13.5 }}>{naira(i.price * i.qty)}</div>
                </div>
                <div className="mf-step">
                  <button onClick={() => setQty(i.productId, i.qty - 1)} aria-label="Less">-</button>
                  <span>{i.qty}</span>
                  <button onClick={() => setQty(i.productId, i.qty + 1)} aria-label="More">+</button>
                </div>
                <button className="mf-iconbtn" style={{ width: 34, height: 34 }} onClick={() => remove(i.productId)} aria-label="Remove"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>

          <div className="mf-card">
            <div className="mf-label" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><MapPin size={12} /> Deliver to</div>
            <input className="mf-input" style={{ marginTop: 8 }} placeholder="House number, street, area" value={address} onChange={(e) => setAddress(e.target.value)} />
            <input className="mf-input" style={{ marginTop: 8 }} placeholder="Phone number for the rider (optional)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            {!coords && <div className="mf-muted" style={{ fontSize: 12, marginTop: 8 }}>Share your location on the floor to get an exact delivery price.</div>}
          </div>

          <div className="mf-card">
            <Line k="Items" v={naira(subtotal)} />
            <Line k="Delivery (estimate)" v={naira(fee)} />
            <div style={{ borderTop: '1px solid var(--mf-line)', margin: '10px 0' }} />
            <Line k="Total" v={naira(total)} bold />
            <Line k="Wallet balance" v={balance === null ? '...' : naira(balance)} muted />
            {short && (
              <div style={{ marginTop: 10, fontSize: 13 }} className="mf-amber">
                You are short by {naira(total - (balance || 0))}.{' '}
                <button style={{ background: 'none', border: 0, color: '#f5a524', textDecoration: 'underline', padding: 0, fontWeight: 700 }} onClick={() => nav('/wallet')}>Top up</button>
              </div>
            )}
            {error && <div style={{ marginTop: 10, fontSize: 13, color: '#f87171' }}>{error}</div>}
            <button className="mf-btn amber" style={{ width: '100%', marginTop: 14, padding: 14 }} disabled={busy || short} onClick={pay}>
              {busy ? 'Paying...' : `Pay ${naira(total)} from wallet`}
            </button>
            <div className="mf-muted" style={{ fontSize: 12, marginTop: 10, lineHeight: 1.4 }}>
              The final delivery price is worked out securely when you pay. Your money is held until you confirm delivery.
            </div>
          </div>
        </div>
      )}
    </FloorShell>
  );
}

function Line({ k, v, bold, muted }: { k: string; v: string; bold?: boolean; muted?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: bold ? 16 : 14, fontWeight: bold ? 700 : 500, color: muted ? '#a1a1aa' : undefined }}>
      <span>{k}</span><span>{v}</span>
    </div>
  );
}
