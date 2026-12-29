import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

export interface ValidatedSessionContext {
  table: {
    id: string;
    table_number: number;
    label: string;
    zone: string;
    capacity: number;
    qr_token: string;
    is_active: boolean;
  };
  session: {
    id: string;
    table_id: string;
    session_secret: string;
    status: 'open' | 'bill_requested' | 'paid' | 'closed';
    subtotal_paise: number;
    tax_paise: number;
    total_paise: number;
    paid_paise: number;
    active_phone_count: number;
    opened_at: string;
    bill_requested_at: string | null;
    paid_at: string | null;
    closed_at: string | null;
  };
}

export interface SessionAuthError {
  status: number;
  code: 'INVALID_TOKEN' | 'MISSING_SESSION' | 'SESSION_MISMATCH' | 'SESSION_CLOSED';
  message: string;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function validateTableAndSession(
  supabase: SupabaseClient,
  qrToken: string,
  sessionId: string | null,
  sessionSecret: string | null,
  options: { allowClosed?: boolean } = {},
): Promise<{ data: ValidatedSessionContext; error: null } | { data: null; error: SessionAuthError }> {
  const cleanToken = qrToken.trim();
  if (!cleanToken || cleanToken.length < 8) {
    return {
      data: null,
      error: { status: 404, code: 'INVALID_TOKEN', message: 'Invalid table link.' },
    };
  }

  const { data: table, error: tableError } = await supabase
    .from('tables')
    .select('id, table_number, label, zone, capacity, qr_token, is_active')
    .eq('qr_token', cleanToken)
    .eq('is_active', true)
    .maybeSingle();

  if (tableError || !table) {
    return {
      data: null,
      error: { status: 404, code: 'INVALID_TOKEN', message: 'This table QR/NFC link is not active.' },
    };
  }

  if (!sessionId || !sessionSecret) {
    return {
      data: null,
      error: {
        status: 401,
        code: 'MISSING_SESSION',
        message: 'Missing active table session credentials.',
      },
    };
  }

  const { data: session, error: sessionError } = await supabase
    .from('table_sessions')
    .select(
      'id, table_id, session_secret, status, subtotal_paise, tax_paise, total_paise, paid_paise, active_phone_count, opened_at, bill_requested_at, paid_at, closed_at',
    )
    .eq('id', sessionId)
    .maybeSingle();

  if (sessionError || !session || session.table_id !== table.id) {
    return {
      data: null,
      error: {
        status: 403,
        code: 'SESSION_MISMATCH',
        message: 'Session does not belong to this table.',
      },
    };
  }

  if (!timingSafeEqual(session.session_secret, sessionSecret)) {
    return {
      data: null,
      error: {
        status: 403,
        code: 'SESSION_MISMATCH',
        message: 'Invalid session credentials.',
      },
    };
  }

  if (session.status === 'closed' && !options.allowClosed) {
    return {
      data: null,
      error: {
        status: 409,
        code: 'SESSION_CLOSED',
        message: 'This tab has been closed. Please scan the table QR code to start a new tab.',
      },
    };
  }

  return { data: { table, session }, error: null };
}

export async function loadTabSnapshot(supabase: SupabaseClient, sessionId: string) {
  const [sessionRes, ordersRes, itemsRes, requestsRes, paymentsRes] = await Promise.all([
    supabase
      .from('table_sessions')
      .select(
        'id, table_id, status, subtotal_paise, tax_paise, total_paise, paid_paise, active_phone_count, opened_at, bill_requested_at, paid_at, closed_at, updated_at',
      )
      .eq('id', sessionId)
      .single(),
    supabase
      .from('orders')
      .select(
        'id, session_id, table_id, round_number, client_device_id, client_request_id, status, subtotal_paise, notes, accepted_at, preparing_at, ready_at, served_at, cancelled_at, created_at, updated_at',
      )
      .eq('session_id', sessionId)
      .order('round_number', { ascending: true }),
    supabase
      .from('order_items')
      .select(
        'id, order_id, session_id, menu_item_id, item_name, unit_price_paise, quantity, line_total_paise, notes, status, created_at',
      )
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true }),
    supabase
      .from('service_requests')
      .select('id, session_id, table_id, type, status, message, created_at, resolved_at, updated_at')
      .eq('session_id', sessionId)
      .in('status', ['open', 'acknowledged'])
      .order('created_at', { ascending: false }),
    supabase
      .from('payments')
      .select('id, session_id, provider, method, amount_paise, currency, status, verified_at, created_at')
      .eq('session_id', sessionId)
      .eq('status', 'verified')
      .order('created_at', { ascending: true }),
  ]);

  if (sessionRes.error) {
    throw sessionRes.error;
  }

  return {
    session: sessionRes.data,
    orders: ordersRes.data ?? [],
    order_items: itemsRes.data ?? [],
    service_requests: requestsRes.data ?? [],
    payments: paymentsRes.data ?? [],
  };
}
