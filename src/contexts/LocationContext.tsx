import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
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
  updatedAt: number | null;
  accuracy: number | null;
};

const LocationContext = createContext<Ctx | undefined>(undefined);
const KEY = 'vms-location';
const MOVE_METERS = 100;      // update the position when you have moved this far
const LABEL_METERS = 300;     // look up a new place name when you have moved this far
const REFRESH_AFTER_MS = 2 * 60 * 1000; // when the app comes back to the front, refresh if older than this

type Saved = { coords: LatLng | null; label: string; radius: Radius; updatedAt: number | null };

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return { coords: p.coords || null, label: p.label || '', radius: [1, 3, 5].includes(p.radius) ? p.radius : 3, updatedAt: p.updatedAt || null };
    }
  } catch { /* ignore */ }
  return { coords: null, label: '', radius: 3, updatedAt: null };
}

function meters(a: LatLng, b: LatLng): number {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const labelCache = new Map<string, string>();
async function reverseLabel(c: LatLng): Promise<string> {
  const key = c.lat.toFixed(3) + ',' + c.lng.toFixed(3);
  const hit = labelCache.get(key);
  if (hit) return hit;
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=en&lat=${c.lat}&lon=${c.lng}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!r.ok) throw new Error('geocode failed');
    const j = await r.json();
    const a = j.address || {};
    const place = a.suburb || a.neighbourhood || a.town || a.village || a.city_district || a.city || a.county;
    const region = a.city || a.state || '';
    const out = place && region && place !== region ? `${place}, ${String(region).replace(/ State$/, '')}` : place || region || 'Your area';
    labelCache.set(key, out);
    return out;
  } catch {
    return '';
  }
}

export function LocationProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(load, []);
  const [coords, setCoords] = useState<LatLng | null>(initial.coords);
  const [label, setLabel] = useState(initial.label);
  const [radius, setRadiusState] = useState<Radius>(initial.radius);
  const [status, setStatus] = useState<Status>(initial.coords ? 'ready' : 'idle');
  const [updatedAt, setUpdatedAt] = useState<number | null>(initial.updatedAt);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  const coordsRef = useRef<LatLng | null>(initial.coords);
  const labelRef = useRef(initial.label);
  const radiusRef = useRef<Radius>(initial.radius);
  const updatedRef = useRef<number | null>(initial.updatedAt);
  const watchId = useRef<number | null>(null);
  const lastLabelAt = useRef<LatLng | null>(initial.coords);

  const persist = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ coords: coordsRef.current, label: labelRef.current, radius: radiusRef.current, updatedAt: updatedRef.current }));
    } catch { /* ignore */ }
  };

  // Take a new reading from the device
  const apply = useCallback(async (pos: GeolocationPosition, force: boolean) => {
    const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    const prev = coordsRef.current;
    const moved = prev ? meters(prev, c) : Infinity;
    const now = Date.now();
    setStatus('ready');
    setAccuracy(Math.round(pos.coords.accuracy || 0) || null);
    updatedRef.current = now; setUpdatedAt(now);
    if (force || moved > MOVE_METERS) {
      coordsRef.current = c; setCoords(c);
    }
    persist();
    const since = lastLabelAt.current ? meters(lastLabelAt.current, c) : Infinity;
    if (force || !labelRef.current || since > LABEL_METERS) {
      lastLabelAt.current = c;
      const l = await reverseLabel(c);
      if (l) { labelRef.current = l; setLabel(l); persist(); }
    }
  }, []);

  const onError = useCallback((e: GeolocationPositionError) => {
    if (e.code === 1) setStatus('denied');        // permission denied
    else setStatus(coordsRef.current ? 'ready' : 'unavailable');
  }, []);

  // One fresh reading now, ignoring anything cached by the browser
  const freshFix = useCallback((force: boolean) => {
    if (!('geolocation' in navigator)) { setStatus('unavailable'); return; }
    if (!coordsRef.current) setStatus('asking');
    navigator.geolocation.getCurrentPosition(
      (p) => apply(p, force),
      (err) => {
        if (err.code === 1) { onError(err); return; }
        // could not get a precise fix in time, try a coarse one
        navigator.geolocation.getCurrentPosition((p) => apply(p, force), onError,
          { enableHighAccuracy: false, timeout: 20000, maximumAge: 60 * 1000 });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [apply, onError]);

  const stopWatch = useCallback(() => {
    if (watchId.current !== null && 'geolocation' in navigator) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
  }, []);

  // Keep following the person while the app is open
  const startWatch = useCallback(() => {
    if (!('geolocation' in navigator) || watchId.current !== null) return;
    watchId.current = navigator.geolocation.watchPosition(
      (p) => apply(p, false), onError,
      { enableHighAccuracy: false, timeout: 30000, maximumAge: 30 * 1000 }
    );
  }, [apply, onError]);

  // Button: update now
  const request = useCallback(() => { freshFix(true); startWatch(); }, [freshFix, startWatch]);

  useEffect(() => {
    if (!('geolocation' in navigator)) { setStatus('unavailable'); return; }
    let cancelled = false;
    let permission: PermissionStatus | null = null;

    const begin = () => { if (!cancelled) { freshFix(true); startWatch(); } };

    const nav: any = navigator;
    if (nav.permissions?.query) {
      nav.permissions.query({ name: 'geolocation' }).then((p: PermissionStatus) => {
        if (cancelled) return;
        permission = p;
        if (p.state === 'denied') setStatus('denied');
        else begin();              // granted: refresh silently. prompt: this is the first time, so ask.
        p.onchange = () => {
          if (p.state === 'granted') begin();
          else if (p.state === 'denied') { stopWatch(); setStatus('denied'); }
        };
      }).catch(begin);
    } else {
      begin();
    }

    // When the app comes back to the front, the person may have travelled
    const onVisible = () => {
      if (document.visibilityState === 'hidden') { stopWatch(); return; }
      if (permission?.state === 'denied') return;
      startWatch();
      const age = updatedRef.current ? Date.now() - updatedRef.current : Infinity;
      if (age > REFRESH_AFTER_MS) freshFix(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
      if (permission) permission.onchange = null;
      stopWatch();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRadius = (r: Radius) => { radiusRef.current = r; setRadiusState(r); persist(); };

  return (
    <LocationContext.Provider value={{ coords, label, status, radius, setRadius, request, updatedAt, accuracy }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationCtx() {
  const c = useContext(LocationContext);
  if (!c) throw new Error('useLocationCtx must be used inside LocationProvider');
  return c;
}
