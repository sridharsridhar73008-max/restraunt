import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  Booking,
  Order,
  OrderItem,
  Payment,
  RestaurantTable,
  ServiceRequest,
  TableSession,
} from '@/types/database';

export type FloorTableStatus = 'free' | 'ordering' | 'needs_help' | 'paid';

export interface FloorTableCard {
  table: Pick<RestaurantTable, 'id' | 'table_number' | 'label' | 'zone' | 'capacity' | 'pos_x' | 'pos_y'>;
  session: TableSession | null;
  status: FloorTableStatus;
  openRequests: ServiceRequest[];
  orderCount: number;
  unservedCount: number;
  qrTokenPreview?: string;
}

export interface LiveFloorSnapshot {
  tables: FloorTableCard[];
  openRequests: Array<ServiceRequest & { table_label: string; table_number: number }>;
  todaySalesPaise: number;
  onlineSalesPaise: number;
  onlineCount: number;
  offlineSalesPaise: number;
  offlineCount: number;
  paidTabsToday: number;
  openBillTotalPaise: number;
  upcomingBookings: Array<Booking & { table_label?: string }>;
}

const DEMO_STORE_PREFIX = 'rqr_demo_table_';
const DEMO_PAYMENTS_LOG_KEY = 'rqr_demo_verified_payments';
const DEMO_ADMIN_CHANNEL = 'rqr-demo-staff-global';

const DEMO_FLOOR_TABLES = [
  { id: 'demo-table-1', table_number: 1, label: 'Table 1', zone: 'Window', capacity: 2, pos_x: 1, pos_y: 1 },
  { id: 'demo-table-2', table_number: 2, label: 'Table 2', zone: 'Window', capacity: 2, pos_x: 2, pos_y: 1 },
  { id: 'demo-table-3', table_number: 3, label: 'Table 3', zone: 'Window', capacity: 4, pos_x: 3, pos_y: 1 },
  { id: 'demo-table-4', table_number: 4, label: 'Table 4', zone: 'Main Dining', capacity: 4, pos_x: 1, pos_y: 2 },
  { id: 'demo-table-5', table_number: 5, label: 'Table 5', zone: 'Main Dining', capacity: 4, pos_x: 2, pos_y: 2 },
  { id: 'demo-table-6', table_number: 6, label: 'Table 6', zone: 'Main Dining', capacity: 6, pos_x: 3, pos_y: 2 },
  { id: 'demo-table-7', table_number: 7, label: 'Table 7', zone: 'Main Dining', capacity: 4, pos_x: 1, pos_y: 3 },
  { id: 'demo-table-8', table_number: 8, label: 'Table 8', zone: 'Patio', capacity: 4, pos_x: 2, pos_y: 3 },
  { id: 'demo-table-9', table_number: 9, label: 'Table 9', zone: 'Patio', capacity: 6, pos_x: 3, pos_y: 3 },
  { id: 'demo-table-10', table_number: 10, label: 'Table 10', zone: 'Patio', capacity: 2, pos_x: 1, pos_y: 4 },
  { id: 'demo-table-11', table_number: 11, label: 'Table 11', zone: 'Lounge', capacity: 6, pos_x: 2, pos_y: 4 },
  { id: 'demo-table-12', table_number: 12, label: 'Table 12', zone: 'Lounge', capacity: 8, pos_x: 3, pos_y: 4 },
];

interface DemoRawState {
  table: { id: string; table_number: number; label: string; zone: string; capacity: number };
  session: TableSession;
  session_secret: string;
  orders: Order[];
  order_items: OrderItem[];
  service_requests: ServiceRequest[];
  payments: Payment[];
}

function readDemoEntries(): Array<{ qrToken: string; state: DemoRawState }> {
  const entries: Array<{ qrToken: string; state: DemoRawState }> = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(DEMO_STORE_PREFIX)) continue;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      entries.push({
        qrToken: key.slice(DEMO_STORE_PREFIX.length),
        state: JSON.parse(raw) as DemoRawState,
      });
    } catch {
      // skip invalid
    }
  }
  return entries;
}

function broadcastDemoChange(qrToken?: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  if (qrToken) {
    const ch = new BroadcastChannel(`rqr-demo-sync-${qrToken}`);
    ch.postMessage({ type: 'tab_updated', at: Date.now() });
    ch.close();
  }
  const staffCh = new BroadcastChannel(DEMO_ADMIN_CHANNEL);
  staffCh.postMessage({ type: 'staff_updated', at: Date.now() });
  staffCh.close();
}

