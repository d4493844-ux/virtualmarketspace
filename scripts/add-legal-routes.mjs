// Adds public /privacy and /terms routes to src/App.tsx. Safe to run more than once.
import fs from 'node:fs';
const file = 'src/App.tsx';
let s = fs.readFileSync(file, 'utf8');
const imp = "import LegalDocPage from './pages/LegalDocPage';";
if (!s.includes(imp)) {
  const anchor = "import HomePage from './pages/HomePage';";
  s = s.includes(anchor) ? s.replace(anchor, `${anchor}\n${imp}`) : imp + '\n' + s;
}
for (const [path, kind] of [['/privacy', 'privacy'], ['/terms', 'terms']]) {
  if (s.includes(`path="${path}"`)) continue;
  const line = `              <Route path="${path}" element={<LegalDocPage kind="${kind}" />} />`;
  if (!/<Route path="\*"/.test(s)) { console.error('Could not find the catch-all route. Add the legal routes by hand.'); process.exit(1); }
  s = s.replace(/(\s*)<Route path="\*"/, `\n${line}$1<Route path="*"`);
}
fs.writeFileSync(file, s);
console.log('Legal routes are in place.');
