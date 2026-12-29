import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { DEMO_CATEGORIES, DEMO_MENU_ITEMS, DEMO_RESTAURANT } from '@/lib/demoSeed';
import type {
  Category,
  MenuItem,
  Order,
  OrderItem,
  Payment,
  RestaurantSettings,
  ServiceRequest,
  ServiceRequestType,
  TableSession,
} from '@/types/database';

export interface TableInfo {
  id: string;
  table_number: number;
  label: string;
  zone: string;
  capacity: number;
}

export interface TabSnapshot {
  table: TableInfo;
  restaurant?: RestaurantSettings;
  session: TableSession;
  session_secret?: string;
  realtime_channel?: string;
  orders: Order[];
  order_items: OrderItem[];
  service_requests: ServiceRequest[];
  payments: Payment[];
}

export class TableApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'TableApiError';
    this.code = code;
    this.status = status;
  }
}

async function invokeFunction<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T & { error?: string; code?: string }>(
    fnName,
    { body },
  );

  if (error) {
    let message = error.message || 'Request failed';
    let code: string | undefined;
    let status: number | undefined;
    try {
      const maybeContext = (error as { context?: Response }).context;
      if (maybeContext) {
        status = maybeContext.status;
        const json = await maybeContext.json();
        if (json?.error) message = json.error;
        if (json?.code) code = json.code;
      }
    } catch {
      // keep default error message
    }
    throw new TableApiError(message, code, status);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new TableApiError(String(data.error), (data as { code?: string }).code);
  }

  return data as T;
}

// =========================================================================
// Local Preview Store (used ONLY when VITE_SUPABASE_URL is not configured)
// Enables multi-tab phone simulation on the same table via BroadcastChannel
// =========================================================================
const DEMO_STORE_PREFIX = 'rqr_demo_table_';

interface DemoTableState {
  table: TableInfo;
  session: TableSession;
  session_secret: string;
  orders: Order[];
  order_items: OrderItem[];
  service_requests: ServiceRequest[];
  payments: Payment[];
}

function parseDemoTableNumber(qrToken: string): number {
  const match = qrToken.match(/(\d+)/);
  const n = match ? parseInt(match[1], 10) : 5;
  return n >= 1 && n <= 20 ? n : 5;
}

function getDemoStateKey(qrToken: string) {
  return `${DEMO_STORE_PREFIX}${qrToken}`;
}

export function getDemoBroadcastChannelName(qrToken: string) {
  return `rqr-demo-sync-${qrToken}`;
}

function notifyDemoPeers(qrToken: string) {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(getDemoBroadcastChannelName(qrToken));
  ch.postMessage({ type: 'tab_updated', at: Date.now() });
  ch.close();
}

function createFreshDemoState(qrToken: string): DemoTableState {
  const num = parseDemoTableNumber(qrToken);
  const now = new Date().toISOString();
  const sessionId = `demo-sess-${qrToken}-${Date.now().toString(36)}`;
  return {
    table: {
      id: `demo-table-${num}`,
      table_number: num,
      label: `Table ${num}`,
      zone: num <= 2 ? 'Window' : num <= 6 ? 'Main Dining' : 'Patio',
      capacity: num <= 2 ? 2 : num % 3 === 0 ? 6 : 4,
    },
    session: {
      id: sessionId,
      table_id: `demo-table-${num}`,
      status: 'open',
      subtotal_paise: 0,
      tax_paise: 0,
      total_paise: 0,
      paid_paise: 0,
      active_phone_count: 1,
      opened_at: now,
      bill_requested_at: null,
      paid_at: null,
      closed_at: null,
      closed_by: null,
      updated_at: now,
    },
    session_secret: `demo-secret-${Math.random().toString(36).slice(2, 14)}`,
    orders: [],
    order_items: [],
    service_requests: [],
    payments: [],
  };
}

