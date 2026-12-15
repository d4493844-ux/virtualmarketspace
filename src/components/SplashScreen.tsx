import { useEffect, useState } from 'react';

// Short, and shown once per browser session, so the app never feels like it is hanging.
export default function SplashScreen({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem('vms-splash') === '1'; sessionStorage.setItem('vms-splash', '1'); } catch { /* ignore */ }
    if (seen) { onDone(); return; }
    const t1 = setTimeout(() => setOut(true), 600);
    const t2 = setTimeout(() => onDone(), 900);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [onDone]);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999, background: '#090909',
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        transition: 'opacity 0.3s ease', opacity: out ? 0 : 1, pointerEvents: out ? 'none' : 'auto',
      }}
    >
      <div style={{ width: 84, height: 84, borderRadius: 24, background: '#f5a524', color: '#1a1203', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 26, fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>
        VMS
      </div>
      <div style={{ marginTop: 14, fontSize: 11, letterSpacing: '0.3em', color: '#71717a', fontFamily: "'Space Grotesk', system-ui, sans-serif" }}>BY MOBTECH</div>
    </div>
  );
}
