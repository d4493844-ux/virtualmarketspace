// Sends a pending withdrawal to the customer's bank through Paystack Transfers.
// If anything is not ready (Transfers not enabled, low Paystack balance), the withdrawal stays
// "pending" so an admin can pay it by hand. The customer's money is never lost either way.
import { createClient } from 'npm:@supabase/supabase-js@2';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const secret = Deno.env.get('PAYSTACK_SECRET_KEY');
    if (!secret) return json({ ok: false, manual: true, error: 'PAYSTACK_SECRET_KEY is not set' });
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
    const { data: u } = await userClient.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'NOT_SIGNED_IN' }, 401);
    const { id } = await req.json();
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    const { data: b } = await admin.from('bank_withdrawals').select('*').eq('id', id).maybeSingle();
    if (!b || b.user_id !== u.user.id) return json({ ok: false, error: 'NOT_FOUND' }, 404);
    if (b.status !== 'pending' || b.paystack_transfer_code) return json({ ok: true, status: b.status });
    if (!b.bank_code) return json({ ok: false, manual: true, error: 'No bank code' });

    const note = async (text: string) => { await admin.from('bank_withdrawals').update({ failure_reason: text.slice(0, 300) }).eq('id', id); };
    const h = { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' };

    const rr = await fetch('https://api.paystack.co/transferrecipient', {
      method: 'POST', headers: h,
      body: JSON.stringify({ type: 'nuban', name: b.account_name, account_number: b.account_number, bank_code: b.bank_code, currency: 'NGN' }),
    });
    const rec = await rr.json();
    if (!rec?.status) { await note('Recipient: ' + (rec?.message || 'failed')); return json({ ok: false, manual: true, error: rec?.message }); }

    const reference = 'wd-' + b.id; // lowercase, 39 characters
    const tr = await fetch('https://api.paystack.co/transfer', {
      method: 'POST', headers: h,
      body: JSON.stringify({ source: 'balance', amount: Math.round(Number(b.amount) * 100), recipient: rec.data.recipient_code, reason: 'VMS wallet withdrawal', reference }),
    });
    const t = await tr.json();
    if (!t?.status) { await note('Transfer: ' + (t?.message || 'failed')); return json({ ok: false, manual: true, error: t?.message }); }

    const st = t.data?.status;
    if (st === 'otp') { await note('Paystack is asking for an OTP. Turn off transfer confirmation in Paystack settings, or pay manually.'); return json({ ok: false, manual: true, error: 'OTP required' }); }
    await admin.from('bank_withdrawals').update({ status: 'processing', paystack_transfer_code: t.data?.transfer_code || reference, failure_reason: null }).eq('id', id);
    if (st === 'success') await admin.rpc('withdrawal_complete', { p_id: id });
    return json({ ok: true, status: st === 'success' ? 'completed' : 'processing' });
  } catch (e) {
    return json({ ok: false, manual: true, error: String((e as Error).message || e) });
  }
});
