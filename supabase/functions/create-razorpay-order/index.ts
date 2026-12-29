import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { validateTableAndSession } from '../_shared/sessionAuth.ts';

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const keyId = Deno.env.get('RAZORPAY_KEY_ID');
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!keyId || !keySecret) {
      return jsonResponse(
        req,
        { error: 'Razorpay is not configured on the server yet.' },
        503,
      );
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

    const { table, session } = auth.data;

    // Server ALWAYS calculates authoritative amount due from table_sessions (never trusts client!)
    const amountPaise = Math.max(0, session.total_paise - session.paid_paise);
    if (amountPaise < 100) {
      return jsonResponse(
        req,
        { error: amountPaise === 0 ? 'This tab is already paid in full.' : 'Minimum online payment is ₹1.' },
        400,
      );
    }

    // Fetch restaurant name for checkout display
    const { data: settings } = await supabase
      .from('restaurants_settings')
      .select('name')
      .eq('id', 1)
      .maybeSingle();

    const receipt = `tbl${table.table_number}_${session.id.slice(0, 8)}_${Date.now().toString(36)}`;
    const basicAuth = btoa(`${keyId}:${keySecret}`);

    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: receipt.slice(0, 40),
        notes: {
          session_id: session.id,
          table_id: table.id,
          table_number: String(table.table_number),
        },
      }),
    });

    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      console.error('Razorpay order creation failed:', rzpRes.status, errText);
      return jsonResponse(req, { error: 'Could not initialize payment gateway.' }, 502);
    }

    const rzpOrder = await rzpRes.json();

    // Persist pending payment intent linked to this session
    const { error: insertErr } = await supabase.from('payments').insert({
      session_id: session.id,
      table_id: table.id,
      provider: 'razorpay',
      amount_paise: amountPaise,
      currency: 'INR',
      status: 'created',
      razorpay_order_id: rzpOrder.id,
      raw_metadata: { receipt: rzpOrder.receipt, mode: keyId.startsWith('rzp_test_') ? 'test' : 'live' },
    });

    if (insertErr) throw insertErr;

    return jsonResponse(req, {
      key_id: keyId, // Public publishable key ID only — NEVER return keySecret!
      razorpay_order_id: rzpOrder.id,
      amount_paise: amountPaise,
      currency: 'INR',
      restaurant_name: settings?.name ?? 'Restaurant',
      description: `${table.label} shared bill`,
    });
  } catch (err) {
    console.error('create-razorpay-order error:', err);
    return jsonResponse(req, { error: 'Could not start payment.' }, 500);
  }
});
