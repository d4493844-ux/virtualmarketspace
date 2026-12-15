import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import type { FloorPost } from '../../hooks/useFloorFeed';
import { usePostBasket } from './FloorCards';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { formatDistance, initials, naira } from '../../lib/geo';

type Item = { key: string; post: FloorPost };

type Props = {
  posts: FloorPost[];
  startId: string;
  origin: DOMRect | null;
  radius: number;
  hasMore: boolean;
  onNeedMore: () => void;
  onClose: () => void;
};

function headlineOf(p: FloorPost) {
  const c = (p.caption || '').replace(/#\w+/g, '').trim();
  return c || p.product?.title || p.seller.display_name;
}
function wordOf(p: FloorPost) {
  return (p.product?.title || p.seller.display_name || '').split(/\s+/).slice(0, 2).join(' ');
}
function insetFor(r: DOMRect, radius = 18) {
  const W = window.innerWidth, H = window.innerHeight;
  return `inset(${Math.max(0, r.top)}px ${Math.max(0, W - r.right)}px ${Math.max(0, H - r.bottom)}px ${Math.max(0, r.left)}px round ${radius}px)`;
}

export default function EndlessViewer({ posts, startId, origin, radius, hasMore, onNeedMore, onClose }: Props) {
  const nav = useNavigate();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const { qtyOf, add } = usePostBasket();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const closing = useRef(false);

  // The queue is frozen in order once the viewer opens; new posts are appended at the end.
  const [base, setBase] = useState<FloorPost[]>(() => posts);
  const [rounds, setRounds] = useState(1);
  useEffect(() => {
    setBase((cur) => {
      const seen = new Set(cur.map((p) => p.id));
      const fresh = posts.filter((p) => !seen.has(p.id));
      return fresh.length ? [...cur, ...fresh] : cur;
    });
  }, [posts]);
  const baseById = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);
  const queue: Item[] = useMemo(() => {
    const out: Item[] = [];
    for (let r = 0; r < rounds; r++) base.forEach((p) => out.push({ key: `${p.id}#${r}`, post: baseById.get(p.id) || p }));
    return out;
  }, [base, rounds, baseById]);

  const startIdx = Math.max(0, base.findIndex((p) => p.id === startId));
  const [index, setIndex] = useState(startIdx);
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [photoIdx, setPhotoIdx] = useState<Record<string, number>>({});
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const cur = queue[index];
  const curPhotos = cur ? (cur.post.photos.length ? cur.post.photos : cur.post.cover ? [cur.post.cover] : []) : [];
  const curPhoto = cur ? photoIdx[cur.key] || 0 : 0;

  // Endless: ask for more when 3 posts are left; once the feed is exhausted, go round again.
  useEffect(() => {
    if (!queue.length) return;
    if (queue.length - index <= 3) {
      if (hasMore) onNeedMore();
      else setRounds((r) => (r < 50 ? r + 1 : r));
    }
  }, [index, queue.length, hasMore, onNeedMore]);

  // History: Back closes the viewer
  const pushed = useRef(false);
  useEffect(() => {
    if (!pushed.current) { window.history.pushState({ mfv: 1 }, ''); pushed.current = true; }
    const onPop = () => animateClose();
    window.addEventListener('popstate', onPop);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('popstate', onPop); document.body.style.overflow = prevOverflow; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Open animation: grow from the tile
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (origin && el.animate) {
      el.animate([{ clipPath: insetFor(origin), opacity: 0.6 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }],
        { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
    } else if (el.animate) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const animateClose = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const el = rootRef.current;
    const id = queue[index]?.post.id;
    const tile = id ? (document.querySelector(`[data-post-id="${id}"]`) as HTMLElement | null) : null;
    const r = tile?.getBoundingClientRect();
    const visible = r && r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
    if (el && el.animate) {
      const frames = visible
        ? [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { clipPath: insetFor(r!), opacity: 0.4 }]
        : [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.96)' }];
      const a = el.animate(frames, { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
      a.onfinish = () => onClose();
      a.oncancel = () => onClose();
    } else onClose();
  }, [queue, index, onClose]);

  const requestClose = () => {
    if (window.history.state && window.history.state.mfv) window.history.back();
    else animateClose();
  };

  const go = useCallback((delta: number) => {
    setIndex((i) => Math.max(0, Math.min(queue.length - 1, i + delta)));
    setProgress(0);
    setDrag({ x: 0, y: 0, active: false });
  }, [queue.length]);

  const movePhoto = useCallback((delta: number) => {
    if (!cur) return;
    const n = curPhotos.length;
    if (n < 2) return;
    setPhotoIdx((m) => ({ ...m, [cur.key]: Math.max(0, Math.min(n - 1, (m[cur.key] || 0) + delta)) }));
  }, [cur, curPhotos.length]);

  // Keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
      else if (e.key === 'ArrowDown') { e.preventDefault(); go(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); go(-1); }
      else if (e.key === 'ArrowRight') movePhoto(1);
      else if (e.key === 'ArrowLeft') movePhoto(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Wheel: one post per scroll gesture
  const wheelLock = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now < wheelLock.current) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 20) { movePhoto(e.deltaX > 0 ? 1 : -1); wheelLock.current = now + 350; return; }
    if (Math.abs(e.deltaY) > 20) { go(e.deltaY > 0 ? 1 : -1); wheelLock.current = now + 480; }
  };

  // Touch / pointer drag
  const g = useRef<{ x: number; y: number; axis: '' | 'x' | 'y'; t: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    g.current = { x: t.clientX, y: t.clientY, axis: '', t: Date.now() };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!g.current) return;
    const t = e.touches[0];
    const dx = t.clientX - g.current.x, dy = t.clientY - g.current.y;
    if (!g.current.axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      g.current.axis = Math.abs(dx) > Math.abs(dy) && curPhotos.length > 1 ? 'x' : 'y';
    }
    if (g.current.axis === 'x') setDrag({ x: dx, y: 0, active: true });
    else if (g.current.axis === 'y') {
      // swiping down from the very top closes; otherwise one post at a time
      const resist = (index === 0 && dy > 0) ? dy * 0.5 : dy;
      setDrag({ x: 0, y: resist, active: true });
    }
  };
  const onTouchEnd = () => {
    const s = g.current; g.current = null;
    if (!s) return;
    const fast = Date.now() - s.t < 260;
    const { x, y } = drag;
    if (s.axis === 'x') {
      const th = fast ? 30 : 70;
      if (x < -th) movePhoto(1); else if (x > th) movePhoto(-1);
      setDrag({ x: 0, y: 0, active: false });
    } else if (s.axis === 'y') {
      const th = fast ? 40 : 110;
      if (y < -th) go(1);
      else if (y > th) { if (index === 0) requestClose(); else go(-1); }
      else setDrag({ x: 0, y: 0, active: false });
    } else setDrag({ x: 0, y: 0, active: false });
  };

  // Video play / mute / progress
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
    v.play().catch(() => {});
  }, [index, muted, cur?.key]);

  if (!cur) return null;
  const p = cur.post;
  const isVideo = !!p.videoUrl;
  const further = p.km !== null ? p.km > radius : false;
  const inBasket = qtyOf(p) > 0;
  const morefrom = Array.from(
    new Map(posts.filter((x) => x.seller.id === p.seller.id && x.product && x.product.id !== p.product?.id).map((x) => [x.product.id, x.product])).values()
  ).slice(0, 6);

  const renderSlide = (item: Item, i: number) => {
    const sp = item.post;
    const offset = i - index;
    const photos = sp.photos.length ? sp.photos : sp.cover ? [sp.cover] : [];
    const pi = photoIdx[item.key] || 0;
    const dragX = drag.active && offset === 0 ? drag.x : 0;
    const dragY = drag.active ? drag.y : 0;
    return (
      <div key={item.key} className={`mfv-slide ${drag.active ? '' : 'anim'}`} style={{ transform: `translate3d(0, calc(${offset * 100}% + ${dragY}px), 0)` }}>
        {sp.videoUrl ? (
          offset === 0 ? (
            <video ref={videoRef} className="mfv-media" src={sp.videoUrl} poster={sp.cover || undefined} muted={muted} loop playsInline autoPlay
              onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration); }} />
          ) : sp.cover ? <img className="mfv-media" src={sp.cover} alt="" /> : null
        ) : (
          <div className={`mfv-pics ${drag.active ? '' : 'anim'}`} style={{ transform: `translate3d(calc(${-pi * 100}% + ${dragX}px), 0, 0)` }}>
            {photos.map((u, k) => (
              <div key={k}>{Math.abs(k - pi) <= 1 && <img className="mfv-media" src={u} alt="" draggable={false} />}</div>
            ))}
          </div>
        )}
        <div className="mfv-shade" />
        <div className="mfv-mark">{wordOf(sp)}</div>
        <div className="mfv-headline">{headlineOf(sp)}</div>
      </div>
    );
  };

  const window3 = queue.map((item, i) => ({ item, i })).filter(({ i }) => Math.abs(i - index) <= 1);

  const topBars = (
    <div className="mfv-bars">
      {isVideo ? (
        <i><b style={{ width: `${progress * 100}%` }} /></i>
      ) : (
        (curPhotos.length ? curPhotos : [null]).map((_, k) => (
          <i key={k}><b style={{ width: k <= curPhoto ? '100%' : '0%' }} /></i>
        ))
      )}
    </div>
  );

  const chips = (
    <div className="mfv-chips">
      {isVideo ? (
        <button className="mfv-chip" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute' : 'Mute'}>
          {further ? 'Video · further out' : 'Video'}
          <span className={`mfv-eq ${muted ? 'muted' : ''}`}><i /><i /><i /></span>
        </button>
      ) : (
        <span className="mfv-chip">{further ? 'Photos · further out' : 'Photos'}</span>
      )}
      {(hasMore || rounds > 1) && queue.length - index <= 4 && <span className="mfv-chip amber">More loads while you watch</span>}
    </div>
  );

  const stallLine = `${p.seller.display_name} · ${formatDistance(p.km)}${p.km !== null ? ' away' : ''}`;

  // ---------- Desktop ----------
  if (desktop) {
    const stageW = isVideo ? 'min(375px, 100%)' : 'min(460px, 100%)';
    return (
      <div ref={rootRef} className="mfv mfv-d" onWheel={onWheel}>
        <div className="mfv-d-top">
          <button className="mfv-close" onClick={requestClose}>Close</button>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Market Floor, within {radius} km</div>
          <div className="mfv-hint" style={{ margin: '0 auto' }}>
            {isVideo ? 'Scroll, use the arrow keys or the arrows. It never runs out.' : 'Left and right for pictures. Scroll for the next stall.'}
          </div>
        </div>
        <div className="mfv-d-body">
          <div className="mfv-d-stagewrap">
            <div className="mfv-d-stage" style={{ width: stageW, aspectRatio: isVideo ? '9 / 16' : '4 / 5', height: 'auto', maxHeight: 'calc(100vh - 64px - 40px - 70px)' }}>
              <div className="mfv-track">{window3.map(({ item, i }) => renderSlide(item, i))}</div>
              <div className="mfv-head" style={{ pointerEvents: 'none' }}>{topBars}{chips}</div>
              {!isVideo && curPhotos.length > 1 && <div className="mfv-count">{curPhoto + 1} of {curPhotos.length}</div>}
              {!isVideo && curPhoto > 0 && <button className="mfv-sidearrow" style={{ left: 10 }} onClick={() => movePhoto(-1)} aria-label="Previous picture"><ChevronLeft size={20} /></button>}
              {!isVideo && curPhoto < curPhotos.length - 1 && <button className="mfv-sidearrow" style={{ right: 10 }} onClick={() => movePhoto(1)} aria-label="Next picture"><ChevronRight size={20} /></button>}
            </div>
            {!isVideo && curPhotos.length > 1 && (
              <div className="mfv-thumbs">
                {curPhotos.map((u, k) => (
                  <button key={k} className={k === curPhoto ? 'on' : ''} style={{ backgroundImage: `url(${u})` }} onClick={() => setPhotoIdx((m) => ({ ...m, [cur.key]: k }))} aria-label={`Picture ${k + 1}`} />
                ))}
              </div>
            )}
            <div className="mfv-d-nav">
              <button className="mfv-arrow" disabled={index === 0} onClick={() => go(-1)} aria-label="Previous post"><ChevronUp size={20} /></button>
              <button className="mfv-arrow" onClick={() => go(1)} aria-label="Next post"><ChevronDown size={20} /></button>
            </div>
          </div>

          <aside className="mfv-d-panel">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div className="mf-avatar" style={{ width: 40, height: 40 }}>{p.seller.avatar_url ? <img src={p.seller.avatar_url} alt="" /> : initials(p.seller.display_name)}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{p.seller.display_name}</div>
                <div style={{ color: '#2dd4bf', fontSize: 12 }}>{formatDistance(p.km)}{p.seller.location_label || p.seller.location ? ` · ${p.seller.location_label || p.seller.location}` : ''}</div>
              </div>
            </div>
            {p.product ? (
              <>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 18 }}>{p.product.title}</div>
                <div style={{ color: '#f5a524', fontSize: 24, fontWeight: 700, marginTop: 6 }}>{naira(Number(p.product.price))}</div>
                <button className="mfv-btn amber" style={{ width: '100%', marginTop: 16, padding: 14 }} onClick={() => add(p)}>
                  {inBasket ? `In basket (${qtyOf(p)}), add one more` : 'Add to basket'}
                </button>
              </>
            ) : (
              <div style={{ marginTop: 18, fontSize: 15, color: '#a1a1aa' }}>{headlineOf(p)}</div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10 }}>
              <button className="mfv-btn ghost" onClick={() => nav(`/messages/${p.seller.id}${p.product ? `?product=${p.product.id}` : ''}`)}>Chat</button>
              <button className="mfv-btn ghost" onClick={() => nav(`/store/${p.seller.id}`)}>Visit stall</button>
            </div>
            {morefrom.length > 0 && (
              <>
                <div className="mf-label" style={{ margin: '22px 0 8px' }}>More from this stall</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {morefrom.map((m: any) => (
                    <button key={m.id} className="mfv-chip" style={{ background: '#151515', border: '1px solid rgba(255,255,255,.1)', padding: '7px 11px' }} onClick={() => nav(`/product/${m.id}`)}>
                      {m.title} <span style={{ color: '#f5a524' }}>{naira(Number(m.price))}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    );
  }

  // ---------- Mobile ----------
  return (
    <div ref={rootRef} className="mfv" onWheel={onWheel} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      <div className="mfv-track">{window3.map(({ item, i }) => renderSlide(item, i))}</div>
      <div className="mfv-head">
        <div className="mfv-row">
          <button className="mfv-close" onClick={requestClose}>Close</button>
          <div className="mfv-hint">Swipe up for the next stall</div>
        </div>
        {topBars}
        {chips}
      </div>
      {!isVideo && curPhotos.length > 1 && <div className="mfv-count">{curPhoto + 1} of {curPhotos.length}</div>}
      <div className="mfv-card">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 11.5, color: '#9ca3af', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span style={{ color: '#2dd4bf' }}>{stallLine}</span>
          </div>
          <div className="t" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.product?.title || p.seller.display_name}</div>
          {p.product && <div style={{ color: '#f5a524', fontWeight: 700, fontSize: 16 }}>{naira(Number(p.product.price))}</div>}
        </div>
        <button className="mfv-btn ghost" onClick={() => nav(`/messages/${p.seller.id}${p.product ? `?product=${p.product.id}` : ''}`)}>Chat</button>
        {p.product ? (
          <button className="mfv-btn amber" onClick={() => add(p)}>{inBasket ? <><Check size={14} style={{ verticalAlign: -2 }} /> {qtyOf(p)}</> : 'Add'}</button>
        ) : (
          <button className="mfv-btn amber" onClick={() => nav(`/store/${p.seller.id}`)}>Visit</button>
        )}
      </div>
    </div>
  );
}
