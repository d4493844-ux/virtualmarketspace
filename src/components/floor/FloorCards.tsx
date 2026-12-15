import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Check, Pause, Play, Video as VideoIcon, Images, Signal, MessageCircle, Store } from 'lucide-react';
import type { FloorPost } from '../../hooks/useFloorFeed';
import { useBasket } from '../../contexts/BasketContext';
import { useAuth } from '../../contexts/AuthContext';
import { formatDistance, initials, naira } from '../../lib/geo';

export function usePostBasket() {
  const basket = useBasket();
  return {
    qtyOf: (p: FloorPost) => (p.product ? basket.qtyOf(p.product.id) : 0),
    add: (p: FloorPost) => {
      if (!p.product) return;
      basket.add({
        productId: p.product.id,
        title: p.product.title,
        price: Number(p.product.price),
        image: p.product.images?.[0] || p.cover,
        sellerId: p.seller.id,
        sellerName: p.seller.display_name,
        sellerLat: typeof p.seller.latitude === 'number' ? p.seller.latitude : null,
        sellerLng: typeof p.seller.longitude === 'number' ? p.seller.longitude : null,
        weightClass: p.product.weight_class || 'small',
        stock: Number(p.product.stock ?? 99),
      });
    },
  };
}

function Avatar({ seller, size = 40 }: { seller: any; size?: number }) {
  return (
    <div className="mf-avatar" style={{ width: size, height: size, fontSize: size * 0.33 }}>
      {seller?.avatar_url ? <img src={seller.avatar_url} alt="" /> : initials(seller?.display_name)}
    </div>
  );
}

