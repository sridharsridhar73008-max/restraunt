import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { DEMO_CATEGORIES, DEMO_MENU_ITEMS } from '@/lib/demoSeed';
import { formatINR } from '@/lib/format';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';
import { CashChangeCalculator } from '@/components/CashChangeCalculator';
import { UpiQrPaymentCard } from '@/components/customer/UpiQrPaymentCard';

export type BillPayMethod = 'cash' | 'upi' | 'gpay' | 'phonepe' | 'card' | 'pending';

export interface BillLineItem {
  id: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  isVeg?: boolean;
}

export interface SavedCustomerBill {
  id: string;
  billNumber: string;
  createdAt: string;
  tableLabel: string;
  tableNumber: number | null; // null = Walk-in / Takeaway
  customerName: string;
  customerPhone: string;
  items: BillLineItem[];
  subtotalPaise: number;
  discountPaise: number;
  taxRatePercent: number;
  taxPaise: number;
  totalPaise: number;
  paymentMethod: BillPayMethod;
  status: 'paid' | 'pending';
  notes: string;
}

const SAVED_BILLS_KEY = 'rqr_saved_customer_bills_v1';
const DEMO_STORE_PREFIX = 'rqr_demo_table_';
const CUSTOM_ITEMS_KEY = 'rqr_custom_menu_items_v1';

const TABLE_OPTIONS: Array<{ value: string; label: string; tableNumber: number | null }> = [
  ...Array.from({ length: 12 }, (_, idx) => ({
    value: `table-${idx + 1}`,
    label: `Table ${idx + 1}`,
    tableNumber: idx + 1,
  })),
  { value: 'takeaway', label: 'Walk-in / Takeaway', tableNumber: null },
];

export function loadSavedCustomerBills(): SavedCustomerBill[] {
  try {
    const raw = localStorage.getItem(SAVED_BILLS_KEY);
    return raw ? (JSON.parse(raw) as SavedCustomerBill[]) : [];
  } catch {
    return [];
  }
}

function saveCustomerBills(bills: SavedCustomerBill[]) {
  try {
    localStorage.setItem(SAVED_BILLS_KEY, JSON.stringify(bills));
  } catch {
    // ignore quota errors
  }
}

function syncBillToDemoTable(bill: SavedCustomerBill) {
  if (!bill.tableNumber) return;
  const qrToken = `demo-table-${bill.tableNumber}`;
  const key = `${DEMO_STORE_PREFIX}${qrToken}`;
  const now = bill.createdAt;
  const sessionId = `demo-sess-${qrToken}-pos-${Date.now().toString(36)}`;
  const orderId = `demo-ord-pos-${Date.now().toString(36)}`;

  const state = {
    table: {
      id: `demo-table-${bill.tableNumber}`,
      table_number: bill.tableNumber,
      label: bill.tableLabel,
      zone:
        bill.tableNumber <= 3
          ? 'Window'
          : bill.tableNumber <= 7
            ? 'Main Dining'
            : bill.tableNumber <= 10
              ? 'Patio'
              : 'Lounge',
      capacity: bill.tableNumber <= 2 || bill.tableNumber === 10 ? 2 : bill.tableNumber === 12 ? 8 : 4,
    },
    session: {
      id: sessionId,
      table_id: `demo-table-${bill.tableNumber}`,
      status: bill.status === 'paid' ? 'paid' : 'open',
      subtotal_paise: Math.max(0, bill.subtotalPaise - bill.discountPaise),
      tax_paise: bill.taxPaise,
      total_paise: bill.totalPaise,
      paid_paise: bill.status === 'paid' ? bill.totalPaise : 0,
      active_phone_count: 1,
      opened_at: now,
      bill_requested_at: null,
      paid_at: bill.status === 'paid' ? now : null,
      closed_at: null,
      closed_by: null,
      updated_at: now,
    },
    session_secret: `demo-secret-pos-${bill.tableNumber}`,
    orders: [
      {
        id: orderId,
        session_id: sessionId,
        table_id: `demo-table-${bill.tableNumber}`,
        round_number: 1,
        client_device_id: 'pos-billing',
        client_request_id: bill.billNumber,
        status: bill.status === 'paid' ? 'served' : 'new',
        subtotal_paise: bill.subtotalPaise,
        notes: `${bill.customerName ? `Customer: ${bill.customerName}` : 'Customer Bill'} · ${bill.paymentMethod.toUpperCase()}`,
        accepted_by: null,
        accepted_at: null,
        preparing_at: null,
        ready_at: null,
        served_at: bill.status === 'paid' ? now : null,
        cancelled_at: null,
        created_at: now,
        updated_at: now,
      },
    ],
    order_items: bill.items.map((it, idx) => ({
      id: `${orderId}-i${idx}`,
      order_id: orderId,
      session_id: sessionId,
      menu_item_id: it.id,
      item_name: it.name,
      unit_price_paise: it.unitPricePaise,
      quantity: it.quantity,
      line_total_paise: it.unitPricePaise * it.quantity,
      notes: '',
      status: bill.status === 'paid' ? 'served' : 'new',
      created_at: now,
    })),
    service_requests: [],
    payments:
      bill.status === 'paid'
        ? [
            {
              id: `pay-${bill.billNumber}`,
              session_id: sessionId,
              amount_paise: bill.totalPaise,
              currency: 'INR',
              method:
                bill.paymentMethod === 'cash'
                  ? 'cash'
                  : bill.paymentMethod === 'card'
                    ? 'card'
                    : bill.paymentMethod === 'gpay'
                      ? 'gpay'
                      : 'upi',
              status: 'verified',
              created_at: now,
              updated_at: now,
            },
          ]
        : [],
  };

  try {
    localStorage.setItem(key, JSON.stringify(state));
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(`rqr-demo-sync-${qrToken}`);
      ch.postMessage({ type: 'tab_updated', at: Date.now() });
      ch.close();
    }
  } catch {
    // ignore
  }
}

