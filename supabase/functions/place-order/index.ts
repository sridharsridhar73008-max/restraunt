import { handlePreflight, jsonResponse } from '../_shared/cors.ts';
import { broadcastTabUpdate, getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';
import { loadTabSnapshot, validateTableAndSession } from '../_shared/sessionAuth.ts';

interface IncomingCartItem {
  menu_item_id: string;
  quantity: number;
  notes?: string;
}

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

    const clientDeviceId = String(body?.client_device_id ?? '').trim().slice(0, 64);
    const clientRequestId = body?.client_request_id
      ? String(body.client_request_id).trim().slice(0, 80)
      : null;
    const roundNotes = String(body?.notes ?? '').trim().slice(0, 300);
    const rawItems = Array.isArray(body?.items) ? (body.items as IncomingCartItem[]) : [];

    if (!clientDeviceId) {
      return jsonResponse(req, { error: 'Missing device identifier.' }, 400);
    }
    if (rawItems.length === 0 || rawItems.length > 40) {
      return jsonResponse(req, { error: 'Cart must contain between 1 and 40 items.' }, 400);
    }

    // Idempotency check: prevent duplicate rounds on double-tap / network retry
    if (clientRequestId) {
      const { data: existingOrder } = await supabase
        .from('orders')
        .select('id')
        .eq('client_request_id', clientRequestId)
        .eq('session_id', session.id)
        .maybeSingle();

      if (existingOrder) {
        const snapshot = await loadTabSnapshot(supabase, session.id);
        return jsonResponse(req, { order_id: existingOrder.id, deduplicated: true, ...snapshot });
      }
    }

    // Validate quantities & fetch authoritative menu prices from Postgres
    const sanitizedItems = rawItems.map((item) => {
      const qty = Math.floor(Number(item.quantity));
      if (!item.menu_item_id || !Number.isFinite(qty) || qty < 1 || qty > 50) {
        throw new Error('INVALID_ITEM_QUANTITY');
      }
      return {
        menu_item_id: String(item.menu_item_id),
        quantity: qty,
        notes: String(item.notes ?? '').trim().slice(0, 200),
      };
    });

    const uniqueIds = [...new Set(sanitizedItems.map((i) => i.menu_item_id))];
    const { data: menuRows, error: menuError } = await supabase
      .from('menu_items')
      .select('id, name, price_paise, is_available')
      .in('id', uniqueIds);

    if (menuError) throw menuError;

    const menuMap = new Map((menuRows ?? []).map((row) => [row.id, row]));
    for (const item of sanitizedItems) {
      const dbItem = menuMap.get(item.menu_item_id);
      if (!dbItem) {
        return jsonResponse(req, { error: 'One or more dishes are no longer on the menu.' }, 400);
      }
      if (!dbItem.is_available) {
        return jsonResponse(
          req,
          { error: `${dbItem.name} is currently sold out. Please remove it from your cart.` },
          409,
        );
      }
    }

    // Determine next round_number atomically (protected by unique constraint session_id, round_number)
    const { data: lastRound } = await supabase
      .from('orders')
      .select('round_number')
      .eq('session_id', session.id)
      .order('round_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextRound = (lastRound?.round_number ?? 0) + 1;

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        session_id: session.id,
        table_id: table.id,
        round_number: nextRound,
        client_device_id: clientDeviceId,
        client_request_id: clientRequestId,
        status: 'new',
        notes: roundNotes,
      })
      .select('id, round_number')
      .single();

    if (orderError) throw orderError;

    // Server ALWAYS sets unit_price_paise & item_name from DB (never trusts client price!)
    const orderItemsPayload = sanitizedItems.map((item) => {
      const dbItem = menuMap.get(item.menu_item_id)!;
      return {
        order_id: order.id,
        session_id: session.id,
        menu_item_id: dbItem.id,
        item_name: dbItem.name,
        unit_price_paise: dbItem.price_paise,
        quantity: item.quantity,
        notes: item.notes,
        status: 'new',
      };
    });

    const { error: itemsError } = await supabase.from('order_items').insert(orderItemsPayload);
    if (itemsError) {
      await supabase.from('orders').delete().eq('id', order.id);
      throw itemsError;
    }

    // If session had requested bill or was already paid and guests order another round, reopen for the new balance due (keeping paid_paise intact!)
    if (session.status === 'bill_requested' || session.status === 'paid') {
      await supabase
        .from('table_sessions')
        .update({ status: 'open', paid_at: null })
        .eq('id', session.id);
    }

    const snapshot = await loadTabSnapshot(supabase, session.id);

    await broadcastTabUpdate(supabase, session.id, session.session_secret, 'tab_updated', {
      reason: 'order_placed',
      order_id: order.id,
      round_number: order.round_number,
    });

    return jsonResponse(req, { order_id: order.id, round_number: order.round_number, ...snapshot }, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'INVALID_ITEM_QUANTITY') {
      return jsonResponse(req, { error: 'Item quantities must be between 1 and 50.' }, 400);
    }
    console.error('place-order error:', err);
    return jsonResponse(req, { error: 'Could not place order. Please try again.' }, 500);
  }
});
