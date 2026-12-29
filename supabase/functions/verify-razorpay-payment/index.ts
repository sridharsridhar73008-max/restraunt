import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { hmacSha256Hex, timingSafeEqualHex } from '../_shared/crypto.ts';
import { broadcastTabUpdate, getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { loadTabSnapshot, validateTableAndSession } from '../_shared/sessionAuth.ts';

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keySecret) {
      return jsonResponse(req, { error: 'Razorpay secret not configured on server.' }, 503);
    }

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

    const razorpayOrderId = String(body?.razorpay_order_id ?? '').trim();
    const razorpayPaymentId = String(body?.razorpay_payment_id ?? '').trim();
    const razorpaySignature = String(body?.razorpay_signature ?? '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return jsonResponse(req, { error: 'Missing Razorpay verification fields.' }, 400);
    }

    // 1. Verify HMAC-SHA256 signature using server secret
    const expectedSignature = await hmacSha256Hex(
      keySecret,
      `${razorpayOrderId}|${razorpayPaymentId}`,
    );

    if (!timingSafeEqualHex(expectedSignature, razorpaySignature)) {
      console.warn('Invalid Razorpay signature for order:', razorpayOrderId);
      return jsonResponse(req, { error: 'Payment signature verification failed.' }, 400);
    }

    // 2. Confirm the Razorpay order belongs to THIS exact session
    const { data: paymentRow, error: payFetchErr } = await supabase
      .from('payments')
      .select('id, session_id, status, amount_paise')
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();

    if (payFetchErr || !paymentRow || paymentRow.session_id !== auth.data.session.id) {
      return jsonResponse(req, { error: 'Payment order does not match this table session.' }, 403);
    }

    const now = new Date().toISOString();
    if (paymentRow.status !== 'verified') {
      const { error: updateErr } = await supabase
        .from('payments')
        .update({
          status: 'verified',
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: razorpaySignature,
          method: body?.method ? String(body.method).slice(0, 40) : 'razorpay',
          verified_at: now,
        })
        .eq('id', paymentRow.id);

      if (updateErr) throw updateErr;

      // Resolve any open bill/cash requests now that tab is paid
      await supabase
        .from('service_requests')
        .update({ status: 'resolved', resolved_at: now })
        .eq('session_id', auth.data.session.id)
        .in('type', ['ask_bill', 'cash_payment'])
        .in('status', ['open', 'acknowledged']);
    }

    const snapshot = await loadTabSnapshot(supabase, auth.data.session.id);

    await broadcastTabUpdate(
      supabase,
      auth.data.session.id,
      auth.data.session.session_secret,
      'tab_updated',
      { reason: 'payment_verified', provider: 'razorpay' },
    );

    return jsonResponse(req, { verified: true, ...snapshot });
  } catch (err) {
    console.error('verify-razorpay-payment error:', err);
    return jsonResponse(req, { error: 'Could not verify payment.' }, 500);
  }
});
