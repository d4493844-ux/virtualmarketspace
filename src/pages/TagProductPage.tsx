import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import FloorShell from '../components/floor/FloorShell';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { naira } from '../lib/geo';

export default function TagProductPage() {
  const { videoId } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!user || !videoId) return;
    (async () => {
      const [{ data: v }, { data: ps }] = await Promise.all([
        supabase.from('videos').select('id,user_id,product_tags').eq('id', videoId).maybeSingle(),
        supabase.from('products').select('*').eq('seller_id', user.id).order('created_at', { ascending: false }),
      ]);
      if (v && v.user_id !== user.id) { nav('/'); return; }
      setSelected(v?.product_tags?.[0] || null);
      setProducts(ps || []);
      setLoading(false);
    })();
  }, [user, videoId, nav]);

  const save = async () => {
    if (!videoId) return;
    setSaving(true);
    const { error } = await supabase.from('videos').update({ product_tags: selected ? [selected] : [] }).eq('id', videoId);
    setSaving(false);
    if (error) { setNote('Could not save. Try again.'); return; }
    nav('/');
  };

  return (
    <FloorShell>
      <div style={{ padding: '4px 0 14px' }}>
        <div style={{ fontSize: 24, fontWeight: 700 }}>Tag a product</div>
        <div className="mf-muted" style={{ fontSize: 13 }}>Buyers can add the tagged product to their basket straight from this post.</div>
      </div>
      {loading ? <div className="mf-empty">Loading...</div> : products.length === 0 ? (
        <div className="mf-empty">
          <div>You have no products yet.</div>
          <button className="mf-btn amber" style={{ marginTop: 14 }} onClick={() => nav('/catalogue/add')}>Add a product</button>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10, maxWidth: 560 }}>
          {products.map((p) => {
            const on = selected === p.id;
            return (
              <button key={p.id} className="mf-card" onClick={() => setSelected(on ? null : p.id)}
                style={{ display: 'flex', gap: 12, alignItems: 'center', textAlign: 'left', color: 'inherit', borderColor: on ? '#f5a524' : undefined }}>
                <div className="mf-thumb" style={{ backgroundImage: p.images?.[0] ? `url(${p.images[0]})` : undefined }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{p.title}</div>
                  <div className="mf-amber" style={{ fontWeight: 700 }}>{naira(Number(p.price))}</div>
                </div>
                {on && <Check size={20} color="#f5a524" />}
              </button>
            );
          })}
          {note && <div style={{ color: '#f87171', fontSize: 13 }}>{note}</div>}
          <button className="mf-btn amber" disabled={saving} onClick={save} style={{ padding: 14 }}>{saving ? 'Saving...' : selected ? 'Save tag' : 'Save without a product'}</button>
        </div>
      )}
    </FloorShell>
  );
}
