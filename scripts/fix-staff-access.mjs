// 1) Stops the site from restoring a fake saved login with no real Supabase session
// 2) Adds a Support desk button to the phone header for support staff and admins. Safe to run twice.
import fs from 'node:fs';
const must = (ok, m) => { if (!ok) { console.error('Could not patch: ' + m + '. Tell Claude.'); process.exit(1); } };

const af = 'src/contexts/AuthContext.tsx';
let a = fs.readFileSync(af, 'utf8');
if (!a.includes('no real session')) {
  const old = /const saved = localStorage\.getItem\(STORE\);\s*\n\s*if \(saved\) setUser\(JSON\.parse\(saved\)\); \/\/ legacy demo login/;
  must(old.test(a), 'session restore in AuthContext');
  a = a.replace(old, "// no real session: never restore a saved login, the person must sign in again\n          try { localStorage.removeItem(STORE); } catch { /* ignore */ }");
  fs.writeFileSync(af, a);
  console.log('Fake saved logins are no longer restored.');
} else console.log('AuthContext already patched.');

const ff = 'src/components/floor/FloorShell.tsx';
let s = fs.readFileSync(ff, 'utf8');
if (!s.includes('aria-label="Support desk"')) {
  const anchor = /(\s*)<button className="mf-iconbtn" onClick=\{\(\) => nav\('\/messages'\)\} aria-label="Messages">/;
  must(anchor.test(s), 'mobile header');
  s = s.replace(anchor, `$1{(user?.is_admin || (user as any)?.is_support) && (
          <button className="mf-iconbtn" onClick={() => nav('/support')} aria-label="Support desk">
            <Headphones size={18} />
          </button>
        )}$&`);
  must(/Headphones/.test(s.split('\n').slice(0, 6).join('\n')), 'Headphones import (run the support desk zip first)');
  fs.writeFileSync(ff, s);
  console.log('Support button added to the phone header.');
} else console.log('FloorShell already patched.');
