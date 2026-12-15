// Mirror of the SQL function delivery_fee_for() in the market floor migration.
// The database is the source of truth at payment time; this is only for showing an estimate.
export type WeightClass = 'small' | 'medium' | 'heavy';

export function deliveryFee(km: number | null, weight: WeightClass = 'small'): number {
  let base = 1500;
  if (km !== null && km > 5) {
    base = km <= 20 ? 1500 + 200 * (km - 5) : 3000 + 150 * (km - 5);
  }
  const extra = weight === 'heavy' ? 1500 : weight === 'medium' ? 500 : 0;
  const total = Math.round((base + extra) / 50) * 50;
  return Math.min(total, 15000);
}

const rank: Record<WeightClass, number> = { small: 0, medium: 1, heavy: 2 };
export function heaviest(list: (WeightClass | string | null | undefined)[]): WeightClass {
  let best: WeightClass = 'small';
  for (const w of list) {
    const k = (w === 'medium' || w === 'heavy' ? w : 'small') as WeightClass;
    if (rank[k] > rank[best]) best = k;
  }
  return best;
}

export type ZoneLike = { center_lat: number; center_lng: number; radius_km: number; fee: number };

// Mirror of delivery_quote() in SQL: the smallest active zone containing the drop-off wins.
export function quoteDelivery(
  km: number | null,
  weight: WeightClass,
  buyer: { lat: number; lng: number } | null,
  zones: ZoneLike[],
  distKm: (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => number
): number {
  if (buyer) {
    const hit = zones
      .filter((z) => distKm(buyer, { lat: z.center_lat, lng: z.center_lng }) <= z.radius_km)
      .sort((a, b) => a.radius_km - b.radius_km)[0];
    if (hit) {
      const extra = weight === 'heavy' ? 1500 : weight === 'medium' ? 500 : 0;
      return Math.min(Math.round((hit.fee + extra) / 50) * 50, 50000);
    }
  }
  return deliveryFee(km, weight);
}