function readDemoState(qrToken: string): DemoTableState | null {
  try {
    const raw = localStorage.getItem(getDemoStateKey(qrToken));
    return raw ? (JSON.parse(raw) as DemoTableState) : null;
  } catch {
    return null;
  }
}

function writeDemoState(qrToken: string, state: DemoTableState) {
  localStorage.setItem(getDemoStateKey(qrToken), JSON.stringify(state));
  notifyDemoPeers(qrToken);
}

function recalcDemoTotals(state: DemoTableState) {
  const subtotal = state.orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((acc, o) => acc + o.subtotal_paise, 0);
  const tax = Math.round((subtotal * DEMO_RESTAURANT.tax_rate_bps) / 10000);
  state.session.subtotal_paise = subtotal;
  state.session.tax_paise = tax;
  state.session.total_paise = subtotal + tax;
  state.session.updated_at = new Date().toISOString();
}

// =========================================================================
// Public API used by Customer Pages
// =========================================================================

export async function fetchMenuCatalog(): Promise<{
  categories: Category[];
  items: MenuItem[];
}> {
  if (!isSupabaseConfigured) {
    return { categories: DEMO_CATEGORIES, items: DEMO_MENU_ITEMS };
  }

  const [catRes, itemRes] = await Promise.all([
    supabase
      .from('categories')
      .select('id, name, slug, description, image_url, sort_order, is_active, created_at, updated_at')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('menu_items')
      .select(
        'id, category_id, name, description, price_paise, image_url, is_veg, spice_level, is_popular, is_available, prep_time_mins, tags, sort_order, created_at, updated_at',
      )
      .order('sort_order', { ascending: true }),
  ]);

  if (catRes.error) throw catRes.error;
  if (itemRes.error) throw itemRes.error;

  return {
    categories: (catRes.data ?? []) as Category[],
    items: (itemRes.data ?? []) as MenuItem[],
  };
}

export async function joinTableSession(
  qrToken: string,
  isNewDevice: boolean,
): Promise<TabSnapshot> {
  if (!isSupabaseConfigured) {
    let state = readDemoState(qrToken);
    if (!state || state.session.status === 'closed') {
      state = createFreshDemoState(qrToken);
      writeDemoState(qrToken, state);
    } else if (isNewDevice) {
      state.session.active_phone_count += 1;
      writeDemoState(qrToken, state);
    }
    return {
      ...state,
      restaurant: DEMO_RESTAURANT,
      realtime_channel: getDemoBroadcastChannelName(qrToken),
    };
  }

  return invokeFunction<TabSnapshot>('join-table-session', {
    qr_token: qrToken,
    is_new_device: isNewDevice,
  });
}

export async function getTableTab(
  qrToken: string,
  sessionId: string,
  sessionSecret: string,
): Promise<TabSnapshot> {
  if (!isSupabaseConfigured) {
    const state = readDemoState(qrToken);
    if (!state) {
      throw new TableApiError('Session not found.', 'MISSING_SESSION', 404);
    }
    if (state.session.id !== sessionId || state.session_secret !== sessionSecret) {
      throw new TableApiError(
        'This tab has ended. Please reopen the table link to start a fresh tab.',
        'SESSION_CLOSED',
        409,
      );
    }
    return { ...state, restaurant: DEMO_RESTAURANT };
  }

  return invokeFunction<TabSnapshot>('get-table-tab', {
    qr_token: qrToken,
    session_id: sessionId,
    session_secret: sessionSecret,
  });
}

