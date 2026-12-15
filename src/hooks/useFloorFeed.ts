import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { distanceBetween } from '../lib/geo';
import { useLocationCtx } from '../contexts/LocationContext';

export type FloorPost = {
  id: string;
  type: 'video' | 'image';
  cover: string | null;
  videoUrl: string | null;
  photoCount: number;
  caption: string;
  seller: any;
  product: any | null;
  km: number | null;
  createdAt: string;
};

export function useFloorFeed() {
  const { coords, radius } = useLocationCtx();
  const [raw, setRaw] = useState<FloorPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      const { data: vids } = await supabase
        .from('videos')
        .select('*, user:users!videos_user_id_fkey(*)')
        .neq('type', 'text')
        .order('created_at', { ascending: false })
        .limit(80);
      const rows = (vids || []) as any[];
      const ids = Array.from(new Set(rows.flatMap((v) => (Array.isArray(v.product_tags) ? v.product_tags : [])))).filter(Boolean);
      let products: Record<string, any> = {};
      if (ids.length) {
        const { data: ps } = await supabase.from('products').select('*').in('id', ids);
        (ps || []).forEach((p: any) => { products[p.id] = p; });
      }
      if (!alive) return;
      setRaw(
        rows
          .filter((v) => v.user)
          .map((v) => {
            const photos: string[] = Array.isArray(v.image_urls) && v.image_urls.length ? v.image_urls : v.image_url ? [v.image_url] : [];
            const prod = (Array.isArray(v.product_tags) ? v.product_tags : []).map((id: string) => products[id]).find(Boolean) || null;
            return {
              id: v.id,
              type: v.type === 'video' ? 'video' : 'image',
              cover: v.thumbnail_url || photos[0] || (prod?.images?.[0] ?? null),
              videoUrl: v.type === 'video' ? v.video_url : null,
              photoCount: photos.length,
              caption: v.caption || '',
              seller: v.user,
              product: prod,
              km: null,
              createdAt: v.created_at,
            } as FloorPost;
          })
      );
      setLoading(false);
    })();
    return () => { alive = false; };
  }, [tick]);

  const posts = useMemo(
    () => raw.map((p) => ({ ...p, km: distanceBetween(coords, p.seller) })),
    [raw, coords]
  );

  const { nearby, others } = useMemo(() => {
    const near = posts.filter((p) => p.km !== null && p.km <= radius).sort((a, b) => (a.km as number) - (b.km as number));
    const rest = posts.filter((p) => !(p.km !== null && p.km <= radius));
    rest.sort((a, b) => (a.km === null ? 1 : b.km === null ? -1 : a.km - b.km));
    return { nearby: near, others: rest };
  }, [posts, radius]);

  const stalls = useMemo(() => new Set(nearby.map((p) => p.seller.id)).size, [nearby]);

  return { nearby, others, stalls, loading, reload: () => setTick((t) => t + 1) };
}
