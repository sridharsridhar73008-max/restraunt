import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { broadcastTabUpdate, getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

const ALLOWED_STATUSES = new Set([
  'accepted',
  'preparing',
  'ready',
  'served',
  'cancelled',
]);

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

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData?.user) {
      return jsonResponse(req, { error: 'Invalid or expired staff session.' }, 401);
    }

    const supabase = getSupabaseAdmin();

    // Verify role strictly from public.staff_profiles (never user_metadata!)
    const { data: staff, error: staffError } = await supabase
      .from('staff_profiles')
      .select('id, role, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (staffError || !staff || !staff.is_active) {
      return jsonResponse(req, { error: 'Active staff profile required.' }, 403);
    }

    if (!['admin', 'counter', 'kitchen', 'waiter'].includes(staff.role)) {
      return jsonResponse(req, { error: 'Insufficient role permissions.' }, 403);
    }

    const body = await req.json();
    const orderId = String(body?.order_id ?? '').trim();
    const nextStatus = String(body?.status ?? '').trim();

    if (!orderId || !ALLOWED_STATUSES.has(nextStatus)) {
      return jsonResponse(req, { error: 'Invalid order_id or status.' }, 400);
    }

    // Kitchen cannot cancel orders; only admin/counter can cancel
    if (nextStatus === 'cancelled' && !['admin', 'counter'].includes(staff.role)) {
      return jsonResponse(req, { error: 'Only counter or admin staff can cancel orders.' }, 403);
    }

    const now = new Date().toISOString();
    const updatePayload: Record<string, unknown> = { status: nextStatus };

    if (nextStatus === 'accepted') {
      updatePayload.accepted_by = staff.id;
      updatePayload.accepted_at = now;
    } else if (nextStatus === 'preparing') {
      updatePayload.preparing_at = now;
    } else if (nextStatus === 'ready') {
      updatePayload.ready_at = now;
    } else if (nextStatus === 'served') {
      updatePayload.served_at = now;
    } else if (nextStatus === 'cancelled') {
      updatePayload.cancelled_at = now;
    }

    const { data: updatedOrder, error: updateError } = await supabase
      .from('orders')
      .update(updatePayload)
      .eq('id', orderId)
      .select('id, session_id, table_id, round_number, status')
      .single();

    if (updateError || !updatedOrder) {
      return jsonResponse(req, { error: 'Order not found.' }, 404);
    }

    // Keep item statuses in sync with the round
    await supabase
      .from('order_items')
      .update({ status: nextStatus })
      .eq('order_id', updatedOrder.id);

    // Fetch session secret solely to broadcast to that table's scoped channel
    const { data: sessionRow } = await supabase
      .from('table_sessions')
      .select('id, session_secret')
      .eq('id', updatedOrder.session_id)
      .maybeSingle();

    if (sessionRow) {
      await broadcastTabUpdate(supabase, sessionRow.id, sessionRow.session_secret, 'tab_updated', {
        reason: 'order_status_changed',
        order_id: updatedOrder.id,
        status: updatedOrder.status,
      });
    }

    return jsonResponse(req, { ok: true, order: updatedOrder });
  } catch (err) {
    console.error('update-order-status error:', err);
    return jsonResponse(req, { error: 'Could not update order status.' }, 500);
  }
});
