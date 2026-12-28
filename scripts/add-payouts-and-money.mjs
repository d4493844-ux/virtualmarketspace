// Adds the Withdrawals tab and the real money panel to AdminDashboardPage. Safe to run twice.
import fs from 'node:fs';
const f = 'src/pages/AdminDashboardPage.tsx';
let a = fs.readFileSync(f, 'utf8');
const must = (ok, m) => { if (!ok) { console.error('Could not patch: ' + m + '. Tell Claude.'); process.exit(1); } };
let changed = 0;

if (!a.includes("components/admin/WithdrawalsSection")) {
  const imp = "import { useAuth } from '../contexts/AuthContext';";
  must(a.includes(imp), 'imports');
  a = a.replace(imp, imp + "\nimport WithdrawalsSection from '../components/admin/WithdrawalsSection';\nimport MoneyPanel from '../components/admin/MoneyPanel';"); changed++;
}
if (!a.includes("| 'withdrawals'")) {
  must(/\| 'support'>\(/.test(a), 'section type');
  a = a.replace(/\| 'support'>\(/, "| 'support' | 'withdrawals'>("); changed++;
}
if (!a.includes("id: 'withdrawals'")) {
  const tabAnchor = /(\s*)\{ id: 'support', label: 'Support', icon: MessageCircle, badge: 0 \},/;
  must(tabAnchor.test(a), 'tab list');
  a = a.replace(tabAnchor, "$&$1{ id: 'withdrawals', label: 'Withdrawals', icon: DollarSign, badge: 0 },"); changed++;
}
if (!a.includes("<WithdrawalsSection />")) {
  const r = /(\s*)\{activeSection === 'support' && <SupportSection \/>\}/;
  must(r.test(a), 'support render');
  a = a.replace(r, "$&$1{activeSection === 'withdrawals' && <WithdrawalsSection />}"); changed++;
}
if (!a.includes("<MoneyPanel />")) {
  const o = /(\{activeSection === 'overview' && \(\s*<div style=\{\{ display: 'flex', flexDirection: 'column', gap: 24 \}\}>)/;
  must(o.test(a), 'overview');
  a = a.replace(o, "$1\n            <MoneyPanel />"); changed++;
}
// remove the typed-in fake growth figure
a = a.replace(/<p style=\{\{ fontSize: 13, opacity: 0\.75, marginTop: 4 \}\}>\+\{platformStats\.revenueGrowth\}% growth<\/p>/, "<p style={{ fontSize: 13, opacity: 0.75, marginTop: 4 }}>Verification fees and ads. Full money picture is below.</p>");
fs.writeFileSync(f, a);
console.log(changed ? 'Withdrawals tab and money panel added.' : 'Already applied.');
