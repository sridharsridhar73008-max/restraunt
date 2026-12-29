import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { broadcastTabUpdate, getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
      return jsonResponse(req, { error: 'Missing staff authorization token.' }, 401);
    }

    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      {
        global: { headers: { Authorization: `Bearer ${jwt}` } },
        auth: { autoRefreshToken: false, persistSession: false },
      },
    );

    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return jsonResponse(req, { error: 'Invalid or expired staff session.' }, 401);
    }

    const supabase = getSupabaseAdmin();

    // Verify active floor/counter/admin role strictly from public.staff_profiles
    const { data: staff, error: staffError } = await supabase
      .from('staff_profiles')
      .select('id, role, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (staffError || !staff || !staff.is_active) {
      return jsonResponse(req, { error: 'Active staff profile required.' }, 403);
    }

    if (!['admin', 'counter', 'waiter'].includes(staff.role)) {
      return jsonResponse(req, { error: 'Only waiter, counter, or admin staff can perform this action.' }, 403);
    }

    const body = await req.json();
    const action = String(body?.action ?? '');
    const now = new Date().toISOString();

    if (action === 'resolve_request') {
      const requestId = String(body?.request_id ?? '').trim();
      const nextStatus = body?.status === 'acknowledged' ? 'acknowledged' : 'resolved';
      if (!requestId) {
        return jsonResponse(req, { error: 'Missing request_id.' }, 400);
      }

      const { data: updatedReq, error: reqErr } = await supabase
        .from('service_requests')
        .update({
          status: nextStatus,
          resolved_by: nextStatus === 'resolved' ? staff.id : null,
          resolved_at: nextStatus === 'resolved' ? now : null,
        })
        .eq('id', requestId)
        .select('id, session_id, status')
        .single();

      if (reqErr || !updatedReq) {
        return jsonResponse(req, { error: 'Service request not found.' }, 404);
      }

      const { data: sess } = await supabase
        .from('table_sessions')
        .select('id, session_secret')
        .eq('id', updatedReq.session_id)
        .maybeSingle();

      if (sess) {
        await broadcastTabUpdate(supabase, sess.id, sess.session_secret, 'tab_updated', {
          reason: 'service_request_updated',
        });
      }

      return jsonResponse(req, { ok: true, request: updatedReq });
    }

    if (action === 'mark_cash_paid') {
      const sessionId = String(body?.session_id ?? '').trim();
      const provider = ['cash', 'card_pos', 'upi_pos'].includes(String(body?.provider))
        ? String(body.provider)
        : 'cash';

      if (!sessionId) {
        return jsonResponse(req, { error: 'Missing session_id.' }, 400);
      }

      const { data: sess, error: sessErr } = await supabase
        .from('table_sessions')
        .select('id, table_id, session_secret, status, total_paise, paid_paise')
        .eq('id', sessionId)
        .single();

      if (sessErr || !sess) {
        return jsonResponse(req, { error: 'Table session not found.' }, 404);
      }
      if (sess.status === 'closed') {
        return jsonResponse(req, { error: 'Cannot record payment on a closed tab.' }, 409);
      }

      const remainingPaise = Math.max(0, sess.total_paise - sess.paid_paise);
      if (remainingPaise <= 0) {
        return jsonResponse(req, { error: 'This tab has no remaining balance due.' }, 400);
      }

      const { data: payment, error: payErr } = await supabase
        .from('payments')
        .insert({
          session_id: sess.id,
          table_id: sess.table_id,
          provider,
          method: provider,
          amount_paise: remainingPaise,
          currency: 'INR',
          status: 'verified',
          recorded_by: staff.id,
          verified_at: now,
          raw_metadata: { recorded_via: 'manage-tab' },
        })
        .select('id, amount_paise, provider, status')
        .single();

      if (payErr) throw payErr;

      // DB trigger sync_session_paid_amount marks table_sessions.status = 'paid' automatically
      // Resolve open bill/cash service requests for this session
      await supabase
        .from('service_requests')
        .update({ status: 'resolved', resolved_by: staff.id, resolved_at: now })
        .eq('session_id', sess.id)
        .in('type', ['ask_bill', 'cash_payment'])
        .in('status', ['open', 'acknowledged']);

      await broadcastTabUpdate(supabase, sess.id, sess.session_secret, 'tab_updated', {
        reason: 'payment_verified',
        provider,
      });

      return jsonResponse(req, { ok: true, payment });
    }

    if (action === 'close_tab') {
      const sessionId = String(body?.session_id ?? '').trim();
      if (!sessionId) {
        return jsonResponse(req, { error: 'Missing session_id.' }, 400);
      }

      const { data: sess, error: sessErr } = await supabase
        .from('table_sessions')
        .select('id, session_secret, status')
        .eq('id', sessionId)
        .single();

      if (sessErr || !sess) {
        return jsonResponse(req, { error: 'Table session not found.' }, 404);
      }

      await supabase
        .from('table_sessions')
        .update({ status: 'closed', closed_at: now, closed_by: staff.id })
        .eq('id', sess.id);

      await supabase
        .from('service_requests')
        .update({ status: 'resolved', resolved_by: staff.id, resolved_at: now })
        .eq('session_id', sess.id)
        .in('status', ['open', 'acknowledged']);

      await broadcastTabUpdate(supabase, sess.id, sess.session_secret, 'tab_updated', {
        reason: 'session_closed',
      });

      return jsonResponse(req, { ok: true, closed_session_id: sess.id });
    }

    return jsonResponse(req, { error: 'Unsupported action.' }, 400);
  } catch (err) {
    console.error('manage-tab error:', err);
    return jsonResponse(req, { error: 'Could not complete action.' }, 500);
  }
});
