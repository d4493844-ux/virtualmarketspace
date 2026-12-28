// Paystack calls this by itself. Handles deposits (charge.success) and payouts (transfer.*).
// The signature is checked so nobody else can fake an event.
import { createClient } from 'npm:@supabase/supabase-js@2';

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY');
  if (!secret) return new Response('not configured', { status: 500 });

  const raw = await req.text();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)));
  if (sig !== req.headers.get('x-paystack-signature')) return new Response('bad signature', { status: 401 });

  let evt: any;
  try { evt = JSON.parse(raw); } catch { return new Response('ok'); }
  const d = evt?.data || {};
  const ref: string = d.reference || '';
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  if (evt.event === 'charge.success') {
    if (!ref.startsWith('DEP-') || d.status !== 'success' || (d.currency && d.currency !== 'NGN')) return new Response('ok');
    const userId = ref.slice(4, 40);
    if (!UUID.test(userId)) return new Response('ok');
    const { error } = await admin.rpc('wallet_credit_deposit', { p_reference: ref, p_user: userId, p_amount: Number(d.amount) / 100 });
    if (error) return new Response(error.message, { status: 500 });
    return new Response('ok');
  }

  if (evt.event === 'transfer.success' || evt.event === 'transfer.failed' || evt.event === 'transfer.reversed') {
    if (!ref.startsWith('wd-')) return new Response('ok');
    const id = ref.slice(3);
    if (!UUID.test(id)) return new Response('ok');
    const { error } = evt.event === 'transfer.success'
      ? await admin.rpc('withdrawal_complete', { p_id: id })
      : await admin.rpc('withdrawal_refund', { p_id: id, p_reason: 'Bank payout ' + evt.event.split('.')[1] + (d.reason ? ': ' + d.reason : '') });
    if (error) return new Response(error.message, { status: 500 });
  }
  return new Response('ok');
});