export async function placeOrder(params: {
  qrToken: string;
  sessionId: string;
  sessionSecret: string;
  clientDeviceId: string;
  clientRequestId: string;
  notes?: string;
  items: Array<{ menu_item_id: string; quantity: number; notes: string }>;
}): Promise<TabSnapshot & { order_id: string; round_number: number }> {
  if (!isSupabaseConfigured) {
    const state = readDemoState(params.qrToken);
    if (!state || state.session.id !== params.sessionId || state.session.status === 'closed') {
      throw new TableApiError(
        'This tab has been closed. Please scan the table QR code to start a new tab.',
        'SESSION_CLOSED',
        409,
      );
    }

    const dup = state.orders.find((o) => o.client_request_id === params.clientRequestId);
    if (dup) {
      return {
        ...state,
        restaurant: DEMO_RESTAURANT,
        order_id: dup.id,
        round_number: dup.round_number,
      };
    }

    const now = new Date().toISOString();
    const roundNumber =
      state.orders.length > 0
        ? Math.max(...state.orders.map((o) => o.round_number)) + 1
        : 1;
    const orderId = `demo-ord-${Date.now().toString(36)}-${roundNumber}`;
    const menuMap = new Map(DEMO_MENU_ITEMS.map((m) => [m.id, m]));
    try {
      const rawCustom = localStorage.getItem('rqr_custom_menu_items_v1');
      if (rawCustom) {
        for (const customItem of JSON.parse(rawCustom) as MenuItem[]) {
          if (customItem?.id) menuMap.set(customItem.id, customItem);
        }
      }
    } catch {
      // ignore invalid custom cache
    }

    let orderSubtotal = 0;
    const newItems: OrderItem[] = params.items.map((item, idx) => {
      const dbItem = menuMap.get(item.menu_item_id);
      if (!dbItem) throw new TableApiError('Dish not found.', undefined, 400);
      const lineTotal = dbItem.price_paise * item.quantity;
      orderSubtotal += lineTotal;
      return {
        id: `${orderId}-i${idx}`,
        order_id: orderId,
        session_id: state.session.id,
        menu_item_id: dbItem.id,
        item_name: dbItem.name,
        unit_price_paise: dbItem.price_paise,
        quantity: item.quantity,
        line_total_paise: lineTotal,
        notes: item.notes,
        status: 'new',
        created_at: now,
      };
    });

    const newOrder: Order = {
      id: orderId,
      session_id: state.session.id,
      table_id: state.table.id,
      round_number: roundNumber,
      client_device_id: params.clientDeviceId,
      client_request_id: params.clientRequestId,
      status: 'new',
      subtotal_paise: orderSubtotal,
      notes: params.notes?.trim() ?? '',
      accepted_by: null,
      accepted_at: null,
      preparing_at: null,
      ready_at: null,
      served_at: null,
      cancelled_at: null,
      created_at: now,
      updated_at: now,
    };

    state.orders.push(newOrder);
    state.order_items.push(...newItems);
    if (state.session.status === 'bill_requested' || state.session.status === 'paid') {
      state.session.status = 'open';
      state.session.paid_at = null;
    }
    recalcDemoTotals(state);
    writeDemoState(params.qrToken, state);

    return {
      ...state,
      restaurant: DEMO_RESTAURANT,
      order_id: orderId,
      round_number: roundNumber,
    };
  }

  return invokeFunction<TabSnapshot & { order_id: string; round_number: number }>(
    'place-order',
    {
      qr_token: params.qrToken,
      session_id: params.sessionId,
      session_secret: params.sessionSecret,
      client_device_id: params.clientDeviceId,
      client_request_id: params.clientRequestId,
      notes: params.notes ?? '',
      items: params.items,
    },
  );
}

