// Emails support staff when a customer chat needs a person. Called by a database trigger.
// It re-checks the chat in the database and only ever sends one email per handover, so it cannot be used to spam.
import { createClient } from 'npm:@supabase/supabase-js@2';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

Deno.serve(async (req) => {
  try {
    const { session_id } = await req.json();
    if (typeof session_id !== 'string' || session_id.length < 30) return new Response('ok');
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Claim this handover once. If someone else already did, stop.
    const { data: s } = await admin.from('support_sessions')
      .update({ staff_notified_at: new Date().toISOString() })
      .eq('id', session_id).eq('status', 'waiting').is('staff_notified_at', null)
      .select('id, user_id, escalation_reason, priority').maybeSingle();
    if (!s) return new Response('ok');

    const key = Deno.env.get('RESEND_API_KEY');
    if (!key) return new Response('RESEND_API_KEY missing', { status: 500 });
    const from = Deno.env.get('SUPPORT_EMAIL_FROM') || 'VMS Support <noreply@virtualmarketspace.com>';
    const siteUrl = Deno.env.get('SITE_URL') || 'https://virtualmarketspace.com';

    const [{ data: cust }, { data: staff }, { data: msgs }] = await Promise.all([
      admin.from('users').select('display_name, email').eq('id', s.user_id).maybeSingle(),
      admin.from('users').select('email').eq('is_support', true),
      admin.from('support_messages').select('sender_type, content, created_at').eq('session_id', s.id).order('created_at', { ascending: false }).limit(6),
    ]);
    let to = (staff || []).map((r: any) => r.email).filter(Boolean);
    if (!to.length) to = [Deno.env.get('SUPPORT_FALLBACK_EMAIL') || 'mobtechsincorporate@gmail.com'];

    const label: Record<string, string> = { user: 'Customer', bot: 'AI assistant', agent: 'Agent', system: 'System' };
    const lines = (msgs || []).reverse().map((m: any) =>
      `<tr><td style="padding:6px 10px;color:#888;font-size:12px;white-space:nowrap;vertical-align:top">${label[m.sender_type] || m.sender_type}</td><td style="padding:6px 10px;font-size:14px;color:#222">${esc(String(m.content)).slice(0, 400)}</td></tr>`).join('');
    const name = esc(cust?.display_name || 'A customer');
    const urgent = s.priority === 'urgent' || s.priority === 'high';
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#222">
      <div style="background:#0b0b0d;padding:18px 22px;border-radius:12px 12px 0 0"><span style="color:#f5a524;font-weight:800;font-size:20px">VMS</span><span style="color:#aaa;font-size:13px"> Support</span></div>
      <div style="border:1px solid #eee;border-top:0;padding:22px;border-radius:0 0 12px 12px">
        <h2 style="margin:0 0 6px;font-size:18px">${urgent ? 'Urgent: ' : ''}${name} needs a person</h2>
        <p style="margin:0 0 14px;color:#666;font-size:14px">${esc(s.escalation_reason || 'The customer asked for a person.')}</p>
        <table style="width:100%;border-collapse:collapse;background:#fafafa;border-radius:8px">${lines}</table>
        <p style="margin:22px 0 0"><a href="${siteUrl}/support" style="background:#f5a524;color:#1a1203;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px;display:inline-block">Open the support desk</a></p>
        <p style="margin:16px 0 0;color:#999;font-size:12px">You get this email because you are VMS support staff. The first agent to tap Take over handles the chat.</p>
      </div></div>`;

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject: (urgent ? 'Urgent: ' : '') + name + ' is waiting for support on VMS', html }),
    });
    if (!r.ok) {
      // allow a retry on the next escalation
      await admin.from('support_sessions').update({ staff_notified_at: null }).eq('id', s.id);
      return new Response('email failed: ' + (await r.text()), { status: 500 });
    }
    return new Response('ok');
  } catch (e) {
    return new Response(String((e as Error).message || e), { status: 500 });
  }
});
