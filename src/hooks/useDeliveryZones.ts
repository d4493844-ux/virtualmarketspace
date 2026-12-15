import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type DeliveryZone = {
  id: string; name: string; center_lat: number; center_lng: number; radius_km: number; fee: number; active: boolean;
};

let cache: DeliveryZone[] | null = null;

export function useDeliveryZones() {
  const [zones, setZones] = useState<DeliveryZone[]>(cache || []);
  useEffect(() => {
    if (cache) return;
    supabase.from('delivery_zones').select('*').eq('active', true).then(({ data }) => {
      cache = (data || []).map((z: any) => ({ ...z, radius_km: Number(z.radius_km), fee: Number(z.fee) }));
      setZones(cache);
    });
  }, []);
  return zones;
}

export function clearZoneCache() { cache = null; }
