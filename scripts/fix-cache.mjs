// Replaces the service worker registration in src/main.tsx so new releases reach users at once. Safe to run twice.
import fs from 'node:fs';
const file = 'src/main.tsx';
let s = fs.readFileSync(file, 'utf8');
if (s.includes('vms-sw-update')) { console.log('Already patched.'); process.exit(0); }
const re = /\/\/ Register service worker for PWA\s*\nif \('serviceWorker' in navigator\) \{[\s\S]*?\n\}\n/;
if (!re.test(s)) { console.error('Could not find the old service worker block in src/main.tsx. Tell Claude.'); process.exit(1); }
const block = `// Register service worker for PWA (vms-sw-update: checks for a new release often)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then((reg) => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 5 * 60 * 1000);
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloaded || !(window as any).__vmsHadController) return;
      reloaded = true;
      window.location.reload();
    });
  });
  (window as any).__vmsHadController = !!navigator.serviceWorker.controller;
}
`;
s = s.replace(re, block);
fs.writeFileSync(file, s);
console.log('Cache fix applied.');
