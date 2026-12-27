// Paystack calls this by itself when a payment succeeds, even if the customer closed the page.
// The signature is checked so nobody else can fake a payment.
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
  if (evt?.event !== 'charge.success') return new Response('ok');

  const d = evt.data || {};
  const ref: string = d.reference || '';
  if (!ref.startsWith('DEP-') || d.status !== 'success' || (d.currency && d.currency !== 'NGN')) return new Response('ok');
  const userId = ref.slice(4, 40);
  if (!UUID.test(userId)) return new Response('ok');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { error } = await admin.rpc('wallet_credit_deposit', { p_reference: ref, p_user: userId, p_amount: Number(d.amount) / 100 });
  if (error) return new Response(error.message, { status: 500 }); // Paystack will retry
  return new Response('ok');
});
