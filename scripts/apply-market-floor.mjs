// Idempotent patch for src/App.tsx. Run from the repo root: node scripts/apply-market-floor.mjs
import fs from 'node:fs';

const file = 'src/App.tsx';
let s = fs.readFileSync(file, 'utf8');
const before = s;

const addImport = (line, after) => {
  if (s.includes(line)) return;
  if (s.includes(after)) s = s.replace(after, `${after}\n${line}`);
  else s = line + '\n' + s;
};

const anchor = "import HomePage from './pages/HomePage';";
addImport("import ReelsPage from './pages/ReelsPage';", anchor);
addImport("import NearbyPage from './pages/NearbyPage';", anchor);
addImport("import BasketPage from './pages/BasketPage';", anchor);
addImport("import AdminDeliveryZonesPage from './pages/AdminDeliveryZonesPage';", anchor);
addImport("import TagProductPage from './pages/TagProductPage';", anchor);
addImport("import { LocationProvider } from './contexts/LocationContext';", "import { AuthProvider, useAuth } from './contexts/AuthContext';");
addImport("import { BasketProvider } from './contexts/BasketContext';", "import { AuthProvider, useAuth } from './contexts/AuthContext';");

if (!s.includes('<LocationProvider>')) {
  s = s.replace('<AuthProvider>', '<AuthProvider>\n          <LocationProvider>\n          <BasketProvider>');
  s = s.replace('</AuthProvider>', '</BasketProvider>\n          </LocationProvider>\n          </AuthProvider>');
}

const routeDefs = [
  ['/admin/delivery-zones', 'AdminDeliveryZonesPage'],
  ['/nearby', 'NearbyPage'],
  ['/basket', 'BasketPage'],
  ['/reels', 'ReelsPage'],
  ['/tag/:videoId', 'TagProductPage'],
];
for (const [path, comp] of routeDefs) {
  if (s.includes(`path="${path}"`)) continue;
  const line = `              <Route path="${path}" element={<PrivateRoute><${comp} /></PrivateRoute>} />`;
  s = s.replace(/(\s*)<Route path="\*"/, `\n${line}$1<Route path="*"`);
}

// Remove accidental duplicate imports of the same default import line (seen in older copies)
const seen = new Set();
s = s.split('\n').filter((l) => {
  if (/^import SupportAgentPage /.test(l)) { if (seen.has(l)) return false; seen.add(l); }
  return true;
}).join('\n');

if (s !== before) { fs.writeFileSync(file, s); console.log('App.tsx patched'); } else { console.log('App.tsx already patched'); }
