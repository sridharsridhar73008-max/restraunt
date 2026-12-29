import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Bell,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  Clock,
  CreditCard,
  Flame,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Search,
  ShoppingBag,
  Smartphone,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { DEMO_CATEGORIES, DEMO_MENU_ITEMS } from '@/lib/demoSeed';
import { formatINR } from '@/lib/format';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';
import { playOrderAlertChime } from '@/lib/sound';
import {
  loadSavedCustomerBills,
  type BillPayMethod,
  type SavedCustomerBill,
} from '@/components/CustomerBillMaker';
import type { OrderStatus } from '@/types/database';

interface QuickOrderItem {
  id: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  note: string;
}

interface QuickOrderRecord {
  id: string;
  orderNumber: string;
  tableLabel: string;
  tableNumber: number | null;
  customerName: string;
  items: QuickOrderItem[];
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  paymentMethod: BillPayMethod;
  status: OrderStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

const QUICK_ORDERS_KEY = 'rqr_quick_orders_v1';
const SAVED_BILLS_KEY = 'rqr_saved_customer_bills_v1';
const CUSTOM_ITEMS_KEY = 'rqr_custom_menu_items_v1';

const TABLE_CHOICES = [
  ...Array.from({ length: 12 }, (_, i) => ({
    label: `Table ${i + 1}`,
    tableNumber: i + 1,
  })),
  { label: 'Walk-in / Takeaway', tableNumber: null as number | null },
];

const STATUS_META: Record<OrderStatus, { label: string; cls: string }> = {
  new: { label: 'New Order', cls: 'bg-[#C89EC0] text-white' },
  accepted: { label: 'Accepted', cls: 'bg-sky-600 text-white' },
  preparing: { label: 'Preparing', cls: 'bg-amber-600 text-white' },
  ready: { label: 'Ready to Serve', cls: 'bg-emerald-600 text-white' },
  served: { label: 'Served', cls: 'bg-[#1A1719] text-white' },
  cancelled: { label: 'Cancelled', cls: 'bg-rose-100 text-rose-700' },
};

function loadQuickOrders(): QuickOrderRecord[] {
  try {
    const raw = localStorage.getItem(QUICK_ORDERS_KEY);
    if (raw) return JSON.parse(raw) as QuickOrderRecord[];
  } catch {
    // fall through
  }
  return [];
}

function saveQuickOrders(list: QuickOrderRecord[]) {
  try {
    localStorage.setItem(QUICK_ORDERS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function QuickOrderPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'menu' | 'orders'>('menu');
  const [orders, setOrders] = useState<QuickOrderRecord[]>(() => loadQuickOrders());

  // Order builder state
  const [selectedTableLabel, setSelectedTableLabel] = useState('Table 5');
  const [customerName, setCustomerName] = useState('');
  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCat, setActiveCat] = useState('all');
  const [cart, setCart] = useState<QuickOrderItem[]>([]);
  const [orderNote, setOrderNote] = useState('');
  const [payMethod, setPayMethod] = useState<BillPayMethod>('gpay');

  // Add custom food item
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  // Live feedback
  const [toast, setToast] = useState<string | null>(null);
  const [orderFilter, setOrderFilter] = useState<'active' | 'served' | 'all'>('active');

  const catalog = useMemo(() => {
    const items = [...DEMO_MENU_ITEMS];
    try {
      const rawCustom = localStorage.getItem(CUSTOM_ITEMS_KEY);
      if (rawCustom) {
        const parsed = JSON.parse(rawCustom) as typeof DEMO_MENU_ITEMS;
        for (const c of parsed) {
          if (c?.id && !items.some((x) => x.id === c.id)) items.unshift(c);
        }
      }
    } catch {
      // ignore
    }
    return items;
  }, []);

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((dish) => {
      if (vegOnly && !dish.is_veg) return false;
      if (activeCat !== 'all' && dish.category_id !== activeCat) return false;
      if (!q) return true;
      return (
        dish.name.toLowerCase().includes(q) ||
        dish.description.toLowerCase().includes(q)
      );
    });
  }, [catalog, search, vegOnly, activeCat]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of cart) map.set(c.id, (map.get(c.id) ?? 0) + c.quantity);
    return map;
  }, [cart]);

  const cartSubtotalPaise = useMemo(
    () => cart.reduce((sum, it) => sum + it.unitPricePaise * it.quantity, 0),
    [cart],
  );
  const cartTaxPaise = Math.round(cartSubtotalPaise * 0.05);
  const cartTotalPaise = cartSubtotalPaise + cartTaxPaise;
  const cartCount = useMemo(() => cart.reduce((s, it) => s + it.quantity, 0), [cart]);

  const activeOrdersCount = useMemo(
    () => orders.filter((o) => !['served', 'cancelled'].includes(o.status)).length,
    [orders],
  );

  const visibleOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    if (orderFilter === 'served') return orders.filter((o) => o.status === 'served');
    return orders.filter((o) => !['served', 'cancelled'].includes(o.status));
  }, [orders, orderFilter]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const addDish = (dish: (typeof DEMO_MENU_ITEMS)[number]) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === dish.id);
      if (existing) {
        return prev.map((i) =>
          i.id === dish.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          id: dish.id,
          name: dish.name,
          unitPricePaise: dish.price_paise,
          quantity: 1,
          note: '',
        },
      ];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  };

  const updateLineNote = (id: string, note: string) => {
    setCart((prev) => prev.map((i) => (i.id === id ? { ...i, note } : i)));
  };

  const handleAddCustom = (e: FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const price = Number(customPrice);
    const qty = Math.max(1, Math.floor(Number(customQty) || 1));
    if (name.length < 2 || !Number.isFinite(price) || price <= 0) return;

    setCart((prev) => [
      ...prev,
      {
        id: `custom-${Date.now().toString(36)}`,
        name,
        unitPricePaise: Math.round(price * 100),
        quantity: qty,
        note: '',
      },
    ]);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
    flash(`Added "${name}" to your order!`);
  };

  const handlePlaceOrder = () => {
    if (cart.length === 0) return;
    const now = new Date();
    const tableObj =
      TABLE_CHOICES.find((t) => t.label === selectedTableLabel) ?? TABLE_CHOICES[4];
    const orderNum = `ORD-${String(orders.length + 1).padStart(3, '0')}`;

    const newOrder: QuickOrderRecord = {
      id: `qo-${Date.now().toString(36)}`,
      orderNumber: orderNum,
      tableLabel: tableObj.label,
      tableNumber: tableObj.tableNumber,
      customerName: customerName.trim() || `${tableObj.label} Guest`,
      items: cart,
      subtotalPaise: cartSubtotalPaise,
      taxPaise: cartTaxPaise,
      totalPaise: cartTotalPaise,
      paymentMethod: payMethod,
      status: 'new',
      notes: orderNote.trim(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const nextOrders = [newOrder, ...orders];
    setOrders(nextOrders);
    saveQuickOrders(nextOrders);

    // Also save into Billing History so Day/Week/Month/Year bills update immediately!
    const existingBills = loadSavedCustomerBills();
    const bill: SavedCustomerBill = {
      id: `bill-${newOrder.id}`,
      billNumber: `INV-${now.getFullYear().toString().slice(-2)}${String(
        now.getMonth() + 1,
      ).padStart(2, '0')}-${String(existingBills.length + 1).padStart(4, '0')}`,
      createdAt: now.toISOString(),
      tableLabel: tableObj.label,
      tableNumber: tableObj.tableNumber,
      customerName: newOrder.customerName,
      customerPhone: '',
      items: cart.map((c) => ({
        id: c.id,
        name: c.name,
        unitPricePaise: c.unitPricePaise,
        quantity: c.quantity,
      })),
      subtotalPaise: cartSubtotalPaise,
      discountPaise: 0,
      taxRatePercent: 5,
      taxPaise: cartTaxPaise,
      totalPaise: cartTotalPaise,
      paymentMethod: payMethod,
      status: payMethod === 'pending' ? 'pending' : 'paid',
      notes: newOrder.notes,
    };
    try {
      localStorage.setItem(SAVED_BILLS_KEY, JSON.stringify([bill, ...existingBills]));
    } catch {
      // ignore
    }

    try {
      playOrderAlertChime();
    } catch {
      // ignore audio autoplay restriction
    }

    setCart([]);
    setOrderNote('');
    setCustomerName('');
    setTab('orders');
    setOrderFilter('active');
    flash(`${orderNum} sent to Live Orders Queue & Billing!`);
  };

  const advanceStatus = (orderId: string, nextStatus: OrderStatus) => {
    const now = new Date().toISOString();
    const next = orders.map((o) =>
      o.id === orderId ? { ...o, status: nextStatus, updatedAt: now } : o,
    );
    setOrders(next);
    saveQuickOrders(next);
    flash(`Order updated → ${STATUS_META[nextStatus].label}`);
  };

  const removeOrder = (orderId: string) => {
    const next = orders.filter((o) => o.id !== orderId);
    setOrders(next);
    saveQuickOrders(next);
  };

  return (
    <div className="min-h-screen bg-[#FCF7FA] text-[#1A1719]">
      <header className="sticky top-0 z-30 border-b border-[#EFE2EC] bg-[#FCF7FA]/95 backdrop-blur-md">
        <div className="mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-10 lg:px-16">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              aria-label="Back to home"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4CFE0] bg-white text-[#1A1719] hover:bg-[#F6EBF3]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9B6A8E]">
                {DEFAULT_BRAND_NAME}
              </p>
              <h1 className="font-serif text-3xl font-semibold leading-none text-[#1A1719]">
                Order Food &amp; Live Orders
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-full border border-[#E4CFE0] bg-white p-1 shadow-sm">
              <button
                type="button"
                onClick={() => setTab('menu')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold uppercase tracking-wider transition ${
                  tab === 'menu'
                    ? 'bg-[#1A1719] text-white'
                    : 'text-[#5F545B] hover:text-[#1A1719]'
                }`}
              >
                <UtensilsCrossed className="h-3.5 w-3.5" />
                Order Food
                {cartCount > 0 && (
                  <span className="ml-0.5 rounded-full bg-[#C89EC0] px-1.5 py-0.5 text-[10px] text-white">
                    {cartCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setTab('orders')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold uppercase tracking-wider transition ${
                  tab === 'orders'
                    ? 'bg-[#1A1719] text-white'
                    : 'text-[#5F545B] hover:text-[#1A1719]'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Run Orders ({activeOrdersCount})
              </button>
            </div>

            <Link
              to="/billing"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#DEC2D7] bg-white px-4 text-xs font-bold uppercase tracking-wider text-[#9B6A8E] hover:bg-[#F6EBF3]"
            >
              <ReceiptText className="h-4 w-4" />
              Billing Report
            </Link>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-[#1A1719] px-5 py-2.5 text-xs font-bold text-white shadow-xl">
          <Bell className="mr-1.5 inline h-3.5 w-3.5 text-[#DEC2D7]" />
          {toast}
        </div>
      )}

      <main className="mx-auto w-full px-5 py-7 sm:px-10 lg:px-16">
        {tab === 'menu' ? (
          <div className="grid gap-6 xl:grid-cols-12">
            {/* Menu Browser */}
            <div className="space-y-4 xl:col-span-8">
              {/* Search + Veg Filter */}
              <div className="flex flex-wrap items-center gap-2.5 rounded-3xl border border-[#E8D5E4] bg-white p-3.5 shadow-card">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8E97]" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search dosa, paneer, biryani, burger, drinks…"
                    className="min-h-[42px] w-full rounded-full border border-[#E4CFE0] bg-[#FCF7FA] pl-10 pr-4 text-sm text-[#1A1719] focus:border-[#9B6A8E] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setVegOnly((v) => !v)}
                  className={`min-h-[42px] rounded-full border px-4 text-xs font-bold uppercase tracking-wider transition ${
                    vegOnly
                      ? 'border-emerald-700 bg-emerald-700 text-white'
                      : 'border-[#E4CFE0] bg-white text-[#4F464C]'
                  }`}
                >
                  Veg Only
                </button>
              </div>

              {/* Add Custom Food */}
              <form
                onSubmit={handleAddCustom}
                className="rounded-3xl border border-[#E8D5E4] bg-[#F6EBF3]/60 p-4"
              >
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-[#9B6A8E]">
                  + Add Other Food with Price
                </p>
                <div className="grid gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Dish name (e.g. Chicken Biryani, Tea)"
                    className="min-h-[42px] rounded-xl border border-[#E4CFE0] bg-white px-3 text-sm sm:col-span-5"
                  />
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value)}
                    placeholder="Price ₹"
                    className="min-h-[42px] rounded-xl border border-[#E4CFE0] bg-white px-3 text-sm font-bold sm:col-span-3"
                  />
                  <input
                    type="number"
                    min="1"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    placeholder="Qty"
                    className="min-h-[42px] rounded-xl border border-[#E4CFE0] bg-white px-3 text-sm font-bold sm:col-span-2"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[#1A1719] px-3 text-xs font-bold uppercase text-white hover:bg-[#3A3137] sm:col-span-2"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </button>
                </div>
              </form>

              {/* Category Chips */}
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setActiveCat('all')}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                    activeCat === 'all'
                      ? 'bg-[#9B6A8E] text-white'
                      : 'border border-[#E4CFE0] bg-white text-[#4F464C]'
                  }`}
                >
                  All Dishes ({catalog.length})
                </button>
                {DEMO_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCat(cat.id)}
                    className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                      activeCat === cat.id
                        ? 'bg-[#9B6A8E] text-white'
                        : 'border border-[#E4CFE0] bg-white text-[#4F464C]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Dish Cards */}
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMenu.map((dish) => {
                  const qty = cartQtyMap.get(dish.id) ?? 0;
                  return (
                    <article
                      key={dish.id}
                      className="flex flex-col overflow-hidden rounded-3xl border border-[#E8D5E4] bg-white shadow-card transition hover:border-[#C89EC0]"
                    >
                      <div className="relative h-36 bg-[#F6EBF3]">
                        {dish.image_url && (
                          <img
                            src={dish.image_url}
                            alt={dish.name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        )}
                        <span
                          className={`absolute left-2.5 top-2.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase text-white ${
                            dish.is_veg ? 'bg-emerald-600' : 'bg-rose-600'
                          }`}
                        >
                          {dish.is_veg ? 'Veg' : 'Non-Veg'}
                        </span>
                        {dish.spice_level >= 2 && (
                          <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 p-1 text-[#9B6A8E]">
                            <Flame className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <h3 className="font-serif text-xl font-semibold leading-tight text-[#1A1719]">
                            {dish.name}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-xs text-[#5F545B]">
                            {dish.description}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <span className="font-serif text-xl font-semibold text-[#9B6A8E]">
                            {formatINR(dish.price_paise)}
                          </span>
                          {qty > 0 ? (
                            <div className="flex items-center gap-1 rounded-tl-xl rounded-br-xl bg-[#C89EC0] p-1 text-white">
                              <button
                                type="button"
                                onClick={() => updateQty(dish.id, -1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/10"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-5 text-center text-xs font-bold">{qty}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(dish.id, 1)}
                                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/10"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addDish(dish)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-tl-xl rounded-br-xl bg-[#C89EC0] px-4 text-xs font-bold uppercase text-white hover:bg-[#9B6A8E]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Order Cart Sidebar */}
            <div className="xl:col-span-4">
              <div className="sticky top-24 space-y-4 rounded-3xl border border-[#DEC2D7] bg-white p-5 shadow-card">
                <div className="flex items-center justify-between border-b border-[#EFE2EC] pb-3">
                  <h2 className="flex items-center gap-2 font-serif text-3xl font-semibold text-[#1A1719]">
                    <ShoppingBag className="h-6 w-6 text-[#9B6A8E]" />
                    Your Order
                  </h2>
                  <span className="rounded-full bg-[#F6EBF3] px-3 py-1 text-xs font-bold text-[#9B6A8E]">
                    {cartCount} item{cartCount === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B5D66]">
                      Table
                    </label>
                    <select
                      value={selectedTableLabel}
                      onChange={(e) => setSelectedTableLabel(e.target.value)}
                      className="min-h-[40px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-2.5 text-xs font-bold"
                    >
                      {TABLE_CHOICES.map((t) => (
                        <option key={t.label} value={t.label}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B5D66]">
                      Guest Name
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Optional"
                      className="min-h-[40px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-2.5 text-xs"
                    />
                  </div>
                </div>

                {cart.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#DEC2D7] bg-[#FCF7FA] px-4 py-8 text-center">
                    <UtensilsCrossed className="mx-auto h-7 w-7 text-[#C89EC0]" />
                    <p className="mt-2 text-xs font-semibold text-[#5F545B]">
                      Tap &ldquo;+ Add&rdquo; on any dish to build an order.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-[#EFE2EC] bg-[#FCF7FA] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#1A1719]">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-[#6B5D66]">
                              {formatINR(item.unitPricePaise)} × {item.quantity} ={' '}
                              <strong>{formatINR(item.unitPricePaise * item.quantity)}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, -1)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E4CFE0] bg-white"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-5 text-center text-xs font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, 1)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E4CFE0] bg-white"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) => updateLineNote(item.id, e.target.value)}
                          placeholder='Note (e.g. "no onions", "less spicy")'
                          className="mt-1.5 min-h-[30px] w-full rounded-lg border border-[#E4CFE0] bg-white px-2 text-[11px]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Payment Method */}
                <div>
                  <p className="mb-1.5 text-[10px] font-bold uppercase text-[#6B5D66]">
                    Payment Mode
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'gpay', label: 'GPay', icon: Smartphone },
                        { id: 'phonepe', label: 'PhonePe', icon: Smartphone },
                        { id: 'cash', label: 'Cash', icon: Banknote },
                        { id: 'upi', label: 'UPI', icon: Smartphone },
                        { id: 'card', label: 'Card', icon: CreditCard },
                        { id: 'pending', label: 'Pay Later', icon: Clock },
                      ] as const
                    ).map((m) => {
                      const Icon = m.icon;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setPayMethod(m.id)}
                          className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold ${
                            payMethod === m.id
                              ? 'border-[#9B6A8E] bg-[#9B6A8E] text-white'
                              : 'border-[#E4CFE0] bg-[#FCF7FA] text-[#4F464C]'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <input
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Kitchen note (optional)"
                  className="min-h-[38px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-3 text-xs"
                />

                <div className="rounded-2xl bg-[#1A1719] p-4 text-white">
                  <div className="flex justify-between text-xs text-[#E4CFE0]">
                    <span>Subtotal</span>
                    <span>{formatINR(cartSubtotalPaise)}</span>
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-[#E4CFE0]">
                    <span>GST (5%)</span>
                    <span>{formatINR(cartTaxPaise)}</span>
                  </div>
                  <div className="mt-2 flex items-end justify-between border-t border-white/15 pt-2">
                    <span className="text-xs font-bold uppercase text-[#DEC2D7]">Total</span>
                    <span className="font-serif text-3xl font-semibold leading-none">
                      {formatINR(cartTotalPaise)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={handlePlaceOrder}
                  className="btn-amber w-full min-h-[54px] text-base"
                >
                  <ChefHat className="h-5 w-5" />
                  Send Order to Kitchen · {formatINR(cartTotalPaise)}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* LIVE ORDERS RUNNER QUEUE */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9B6A8E]">
                  Counter &amp; Kitchen Flow
                </p>
                <h2 className="font-serif text-3xl font-semibold text-[#1A1719]">
                  Live Orders Queue ({orders.length})
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['active', 'served', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setOrderFilter(f)}
                    className={`min-h-[36px] rounded-full border px-4 text-xs font-bold uppercase ${
                      orderFilter === f
                        ? 'border-[#9B6A8E] bg-[#9B6A8E] text-white'
                        : 'border-[#E4CFE0] bg-[#FCF7FA] text-[#5F545B]'
                    }`}
                  >
                    {f === 'active'
                      ? `Active (${activeOrdersCount})`
                      : f === 'served'
                        ? `Served (${orders.filter((o) => o.status === 'served').length})`
                        : `All (${orders.length})`}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTab('menu')}
                  className="btn-leaf-dark"
                >
                  + New Order
                </button>
              </div>
            </div>

            {visibleOrders.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#DEC2D7] bg-white p-14 text-center">
                <ChefHat className="mx-auto h-10 w-10 text-[#C89EC0]" />
                <p className="mt-3 font-serif text-2xl font-semibold text-[#1A1719]">
                  No orders in this queue yet
                </p>
                <p className="mt-1 text-sm text-[#5F545B]">
                  Order a dish from the Menu tab and run it live from New → Preparing → Ready → Served.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('menu')}
                  className="btn-leaf-blush mt-4"
                >
                  Order Food Now
                </button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visibleOrders.map((order) => {
                  const st = STATUS_META[order.status];
                  return (
                    <article
                      key={order.id}
                      className="flex flex-col justify-between rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-bold text-[#9B6A8E]">
                              {order.orderNumber} · {order.tableLabel}
                            </p>
                            <h3 className="font-serif text-2xl font-semibold text-[#1A1719]">
                              {order.customerName}
                            </h3>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </div>

                        <p className="mt-1 text-[11px] text-[#6B5D66]">
                          {new Date(order.createdAt).toLocaleString('en-IN')} ·{' '}
                          <strong className="uppercase">{order.paymentMethod}</strong>
                        </p>

                        <div className="mt-3 divide-y divide-[#F3E7F0] rounded-2xl border border-[#EFE2EC] bg-[#FCF7FA] px-3.5 py-2 text-xs">
                          {order.items.map((it) => (
                            <div key={it.id} className="py-1.5">
                              <div className="flex justify-between font-semibold text-[#1A1719]">
                                <span>
                                  {it.quantity}× {it.name}
                                </span>
                                <span>{formatINR(it.unitPricePaise * it.quantity)}</span>
                              </div>
                              {it.note && (
                                <p className="mt-0.5 text-[11px] italic text-[#9B6A8E]">
                                  Note: {it.note}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>

                        {order.notes && (
                          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
                            Kitchen Note: {order.notes}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 space-y-2.5 border-t border-[#EFE2EC] pt-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase text-[#6B5D66]">
                            Total (incl. GST)
                          </span>
                          <span className="font-serif text-2xl font-semibold text-[#9B6A8E]">
                            {formatINR(order.totalPaise)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {order.status === 'new' && (
                            <button
                              type="button"
                              onClick={() => advanceStatus(order.id, 'accepted')}
                              className="btn-amber flex-1 min-h-[42px] text-xs"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Accept Order
                            </button>
                          )}
                          {order.status === 'accepted' && (
                            <button
                              type="button"
                              onClick={() => advanceStatus(order.id, 'preparing')}
                              className="btn-amber flex-1 min-h-[42px] text-xs"
                            >
                              <ChefHat className="h-4 w-4" />
                              Start Preparing
                            </button>
                          )}
                          {order.status === 'preparing' && (
                            <button
                              type="button"
                              onClick={() => advanceStatus(order.id, 'ready')}
                              className="inline-flex flex-1 min-h-[42px] items-center justify-center gap-1.5 rounded-tl-2xl rounded-br-2xl bg-emerald-600 px-4 text-xs font-bold uppercase text-white hover:bg-emerald-700"
                            >
                              <Bell className="h-4 w-4" />
                              Mark Ready
                            </button>
                          )}
                          {order.status === 'ready' && (
                            <button
                              type="button"
                              onClick={() => advanceStatus(order.id, 'served')}
                              className="btn-primary flex-1 min-h-[42px] text-xs"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Mark Served
                            </button>
                          )}
                          {order.status === 'served' && (
                            <button
                              type="button"
                              onClick={() => navigate('/billing')}
                              className="btn-secondary flex-1 min-h-[42px] text-xs"
                            >
                              <Printer className="h-4 w-4" />
                              Open Bill Report
                            </button>
                          )}

                          {!['served', 'cancelled'].includes(order.status) && (
                            <button
                              type="button"
                              onClick={() => advanceStatus(order.id, 'cancelled')}
                              aria-label="Cancel order"
                              className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          )}
                          {['served', 'cancelled'].includes(order.status) && (
                            <button
                              type="button"
                              onClick={() => removeOrder(order.id)}
                              aria-label="Delete order"
                              className="flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-stone-200 text-stone-500 hover:bg-stone-100"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
