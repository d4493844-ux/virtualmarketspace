import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteVideo } from '../lib/deleteVideo';

type Props = { videoId: string; onClose: () => void; onDeleted: (id: string) => void };

export default function ConfirmDeleteModal({ videoId, onClose, onDeleted }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = async () => {
    setBusy(true); setErr('');
    const r = await deleteVideo(videoId);
    setBusy(false);
    if (!r.ok) { setErr(r.error || 'Could not delete this post.'); return; }
    onDeleted(videoId);
  };

  return (
    <div onClick={busy ? undefined : onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 340, borderRadius: 18, padding: 22, background: 'var(--bg-primary, #111)', color: 'var(--text-primary, #fff)', border: '1px solid var(--border-color, #333)' }}>
        <div style={{ width: 44, height: 44, borderRadius: 22, background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
          <Trash2 size={22} color="#ef4444" />
        </div>
        <h3 style={{ fontWeight: 800, fontSize: 17, margin: '0 0 6px' }}>Delete this post?</h3>
        <p style={{ fontSize: 14, opacity: 0.75, margin: '0 0 16px', lineHeight: 1.45 }}>
          It will be removed for everyone, with its likes and comments. This cannot be undone.
        </p>
        {err && <p style={{ fontSize: 13, color: '#ef4444', margin: '0 0 12px' }}>{err}</p>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onClose} disabled={busy}
            style={{ flex: 1, padding: '12px 0', borderRadius: 12, fontWeight: 700, border: '1px solid var(--border-color, #333)', background: 'transparent', color: 'inherit' }}>Cancel</button>
          <button onClick={go} disabled={busy}
            style={{ flex: 1, padding: '12px 0', borderRadius: 12, fontWeight: 800, border: 0, background: '#ef4444', color: '#fff', opacity: busy ? 0.6 : 1 }}>
            {busy ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
