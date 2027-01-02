import { supabase } from './supabase';

const BUCKET = 'media';

function storagePath(url?: string | null): string | null {
  if (!url) return null;
  const marker = '/object/public/' + BUCKET + '/';
  const i = url.indexOf(marker);
  if (i === -1) return null;
  try { return decodeURIComponent(url.slice(i + marker.length).split('?')[0]); } catch { return null; }
}

// Deletes a post (and its likes and comments) if it belongs to the signed-in user, or to anyone for an admin.
// The uploaded files are removed from storage afterwards, best effort.
export async function deleteVideo(id: string): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.rpc('delete_video', { p_id: id });
  if (error) {
    const m = error.message || '';
    if (m.includes('NOT_ALLOWED')) return { ok: false, error: 'You can only delete your own posts.' };
    if (m.includes('NOT_FOUND')) return { ok: false, error: 'This post no longer exists.' };
    if (/delete_video/.test(m)) return { ok: false, error: 'Delete is not set up yet. Run the delete SQL in Supabase.' };
    return { ok: false, error: m };
  }
  const d = (data || {}) as { video_url?: string; image_url?: string; thumbnail_url?: string };
  const paths = [d.video_url, d.image_url, d.thumbnail_url].map(storagePath).filter(Boolean) as string[];
  if (paths.length) {
    try { await supabase.storage.from(BUCKET).remove(paths); } catch { /* the post is already gone, leftover files are harmless */ }
  }
  return { ok: true };
}