export const PAY_METHOD_LABELS: Record<BillPayMethod, string> = {
  cash: 'Cash',
  gpay: 'Google Pay',
  phonepe: 'PhonePe',
  upi: 'UPI',
  card: 'Card',
  pending: 'Pay Later / Unpaid',
};

interface CustomerBillMakerProps {
  onBillSaved?: (bill: SavedCustomerBill) => void;
  initialTableValue?: string;
}

export function CustomerBillMaker({
  onBillSaved,
  initialTableValue = 'table-1',
}: CustomerBillMakerProps) {
  const [selectedTable, setSelectedTable] = useState(initialTableValue);

  useEffect(() => {
    setSelectedTable(initialTableValue);
  }, [initialTableValue]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState('all');
  const [billItems, setBillItems] = useState<BillLineItem[]>([]);
  const [discountType, setDiscountType] = useState<'flat' | 'pct'>('flat');
  const [discountValue, setDiscountValue] = useState('');
  const [taxRate, setTaxRate] = useState('5');
  const [paymentMethod, setPaymentMethod] = useState<BillPayMethod>('cash');
  const [billNotes, setBillNotes] = useState('');

  // Custom item quick-add
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customQty, setCustomQty] = useState('1');

  const [error, setError] = useState<string | null>(null);
  const [receiptBill, setReceiptBill] = useState<SavedCustomerBill | null>(null);

  const catalog = useMemo(() => {
    const list = [...DEMO_MENU_ITEMS];
    try {
      const rawCustom = localStorage.getItem(CUSTOM_ITEMS_KEY);
      if (rawCustom) {
        const parsed = JSON.parse(rawCustom) as typeof DEMO_MENU_ITEMS;
        for (const item of parsed) {
          if (item?.id && !list.some((x) => x.id === item.id)) {
            list.unshift(item);
          }
        }
      }
    } catch {
      // ignore
    }
    return list;
  }, []);

  const filteredMenu = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (activeCat !== 'all' && item.category_id !== activeCat) return false;
      if (!q) return true;
      return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
    });
  }, [catalog, search, activeCat]);

  const subtotalPaise = useMemo(
    () => billItems.reduce((sum, it) => sum + it.unitPricePaise * it.quantity, 0),
    [billItems],
  );

  const discountPaise = useMemo(() => {
    const val = Number(discountValue);
    if (!Number.isFinite(val) || val <= 0) return 0;
    const raw =
      discountType === 'pct'
        ? Math.round((subtotalPaise * Math.min(val, 100)) / 100)
        : Math.round(val * 100);
    return Math.min(raw, subtotalPaise);
  }, [discountValue, discountType, subtotalPaise]);

  const taxRatePercent = useMemo(() => {
    const val = Number(taxRate);
    return Number.isFinite(val) && val >= 0 && val <= 28 ? val : 0;
  }, [taxRate]);

  const taxablePaise = Math.max(0, subtotalPaise - discountPaise);
  const taxPaise = Math.round((taxablePaise * taxRatePercent) / 100);
  const totalPaise = taxablePaise + taxPaise;

  const qtyByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of billItems) {
      map.set(it.id, (map.get(it.id) ?? 0) + it.quantity);
    }
    return map;
  }, [billItems]);

  const tableMeta = TABLE_OPTIONS.find((t) => t.value === selectedTable) ?? TABLE_OPTIONS[0];

  const addMenuDish = (dish: (typeof DEMO_MENU_ITEMS)[number]) => {
    setError(null);
    setBillItems((prev) => {
      const existing = prev.find((it) => it.id === dish.id);
      if (existing) {
        return prev.map((it) =>
          it.id === dish.id ? { ...it, quantity: it.quantity + 1 } : it,
        );
      }
      return [
        ...prev,
        {
          id: dish.id,
          name: dish.name,
          unitPricePaise: dish.price_paise,
          quantity: 1,
          isVeg: dish.is_veg,
        },
      ];
    });
  };

  const updateItemQty = (id: string, delta: number) => {
    setBillItems((prev) =>
      prev
        .map((it) => (it.id === id ? { ...it, quantity: it.quantity + delta } : it))
        .filter((it) => it.quantity > 0),
    );
  };

  const removeLine = (id: string) => {
    setBillItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleAddCustomItem = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = customName.trim();
    const priceInr = Number(customPrice);
    const qty = Math.max(1, Math.floor(Number(customQty) || 1));
    if (name.length < 2) {
      setError('Enter a food / item name to add to the bill.');
      return;
    }
    if (!Number.isFinite(priceInr) || priceInr <= 0) {
      setError('Enter a valid price in ₹.');
      return;
    }
    setBillItems((prev) => [
      ...prev,
      {
        id: `custom-${Date.now().toString(36)}`,
        name,
        unitPricePaise: Math.round(priceInr * 100),
        quantity: qty,
      },
    ]);
    setCustomName('');
    setCustomPrice('');
    setCustomQty('1');
  };

  const handleClearBill = () => {
    setBillItems([]);
    setCustomerName('');
    setCustomerPhone('');
    setDiscountValue('');
    setBillNotes('');
    setError(null);
  };

  const handleGenerateBill = () => {
    setError(null);
    if (billItems.length === 0) {
      setError('Add at least one food item to create a bill.');
      return;
    }

    const existing = loadSavedCustomerBills();
    const seq = existing.length + 1;
    const now = new Date();
    const bill: SavedCustomerBill = {
      id: `bill-${Date.now().toString(36)}`,
      billNumber: `INV-${now.getFullYear().toString().slice(-2)}${String(
        now.getMonth() + 1,
      ).padStart(2, '0')}-${String(seq).padStart(4, '0')}`,
      createdAt: now.toISOString(),
      tableLabel: tableMeta.label,
      tableNumber: tableMeta.tableNumber,
      customerName: customerName.trim() || 'Walk-in Guest',
      customerPhone: customerPhone.trim(),
      items: billItems,
      subtotalPaise,
      discountPaise,
      taxRatePercent,
      taxPaise,
      totalPaise,
      paymentMethod,
      status: paymentMethod === 'pending' ? 'pending' : 'paid',
      notes: billNotes.trim(),
    };

    const nextBills = [bill, ...existing];
    saveCustomerBills(nextBills);
    syncBillToDemoTable(bill);
    setReceiptBill(bill);
    onBillSaved?.(bill);
  };

  const isUpiMode =
    paymentMethod === 'upi' || paymentMethod === 'gpay' || paymentMethod === 'phonepe';

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* LEFT: Menu Picker + Custom Item Entry */}
      <div className="space-y-4 xl:col-span-7">
        {/* Table & Customer Info Bar */}
        <div className="rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card">
          <p className="mb-3 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#9B6A8E]">
            <User className="h-4 w-4" />
            Customer &amp; Table Details
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#5F545B]">
                Table / Order Type
              </label>
              <select
                value={selectedTable}
                onChange={(e) => setSelectedTable(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-3 text-sm font-bold text-[#1A1719] focus:border-[#9B6A8E] focus:outline-none"
              >
                {TABLE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#5F545B]">
                Customer Name
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Arun Kumar"
                className="min-h-[44px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-3 text-sm text-[#1A1719] placeholder-[#9B8E97] focus:border-[#9B6A8E] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase text-[#5F545B]">
                Phone (Optional)
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="min-h-[44px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-3 text-sm text-[#1A1719] placeholder-[#9B8E97] focus:border-[#9B6A8E] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Add Custom Food / Any Item */}
        <form
          onSubmit={handleAddCustomItem}
          className="rounded-3xl border border-[#E8D5E4] bg-[#F6EBF3]/60 p-4"
        >
          <p className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-[#9B6A8E]">
            + Add Any Food Item with Custom Price
          </p>
          <div className="grid gap-2 sm:grid-cols-12">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Food name (e.g. Biryani, Tea, Juice…)"
              className="min-h-[42px] rounded-xl border border-[#E4CFE0] bg-white px-3 text-sm text-[#1A1719] placeholder-[#9B8E97] focus:border-[#9B6A8E] focus:outline-none sm:col-span-5"
            />
            <input
              type="number"
              min="1"
              step="0.01"
              value={customPrice}
              onChange={(e) => setCustomPrice(e.target.value)}
              placeholder="Price ₹"
              className="min-h-[42px] rounded-xl border border-[#E4CFE0] bg-white px-3 text-sm font-bold text-[#1A1719] placeholder-[#9B8E97] focus:border-[#9B6A8E] focus:outline-none sm:col-span-3"
            />
            <input
              type="number"
              min="1"
              max="99"
              value={customQty}
              onChange={(e) => setCustomQty(e.target.value)}
              placeholder="Qty"
              className="min-h-[42px] rounded-xl border border-[#E4CFE0] bg-white px-3 text-sm font-bold text-[#1A1719] focus:border-[#9B6A8E] focus:outline-none sm:col-span-2"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[#1A1719] px-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#3A3137] sm:col-span-2"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </form>

        {/* Menu Picker */}
        <div className="rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-serif text-2xl font-semibold text-[#1A1719]">
              <UtensilsCrossed className="h-5 w-5 text-[#9B6A8E]" />
              Tap Dishes to Add to Bill
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8E97]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search menu…"
                className="min-h-[40px] w-full rounded-full border border-[#E4CFE0] bg-[#FCF7FA] pl-9 pr-3 text-xs text-[#1A1719] focus:border-[#9B6A8E] focus:outline-none"
              />
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveCat('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                activeCat === 'all'
                  ? 'bg-[#9B6A8E] text-white'
                  : 'border border-[#E4CFE0] bg-[#FCF7FA] text-[#5F545B] hover:bg-[#F6EBF3]'
              }`}
            >
              All ({catalog.length})
            </button>
            {DEMO_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCat(cat.id)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  activeCat === cat.id
                    ? 'bg-[#9B6A8E] text-white'
                    : 'border border-[#E4CFE0] bg-[#FCF7FA] text-[#5F545B] hover:bg-[#F6EBF3]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Menu Grid */}
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMenu.map((dish) => {
              const qty = qtyByItemId.get(dish.id) ?? 0;
              return (
                <button
                  key={dish.id}
                  type="button"
                  onClick={() => addMenuDish(dish)}
                  className={`flex items-center gap-3 rounded-2xl border p-2.5 text-left transition active:scale-[0.98] ${
                    qty > 0
                      ? 'border-[#9B6A8E] bg-[#F6EBF3]/70'
                      : 'border-[#EFE2EC] bg-[#FCF7FA] hover:border-[#C89EC0]'
                  }`}
                >
                  {dish.image_url && (
                    <img
                      src={dish.image_url}
                      alt={dish.name}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#1A1719]">{dish.name}</p>
                    <p className="font-serif text-base font-semibold text-[#9B6A8E]">
                      {formatINR(dish.price_paise)}
                    </p>
                  </div>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                      qty > 0 ? 'bg-[#9B6A8E] text-white' : 'bg-white text-[#9B6A8E] border border-[#DEC2D7]'
                    }`}
                  >
                    {qty > 0 ? qty : '+'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT: Live Customer Bill Invoice Builder */}
      <div className="xl:col-span-5">
        <div className="sticky top-24 space-y-4 rounded-3xl border border-[#DEC2D7] bg-white p-5 shadow-card">
          <div className="flex items-start justify-between gap-2 border-b border-[#EFE2EC] pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9B6A8E]">
                {tableMeta.label} · {customerName.trim() || 'Walk-in Guest'}
              </p>
              <h2 className="flex items-center gap-2 font-serif text-3xl font-semibold text-[#1A1719]">
                <ReceiptText className="h-6 w-6 text-[#9B6A8E]" />
                Customer Bill
              </h2>
            </div>
            {billItems.length > 0 && (
              <button
                type="button"
                onClick={handleClearBill}
                className="inline-flex items-center gap-1 rounded-full border border-[#E4CFE0] px-3 py-1 text-[11px] font-bold text-[#6B5D66] hover:bg-[#F6EBF3]"
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            )}
          </div>

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          {/* Itemized Bill Rows */}
          {billItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DEC2D7] bg-[#FCF7FA] px-4 py-10 text-center">
              <ReceiptText className="mx-auto h-8 w-8 text-[#C89EC0]" />
              <p className="mt-2 text-sm font-semibold text-[#4F464C]">No items on this bill yet</p>
              <p className="mt-0.5 text-xs text-[#7D6F78]">
                Tap dishes on the left or add a custom food item with price.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {billItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[#EFE2EC] bg-[#FCF7FA] p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#1A1719]">{item.name}</p>
                    <p className="text-[11px] text-[#6B5D66]">
                      {formatINR(item.unitPricePaise)} × {item.quantity}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.id, -1)}
                      aria-label="Decrease qty"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4CFE0] bg-white text-[#1A1719]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateItemQty(item.id, 1)}
                      aria-label="Increase qty"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E4CFE0] bg-white text-[#1A1719]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <span className="w-16 text-right text-xs font-extrabold text-[#1A1719]">
                    {formatINR(item.unitPricePaise * item.quantity)}
                  </span>

                  <button
                    type="button"
                    onClick={() => removeLine(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Discount & GST Controls */}
          <div className="grid grid-cols-2 gap-3 border-t border-[#EFE2EC] pt-3">
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B5D66]">
                Discount
              </label>
              <div className="flex">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder="0"
                  className="min-h-[38px] w-full rounded-l-xl border border-[#E4CFE0] bg-[#FCF7FA] px-2.5 text-xs font-bold text-[#1A1719] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setDiscountType(discountType === 'flat' ? 'pct' : 'flat')}
                  className="min-h-[38px] rounded-r-xl border border-l-0 border-[#E4CFE0] bg-[#F6EBF3] px-2.5 text-xs font-extrabold text-[#9B6A8E]"
                  title="Switch ₹ / %"
                >
                  {discountType === 'flat' ? '₹' : '%'}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase text-[#6B5D66]">
                GST (%)
              </label>
              <input
                type="number"
                min="0"
                max="28"
                step="0.5"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="min-h-[38px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-2.5 text-xs font-bold text-[#1A1719] focus:outline-none"
              />
            </div>
          </div>

          {/* Totals Box */}
          <div className="rounded-2xl bg-[#1A1719] p-4 text-white">
            <div className="space-y-1 text-xs text-[#E4CFE0]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatINR(subtotalPaise)}</span>
              </div>
              {discountPaise > 0 && (
                <div className="flex justify-between text-[#DEC2D7]">
                  <span>Discount</span>
                  <span>−{formatINR(discountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>GST ({taxRatePercent}%)</span>
                <span>{formatINR(taxPaise)}</span>
              </div>
            </div>
            <div className="mt-2.5 flex items-end justify-between border-t border-white/15 pt-2.5">
              <span className="text-xs font-bold uppercase tracking-widest text-[#DEC2D7]">
                Grand Total
              </span>
              <span className="font-serif text-4xl font-semibold leading-none">
                {formatINR(totalPaise)}
              </span>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B5D66]">
              Payment Method
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'cash', label: 'Cash', icon: Banknote },
                  { id: 'gpay', label: 'GPay', icon: Smartphone },
                  { id: 'phonepe', label: 'PhonePe', icon: Smartphone },
                  { id: 'upi', label: 'UPI QR', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'pending', label: 'Unpaid', icon: ReceiptText },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold transition ${
                      active
                        ? 'border-[#9B6A8E] bg-[#9B6A8E] text-white'
                        : 'border-[#E4CFE0] bg-[#FCF7FA] text-[#4F464C] hover:bg-[#F6EBF3]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cash Change Calculator when Cash is chosen */}
          {paymentMethod === 'cash' && totalPaise > 0 && (
            <CashChangeCalculator
              amountDuePaise={totalPaise}
              variant="light"
              title="Cash Change Calculator"
            />
          )}

          {/* Scannable UPI QR when GPay / PhonePe / UPI is chosen */}
          {isUpiMode && totalPaise > 0 && (
            <UpiQrPaymentCard
              amountPaise={totalPaise}
              restaurantName={DEFAULT_BRAND_NAME}
              tableLabel={tableMeta.label}
              appLabel={
                paymentMethod === 'gpay'
                  ? 'GPay'
                  : paymentMethod === 'phonepe'
                    ? 'PhonePe'
                    : 'UPI'
              }
              compact
            />
          )}

          <input
            type="text"
            value={billNotes}
            onChange={(e) => setBillNotes(e.target.value)}
            placeholder="Bill note (optional, e.g. birthday cake, parcel)"
            className="min-h-[40px] w-full rounded-xl border border-[#E4CFE0] bg-[#FCF7FA] px-3 text-xs text-[#1A1719] placeholder-[#9B8E97] focus:outline-none"
          />

          <button
            type="button"
            onClick={handleGenerateBill}
            className="btn-amber w-full min-h-[54px] text-base"
          >
            <Printer className="h-5 w-5" />
            Save &amp; Generate Bill · {formatINR(totalPaise)}
          </button>
        </div>
      </div>

      {/* Printable Receipt Modal */}
      {receiptBill && (
        <BillReceiptModal bill={receiptBill} onClose={() => setReceiptBill(null)} />
      )}
    </div>
  );
}

export function BillReceiptModal({
  bill,
  onClose,
}: {
  bill: SavedCustomerBill;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between print:hidden">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Bill Ready
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F6EBF3] text-[#1A1719]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Printable Invoice Area */}
        <div id="printable-receipt" className="rounded-2xl border border-dashed border-[#C89EC0] bg-white p-5 text-[#1A1719]">
          <div className="text-center">
            <h2 className="font-serif text-2xl font-bold uppercase tracking-wide">
              {DEFAULT_BRAND_NAME}
            </h2>
            <p className="text-[11px] text-[#5F545B]">42 Residency Road, Bengaluru</p>
            <p className="text-[11px] text-[#5F545B]">+91 80 4123 5678</p>
          </div>

          <div className="mt-4 space-y-1 border-y border-dashed border-[#DEC2D7] py-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#5F545B]">Bill No:</span>
              <strong className="font-mono">{bill.billNumber}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5F545B]">Date:</span>
              <span>{new Date(bill.createdAt).toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5F545B]">Table:</span>
              <strong>{bill.tableLabel}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5F545B]">Customer:</span>
              <strong>
                {bill.customerName}
                {bill.customerPhone ? ` (${bill.customerPhone})` : ''}
              </strong>
            </div>
          </div>

          <table className="mt-3 w-full text-xs">
            <thead>
              <tr className="border-b border-[#EFE2EC] text-[10px] uppercase text-[#6B5D66]">
                <th className="py-1.5 text-left">Item</th>
                <th className="py-1.5 text-center">Qty</th>
                <th className="py-1.5 text-right">Rate</th>
                <th className="py-1.5 text-right">Amt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5EBF2]">
              {bill.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-1.5 font-medium">{it.name}</td>
                  <td className="py-1.5 text-center">{it.quantity}</td>
                  <td className="py-1.5 text-right">{formatINR(it.unitPricePaise)}</td>
                  <td className="py-1.5 text-right font-semibold">
                    {formatINR(it.unitPricePaise * it.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 space-y-1 border-t border-dashed border-[#DEC2D7] pt-2.5 text-xs">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatINR(bill.subtotalPaise)}</span>
            </div>
            {bill.discountPaise > 0 && (
              <div className="flex justify-between text-[#9B6A8E]">
                <span>Discount</span>
                <span>−{formatINR(bill.discountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>GST ({bill.taxRatePercent}%)</span>
              <span>{formatINR(bill.taxPaise)}</span>
            </div>
            <div className="flex justify-between border-t border-[#E4CFE0] pt-2 text-base font-extrabold">
              <span>Total</span>
              <span>{formatINR(bill.totalPaise)}</span>
            </div>
            <div className="flex justify-between pt-1 text-[11px]">
              <span>Payment</span>
              <span className="font-bold uppercase">
                {PAY_METHOD_LABELS[bill.paymentMethod]} ·{' '}
                {bill.status === 'paid' ? 'PAID' : 'UNPAID'}
              </span>
            </div>
            {bill.notes && (
              <p className="pt-1 text-[11px] italic text-[#5F545B]">Note: {bill.notes}</p>
            )}
          </div>

          <p className="mt-4 text-center text-[11px] text-[#7D6F78]">
            Thank you for dining with us! Visit again.
          </p>
        </div>

        <div className="mt-4 flex gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-leaf-dark flex-1"
          >
            <Printer className="h-4 w-4" />
            Print Receipt
          </button>
          <button type="button" onClick={onClose} className="btn-secondary">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
