import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { distanceBetween } from '../lib/geo';
import { useLocationCtx } from '../contexts/LocationContext';

export type FloorPost = {
  id: string;
  type: 'video' | 'image';
  cover: string | null;
  videoUrl: string | null;
  photoCount: number;
  photos: string[];
  caption: string;
  seller: any;
  product: any | null;
  km: number | null;
  createdAt: string;
};

const PAGE = 24;
const CACHE_KEY = 'vms-floor-cache-v1';

function readCache(): FloorPost[] {
  try { const r = sessionStorage.getItem(CACHE_KEY); return r ? JSON.parse(r) : []; } catch { return []; }
}
function writeCache(list: FloorPost[]) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(list.slice(0, 24))); } catch { /* ignore */ }
}

async function fetchPage(offset: number): Promise<{ posts: FloorPost[]; count: number }> {
  const { data: vids } = await supabase
    .from('videos')
    .select('*, user:users!videos_user_id_fkey(*)')
    .neq('type', 'text')
    .order('created_at', { ascending: false })
    .range(offset, offset + PAGE - 1);
  const rows = (vids || []) as any[];
  const ids = Array.from(new Set(rows.flatMap((v) => (Array.isArray(v.product_tags) ? v.product_tags : [])))).filter(Boolean);
  const products: Record<string, any> = {};
  if (ids.length) {
    const { data: ps } = await supabase.from('products').select('*').in('id', ids);
    (ps || []).forEach((p: any) => { products[p.id] = p; });
  }
  const posts = rows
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
        photos,
        caption: v.caption || '',
        seller: v.user,
        product: prod,
        km: null,
        createdAt: v.created_at,
      } as FloorPost;
    });
  return { posts, count: rows.length };
}

export function useFloorFeed() {
  const { coords, radius } = useLocationCtx();
  const [raw, setRaw] = useState<FloorPost[]>(() => readCache());
  const [loading, setLoading] = useState(() => readCache().length === 0);
  const [hasMore, setHasMore] = useState(true);
  const offset = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async (reset: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (reset) { offset.current = 0; }
    const { posts, count } = await fetchPage(offset.current);
    offset.current += count;
    setHasMore(count === PAGE);
    setRaw((cur) => {
      const base = reset ? [] : cur;
      const seen = new Set(base.map((p) => p.id));
      const next = [...base, ...posts.filter((p) => !seen.has(p.id))];
      if (reset) writeCache(next);
      return next;
    });
    setLoading(false);
    busy.current = false;
  }, []);

  useEffect(() => { load(true); }, [load]);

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

  return {
    nearby, others, stalls, loading, hasMore,
    loadMore: () => { if (hasMore) load(false); },
    reload: () => load(true),
  };
}