function readDemoPaymentsLog(): Payment[] {
  try {
    const raw = localStorage.getItem(DEMO_PAYMENTS_LOG_KEY);
    return raw ? (JSON.parse(raw) as Payment[]) : [];
  } catch {
    return [];
  }
}

function readDemoBookings(): Booking[] {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const raw = localStorage.getItem('rqr_demo_bookings');
    if (raw) return JSON.parse(raw) as Booking[];
  } catch {
    // fallback below
  }
  return [
    {
      id: 'demo-b1',
      table_id: 'demo-table-3',
      booking_date: today,
      time_slot: '19:00',
      guest_count: 4,
      guest_name: 'Ananya Rao',
      guest_phone: '+91 98450 11223',
      special_request: 'Window seat if available',
      status: 'confirmed',
      handled_by: null,
      confirmation_code: 'CYR412',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'demo-b2',
      table_id: 'demo-table-1',
      booking_date: today,
      time_slot: '20:00',
      guest_count: 2,
      guest_name: 'Karthik Menon',
      guest_phone: '+91 99001 44556',
      special_request: 'Anniversary dessert note',
      status: 'pending',
      handled_by: null,
      confirmation_code: 'CYR889',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
}

function deriveStatus(
  session: TableSession | null,
  openRequests: ServiceRequest[],
): FloorTableStatus {
  if (!session || session.status === 'closed') return 'free';
  if (openRequests.length > 0 || session.status === 'bill_requested') return 'needs_help';
  if (session.status === 'paid') return 'paid';
  return 'ordering';
}

export async function fetchLiveFloor(): Promise<LiveFloorSnapshot> {
  const today = new Date().toISOString().slice(0, 10);

  if (!isSupabaseConfigured) {
    const entries = readDemoEntries();
    const byTableNumber = new Map<number, { qrToken: string; state: DemoRawState }>();
    for (const e of entries) {
      if (e.state.session.status !== 'closed') {
        byTableNumber.set(e.state.table.table_number, e);
      }
    }

    const tableCards: FloorTableCard[] = DEMO_FLOOR_TABLES.map((t) => {
      const active = byTableNumber.get(t.table_number);
      const session = active?.state.session ?? null;
      const openRequests = (active?.state.service_requests ?? []).filter(
        (r) => r.status === 'open' || r.status === 'acknowledged',
      );
      const orders = (active?.state.orders ?? []).filter((o) => o.status !== 'cancelled');
      return {
        table: t,
        session,
        status: deriveStatus(session, openRequests),
        openRequests,
        orderCount: orders.length,
        unservedCount: orders.filter((o) => o.status !== 'served').length,
        qrTokenPreview: active?.qrToken ?? `demo-table-${t.table_number}`,
      };
    });

    const openRequests = tableCards
      .flatMap((c) =>
        c.openRequests.map((r) => ({
          ...r,
          table_label: c.table.label,
          table_number: c.table.table_number,
        })),
      )
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    const payLog = readDemoPaymentsLog().filter((p) =>
      (p.verified_at ?? p.created_at).startsWith(today),
    );
    const todaySalesPaise = payLog.reduce((s, p) => s + p.amount_paise, 0);
    const onlinePays = payLog.filter((p) => p.provider === 'razorpay');
    const offlinePays = payLog.filter((p) => p.provider !== 'razorpay');
    const onlineSalesPaise = onlinePays.reduce((s, p) => s + p.amount_paise, 0);
    const offlineSalesPaise = offlinePays.reduce((s, p) => s + p.amount_paise, 0);
    const paidTabsToday = new Set(payLog.map((p) => p.session_id)).size;
    const openBillTotalPaise = tableCards
      .filter((c) => c.session && c.session.status !== 'paid')
      .reduce((s, c) => s + (c.session?.total_paise ?? 0), 0);

    const tableLabelMap = new Map(DEMO_FLOOR_TABLES.map((t) => [t.id, t.label]));
    const upcomingBookings = readDemoBookings()
      .filter((b) => b.booking_date >= today && ['pending', 'confirmed', 'seated'].includes(b.status))
      .map((b) => ({ ...b, table_label: b.table_id ? tableLabelMap.get(b.table_id) : undefined }));

    return {
      tables: tableCards,
      openRequests,
      todaySalesPaise,
      onlineSalesPaise,
      onlineCount: onlinePays.length,
      offlineSalesPaise,
      offlineCount: offlinePays.length,
      paidTabsToday,
      openBillTotalPaise,
      upcomingBookings,
    };
  }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [tablesRes, sessionsRes, ordersRes, reqsRes, payRes, bookingsRes] =
    await Promise.all([
      supabase
        .from('tables')
        .select('id, table_number, label, zone, capacity, pos_x, pos_y, is_active')
        .eq('is_active', true)
        .order('table_number', { ascending: true }),
      supabase
        .from('table_sessions')
        .select('*')
        .in('status', ['open', 'bill_requested', 'paid']),
      supabase
        .from('orders')
        .select('id, session_id, status')
        .neq('status', 'cancelled'),
      supabase
        .from('service_requests')
        .select('*')
        .in('status', ['open', 'acknowledged'])
        .order('created_at', { ascending: true }),
      supabase
        .from('payments')
        .select('id, session_id, provider, amount_paise, status, verified_at, created_at')
        .eq('status', 'verified')
        .gte('verified_at', startOfDay.toISOString()),
      supabase
        .from('bookings')
        .select('*')
        .gte('booking_date', today)
        .in('status', ['pending', 'confirmed', 'seated'])
        .order('booking_date', { ascending: true })
        .order('time_slot', { ascending: true })
        .limit(12),
    ]);

  if (tablesRes.error) throw tablesRes.error;
  if (sessionsRes.error) throw sessionsRes.error;

  const tables = (tablesRes.data ?? []) as FloorTableCard['table'][];
  const sessionsByTable = new Map(
    ((sessionsRes.data ?? []) as TableSession[]).map((s) => [s.table_id, s]),
  );
  const reqsBySession = new Map<string, ServiceRequest[]>();
  for (const r of (reqsRes.data ?? []) as ServiceRequest[]) {
    const arr = reqsBySession.get(r.session_id) ?? [];
    arr.push(r);
    reqsBySession.set(r.session_id, arr);
  }
  const ordersBySession = new Map<string, Array<{ status: string }>>();
  for (const o of ordersRes.data ?? []) {
    const arr = ordersBySession.get(o.session_id) ?? [];
    arr.push(o);
    ordersBySession.set(o.session_id, arr);
  }

  const tableCards: FloorTableCard[] = tables.map((t) => {
    const session = sessionsByTable.get(t.id) ?? null;
    const openReqs = session ? reqsBySession.get(session.id) ?? [] : [];
    const sessOrders = session ? ordersBySession.get(session.id) ?? [] : [];
    return {
      table: t,
      session,
      status: deriveStatus(session, openReqs),
      openRequests: openReqs,
      orderCount: sessOrders.length,
      unservedCount: sessOrders.filter((o) => o.status !== 'served').length,
    };
  });

  const tableById = new Map(tables.map((t) => [t.id, t]));
  const openRequests = ((reqsRes.data ?? []) as ServiceRequest[]).map((r) => {
    const tbl = tableById.get(r.table_id);
    return {
      ...r,
      table_label: tbl?.label ?? 'Table',
      table_number: tbl?.table_number ?? 0,
    };
  });

  const verifiedToday = (payRes.data ?? []) as Array<{
    session_id: string;
    provider: string;
    amount_paise: number;
  }>;
  const todaySalesPaise = verifiedToday.reduce((sum, p) => sum + p.amount_paise, 0);
  const onlinePays = verifiedToday.filter((p) => p.provider === 'razorpay');
  const offlinePays = verifiedToday.filter((p) => p.provider !== 'razorpay');
  const onlineSalesPaise = onlinePays.reduce((sum, p) => sum + p.amount_paise, 0);
  const offlineSalesPaise = offlinePays.reduce((sum, p) => sum + p.amount_paise, 0);
  const paidTabsToday = new Set(verifiedToday.map((p) => p.session_id)).size;
  const openBillTotalPaise = tableCards
    .filter((c) => c.session && c.session.status !== 'paid')
    .reduce((sum, c) => sum + (c.session?.total_paise ?? 0), 0);

  const upcomingBookings = ((bookingsRes.data ?? []) as Booking[]).map((b) => ({
    ...b,
    table_label: b.table_id ? tableById.get(b.table_id)?.label : undefined,
  }));

  return {
    tables: tableCards,
    openRequests,
    todaySalesPaise,
    onlineSalesPaise,
    onlineCount: onlinePays.length,
    offlineSalesPaise,
    offlineCount: offlinePays.length,
    paidTabsToday,
    openBillTotalPaise,
    upcomingBookings,
  };
}

export async function resolveServiceRequest(
  requestId: string,
  status: 'acknowledged' | 'resolved' = 'resolved',
): Promise<void> {
  if (!isSupabaseConfigured) {
    const now = new Date().toISOString();
    for (const { qrToken, state } of readDemoEntries()) {
      const target = state.service_requests.find((r) => r.id === requestId);
      if (!target) continue;
      target.status = status;
      if (status === 'resolved') target.resolved_at = now;
      target.updated_at = now;
      localStorage.setItem(`${DEMO_STORE_PREFIX}${qrToken}`, JSON.stringify(state));
      broadcastDemoChange(qrToken);
      return;
    }
    return;
  }

  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'manage-tab',
    { body: { action: 'resolve_request', request_id: requestId, status } },
  );
  if (error || data?.error) throw new Error(data?.error || error?.message || 'Action failed.');
}

