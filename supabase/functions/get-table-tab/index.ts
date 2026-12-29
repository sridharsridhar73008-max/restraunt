import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { loadTabSnapshot, validateTableAndSession } from '../_shared/sessionAuth.ts';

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
      { allowClosed: true },
    );

    if (auth.error) {
      return jsonResponse(req, { code: auth.error.code, error: auth.error.message }, auth.error.status);
    }

    const snapshot = await loadTabSnapshot(supabase, auth.data.session.id);

    return jsonResponse(req, {
      table: {
        id: auth.data.table.id,
        table_number: auth.data.table.table_number,
        label: auth.data.table.label,
        zone: auth.data.table.zone,
        capacity: auth.data.table.capacity,
      },
      ...snapshot,
    });
  } catch (err) {
    console.error('get-table-tab error:', err);
    return jsonResponse(req, { error: 'Could not load tab.' }, 500);
  }
});
