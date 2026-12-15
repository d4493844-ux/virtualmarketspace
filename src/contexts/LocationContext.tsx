import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import type { LatLng } from '../lib/geo';

export type Radius = 1 | 3 | 5;
type Status = 'idle' | 'asking' | 'ready' | 'denied' | 'unavailable';

type Ctx = {
  coords: LatLng | null;
  label: string;
  status: Status;
  radius: Radius;
  setRadius: (r: Radius) => void;
  request: () => void;
};

const LocationContext = createContext<Ctx | undefined>(undefined);
const KEY = 'vms-location';

function load(): { coords: LatLng | null; label: string; radius: Radius } {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return { coords: p.coords || null, label: p.label || '', radius: [1, 3, 5].includes(p.radius) ? p.radius : 3 };
    }
  } catch { /* ignore */ }
  return { coords: null, label: '', radius: 3 };
}

async function reverseLabel(c: LatLng): Promise<string> {
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${c.lat}&lon=${c.lng}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!r.ok) throw new Error('geocode failed');
    const j = await r.json();
    const a = j.address || {};
    const place = a.suburb || a.neighbourhood || a.town || a.village || a.city_district || a.city || a.county;
    const region = a.city || a.state || '';
    if (place && region && place !== region) return `${place}, ${String(region).replace(/ State$/, '')}`;
    return place || region || 'Your area';
  } catch {
    return 'Your area';
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(load, []);
  const [coords, setCoords] = useState<LatLng | null>(initial.coords);
  const [label, setLabel] = useState(initial.label);
  const [radius, setRadiusState] = useState<Radius>(initial.radius);
  const [status, setStatus] = useState<Status>(initial.coords ? 'ready' : 'idle');

  const persist = (c: LatLng | null, l: string, r: Radius) => {
    try { localStorage.setItem(KEY, JSON.stringify({ coords: c, label: l, radius: r })); } catch { /* ignore */ }
  };

  const request = useCallback(() => {
    if (!('geolocation' in navigator)) { setStatus('unavailable'); return; }
    setStatus('asking');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCoords(c);
        setStatus('ready');
        const l = await reverseLabel(c);
        setLabel(l);
        persist(c, l, radius);
      },
      () => setStatus('denied'),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 }
    );
  }, [radius]);

  // Ask once on first load if we have nothing saved.
  useEffect(() => {
    if (!initial.coords) request();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRadius = (r: Radius) => { setRadiusState(r); persist(coords, label, r); };

  return (
    <LocationContext.Provider value={{ coords, label, status, radius, setRadius, request }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationCtx() {
  const c = useContext(LocationContext);
  if (!c) throw new Error('useLocationCtx must be used inside LocationProvider');
  return c;
}
