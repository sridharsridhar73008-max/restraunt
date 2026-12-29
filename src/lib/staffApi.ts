import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Order, OrderItem, OrderStatus, Payment, RestaurantTable, TableSession } from '@/types/database';

export type PaymentCheckMode = 'account' | 'cash' | 'mixed' | 'unpaid';

export interface StaffOrderView extends Order {
  table_number: number;
  table_label: string;
  items: OrderItem[];
  payment_mode: PaymentCheckMode;
  session_total_paise: number;
  session_paid_paise: number;
  session_status: string;
  verified_payments: Array<Pick<Payment, 'id' | 'provider' | 'method' | 'amount_paise' | 'razorpay_payment_id' | 'verified_at' | 'created_at'>>;
}

function derivePaymentMode(
  payments: Array<Pick<Payment, 'provider'>>,
): PaymentCheckMode {
  if (payments.length === 0) return 'unpaid';
  const hasCash = payments.some((p) => p.provider === 'cash');
  const hasAccount = payments.some((p) => p.provider !== 'cash');
  if (hasCash && hasAccount) return 'mixed';
  if (hasCash) return 'cash';
  return 'account';
}

const DEMO_STORE_PREFIX = 'rqr_demo_table_';
const DEMO_ADMIN_CHANNEL = 'rqr-demo-staff-global';

function notifyDemoToken(qrToken: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(`rqr-demo-sync-${qrToken}`);
  ch.postMessage({ type: 'tab_updated', at: Date.now() });
  ch.close();

  const staffCh = new BroadcastChannel(DEMO_ADMIN_CHANNEL);
  staffCh.postMessage({ type: 'staff_updated', at: Date.now() });
  staffCh.close();
}

function readAllDemoTables(): Array<{
  qrToken: string;
  data: {
    table: Pick<RestaurantTable, 'id' | 'table_number' | 'label' | 'zone' | 'capacity'>;
    session: { id: string; status: string; subtotal_paise: number; tax_paise: number; total_paise: number; paid_paise: number; updated_at: string };
    orders: Order[];
    order_items: OrderItem[];
    payments?: Payment[];
  };
}> {
  const results: Array<{
    qrToken: string;
    data: {
      table: Pick<RestaurantTable, 'id' | 'table_number' | 'label' | 'zone' | 'capacity'>;
      session: { id: string; status: string; subtotal_paise: number; tax_paise: number; total_paise: number; paid_paise: number; updated_at: string };
      orders: Order[];
      order_items: OrderItem[];
      payments?: Payment[];
    };
  }> = [];

  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(DEMO_STORE_PREFIX)) continue;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      results.push({
        qrToken: key.slice(DEMO_STORE_PREFIX.length),
        data: JSON.parse(raw),
      });
    } catch {
      // ignore corrupted demo entries
    }
  }
  return results;
}

export async function fetchStaffOrders(): Promise<StaffOrderView[]> {
  if (!isSupabaseConfigured) {
    const tables = readAllDemoTables();
    const list: StaffOrderView[] = [];
    for (const entry of tables) {
      const itemsByOrder = new Map<string, OrderItem[]>();
      for (const item of entry.data.order_items ?? []) {
        const arr = itemsByOrder.get(item.order_id) ?? [];
        arr.push(item);
        itemsByOrder.set(item.order_id, arr);
      }
      const verifiedPays = (entry.data.payments ?? []).filter((p) => p.status === 'verified');
      const paymentMode = derivePaymentMode(verifiedPays);
      for (const order of entry.data.orders ?? []) {
        list.push({
          ...order,
          table_number: entry.data.table.table_number,
          table_label: entry.data.table.label,
          items: itemsByOrder.get(order.id) ?? [],
          payment_mode: paymentMode,
          session_total_paise: entry.data.session.total_paise ?? order.subtotal_paise,
          session_paid_paise: entry.data.session.paid_paise ?? 0,
          session_status: entry.data.session.status ?? 'open',
          verified_payments: verifiedPays.map((p) => ({
            id: p.id,
            provider: p.provider,
            method: p.method,
            amount_paise: p.amount_paise,
            razorpay_payment_id: p.razorpay_payment_id,
            verified_at: p.verified_at,
            created_at: p.created_at,
          })),
        });
      }
    }
    return list.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  }

  const [ordersRes, itemsRes, tablesRes, sessionsRes, paymentsRes] = await Promise.all([
    supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: true }),
    supabase
      .from('order_items')
      .select('*')
      .order('created_at', { ascending: true }),
    supabase.from('tables').select('id, table_number, label'),
    supabase.from('table_sessions').select('id, status, total_paise, paid_paise'),
    supabase
      .from('payments')
      .select('id, session_id, provider, method, amount_paise, razorpay_payment_id, verified_at, created_at')
      .eq('status', 'verified')
      .order('created_at', { ascending: true }),
  ]);

  if (ordersRes.error) throw ordersRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (tablesRes.error) throw tablesRes.error;

  const tableMap = new Map(
    (tablesRes.data ?? []).map((t) => [t.id, t as { id: string; table_number: number; label: string }]),
  );
  const sessionMap = new Map(
    ((sessionsRes.data ?? []) as Array<Pick<TableSession, 'id' | 'status' | 'total_paise' | 'paid_paise'>>).map(
      (s) => [s.id, s],
    ),
  );
  const paymentsBySession = new Map<string, StaffOrderView['verified_payments']>();
  for (const p of paymentsRes.data ?? []) {
    const arr = paymentsBySession.get(p.session_id) ?? [];
    arr.push(p as StaffOrderView['verified_payments'][number]);
    paymentsBySession.set(p.session_id, arr);
  }

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of (itemsRes.data ?? []) as OrderItem[]) {
    const arr = itemsByOrder.get(item.order_id) ?? [];
    arr.push(item);
    itemsByOrder.set(item.order_id, arr);
  }

  return ((ordersRes.data ?? []) as Order[]).map((order) => {
    const tbl = tableMap.get(order.table_id);
    const sess = sessionMap.get(order.session_id);
    const verifiedPays = paymentsBySession.get(order.session_id) ?? [];
    return {
      ...order,
      table_number: tbl?.table_number ?? 0,
      table_label: tbl?.label ?? 'Table',
      items: itemsByOrder.get(order.id) ?? [],
      payment_mode: derivePaymentMode(verifiedPays),
      session_total_paise: sess?.total_paise ?? order.subtotal_paise,
      session_paid_paise: sess?.paid_paise ?? 0,
      session_status: sess?.status ?? 'open',
      verified_payments: verifiedPays,
    };
  });
}

