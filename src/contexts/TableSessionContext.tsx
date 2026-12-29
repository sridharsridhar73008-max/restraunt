import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  clearStoredSessionCreds,
  getOrCreateDeviceId,
  getStoredSessionCreds,
  makeRequestId,
  saveStoredSessionCreds,
} from '@/lib/device';
import {
  createServiceRequest,
  fetchMenuCatalog,
  getDemoBroadcastChannelName,
  getTableTab,
  joinTableSession,
  placeOrder,
  TableApiError,
  type TableInfo,
} from '@/lib/tableApi';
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

export interface CartEntry {
  key: string; // menuItemId + normalized note
  menuItem: MenuItem;
  quantity: number;
  notes: string;
}

interface TableSessionContextValue {
  qrToken: string;
  deviceId: string;
  sessionSecret: string | null;
  loading: boolean;
  error: string | null;
  sessionClosed: boolean;
  isPreviewMode: boolean;

  table: TableInfo | null;
  restaurant: RestaurantSettings | null;
  session: TableSession | null;
  orders: Order[];
  orderItems: OrderItem[];
  serviceRequests: ServiceRequest[];
  payments: Payment[];

  categories: Category[];
  menuItems: MenuItem[];

  cart: CartEntry[];
  cartItemCount: number;
  cartSubtotalPaise: number;
  cartTaxPaise: number;
  cartTotalPaise: number;

  addToCart: (item: MenuItem, quantity?: number, notes?: string) => void;
  updateCartQty: (key: string, delta: number) => void;
  updateCartNotes: (key: string, notes: string) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;

  submitOrder: (roundNotes?: string) => Promise<{ roundNumber: number }>;
  requestService: (type: ServiceRequestType, message?: string) => Promise<{ alreadySent?: boolean }>;
  refreshTab: () => Promise<void>;
  startNewSessionAfterClose: () => Promise<void>;
}

const TableSessionContext = createContext<TableSessionContextValue | null>(null);

function cartKey(menuItemId: string, notes: string) {
  return `${menuItemId}::${notes.trim().toLowerCase()}`;
}

