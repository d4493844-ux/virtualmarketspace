import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet, MapPin } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useBasket } from '../../contexts/BasketContext';
import { useLocationCtx } from '../../contexts/LocationContext';
import { useWallet } from '../../hooks/useWallet';
import { naira, haversineKm } from '../../lib/geo';
import { quoteDelivery, heaviest, type ZoneLike } from '../../lib/deliveryPricing';
import { useDeliveryZones } from '../../hooks/useDeliveryZones';

export function estimateDelivery(items: ReturnType<typeof useBasket>['items'], buyer: { lat: number; lng: number } | null, zones: ZoneLike[] = []) {
  const bySeller = new Map<string, typeof items>();
  items.forEach((i) => bySeller.set(i.sellerId, [...(bySeller.get(i.sellerId) || []), i]));
  let total = 0;
  bySeller.forEach((list) => {
    const s = list[0];
    const km = buyer && s.sellerLat !== null && s.sellerLng !== null
      ? haversineKm(buyer, { lat: s.sellerLat, lng: s.sellerLng }) : null;
    total += quoteDelivery(km, heaviest(list.map((l) => l.weightClass)), buyer, zones, haversineKm);
  });
  return total;
}

export function useLastOrder(userId?: string) {
  const [order, setOrder] = useState<any | null>(null);
  useEffect(() => {
    if (!userId) return;
    (async () => {
      const { data: o } = await supabase.from('orders').select('*').eq('buyer_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!o) { setOrder(null); return; }
      const [{ data: p }, { data: s }] = await Promise.all([
        o.product_id ? supabase.from('products').select('title').eq('id', o.product_id).maybeSingle() : Promise.resolve({ data: null } as any),
        supabase.from('users').select('display_name').eq('id', o.seller_id).maybeSingle(),
      ]);
      setOrder({ ...o, productTitle: p?.title, sellerName: s?.display_name });
    })();
  }, [userId]);
  return order;
}

export function orderLine(o: any): string {
  if (o.status === 'delivered') return 'Delivered. Thank you for shopping on VMS.';
  if (o.estimated_delivery) {
    const mins = Math.round((new Date(o.estimated_delivery).getTime() - Date.now()) / 60000);
    if (mins > 0 && (o.status === 'shipped' || o.status === 'assigned')) return `The rider is ${mins} minute${mins === 1 ? '' : 's'} away.`;
  }
  if (o.status === 'shipped' || o.status === 'assigned') return 'The rider is on the way.';
  if (o.status === 'paid') return 'Paid. Waiting for a rider to pick it up.';
  return 'Order placed.';
}

export default function FloorRail() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { items, count, subtotal } = useBasket();
  const { coords } = useLocationCtx();
  const { balance } = useWallet(user?.id);
  const zones = useDeliveryZones();
  const last = useLastOrder(user?.id);
  const fee = items.length ? estimateDelivery(items, coords, zones) : 0;
  const total = subtotal + fee;
  const short = balance !== null && total > balance;

  return (
    <>
      <div className="mf-card">
        <div className="mf-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Wallet size={13} /> VMS wallet</div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{balance === null ? '...' : naira(balance)}</div>
          <button className="mf-btn ghost" style={{ padding: '8px 14px' }} onClick={() => nav('/wallet')}>Top up</button>
        </div>
      </div>

      <div className="mf-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 700 }}>Basket</div>
          <div className="mf-muted" style={{ fontSize: 12.5 }}>{count} item{count === 1 ? '' : 's'}</div>
        </div>
        {items.length === 0 ? (
          <div className="mf-muted" style={{ fontSize: 13, padding: '14px 0 4px' }}>Nothing yet. Tap + on any post to add it.</div>
        ) : (
          <>
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {items.slice(0, 4).map((i) => (
                <div key={i.productId} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.qty} x {i.title}</span>
                  <span className="mf-muted" style={{ flexShrink: 0 }}>{naira(i.price * i.qty)}</span>
                </div>
              ))}
              {items.length > 4 && <div className="mf-muted" style={{ fontSize: 12 }}>and {items.length - 4} more</div>}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--mf-line)', fontSize: 13 }}>
              <span className="mf-muted">With delivery</span>
              <b>{naira(total)}</b>
            </div>
            <button className="mf-btn amber" style={{ width: '100%', marginTop: 12 }} onClick={() => nav('/basket')}>
              {short ? 'Review basket' : 'Pay from wallet'}
            </button>
          </>
        )}
      </div>

      {last && (
        <div className="mf-card">
          <div className="mf-label">Your last order</div>
          <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.4 }}>
            {last.productTitle || 'Your order'}{last.sellerName ? <> from <b>{last.sellerName}</b></> : null}. {orderLine(last)}
          </div>
          <button className="mf-btn ghost" style={{ width: '100%', marginTop: 12 }} onClick={() => nav(`/delivery/${last.id}`)}>
            <MapPin size={15} /> Track rider
          </button>
        </div>
      )}
    </>
  );
}