export async function advanceOrderStatus(
  orderId: string,
  nextStatus: Exclude<OrderStatus, 'new'>,
): Promise<void> {
  if (!isSupabaseConfigured) {
    const now = new Date().toISOString();
    const tables = readAllDemoTables();
    for (const entry of tables) {
      const target = entry.data.orders.find((o) => o.id === orderId);
      if (!target) continue;
      target.status = nextStatus;
      target.updated_at = now;
      if (nextStatus === 'accepted') target.accepted_at = now;
      if (nextStatus === 'preparing') target.preparing_at = now;
      if (nextStatus === 'ready') target.ready_at = now;
      if (nextStatus === 'served') target.served_at = now;
      if (nextStatus === 'cancelled') target.cancelled_at = now;

      for (const item of entry.data.order_items) {
        if (item.order_id === orderId) {
          item.status = nextStatus;
        }
      }

      if (nextStatus === 'cancelled') {
        const subtotal = entry.data.orders
          .filter((o) => o.status !== 'cancelled')
          .reduce((sum, o) => sum + o.subtotal_paise, 0);
        const tax = Math.round((subtotal * 500) / 10000);
        entry.data.session.subtotal_paise = subtotal;
        entry.data.session.tax_paise = tax;
        entry.data.session.total_paise = subtotal + tax;
        entry.data.session.updated_at = now;
      }

      localStorage.setItem(
        `${DEMO_STORE_PREFIX}${entry.qrToken}`,
        JSON.stringify(entry.data),
      );
      notifyDemoToken(entry.qrToken);
      return;
    }
    return;
  }

  // Call Edge Function so customer Broadcast channels also update in real time
  const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
    'update-order-status',
    {
      body: { order_id: orderId, status: nextStatus },
    },
  );

  if (error || data?.error) {
    throw new Error(data?.error || error?.message || 'Could not update order status.');
  }
}

export function subscribeToOrdersRealtime(
  onChange: () => void,
): () => void {
  if (!isSupabaseConfigured) {
    const channels: BroadcastChannel[] = [];
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith(DEMO_STORE_PREFIX)) {
        onChange();
      }
    };
    window.addEventListener('storage', onStorage);

    if (typeof BroadcastChannel !== 'undefined') {
      const globalCh = new BroadcastChannel(DEMO_ADMIN_CHANNEL);
      globalCh.onmessage = () => onChange();
      channels.push(globalCh);

      // Listen on active demo table channels too
      const known = new Set<string>(['demo-table-5', ...readAllDemoTables().map((t) => t.qrToken)]);
      for (const token of known) {
        const ch = new BroadcastChannel(`rqr-demo-sync-${token}`);
        ch.onmessage = () => onChange();
        channels.push(ch);
      }
    }

    // Gentle fallback poll in preview mode
    const poll = window.setInterval(onChange, 4000);

    return () => {
      window.removeEventListener('storage', onStorage);
      channels.forEach((ch) => ch.close());
      window.clearInterval(poll);
    };
  }

  const channel = supabase
    .channel('staff-orders-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      () => onChange(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'order_items' },
      () => onChange(),
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
