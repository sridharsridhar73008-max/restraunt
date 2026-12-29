import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  const preflight = handlePreflight(req);
  if (preflight) return preflight;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  try {
    const body = await req.json();
    const qrToken = String(body?.qr_token ?? '').trim();
    const sessionId = body?.session_id ? String(body.session_id).trim() : null;
    const rating = Math.floor(Number(body?.rating));
    const comment = String(body?.comment ?? '').trim().slice(0, 600);
    const guestName = String(body?.guest_name ?? '').trim().slice(0, 80);

    if (!qrToken) {
      return jsonResponse(req, { error: 'Missing table token.' }, 400);
    }
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return jsonResponse(req, { error: 'Rating must be between 1 and 5 stars.' }, 400);
    }

    const supabase = getSupabaseAdmin();

    const { data: table } = await supabase
      .from('tables')
      .select('id')
      .eq('qr_token', qrToken)
      .eq('is_active', true)
      .maybeSingle();

    if (!table) {
      return jsonResponse(req, { error: 'Invalid table link.' }, 404);
    }

    const { data: review, error } = await supabase
      .from('reviews')
      .insert({
        table_id: table.id,
        session_id: sessionId,
        rating,
        comment,
        guest_name: guestName,
      })
      .select('id, rating, created_at')
      .single();

    if (error) throw error;

    return jsonResponse(req, { ok: true, review }, 201);
  } catch (err) {
    console.error('submit-review error:', err);
    return jsonResponse(req, { error: 'Could not submit review.' }, 500);
  }
});