export function TableSessionProvider({
  qrToken,
  children,
}: {
  qrToken: string;
  children: ReactNode;
}) {
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionClosed, setSessionClosed] = useState(false);

  const [table, setTable] = useState<TableInfo | null>(null);
  const [restaurant, setRestaurant] = useState<RestaurantSettings | null>(null);
  const [session, setSession] = useState<TableSession | null>(null);
  const [sessionSecret, setSessionSecret] = useState<string | null>(null);
  const [realtimeChannelName, setRealtimeChannelName] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [cart, setCart] = useState<CartEntry[]>([]);

  const sessionIdRef = useRef<string | null>(null);
  const sessionSecretRef = useRef<string | null>(null);

  useEffect(() => {
    sessionIdRef.current = session?.id ?? null;
    sessionSecretRef.current = sessionSecret;
  }, [session?.id, sessionSecret]);

  const applySnapshot = useCallback(
    (snap: {
      table?: TableInfo;
      restaurant?: RestaurantSettings;
      session: TableSession;
      session_secret?: string;
      realtime_channel?: string;
      orders: Order[];
      order_items: OrderItem[];
      service_requests: ServiceRequest[];
      payments: Payment[];
    }) => {
      if (snap.table) setTable(snap.table);
      if (snap.restaurant) setRestaurant(snap.restaurant);
      setSession(snap.session);
      if (snap.session.status === 'closed') {
        setSessionClosed(true);
      } else {
        setSessionClosed(false);
      }
      if (snap.session_secret) {
        setSessionSecret(snap.session_secret);
        saveStoredSessionCreds(qrToken, {
          sessionId: snap.session.id,
          sessionSecret: snap.session_secret,
        });
      }
      if (snap.realtime_channel) {
        setRealtimeChannelName(snap.realtime_channel);
      }
      setOrders(snap.orders ?? []);
      setOrderItems(snap.order_items ?? []);
      setServiceRequests(snap.service_requests ?? []);
      setPayments(snap.payments ?? []);
    },
    [qrToken],
  );

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSessionClosed(false);
    try {
      const stored = getStoredSessionCreds(qrToken);
      const isNewDevice = !stored;

      const [catalog, joined] = await Promise.all([
        fetchMenuCatalog(),
        joinTableSession(qrToken, isNewDevice),
      ]);

      setCategories(catalog.categories);
      setMenuItems(catalog.items);
      applySnapshot(joined);
    } catch (err) {
      if (err instanceof TableApiError) {
        setError(err.message);
      } else {
        setError('Could not connect to this table. Please check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [qrToken, applySnapshot]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const refreshTab = useCallback(async () => {
    const sid = sessionIdRef.current;
    const sec = sessionSecretRef.current;
    if (!sid || !sec) return;
    try {
      const snap = await getTableTab(qrToken, sid, sec);
      applySnapshot(snap);
    } catch (err) {
      if (err instanceof TableApiError && err.code === 'SESSION_CLOSED') {
        setSessionClosed(true);
      }
    }
  }, [qrToken, applySnapshot]);

  const startNewSessionAfterClose = useCallback(async () => {
    clearStoredSessionCreds(qrToken);
    setCart([]);
    await bootstrap();
  }, [qrToken, bootstrap]);

  // Live updates: Supabase Broadcast (scoped to session secret) + Demo BroadcastChannel
  useEffect(() => {
    if (!session?.id) return;

    if (!isSupabaseConfigured) {
      if (typeof BroadcastChannel === 'undefined') return;
      const ch = new BroadcastChannel(getDemoBroadcastChannelName(qrToken));
      ch.onmessage = () => {
        void refreshTab();
      };
      const poll = window.setInterval(() => {
        void refreshTab();
      }, 6000);
      return () => {
        ch.close();
        window.clearInterval(poll);
      };
    }

    if (!realtimeChannelName) return;
    const channel = supabase
      .channel(realtimeChannelName)
      .on('broadcast', { event: 'tab_updated' }, () => {
        void refreshTab();
      })
      .subscribe();

    // Gentle fallback sync if mobile tab wakes from sleep
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshTab();
      }
    }, 10_000);

    return () => {
      window.clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [qrToken, session?.id, realtimeChannelName, refreshTab]);

  // Cart helpers
  const addToCart = useCallback((item: MenuItem, quantity = 1, notes = '') => {
    if (!item.is_available) return;
    const cleanNotes = notes.trim();
    const key = cartKey(item.id, cleanNotes);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(50, next[idx].quantity + quantity) };
        return next;
      }
      return [...prev, { key, menuItem: item, quantity: Math.min(50, quantity), notes: cleanNotes }];
    });
  }, []);

  const updateCartQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  }, []);

  const updateCartNotes = useCallback((key: string, notes: string) => {
    setCart((prev) => prev.map((c) => (c.key === key ? { ...c, notes } : c)));
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setCart((prev) => prev.filter((c) => c.key !== key));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartItemCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart],
  );
  const cartSubtotalPaise = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.menuItem.price_paise * entry.quantity, 0),
    [cart],
  );
  const taxRateBps = restaurant?.tax_rate_bps ?? 500;
  const cartTaxPaise = Math.round((cartSubtotalPaise * taxRateBps) / 10000);
  const cartTotalPaise = cartSubtotalPaise + cartTaxPaise;

  const submitOrder = useCallback(
    async (roundNotes?: string) => {
      if (!session || !sessionSecret) {
        throw new TableApiError('No active table session.');
      }
      if (cart.length === 0) {
        throw new TableApiError('Your cart is empty.');
      }

      const res = await placeOrder({
        qrToken,
        sessionId: session.id,
        sessionSecret,
        clientDeviceId: deviceId,
        clientRequestId: makeRequestId(),
        notes: roundNotes,
        items: cart.map((c) => ({
          menu_item_id: c.menuItem.id,
          quantity: c.quantity,
          notes: c.notes.trim(),
        })),
      });

      applySnapshot(res);
      setCart([]);
      return { roundNumber: res.round_number };
    },
    [session, sessionSecret, cart, qrToken, deviceId, applySnapshot],
  );

  const requestService = useCallback(
    async (type: ServiceRequestType, message?: string) => {
      if (!session || !sessionSecret) {
        throw new TableApiError('No active table session.');
      }
      const res = await createServiceRequest({
        qrToken,
        sessionId: session.id,
        sessionSecret,
        type,
        message,
      });
      applySnapshot(res);
      return { alreadySent: res.already_sent };
    },
    [session, sessionSecret, qrToken, applySnapshot],
  );

  const value = useMemo<TableSessionContextValue>(
    () => ({
      qrToken,
      deviceId,
      sessionSecret,
      loading,
      error,
      sessionClosed,
      isPreviewMode: !isSupabaseConfigured,
      table,
      restaurant,
      session,
      orders,
      orderItems,
      serviceRequests,
      payments,
      categories,
      menuItems,
      cart,
      cartItemCount,
      cartSubtotalPaise,
      cartTaxPaise,
      cartTotalPaise,
      addToCart,
      updateCartQty,
      updateCartNotes,
      removeFromCart,
      clearCart,
      submitOrder,
      requestService,
      refreshTab,
      startNewSessionAfterClose,
    }),
    [
      qrToken,
      deviceId,
      sessionSecret,
      loading,
      error,
      sessionClosed,
      table,
      restaurant,
      session,
      orders,
      orderItems,
      serviceRequests,
      payments,
      categories,
      menuItems,
      cart,
      cartItemCount,
      cartSubtotalPaise,
      cartTaxPaise,
      cartTotalPaise,
      addToCart,
      updateCartQty,
      updateCartNotes,
      removeFromCart,
      clearCart,
      submitOrder,
      requestService,
      refreshTab,
      startNewSessionAfterClose,
    ],
  );

  return (
    <TableSessionContext.Provider value={value}>
      {children}
    </TableSessionContext.Provider>
  );
}

export function useTableSession() {
  const ctx = useContext(TableSessionContext);
  if (!ctx) {
    throw new Error('useTableSession must be used inside <TableSessionProvider>');
  }
  return ctx;
}
