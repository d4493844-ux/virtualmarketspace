import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Pause, Play } from 'lucide-react';
import FloorShell, { useIsDesktop } from '../components/floor/FloorShell';
import { Hero, Masonry, PlayingNext, PauseButton } from '../components/floor/FloorCards';
import { useFloorFeed } from '../hooks/useFloorFeed';
import { useLocationCtx, Radius } from '../contexts/LocationContext';
import { useMediaQuery } from '../hooks/useMediaQuery';
import EndlessViewer from '../components/floor/EndlessViewer';

export default function HomePage() {
  const desktop = useIsDesktop();
  const wide = useMediaQuery('(min-width: 1400px)');
  const { nearby, others, stalls, loading, hasMore, loadMore } = useFloorFeed();
  const [viewer, setViewer] = useState<{ id: string; rect: DOMRect | null } | null>(null);
  const openViewer = (id: string, rect: DOMRect | null) => setViewer({ id, rect });
  const { radius, setRadius, coords, status, request } = useLocationCtx();
  const [paused, setPaused] = useState(false);
  const [shown, setShown] = useState(12);
  const sentinel = useRef<HTMLDivElement | null>(null);

  const all = [...nearby, ...others];
  const primary = nearby.length ? nearby : others;
  const primaryShown = primary.slice(0, shown);
  const othersShown = nearby.length ? others.slice(0, Math.max(0, shown - nearby.length)) : [];
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      setShown((n) => n + 12);
      if (all.length - shown < 18) loadMore();
    }, { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, [all.length, shown, loadMore]);
  const upNext = all.slice(1, 5);
  const heroPosts = nearby.length ? nearby : others;
  const columns = desktop ? (wide ? 3 : 2) : 2;
  const radii: Radius[] = [1, 3, 5];
  const onPick = (p: { id: string }, rect: DOMRect | null) => openViewer(p.id, rect);

  const radiusRow = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {radii.map((r) => (
        <button key={r} className={`mf-pill ${radius === r ? 'on' : ''}`} onClick={() => setRadius(r)}>{r} km</button>
      ))}
      <PauseButton paused={paused} onToggle={() => setPaused((v) => !v)} />
    </div>
  );

  const locationNudge = !coords && (
    <div className="mf-card" style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 0 16px' }}>
      <MapPin size={18} color="#f5a524" />
      <div style={{ flex: 1, fontSize: 13.5 }}>
        {status === 'denied' ? 'Location is blocked, so sellers cannot be sorted by distance.' : 'Share your location to see the nearest sellers first.'}
      </div>
      <button className="mf-btn amber" style={{ padding: '8px 14px' }} onClick={request}>Share</button>
    </div>
  );

  const empty = !loading && all.length === 0;

  return (
    <FloorShell>
      {desktop ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
            <span className="mf-live" />
            <div>
              <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-.02em' }}>The Market Floor</div>
              <div className="mf-muted" style={{ fontSize: 13 }}>
                {coords ? `${stalls} stall${stalls === 1 ? '' : 's'} posting within ${radius} km` : 'Share your location to see what is near you'}
              </div>
            </div>
            <div style={{ marginLeft: 'auto' }}>{radiusRow}</div>
          </div>
          {locationNudge}
          {empty ? <EmptyFloor /> : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 250px', gap: 18, alignItems: 'start' }}>
                <Hero posts={heroPosts} mobile={false} paused={paused} onOpen={openViewer} />
                <div>
                  <div className="mf-label" style={{ margin: '4px 0 8px 8px' }}>Playing next</div>
                  <PlayingNext posts={upNext} horizontal={false} onPick={onPick} />
                </div>
              </div>
              <Section title="Fresh on the floor" sub="Everything plays as you scroll, nearest first" />
              <Masonry posts={primaryShown} columns={columns} paused={paused} onOpen={openViewer} />
              {nearby.length > 0 && othersShown.length > 0 && (
                <>
                  <Section title={`Beyond ${radius} km`} sub="More from across VMS" />
                  <Masonry posts={othersShown} columns={columns} paused={paused} onOpen={openViewer} />
                </>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '4px 0 12px', overflowX: 'auto' }}>
            {radii.map((r) => (
              <button key={r} className={`mf-pill ${radius === r ? 'on' : ''}`} onClick={() => setRadius(r)} style={{ flexShrink: 0 }}>{r} km</button>
            ))}
            <button className="mf-pill" onClick={() => setPaused((v) => !v)} style={{ flexShrink: 0, display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              {paused ? <Play size={12} /> : <Pause size={12} />} {paused ? 'Play' : 'Pause'}
            </button>
          </div>
          {locationNudge}
          {empty ? <EmptyFloor /> : (
            <>
              <Hero posts={heroPosts} mobile paused={paused} onOpen={openViewer} />
              <div className="mf-label" style={{ margin: '18px 2px 10px' }}>Playing next</div>
              <PlayingNext posts={upNext} horizontal onPick={onPick} />
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', margin: '22px 2px 12px' }}>
                <div style={{ fontSize: 19, fontWeight: 700 }}>Fresh on the floor</div>
                <div className="mf-muted" style={{ fontSize: 12.5 }}>{(nearby.length || all.length)} post{(nearby.length || all.length) === 1 ? '' : 's'} {nearby.length ? 'nearby' : 'on VMS'}</div>
              </div>
              <Masonry posts={primaryShown} columns={2} paused={paused} onOpen={openViewer} />
              {nearby.length > 0 && othersShown.length > 0 && (
                <>
                  <div style={{ fontSize: 16, fontWeight: 700, margin: '24px 2px 12px' }}>Beyond {radius} km</div>
                  <Masonry posts={othersShown} columns={2} paused={paused} onOpen={openViewer} />
                </>
              )}
            </>
          )}
        </>
      )}
      <div ref={sentinel} style={{ height: 1 }} />
      {loading && <FloorSkeleton />}
      {viewer && (
        <EndlessViewer
          posts={all}
          startId={viewer.id}
          origin={viewer.rect}
          radius={radius}
          hasMore={hasMore}
          onNeedMore={loadMore}
          onClose={() => setViewer(null)}
        />
      )}
    </FloorShell>
  );
}

function Section({ title, sub }: { title: string; sub: string }) {
  return (
    <div style={{ margin: '28px 2px 14px' }}>
      <div style={{ fontSize: 21, fontWeight: 700, letterSpacing: '-.01em' }}>{title}</div>
      <div className="mf-muted" style={{ fontSize: 13 }}>{sub}</div>
    </div>
  );
}

function EmptyFloor() {
  const nav = useNavigate();
  return (
    <div className="mf-empty">
      <div style={{ fontSize: 18, fontWeight: 700, color: '#f5f5f4' }}>The floor is quiet</div>
      <div style={{ marginTop: 6, fontSize: 14 }}>No sellers have posted yet. Be the first to put a stall on the floor.</div>
      <button className="mf-btn amber" style={{ marginTop: 16 }} onClick={() => nav('/create')}>Post to the floor</button>
    </div>
  );
}

function FloorSkeleton() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, padding: '8px 0' }}>
      {[0, 1, 2, 3].map((k) => (
        <div key={k} className="mf-tile" style={{ height: 200 + (k % 2) * 40, opacity: 0.6, background: 'linear-gradient(110deg,#151515 30%,#1d1d1d 50%,#151515 70%)', backgroundSize: '200% 100%', animation: 'mfshimmer 1.2s linear infinite' }} />
      ))}
    </div>
  );
}
