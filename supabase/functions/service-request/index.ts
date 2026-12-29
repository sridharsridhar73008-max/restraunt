import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { broadcastTabUpdate, getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { loadTabSnapshot, validateTableAndSession } from '../_shared/sessionAuth.ts';

const ALLOWED_TYPES = new Set(['call_waiter', 'ask_bill', 'water', 'cutlery', 'cash_payment']);

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const supabase = getSupabaseAdmin();

    const auth = await validateTableAndSession(
      supabase,
      String(body?.qr_token ?? ''),
      body?.session_id ? String(body.session_id) : null,
      body?.session_secret ? String(body.session_secret) : null,
    );

    if (auth.error) {
      return jsonResponse(req, { code: auth.error.code, error: auth.error.message }, auth.error.status);
    }

    const { table, session } = auth.data;
    const type = String(body?.type ?? '');
    const message = String(body?.message ?? '').trim().slice(0, 240);

    if (!ALLOWED_TYPES.has(type)) {
      return jsonResponse(req, { error: 'Invalid service request type.' }, 400);
    }

    // Spam protection: avoid duplicate open request of same type in last 30s
    const thirtySecondsAgo = new Date(Date.now() - 30_000).toISOString();
    const { data: recent } = await supabase
      .from('service_requests')
      .select('id')
      .eq('session_id', session.id)
      .eq('type', type)
      .in('status', ['open', 'acknowledged'])
      .gte('created_at', thirtySecondsAgo)
      .limit(1)
      .maybeSingle();

    if (!recent) {
      const { error: insertError } = await supabase.from('service_requests').insert({
        session_id: session.id,
        table_id: table.id,
        type,
        status: 'open',
        message,
      });
      if (insertError) throw insertError;
    }

    if ((type === 'ask_bill' || type === 'cash_payment') && session.status === 'open') {
      await supabase
        .from('table_sessions')
        .update({ status: 'bill_requested', bill_requested_at: new Date().toISOString() })
        .eq('id', session.id);
    }

    const snapshot = await loadTabSnapshot(supabase, session.id);

    await broadcastTabUpdate(supabase, session.id, session.session_secret, 'tab_updated', {
      reason: 'service_request',
      type,
    });

    return jsonResponse(req, {
      ok: true,
      already_sent: Boolean(recent),
      ...snapshot,
    });
  } catch (err) {
    console.error('service-request error:', err);
    return jsonResponse(req, { error: 'Could not send request. Please try again.' }, 500);
  }
});
