import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { loadTabSnapshot } from '../_shared/sessionAuth.ts';

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const qrToken = String(body?.qr_token ?? '').trim();
    const isFreshJoin = Boolean(body?.is_new_device);

    if (!qrToken || qrToken.length < 8) {
      return jsonResponse(req, { code: 'INVALID_TOKEN', error: 'Invalid table link.' }, 404);
    }

    const supabase = getSupabaseAdmin();

    const { data: table, error: tableError } = await supabase
      .from('tables')
      .select('id, table_number, label, zone, capacity, is_active')
      .eq('qr_token', qrToken)
      .eq('is_active', true)
      .maybeSingle();

    if (tableError || !table) {
      return jsonResponse(
        req,
        { code: 'INVALID_TOKEN', error: 'This table QR/NFC link is invalid or inactive.' },
        404,
      );
    }

    // Look for the table's current active tab (open, bill_requested, or paid-waiting-to-close)
    let { data: activeSession } = await supabase
      .from('table_sessions')
      .select('id, session_secret, status, active_phone_count')
      .eq('table_id', table.id)
      .in('status', ['open', 'bill_requested', 'paid'])
      .maybeSingle();

    if (!activeSession) {
      const { data: created, error: createError } = await supabase
        .from('table_sessions')
        .insert({ table_id: table.id, status: 'open', active_phone_count: 1 })
        .select('id, session_secret, status, active_phone_count')
        .single();

      if (createError) {
        // Handle simultaneous scan race condition via unique partial index
        const { data: retry } = await supabase
          .from('table_sessions')
          .select('id, session_secret, status, active_phone_count')
          .eq('table_id', table.id)
          .in('status', ['open', 'bill_requested', 'paid'])
          .maybeSingle();
        if (!retry) {
          throw createError;
        }
        activeSession = retry;
      } else {
        activeSession = created;
      }
    } else if (isFreshJoin) {
      await supabase
        .from('table_sessions')
        .update({ active_phone_count: (activeSession.active_phone_count ?? 0) + 1 })
        .eq('id', activeSession.id);
    }

    const [settingsRes, snapshot] = await Promise.all([
      supabase
        .from('restaurants_settings')
        .select(
          'id, name, tagline, logo_url, address, phone, currency, tax_rate_bps, google_review_url, opening_hours_json',
        )
        .eq('id', 1)
        .single(),
      loadTabSnapshot(supabase, activeSession.id),
    ]);

    return jsonResponse(req, {
      table,
      restaurant: settingsRes.data,
      session_secret: activeSession.session_secret,
      realtime_channel: `tab:${activeSession.id}:${activeSession.session_secret.slice(0, 12)}`,
      ...snapshot,
    });
  } catch (err) {
    console.error('join-table-session error:', err);
    return jsonResponse(req, { error: 'Could not open table session.' }, 500);
  }
});
