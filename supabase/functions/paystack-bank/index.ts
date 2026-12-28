// Bank list and account-name lookup for the withdrawal form. Signed-in users only.
import { createClient } from 'npm:@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const secret = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!secret) return json({ ok: false, error: 'PAYSTACK_SECRET_KEY is not set' }, 500);
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'NOT_SIGNED_IN' }, 401);
    const body = await req.json().catch(() => ({}));
    const h = { Authorization: 'Bearer ' + secret };
    if (body.action === 'banks') {
      const r = await fetch('https://api.paystack.co/bank?country=nigeria&currency=NGN&perPage=200', { headers: h });
      const d = await r.json();
      const banks = (d?.data || []).filter((b: any) => b.active !== false).map((b: any) => ({ name: b.name, code: b.code }));
      banks.sort((a: any, b: any) => a.name.localeCompare(b.name));
      return json({ ok: true, banks });
    }
    if (body.action === 'resolve') {
      const acct = String(body.account_number || ''), code = String(body.bank_code || '');
      if (!/^[0-9]{10}$/.test(acct) || !code) return json({ ok: false, error: 'BAD_INPUT' }, 400);
      const r = await fetch('https://api.paystack.co/bank/resolve?account_number=' + acct + '&bank_code=' + encodeURIComponent(code), { headers: h });
      const d = await r.json();
      if (!d?.status) return json({ ok: false, error: d?.message || 'Could not verify this account' });
      return json({ ok: true, account_name: d.data.account_name });
    }
    return json({ ok: false, error: 'BAD_ACTION' }, 400);
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});
