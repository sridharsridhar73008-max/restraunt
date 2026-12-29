import { hmacSha256Hex, timingSafeEqualHex } from '../_shared/crypto.ts';
import { broadcastTabUpdate, getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

// Razorpay server-to-server webhook (configure URL in Razorpay Dashboard -> Webhooks)
// Always verifies x-razorpay-signature against the RAW request body before changing DB state.

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
    if (!webhookSecret) {
      return new Response(JSON.stringify({ error: 'Webhook secret not configured.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') ?? '';
    const eventId = req.headers.get('x-razorpay-event-id') ?? '';

    const expected = await hmacSha256Hex(webhookSecret, rawBody);
    if (!timingSafeEqualHex(expected, signature)) {
      console.warn('Rejected Razorpay webhook: invalid signature');
      return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const event = JSON.parse(rawBody);
    const eventType = String(event?.event ?? '');
    const paymentEntity = event?.payload?.payment?.entity;
    const orderEntity = event?.payload?.order?.entity;
    const razorpayOrderId = String(paymentEntity?.order_id ?? orderEntity?.id ?? '').trim();

    if (!razorpayOrderId) {
      return new Response(JSON.stringify({ ok: true, ignored: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const supabase = getSupabaseAdmin();

    // Idempotency guard against duplicate webhook deliveries
    if (eventId) {
      const { data: existingEvent } = await supabase
        .from('payments')
        .select('id')
        .eq('webhook_event_id', eventId)
        .maybeSingle();

      if (existingEvent) {
        return new Response(JSON.stringify({ ok: true, deduplicated: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    const { data: paymentRow } = await supabase
      .from('payments')
      .select('id, session_id, status')
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();

    if (!paymentRow) {
      return new Response(JSON.stringify({ ok: true, unknown_order: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const now = new Date().toISOString();

    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      await supabase
        .from('payments')
        .update({
          status: 'verified',
          razorpay_payment_id: paymentEntity?.id ?? null,
          method: paymentEntity?.method ?? 'razorpay',
          webhook_event_id: eventId || null,
          verified_at: now,
          raw_metadata: { webhook_event: eventType },
        })
        .eq('id', paymentRow.id);

      await supabase
        .from('service_requests')
        .update({ status: 'resolved', resolved_at: now })
        .eq('session_id', paymentRow.session_id)
        .in('type', ['ask_bill', 'cash_payment'])
        .in('status', ['open', 'acknowledged']);

      const { data: sess } = await supabase
        .from('table_sessions')
        .select('id, session_secret')
        .eq('id', paymentRow.session_id)
        .maybeSingle();

      if (sess) {
        await broadcastTabUpdate(supabase, sess.id, sess.session_secret, 'tab_updated', {
          reason: 'payment_verified_webhook',
        });
      }
    } else if (eventType === 'payment.failed' && paymentRow.status !== 'verified') {
      await supabase
        .from('payments')
        .update({
          status: 'failed',
          webhook_event_id: eventId || null,
          raw_metadata: {
            webhook_event: eventType,
            error_description: paymentEntity?.error_description ?? null,
          },
        })
        .eq('id', paymentRow.id);
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('razorpay-webhook error:', err);
    return new Response(JSON.stringify({ error: 'Webhook processing error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
