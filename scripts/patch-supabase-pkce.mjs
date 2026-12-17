// Switch the Supabase client to the PKCE sign-in flow so tokens never appear in the browser address bar.
// Safe to run more than once.
import fs from 'node:fs';
const file = 'src/lib/supabase.ts';
let s = fs.readFileSync(file, 'utf8');
if (/flowType\s*:\s*['"]pkce['"]/.test(s)) { console.log('supabase.ts already uses PKCE. Nothing to do.'); process.exit(0); }
const re = /createClient\(\s*supabaseUrl\s*,\s*supabaseAnonKey\s*\)/;
if (!re.test(s)) { console.error('Could not find createClient(supabaseUrl, supabaseAnonKey) in ' + file + '. Add { auth: { flowType: "pkce" } } as the third argument by hand.'); process.exit(1); }
s = s.replace(re, "createClient(supabaseUrl, supabaseAnonKey, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } })");
fs.writeFileSync(file, s);
console.log('Patched ' + file + ' to use PKCE.');