export async function markSessionCashPaid(
  sessionId: string,
  provider: 'cash' | 'card_pos' | 'upi_pos' = 'cash',
): Promise<void> {
  if (!isSupabaseConfigured) {
    const now = new Date().toISOString();
    for (const { qrToken, state } of readDemoEntries()) {
      if (state.session.id !== sessionId) continue;
      const due = Math.max(0, state.session.total_paise - state.session.paid_paise);
      if (due <= 0) throw new Error('No remaining balance due.');
      const payment: Payment = {
        id: `demo-pay-${Date.now().toString(36)}`,
        session_id: state.session.id,
        table_id: state.table.id,
        provider,
        method: provider,
        amount_paise: due,
        currency: 'INR',
        status: 'verified',
        razorpay_order_id: null,
        razorpay_payment_id: null,
        recorded_by: 'preview-waiter',
        verified_at: now,
        created_at: now,
        updated_at: now,
      };
      state.payments.push(payment);
      state.session.paid_paise += due;
      state.session.status = 'paid';
      state.session.paid_at = now;
      state.session.updated_at = now;
      for (const r of state.service_requests) {
        if ((r.type === 'ask_bill' || r.type === 'cash_payment') && r.status !== 'resolved') {
          r.status = 'resolved';
          r.resolved_at = now;
        }
      }
      localStorage.setItem(`${DEMO_STORE_PREFIX}${qrToken}`, JSON.stringify(state));

      const log = readDemoPaymentsLog();
      log.push(payment);
      localStorage.setItem(DEMO_PAYMENTS_LOG_KEY, JSON.stringify(log));

      broadcastDemoChange(qrToken);
      return;
    }
    throw new Error('Session not found.');
  }

  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'manage-tab',
    { body: { action: 'mark_cash_paid', session_id: sessionId, provider } },
  );
  if (error || data?.error) throw new Error(data?.error || error?.message || 'Could not mark paid.');
}

