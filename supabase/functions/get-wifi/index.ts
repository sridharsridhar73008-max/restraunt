import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

// Returns Wi-Fi credentials ONLY when presented with an active table QR/NFC token
// (wifi_password is revoked from public anon table grants).

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const qrToken = String(body?.qr_token ?? '').trim();
    if (!qrToken || qrToken.length < 8) {
      return jsonResponse(req, { error: 'Invalid table link.' }, 404);
    }

    const supabase = getSupabaseAdmin();

    const { data: table } = await supabase
      .from('tables')
      .select('id')
      .eq('qr_token', qrToken)
      .eq('is_active', true)
      .maybeSingle();

    if (!table) {
      return jsonResponse(req, { error: 'Table link is not active.' }, 404);
    }

    const { data: settings, error } = await supabase
      .from('restaurants_settings')
      .select('name, wifi_ssid, wifi_password, wifi_security')
      .eq('id', 1)
      .single();

    if (error) throw error;

    return jsonResponse(req, {
      restaurant_name: settings.name,
      wifi_ssid: settings.wifi_ssid,
      wifi_password: settings.wifi_password,
      wifi_security: settings.wifi_security,
    });
  } catch (err) {
    console.error('get-wifi error:', err);
    return jsonResponse(req, { error: 'Could not load Wi-Fi details.' }, 500);
  }
});
