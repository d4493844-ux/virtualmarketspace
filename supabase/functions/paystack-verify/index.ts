// Called by the app after a Paystack payment. Asks Paystack if the payment really succeeded,
// then credits the wallet on the server. Safe to call more than once for the same reference.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const secret = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!secret) return json({ ok: false, error: 'PAYSTACK_SECRET_KEY is not set' }, 500);

    const auth = req.headers.get('Authorization') || '';
    const userClient = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'NOT_SIGNED_IN' }, 401);

    const { reference } = await req.json();
    if (typeof reference !== 'string' || !reference.startsWith('DEP-' + u.user.id + '-')) {
      return json({ ok: false, error: 'BAD_REFERENCE' }, 400);
    }

    const r = await fetch('https://api.paystack.co/transaction/verify/' + encodeURIComponent(reference), {
      headers: { Authorization: 'Bearer ' + secret },
    });
    const body = await r.json();
    if (!body?.status) return json({ ok: false, status: 'unknown', error: body?.message || 'Paystack lookup failed' });
    const tx = body.data;
    if (tx.status !== 'success') return json({ ok: false, status: tx.status });
    if (tx.currency && tx.currency !== 'NGN') return json({ ok: false, error: 'WRONG_CURRENCY' }, 400);

    const admin = createClient(url, service);
    const { data, error } = await admin.rpc('wallet_credit_deposit', {
      p_reference: reference, p_user: u.user.id, p_amount: Number(tx.amount) / 100,
    });
    if (error) return json({ ok: false, error: error.message }, 500);
    return json({ ok: true, credited: data?.credited, balance: data?.balance });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});