export async function closeTableTab(sessionId: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const now = new Date().toISOString();
    for (const { qrToken, state } of readDemoEntries()) {
      if (state.session.id !== sessionId) continue;
      state.session.status = 'closed';
      state.session.closed_at = now;
      state.session.updated_at = now;
      for (const r of state.service_requests) {
        r.status = 'resolved';
        r.resolved_at = now;
      }
      localStorage.setItem(`${DEMO_STORE_PREFIX}${qrToken}`, JSON.stringify(state));
      broadcastDemoChange(qrToken);
      return;
    }
    return;
  }

  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'manage-tab',
    { body: { action: 'close_tab', session_id: sessionId } },
  );
  if (error || data?.error) throw new Error(data?.error || error?.message || 'Could not close tab.');
}

export function subscribeToFloorRealtime(onChange: () => void): () => void {
  if (!isSupabaseConfigured) {
    const channels: BroadcastChannel[] = [];
    const onStorage = (e: StorageEvent) => {
      if (e.key && (e.key.startsWith(DEMO_STORE_PREFIX) || e.key === DEMO_PAYMENTS_LOG_KEY || e.key === 'rqr_demo_bookings')) {
        onChange();
      }
    };
    window.addEventListener('storage', onStorage);

    if (typeof BroadcastChannel !== 'undefined') {
      const globalCh = new BroadcastChannel(DEMO_ADMIN_CHANNEL);
      globalCh.onmessage = () => onChange();
      channels.push(globalCh);

      const tokens = new Set<string>(['demo-table-5', ...readDemoEntries().map((e) => e.qrToken)]);
      for (const t of tokens) {
        const ch = new BroadcastChannel(`rqr-demo-sync-${t}`);
        ch.onmessage = () => onChange();
        channels.push(ch);
      }
    }

    const poll = window.setInterval(onChange, 4000);
    return () => {
      window.removeEventListener('storage', onStorage);
      channels.forEach((c) => c.close());
      window.clearInterval(poll);
    };
  }

  const channel = supabase
    .channel('staff-floor-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'table_sessions' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'payments' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, onChange)
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
