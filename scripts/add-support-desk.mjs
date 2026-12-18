// Wires the support desk into src/App.tsx. Safe to run more than once.
import fs from 'node:fs';
const file = 'src/App.tsx';
let s = fs.readFileSync(file, 'utf8');
const anchor = "import HomePage from './pages/HomePage';";
const imports = [
  "import SupportDeskPage from './pages/SupportDeskPage';",
  "import AdminSupportStaffPage from './pages/AdminSupportStaffPage';",
];
for (const imp of imports) {
  if (!s.includes(imp)) s = s.includes(anchor) ? s.replace(anchor, `${anchor}\n${imp}`) : imp + '\n' + s;
}
// The old agent portal logged in with a password table and is retired
s = s.replace(/^import SupportAgentPage from '\.\/pages\/SupportAgentPage';\r?\n/m, '');
s = s.replace(/^[ \t]*<Route path="\/support-agent" element=\{<SupportAgentPage \/>\} \/>\r?\n/gm, '');
const routes = [
  ['/support-agent', '<Navigate to="/support" replace />'],
  ['/support', '<PrivateRoute><SupportDeskPage /></PrivateRoute>'],
  ['/admin/support-staff', '<PrivateRoute><AdminSupportStaffPage /></PrivateRoute>'],
];
for (const [path, el] of routes) {
  if (s.includes(`path="${path}"`)) continue;
  if (!/<Route path="\*"/.test(s)) { console.error('Could not find the catch-all route. Add the routes by hand.'); process.exit(1); }
  s = s.replace(/(\s*)<Route path="\*"/, `\n              <Route path="${path}" element={${el}} />$1<Route path="*"`);
}
fs.writeFileSync(file, s);
console.log('Support desk routes are in place.');