function headline(p: FloorPost) {
  const c = (p.caption || '').replace(/#\w+/g, '').trim();
  if (!c) return p.product ? `Fresh from ${p.seller.display_name}` : `${p.seller.display_name} is live on the floor`;
  const first = c.split(/[.!?\n]/)[0].trim();
  return first.length > 64 ? first.slice(0, 61).trimEnd() + '...' : first;
}

export type OpenFn = (id: string, rect: DOMRect | null) => void;

export function Hero({ posts, mobile, paused, onOpen }: { posts: FloorPost[]; mobile: boolean; paused: boolean; onOpen: OpenFn }) {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const nav = useNavigate();
  const { qtyOf, add } = usePostBasket();
  const list = useMemo(() => {
    const withProduct = posts.filter((p) => p.product);
    return (withProduct.length >= 2 ? withProduct : posts).slice(0, 5);
  }, [posts]);
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);
  const DUR = 6000;
  useEffect(() => { const t = setTimeout(() => setReady(true), 1200); return () => clearTimeout(t); }, []);

  useEffect(() => { setI(0); }, [list.length]);
  useEffect(() => {
    if (paused || list.length < 2) return;
    const t = setTimeout(() => setI((n) => (n + 1) % list.length), DUR);
    return () => clearTimeout(t);
  }, [i, paused, list.length]);

  if (!list.length) return null;
  const p = list[Math.min(i, list.length - 1)];
  const word = (p.product?.title || p.seller.display_name || '').split(/\s+/).slice(0, 2).join(' ');
  const inBasket = qtyOf(p) > 0;

  return (
    <div ref={heroRef} data-post-id={p.id} className={`mf-hero ${mobile ? 'mf-hero-m' : 'mf-hero-d'}`} style={{ display: 'flex', flexDirection: 'column' }}>
      {p.videoUrl && ready ? (
        <video key={p.id} className="mf-hero-media" src={p.videoUrl} poster={p.cover || undefined} muted loop playsInline autoPlay preload="metadata" />
      ) : p.cover ? (
        <img key={p.id} className="mf-hero-media" src={p.cover} alt="" decoding="async" />
      ) : null}
      <div className="mf-hero-shade" />
      <div className="mf-watermark">{word}</div>

      <div className={`mf-segs ${paused ? 'paused' : ''}`} style={{ ['--mf-dur' as any]: `${DUR}ms` }}>
        {list.map((_, idx) => (
          <i key={idx} className={idx < i ? 'done' : idx === i ? 'cur' : ''}><b key={idx === i ? `c${p.id}${i}` : undefined} /></i>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="mf-talk"><span className="mf-live" style={{ width: 7, height: 7 }} /> Seller talk</span>
        <Signal size={16} color="#a1a1aa" />
      </div>

      <h1 style={{ marginTop: 'auto' }}>{headline(p)}</h1>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Avatar seller={p.seller} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{p.seller.display_name}</div>
          <div className="mf-teal" style={{ fontSize: 12.5 }}>
            {formatDistance(p.km)}{p.km !== null ? ' away' : ''}{p.seller.location_label || p.seller.location ? ` · ${p.seller.location_label || p.seller.location}` : ''}
          </div>
        </div>
        {p.product && (
          <div style={{ marginLeft: mobile ? 0 : 'auto', textAlign: mobile ? 'left' : 'right', flexBasis: mobile ? '100%' : 'auto' }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{p.product.title}</div>
            <div className="mf-amber" style={{ fontWeight: 700, fontSize: 16 }}>{naira(Number(p.product.price))}</div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        {p.product && (
          <button className="mf-btn amber" onClick={() => add(p)}>
            {inBasket ? <><Check size={16} /> In basket ({qtyOf(p)})</> : <><Plus size={16} /> {mobile ? 'Add' : 'Add to basket'}</>}
          </button>
        )}
        {!mobile && (
          <button className="mf-btn ghost" onClick={() => nav(`/messages/${p.seller.id}${p.product ? `?product=${p.product.id}` : ''}`)}>
            <MessageCircle size={16} /> Chat
          </button>
        )}
        <button className="mf-btn ghost" onClick={() => nav(`/store/${p.seller.id}`)}>
          <Store size={16} /> Visit stall
        </button>
        <button className="mf-btn ghost" style={{ padding: 11 }} onClick={() => onOpen(p.id, heroRef.current?.getBoundingClientRect() || null)} aria-label="Open post">
          <Play size={16} />
        </button>
      </div>
    </div>
  );
}

export function PlayingNext({ posts, horizontal, onPick }: { posts: FloorPost[]; horizontal: boolean; onPick: (p: FloorPost, rect: DOMRect | null) => void }) {
  if (!posts.length) return null;
  if (horizontal) {
    return (
      <div className="mf-hscroll">
        {posts.map((p) => (
          <div key={p.id} className="mf-mini" onClick={(e) => onPick(p, e.currentTarget.getBoundingClientRect())}>
            <div className="mf-thumb" style={{ backgroundImage: p.cover ? `url(${p.cover})` : undefined }} />
            <div style={{ padding: '8px 10px 10px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.product?.title || headline(p)}</div>
              <div className="mf-teal" style={{ fontSize: 11.5, marginTop: 2 }}>{formatDistance(p.km)}</div>
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {posts.map((p) => (
        <div key={p.id} className="mf-next-row" onClick={(e) => onPick(p, e.currentTarget.getBoundingClientRect())}>
          <div className="mf-thumb" style={{ backgroundImage: p.cover ? `url(${p.cover})` : undefined }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.product?.title || headline(p)}</div>
            <div className="mf-muted" style={{ fontSize: 12 }}>{p.seller.display_name}</div>
            <div className="mf-teal" style={{ fontSize: 12 }}>{formatDistance(p.km)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// At most 3 tile videos play at once, so the page never chokes on many decoders.
const playing: Array<() => void> = [];
function claimPlayback(pause: () => void) {
  playing.push(pause);
  while (playing.length > 3) { const old = playing.shift(); old && old(); }
}
function releasePlayback(pause: () => void) {
  const i = playing.indexOf(pause);
  if (i >= 0) playing.splice(i, 1);
}

const RATIOS = [1.32, 1.12, 1.45, 1.2, 1.38, 1.05];

function Tile({ p, idx, paused, onOpen }: { p: FloorPost; idx: number; paused: boolean; onOpen: OpenFn }) {
  const nav = useNavigate();
  const { qtyOf, add } = usePostBasket();
  const vref = useRef<HTMLVideoElement | null>(null);
  const [visible, setVisible] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const q = qtyOf(p);
  const { user } = useAuth();
  const mine = !!user && p.seller.id === user.id;

  useEffect(() => {
    if (!p.videoUrl || !boxRef.current) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting && e.intersectionRatio > 0.55), { threshold: [0, 0.55, 1] });
    io.observe(boxRef.current);
    return () => io.disconnect();
  }, [p.videoUrl]);

  useEffect(() => {
    const v = vref.current;
    if (!v) return;
    const pause = () => v.pause();
    if (visible && !paused) {
      if (v.preload !== 'auto') v.preload = 'auto';
      claimPlayback(pause);
      v.play().catch(() => {});
    } else {
      v.pause();
      releasePlayback(pause);
    }
    return () => { releasePlayback(pause); };
  }, [visible, paused]);

  return (
    <div className="mf-tile">
      <div ref={boxRef} data-post-id={p.id} className="mf-tile-media" style={{ paddingBottom: `${RATIOS[idx % RATIOS.length] * 100}%` }} onClick={() => onOpen(p.id, boxRef.current?.getBoundingClientRect() || null)}>
        {p.cover && <img src={p.cover} alt="" loading="lazy" decoding="async" />}
        {p.videoUrl && <video ref={vref} src={p.videoUrl} poster={p.cover || undefined} muted loop playsInline preload="none" />}
        <span className="mf-tile-badge">
          {p.type === 'video' ? <><VideoIcon size={12} /> Video</> : <><Images size={12} /> Photos{p.photoCount > 1 ? ` ${p.photoCount}` : ''}</>}
        </span>
        {p.caption && <div className="mf-tile-cap">{p.caption.length > 70 ? p.caption.slice(0, 67) + '...' : p.caption}</div>}
      </div>
      <div className="mf-tile-foot">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.product?.title || p.seller.display_name}</div>
          <div className="mf-teal" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {p.seller.display_name} {'·'} {formatDistance(p.km)}
          </div>
          {p.product && <div className="mf-amber" style={{ fontWeight: 700, fontSize: 14, marginTop: 2 }}>{naira(Number(p.product.price))}</div>}
        </div>
        {p.product ? (
          <button className={`mf-plus ${q ? 'has' : ''}`} onClick={() => add(p)} aria-label="Add to basket">
            {q ? q : <Plus size={16} />}
          </button>
        ) : mine ? (
          <button className="mf-btn amber" style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => nav(`/tag/${p.id}`)}>Tag product</button>
        ) : (
          <button className="mf-plus" onClick={() => nav(`/store/${p.seller.id}`)} aria-label="Visit stall"><Store size={15} /></button>
        )}
      </div>
    </div>
  );
}

export function Masonry({ posts, columns, paused, onOpen }: { posts: FloorPost[]; columns: number; paused: boolean; onOpen: OpenFn }) {
  const cols = useMemo(() => {
    const out: { p: FloorPost; idx: number }[][] = Array.from({ length: columns }, () => []);
    posts.forEach((p, idx) => out[idx % columns].push({ p, idx }));
    return out;
  }, [posts, columns]);
  return (
    <div className="mf-cols">
      {cols.map((c, k) => (
        <div className="mf-col" key={k}>
          {c.map(({ p, idx }) => <Tile key={p.id} p={p} idx={idx} paused={paused || false} onOpen={onOpen} />)}
        </div>
      ))}
    </div>
  );
}

export function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  return (
    <button className={`mf-pill ${paused ? 'on' : ''}`} onClick={onToggle} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {paused ? <Play size={13} /> : <Pause size={13} />} {paused ? 'Play' : 'Pause'}
    </button>
  );
}
