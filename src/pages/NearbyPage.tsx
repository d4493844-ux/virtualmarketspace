import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, MessageCircle, Store } from 'lucide-react';
import FloorShell from '../components/floor/FloorShell';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLocationCtx } from '../contexts/LocationContext';
import { distanceBetween, formatDistance, initials } from '../lib/geo';

export default function NearbyPage() {
  const nav = useNavigate();
  const { user, refreshUser } = useAuth();
  const { coords, label, radius, request, status } = useLocationCtx();
  const [sellers, setSellers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('users').select('*').eq('is_seller', true).limit(200);
      setSellers(data || []);
      setLoading(false);
    })();
  }, []);

  const withKm = sellers
    .filter((s) => s.id !== user?.id)
    .map((s) => ({ ...s, km: distanceBetween(coords, s) }))
    .sort((a, b) => (a.km === null ? 1 : b.km === null ? -1 : a.km - b.km));
  const near = withKm.filter((s) => s.km !== null && s.km <= radius);
  const rest = withKm.filter((s) => !(s.km !== null && s.km <= radius));

  const pinStall = async () => {
    if (!user || !coords) { request(); setMsg('Share your location first, then tap again.'); return; }
    const { error } = await supabase.from('users').update({ latitude: coords.lat, longitude: coords.lng, location_label: label || null }).eq('id', user.id);
    if (error) { setMsg('Could not save your stall location. Run the Market Floor migration first.'); return; }
    await refreshUser();
    setMsg('Your stall is now on the map. Buyers nearby will see you first.');
  };

  const Row = ({ s }: { s: any }) => (
    <div className="mf-card" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
      <div className="mf-avatar" style={{ width: 46, height: 46 }}>{s.avatar_url ? <img src={s.avatar_url} alt="" /> : initials(s.display_name)}</div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.display_name}</div>
        <div className="mf-teal" style={{ fontSize: 12.5 }}>
          {formatDistance(s.km)}{s.location_label || s.location ? ` · ${s.location_label || s.location}` : ''}
        </div>
        {s.business_type && <div className="mf-muted" style={{ fontSize: 12 }}>{s.business_type}</div>}
      </div>
      <button className="mf-iconbtn" onClick={() => nav(`/messages/${s.id}`)} aria-label="Chat"><MessageCircle size={17} /></button>
      <button className="mf-btn amber" style={{ padding: '9px 14px' }} onClick={() => nav(`/store/${s.id}`)}><Store size={15} /> Visit</button>
    </div>
  );

  return (
    <FloorShell>
      <div style={{ padding: '4px 0 14px' }}>
        <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-.02em' }}>Sellers near you</div>
        <div className="mf-muted" style={{ fontSize: 13 }}>
          {coords ? `Sorted by distance from ${label || 'your location'}` : 'Share your location to sort sellers by distance'}
        </div>
      </div>

      {!coords && (
        <div className="mf-card" style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
          <MapPin size={18} color="#f5a524" />
          <div style={{ flex: 1, fontSize: 13.5 }}>{status === 'denied' ? 'Location is blocked in your settings.' : 'We use your location only to sort sellers by distance.'}</div>
          <button className="mf-btn amber" style={{ padding: '8px 14px' }} onClick={request}>Share</button>
        </div>
      )}

      {user?.is_seller && (
        <div className="mf-card" style={{ marginBottom: 14, borderColor: 'rgba(245,165,36,.35)' }}>
          <div style={{ fontWeight: 700 }}>Pin your stall</div>
          <div className="mf-muted" style={{ fontSize: 13, marginTop: 4, lineHeight: 1.4 }}>
            {typeof (user as any).latitude === 'number'
              ? 'Your stall location is set. Tap to update it from where you are now.'
              : 'Buyers see sellers by distance. Stand at your stall and pin it so you show up nearby.'}
          </div>
          <button className="mf-btn amber" style={{ marginTop: 10 }} onClick={pinStall}>Use my current location</button>
          {msg && <div style={{ marginTop: 8, fontSize: 12.5 }} className="mf-teal">{msg}</div>}
        </div>
      )}

      {loading ? <div className="mf-empty">Looking around...</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {near.length > 0 && <div className="mf-label">Within {radius} km</div>}
          {near.map((s) => <Row key={s.id} s={s} />)}
          {rest.length > 0 && <div className="mf-label" style={{ marginTop: 8 }}>{near.length ? 'Further away' : 'All sellers'}</div>}
          {rest.map((s) => <Row key={s.id} s={s} />)}
          {withKm.length === 0 && <div className="mf-empty">No sellers yet.</div>}
        </div>
      )}
    </FloorShell>
  );
}