export async function createServiceRequest(params: {
  qrToken: string;
  sessionId: string;
  sessionSecret: string;
  type: ServiceRequestType;
  message?: string;
}): Promise<TabSnapshot & { ok: boolean; already_sent?: boolean }> {
  if (!isSupabaseConfigured) {
    const state = readDemoState(params.qrToken);
    if (!state || state.session.id !== params.sessionId || state.session.status === 'closed') {
      throw new TableApiError('This tab has been closed.', 'SESSION_CLOSED', 409);
    }

    const now = new Date().toISOString();
    const recent = state.service_requests.find(
      (r) =>
        r.type === params.type &&
        r.status === 'open' &&
        Date.now() - new Date(r.created_at).getTime() < 30_000,
    );

    if (!recent) {
      state.service_requests.unshift({
        id: `demo-sr-${Date.now().toString(36)}`,
        session_id: state.session.id,
        table_id: state.table.id,
        type: params.type,
        status: 'open',
        message: params.message?.trim() ?? '',
        resolved_by: null,
        resolved_at: null,
        created_at: now,
        updated_at: now,
      });
    }

    if ((params.type === 'ask_bill' || params.type === 'cash_payment') && state.session.status === 'open') {
      state.session.status = 'bill_requested';
      state.session.bill_requested_at = now;
    }
    writeDemoState(params.qrToken, state);

    return {
      ...state,
      restaurant: DEMO_RESTAURANT,
      ok: true,
      already_sent: Boolean(recent),
    };
  }

  return invokeFunction<TabSnapshot & { ok: boolean; already_sent?: boolean }>(
    'service-request',
    {
      qr_token: params.qrToken,
      session_id: params.sessionId,
      session_secret: params.sessionSecret,
      type: params.type,
      message: params.message ?? '',
    },
  );
}

// Local Preview helper: add a custom food item / other food type directly onto the tab
// (Disabled when real Supabase credentials are configured; server prices stay authoritative in production)
export function addCustomDemoFoodOrder(params: {
  qrToken: string;
  clientDeviceId: string;
  foodType: string;
  itemName: string;
  unitPricePaise: number;
  quantity: number;
  notes?: string;
}): TabSnapshot {
  if (isSupabaseConfigured) {
    throw new TableApiError('Custom items can only be added by Admin in live mode.', undefined, 403);
  }
  const state = readDemoState(params.qrToken);
  if (!state || state.session.status === 'closed') {
    throw new TableApiError('This tab is closed.', 'SESSION_CLOSED', 409);
  }

  const now = new Date().toISOString();
  const roundNumber =
    state.orders.length > 0
      ? Math.max(...state.orders.map((o) => o.round_number)) + 1
      : 1;
  const orderId = `demo-ord-custom-${Date.now().toString(36)}-${roundNumber}`;
  const qty = Math.max(1, Math.min(50, Math.floor(params.quantity)));
  const unitPrice = Math.max(0, Math.round(params.unitPricePaise));
  const lineTotal = unitPrice * qty;
  const displayName = params.foodType
    ? `${params.itemName.trim()} (${params.foodType})`
    : params.itemName.trim();

  const newItem: OrderItem = {
    id: `${orderId}-i0`,
    order_id: orderId,
    session_id: state.session.id,
    menu_item_id: `custom-${Date.now().toString(36)}`,
    item_name: displayName,
    unit_price_paise: unitPrice,
    quantity: qty,
    line_total_paise: lineTotal,
    notes: params.notes?.trim() ?? '',
    status: 'new',
    created_at: now,
  };

  const newOrder: Order = {
    id: orderId,
    session_id: state.session.id,
    table_id: state.table.id,
    round_number: roundNumber,
    client_device_id: params.clientDeviceId,
    client_request_id: `custom-${Date.now().toString(36)}`,
    status: 'new',
    subtotal_paise: lineTotal,
    notes: params.notes?.trim() ?? '',
    accepted_by: null,
    accepted_at: null,
    preparing_at: null,
    ready_at: null,
    served_at: null,
    cancelled_at: null,
    created_at: now,
    updated_at: now,
  };

  state.orders.push(newOrder);
  state.order_items.push(newItem);
  if (state.session.status === 'bill_requested' || state.session.status === 'paid') {
    state.session.status = 'open';
    state.session.paid_at = null;
  }
  recalcDemoTotals(state);
  writeDemoState(params.qrToken, state);

  return { ...state, restaurant: DEMO_RESTAURANT };
}
