export type LatLng = { lat: number; lng: number };

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined || !isFinite(km)) return 'Distance unknown';
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export function hasCoords(u: { latitude?: number | null; longitude?: number | null } | null | undefined): boolean {
  return !!u && typeof u.latitude === 'number' && typeof u.longitude === 'number';
}

export function distanceBetween(
  from: LatLng | null,
  to: { latitude?: number | null; longitude?: number | null } | null | undefined
): number | null {
  if (!from || !to || !hasCoords(to)) return null;
  return haversineKm(from, { lat: to.latitude as number, lng: to.longitude as number });
}

export function initials(name: string | null | undefined): string {
  const parts = (name || 'VMS').trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || '').join('') || 'V';
}

export const naira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');
