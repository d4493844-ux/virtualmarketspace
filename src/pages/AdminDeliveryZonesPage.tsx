import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2, MapPin, Search } from 'lucide-react';
import FloorShell from '../components/floor/FloorShell';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLocationCtx } from '../contexts/LocationContext';
import { clearZoneCache } from '../hooks/useDeliveryZones';
import { naira } from '../lib/geo';

type Zone = { id: string; name: string; center_lat: number; center_lng: number; radius_km: number; fee: number; active: boolean };

export default function AdminDeliveryZonesPage() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { coords } = useLocationCtx();
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: '', lat: '', lng: '', radius: '3', fee: '1500' });

  const load = async () => {
    const { data } = await supabase.from('delivery_zones').select('*').order('created_at', { ascending: false });
    setZones((data || []).map((z: any) => ({ ...z, radius_km: Number(z.radius_km), fee: Number(z.fee) })));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  if (user && !user.is_admin) {
    return <FloorShell><div className="mf-empty">This page is for admins only.</div></FloorShell>;
  }

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const findPlace = async () => {
    if (!form.name.trim()) { setMsg('Type a place name first, for example Ajah, Lagos.'); return; }
    setMsg('Searching...');
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ng&q=${encodeURIComponent(form.name)}`);
      const j = await r.json();
      if (!j[0]) { setMsg('Place not found. Enter the coordinates yourself or use your current location.'); return; }
      setForm((f) => ({ ...f, lat: Number(j[0].lat).toFixed(5), lng: Number(j[0].lon).toFixed(5) }));
      setMsg(`Found: ${j[0].display_name}`);
    } catch { setMsg('Search failed. Enter the coordinates yourself.'); }
  };

  const useHere = () => {
    if (!coords) { setMsg('Share your location on the Market Floor first.'); return; }
    setForm((f) => ({ ...f, lat: coords.lat.toFixed(5), lng: coords.lng.toFixed(5) }));
  };

  const add = async () => {
    const lat = parseFloat(form.lat), lng = parseFloat(form.lng), radius = parseFloat(form.radius), fee = parseFloat(form.fee);
    if (!form.name.trim() || [lat, lng, radius, fee].some((n) => isNaN(n))) { setMsg('Fill in the name, location, radius and fee.'); return; }
    if (radius <= 0 || fee < 0) { setMsg('Radius must be above 0 and fee cannot be negative.'); return; }
    setBusy(true);
    const { error } = await supabase.from('delivery_zones').insert({ name: form.name.trim(), center_lat: lat, center_lng: lng, radius_km: radius, fee });
    setBusy(false);
    if (error) {
      setMsg(/relation|does not exist/i.test(error.message) ? 'Run the Market Floor migration in Supabase first.' : /row-level|policy/i.test(error.message) ? 'Only a signed-in admin account can save zones. Sign in with your admin email and password.' : error.message);
      return;
    }
    clearZoneCache();
    setForm({ name: '', lat: '', lng: '', radius: '3', fee: '1500' });
    setMsg('Zone saved. It applies to every new payment straight away.');
    load();
  };

  const toggle = async (z: Zone) => {
    await supabase.from('delivery_zones').update({ active: !z.active }).eq('id', z.id);
    clearZoneCache(); load();
  };
  const updateFee = async (z: Zone, v: string) => {
    const fee = parseFloat(v);
    if (isNaN(fee) || fee < 0 || fee === z.fee) return;
    await supabase.from('delivery_zones').update({ fee }).eq('id', z.id);
    clearZoneCache(); load();
  };
  const remove = async (z: Zone) => {
    if (!window.confirm(`Delete the ${z.name} zone?`)) return;
    await supabase.from('delivery_zones').delete().eq('id', z.id);
    clearZoneCache(); load();
  };

  return (
    <FloorShell>
      <div style={{ padding: '4px 0 14px' }}>
        <div style={{ fontSize: 24, fontWeight: 700 }}>Delivery fees by location</div>
        <div className="mf-muted" style={{ fontSize: 13, maxWidth: 560, lineHeight: 1.45 }}>
          Set a flat fee for deliveries into an area. If a buyer's drop-off is inside a zone, that fee applies (the smallest matching zone wins),
          plus the weight surcharge for medium (N500) or heavy (N1,500) items. Anywhere outside your zones uses the automatic distance pricing.
        </div>
      </div>

      <div className="mf-card" style={{ maxWidth: 640, marginBottom: 16 }}>
        <div style={{ fontWeight: 700, marginBottom: 10 }}>Add a zone</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="mf-input" placeholder="Place name, e.g. Ajah, Lagos" value={form.name} onChange={(e) => set('name', e.target.value)} />
          <button className="mf-btn ghost" onClick={findPlace} style={{ flexShrink: 0 }}><Search size={15} /> Find</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
          <input className="mf-input" placeholder="Latitude" inputMode="decimal" value={form.lat} onChange={(e) => set('lat', e.target.value)} />
          <input className="mf-input" placeholder="Longitude" inputMode="decimal" value={form.lng} onChange={(e) => set('lng', e.target.value)} />
        </div>
        <button className="mf-btn ghost" style={{ marginTop: 8, padding: '8px 12px' }} onClick={useHere}><MapPin size={14} /> Use my current location</button>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10 }}>
          <div>
            <div className="mf-label" style={{ marginBottom: 4 }}>Radius (km)</div>
            <input className="mf-input" inputMode="decimal" value={form.radius} onChange={(e) => set('radius', e.target.value)} />
          </div>
          <div>
            <div className="mf-label" style={{ marginBottom: 4 }}>Fee (naira)</div>
            <input className="mf-input" inputMode="numeric" value={form.fee} onChange={(e) => set('fee', e.target.value)} />
          </div>
        </div>
        {msg && <div className="mf-teal" style={{ fontSize: 12.5, marginTop: 10 }}>{msg}</div>}
        <button className="mf-btn amber" style={{ width: '100%', marginTop: 12 }} disabled={busy} onClick={add}>{busy ? 'Saving...' : 'Save zone'}</button>
      </div>

      <div style={{ maxWidth: 640, display: 'grid', gap: 10 }}>
        {loading ? <div className="mf-empty">Loading...</div> : zones.length === 0 ? (
          <div className="mf-empty">No zones yet. Deliveries use the automatic distance pricing.</div>
        ) : zones.map((z) => (
          <div key={z.id} className="mf-card" style={{ display: 'flex', gap: 12, alignItems: 'center', opacity: z.active ? 1 : 0.55 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{z.name}</div>
              <div className="mf-muted" style={{ fontSize: 12 }}>{z.radius_km} km radius around {z.center_lat.toFixed(3)}, {z.center_lng.toFixed(3)}</div>
              <div className="mf-amber" style={{ fontWeight: 700, marginTop: 2 }}>{naira(z.fee)}</div>
            </div>
            <input className="mf-input" style={{ width: 96 }} defaultValue={z.fee} inputMode="numeric" aria-label="Fee"
              onBlur={(e) => updateFee(z, e.target.value)} />
            <button className={`mf-pill ${z.active ? 'on' : ''}`} onClick={() => toggle(z)}>{z.active ? 'On' : 'Off'}</button>
            <button className="mf-iconbtn" onClick={() => remove(z)} aria-label="Delete"><Trash2 size={15} /></button>
          </div>
        ))}
      </div>
      <button className="mf-btn ghost" style={{ marginTop: 18 }} onClick={() => nav('/admin')}>Back to admin</button>
    </FloorShell>
  );
}
