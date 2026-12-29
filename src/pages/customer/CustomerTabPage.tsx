import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  BellRing,
  CalendarRange,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  Plus,
  PlusCircle,
  ReceiptText,
  Smartphone,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { formatINR } from '@/lib/format';
import { CashChangeCalculator } from '@/components/CashChangeCalculator';
import {
  encodePaymentPreference,
  extractPaymentPreference,
  PREFERRED_PAY_OPTIONS,
  type PreferredPayMethod,
} from '@/lib/paymentChoice';
import {
  isWithinDateRange,
  type DateRangeKey,
} from '@/lib/dateRange';
import { addCustomDemoFoodOrder } from '@/lib/tableApi';
import { getPreviewPaymentsWithHistory } from '@/lib/demoHistory';
import type { OrderStatus } from '@/types/database';

const COLLECTION_RANGES: Array<{ key: DateRangeKey; label: string }> = [
  { key: '1d', label: '1 Day' },
  { key: '2d', label: '2 Days' },
  { key: '3d', label: '3 Days' },
  { key: '7d', label: '1 Week' },
  { key: '30d', label: '1 Month' },
  { key: '365d', label: '1 Year' },
  { key: 'all', label: 'All' },
];

const OTHER_FOOD_TYPES = [
  'South Indian',
  'North Indian',
  'Indo-Chinese',
  'Burgers & Pizza',
  'Biryani & Rice',
  'Snacks & Starters',
  'Desserts',
  'Drinks & Juices',
  'Bakery',
  'Custom',
];

const STATUS_META: Record<OrderStatus, { label: string; badgeClass: string; step: number }> = {
  new: { label: 'Sent · Waiting', badgeClass: 'bg-amberx-light text-amberx-dark', step: 1 },
  accepted: { label: 'Accepted', badgeClass: 'bg-sky-100 text-sky-800', step: 2 },
  preparing: { label: 'Preparing', badgeClass: 'bg-orange-100 text-orange-800', step: 3 },
  ready: { label: 'Ready to Serve', badgeClass: 'bg-emerald-100 text-emerald-800', step: 4 },
  served: { label: 'Served', badgeClass: 'bg-forest text-white', step: 5 },
  cancelled: { label: 'Cancelled', badgeClass: 'bg-red-100 text-red-700', step: 0 },
};

export function CustomerTabPage({ defaultView = 'rounds' }: { defaultView?: 'rounds' | 'bill' }) {
  const {
    qrToken,
    deviceId,
    table,
    restaurant,
    session,
    orders,
    orderItems,
    payments,
    serviceRequests,
    isPreviewMode,
    requestService,
    refreshTab,
  } = useTableSession();

  const [viewMode, setViewMode] = useState<'rounds' | 'bill'>(defaultView);
  const [collectionRange, setCollectionRange] = useState<DateRangeKey>('1d');
  const [collectionMode, setCollectionMode] = useState<'all' | 'account' | 'cash'>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showPayCheckModal, setShowPayCheckModal] = useState(false);

  // Add Other Food modal state
  const [showOtherFoodModal, setShowOtherFoodModal] = useState(false);
  const [otherFoodType, setOtherFoodType] = useState('Biryani & Rice');
  const [otherFoodName, setOtherFoodName] = useState('');
  const [otherFoodPrice, setOtherFoodPrice] = useState('');
  const [otherFoodQty, setOtherFoodQty] = useState(1);
  const [otherFoodPay, setOtherFoodPay] = useState<PreferredPayMethod>('cash');
  const [otherFoodNote, setOtherFoodNote] = useState('');
  const [otherFoodError, setOtherFoodError] = useState<string | null>(null);

  const collectionStats = useMemo(() => {
    const sourcePayments = isPreviewMode
      ? getPreviewPaymentsWithHistory(payments)
      : payments;
    const filteredPayments = sourcePayments.filter(
      (p) => p.status === 'verified' && isWithinDateRange(p.verified_at ?? p.created_at, collectionRange),
    );
    const filteredOrders = orders.filter(
      (o) => o.status !== 'cancelled' && isWithinDateRange(o.created_at, collectionRange),
    );
    const collectedPaise = filteredPayments.reduce((s, p) => s + p.amount_paise, 0);
    const accountPaise = filteredPayments
      .filter((p) => p.provider !== 'cash')
      .reduce((s, p) => s + p.amount_paise, 0);
    const cashPaise = filteredPayments
      .filter((p) => p.provider === 'cash')
      .reduce((s, p) => s + p.amount_paise, 0);
    const orderedPaise = filteredOrders.reduce((s, o) => s + o.subtotal_paise, 0);
    const visiblePayments = filteredPayments.filter((p) => {
      if (collectionMode === 'account') return p.provider !== 'cash';
      if (collectionMode === 'cash') return p.provider === 'cash';
      return true;
    });

    return {
      collectedPaise,
      accountPaise,
      cashPaise,
      orderedPaise,
      visiblePayments,
      paymentCount: filteredPayments.length,
      roundCount: filteredOrders.length,
    };
  }, [payments, orders, collectionRange, collectionMode, isPreviewMode]);

  const handleAddOtherFood = async (e: FormEvent) => {
    e.preventDefault();
    setOtherFoodError(null);
    const name = otherFoodName.trim();
    const priceInr = Number(otherFoodPrice);
    if (name.length < 2) {
      setOtherFoodError('Please enter a food name.');
      return;
    }
    if (!Number.isFinite(priceInr) || priceInr <= 0) {
      setOtherFoodError('Please enter a valid price in INR.');
      return;
    }
    try {
      const encodedNotes = encodePaymentPreference(otherFoodPay, otherFoodNote);
      addCustomDemoFoodOrder({
        qrToken,
        clientDeviceId: deviceId,
        foodType: otherFoodType,
        itemName: name,
        unitPricePaise: Math.round(priceInr * 100),
        quantity: otherFoodQty,
        notes: encodedNotes,
      });
      await refreshTab();
      setOtherFoodName('');
      setOtherFoodPrice('');
      setOtherFoodQty(1);
      setOtherFoodNote('');
      setShowOtherFoodModal(false);
      setFeedback(`Added "${name}" (${otherFoodType}) to your tab!`);
    } catch (err) {
      setOtherFoodError(err instanceof Error ? err.message : 'Could not add food item.');
    }
  };

  const paymentSummary = useMemo(() => {
    const accountPaise = payments
      .filter((p) => p.status === 'verified' && p.provider !== 'cash')
      .reduce((s, p) => s + p.amount_paise, 0);
    const cashPaise = payments
      .filter((p) => p.status === 'verified' && p.provider === 'cash')
      .reduce((s, p) => s + p.amount_paise, 0);
    const mode =
      accountPaise > 0 && cashPaise > 0
        ? 'Account + Cash'
        : accountPaise > 0
          ? 'Account (Online/Card)'
          : cashPaise > 0
            ? 'Cash'
            : 'Unpaid';
    return { accountPaise, cashPaise, mode };
  }, [payments]);

  const combinedBillItems = useMemo(() => {
    const activeOrderIds = new Set(
      orders.filter((o) => o.status !== 'cancelled').map((o) => o.id),
    );
    const map = new Map<
      string,
      { name: string; unitPricePaise: number; quantity: number; lineTotalPaise: number }
    >();
    for (const item of orderItems) {
      if (!activeOrderIds.has(item.order_id) || item.status === 'cancelled') continue;
      const key = `${item.menu_item_id}::${item.unit_price_paise}`;
      const existing = map.get(key);
      if (existing) {
        existing.quantity += item.quantity;
        existing.lineTotalPaise += item.line_total_paise;
      } else {
        map.set(key, {
          name: item.item_name,
          unitPricePaise: item.unit_price_paise,
          quantity: item.quantity,
          lineTotalPaise: item.line_total_paise,
        });
      }
    }
    return [...map.values()];
  }, [orders, orderItems]);

  const itemsByOrder = useMemo(() => {
    const map = new Map<string, typeof orderItems>();
    for (const item of orderItems) {
      const list = map.get(item.order_id) ?? [];
      list.push(item);
      map.set(item.order_id, list);
    }
    return map;
  }, [orderItems]);

  const gstPercent = ((restaurant?.tax_rate_bps ?? 500) / 100).toFixed(0);
  const balanceDuePaise = Math.max(
    0,
    (session?.total_paise ?? 0) - (session?.paid_paise ?? 0),
  );

  const triggerService = async (type: 'call_waiter' | 'ask_bill', okMessage: string) => {
    setBusyAction(type);
    setFeedback(null);
    try {
      const res = await requestService(type);
      setFeedback(res.alreadySent ? 'Already alerted our team — someone is on the way!' : okMessage);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="px-4 pb-10 pt-4">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            to={`/t/${qrToken}`}
            aria-label="Back to table home"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-cream-border bg-white text-forest"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
              {table?.label ?? 'Table'} · Shared Live Tab
            </p>
            <h1 className="font-display text-3xl font-extrabold uppercase leading-none text-forest">
              Your Tab
            </h1>
          </div>
        </div>

        {session && session.active_phone_count > 1 && (
          <span className="inline-flex items-center gap-1 rounded-full bg-forest-light px-3 py-1.5 text-xs font-bold text-forest">
            <Users className="h-3.5 w-3.5" />
            {session.active_phone_count} phones
          </span>
        )}
      </header>

      {/* Running Total Card */}
      <div className="mt-4 rounded-3xl bg-forest p-5 text-white shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-200">
              {session?.status === 'paid'
                ? 'Paid in Full'
                : session?.status === 'bill_requested'
                  ? 'Bill Requested'
                  : 'Current Table Total'}
            </p>
            <p className="mt-1 font-display text-5xl font-extrabold leading-none">
              {formatINR(session?.total_paise ?? 0)}
            </p>
          </div>
          {session?.status === 'paid' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-xs font-extrabold uppercase">
              <CheckCircle2 className="h-4 w-4" />
              Paid
            </span>
          )}
        </div>

        <div className="mt-4 space-y-1 border-t border-white/15 pt-3 text-xs text-emerald-100">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatINR(session?.subtotal_paise ?? 0)}</span>
          </div>
          <div className="flex justify-between">
            <span>GST ({gstPercent}%)</span>
            <span>{formatINR(session?.tax_paise ?? 0)}</span>
          </div>
          {(session?.paid_paise ?? 0) > 0 && (
            <div className="flex justify-between font-bold text-amber-300">
              <span>Paid</span>
              <span>−{formatINR(session?.paid_paise ?? 0)}</span>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {serviceRequests.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {serviceRequests.slice(0, 3).map((sr) => (
            <span
              key={sr.id}
              className="inline-flex items-center gap-1.5 rounded-full bg-amberx-light px-3 py-1 text-xs font-bold text-amberx-dark"
            >
              <BellRing className="h-3.5 w-3.5" />
              {sr.type === 'call_waiter'
                ? 'Waiter called'
                : sr.type === 'ask_bill'
                  ? 'Bill requested'
                  : sr.type === 'cash_payment'
                    ? 'Paying waiter'
                    : sr.type}
            </span>
          ))}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link to={`/t/${qrToken}/menu`} className="btn-secondary">
          <PlusCircle className="h-5 w-5" />
          Add More
        </Link>
        <button
          type="button"
          disabled={busyAction !== null}
          onClick={() =>
            void triggerService('call_waiter', 'Waiter notified! Someone will be right with you.')
          }
          className="btn-secondary"
        >
          {busyAction === 'call_waiter' ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <BellRing className="h-5 w-5 text-amberx-dark" />
          )}
          Call Waiter
        </button>
        <button
          type="button"
          disabled={busyAction !== null || orders.length === 0}
          onClick={() =>
            void triggerService('ask_bill', 'Bill requested! Our team is bringing it over.')
          }
          className="btn-secondary"
        >
          {busyAction === 'ask_bill' ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <ReceiptText className="h-5 w-5" />
          )}
          Ask for Bill
        </button>
        <Link
          to={`/t/${qrToken}/pay`}
          className={`btn-amber ${balanceDuePaise <= 0 ? 'pointer-events-none opacity-50' : ''}`}
        >
          <CreditCard className="h-5 w-5" />
          Pay at Table
        </Link>
        <button
          type="button"
          onClick={() => {
            setOtherFoodError(null);
            setShowOtherFoodModal(true);
          }}
          className="btn-primary col-span-2"
        >
          <UtensilsCrossed className="h-5 w-5 text-amberx" />
          Add Other Types of Food
        </button>
      </div>

      {/* Collection Summary Filter: 1 Day, 2 Days, 1 Week, 1 Month, 1 Year */}
      <section className="card-customer mt-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-forest">
            <CalendarRange className="h-4 w-4 text-amberx" />
            Collection Summary
          </p>
          <span className="text-[11px] font-bold text-stone-500">
            {collectionStats.paymentCount} paid · {collectionStats.roundCount} active round{collectionStats.roundCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {COLLECTION_RANGES.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setCollectionRange(opt.key)}
              className={`min-h-[34px] rounded-xl px-2.5 text-[11px] font-extrabold uppercase transition ${
                collectionRange === opt.key
                  ? 'bg-forest text-white shadow-sm'
                  : 'border border-cream-border bg-cream text-stone-600 hover:bg-cream-muted'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <button
            type="button"
            onClick={() => setCollectionMode('all')}
            className={`rounded-xl bg-forest-light p-2.5 transition ${
              collectionMode === 'all' ? 'ring-2 ring-forest' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <p className="text-[10px] font-bold uppercase text-forest">Collected</p>
            <p className="font-display text-xl font-extrabold leading-tight text-forest">
              {formatINR(collectionStats.collectedPaise)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setCollectionMode('account')}
            className={`rounded-xl bg-sky-50 p-2.5 transition ${
              collectionMode === 'account' ? 'ring-2 ring-sky-600' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <p className="text-[10px] font-bold uppercase text-sky-800">Account</p>
            <p className="font-display text-xl font-extrabold leading-tight text-sky-900">
              {formatINR(collectionStats.accountPaise)}
            </p>
          </button>
          <button
            type="button"
            onClick={() => setCollectionMode('cash')}
            className={`rounded-xl bg-emerald-50 p-2.5 transition ${
              collectionMode === 'cash' ? 'ring-2 ring-emerald-600' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <p className="text-[10px] font-bold uppercase text-emerald-800">Cash</p>
            <p className="font-display text-xl font-extrabold leading-tight text-emerald-900">
              {formatINR(collectionStats.cashPaise)}
            </p>
          </button>
        </div>

        {/* Filtered Collection Entries: Cash shows Cash, Account shows Account */}
        {collectionStats.visiblePayments.length > 0 && (
          <ul className="mt-3 max-h-48 divide-y divide-cream-border/70 overflow-y-auto rounded-xl border border-cream-border bg-cream/60 px-3">
            {collectionStats.visiblePayments.map((p) => {
              const isCash = p.provider === 'cash';
              const dt = new Date(p.verified_at ?? p.created_at);
              const dateLabel = dt.toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              });
              const methodNote =
                !isCash && p.method && p.method !== 'razorpay'
                  ? ` (${p.method.toUpperCase()})`
                  : '';
              return (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase text-white ${
                        isCash ? 'bg-emerald-700' : 'bg-sky-600'
                      }`}
                    >
                      {isCash ? (
                        <Banknote className="h-3 w-3" />
                      ) : (
                        <Landmark className="h-3 w-3" />
                      )}
                      {isCash ? 'Cash' : `Account${methodNote}`}
                    </span>
                    <span className="truncate text-stone-500">
                      {dateLabel}
                    </span>
                  </div>
                  <span className="shrink-0 font-extrabold text-stone-800">
                    {formatINR(p.amount_paise)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-center text-[11px] text-stone-500">
          This table orders in period:{' '}
          <strong className="text-stone-700">{formatINR(collectionStats.orderedPaise)}</strong>
          {isPreviewMode && ' · Tap Cash or Account to filter'}
        </p>
      </section>

      {/* View Switcher: Rounds vs Mobile Bill Receipt */}
      <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-cream-border bg-cream-muted p-1">
        <button
          type="button"
          onClick={() => setViewMode('bill')}
          className={`min-h-[42px] rounded-xl text-sm font-extrabold uppercase tracking-wide transition ${
            viewMode === 'bill' ? 'bg-forest text-white shadow' : 'text-stone-600'
          }`}
        >
          Bill Only
        </button>
        <button
          type="button"
          onClick={() => setViewMode('rounds')}
          className={`min-h-[42px] rounded-xl text-sm font-extrabold uppercase tracking-wide transition ${
            viewMode === 'rounds' ? 'bg-forest text-white shadow' : 'text-stone-600'
          }`}
        >
          Order Rounds ({orders.length})
        </button>
      </div>

      {/* Cash Change Calculator (always handy on mobile!) */}
      {balanceDuePaise > 0 && (
        <div className="mt-4">
          <CashChangeCalculator
            amountDuePaise={balanceDuePaise}
            variant="light"
            title="Check Cash Change"
          />
        </div>
      )}

      {viewMode === 'bill' ? (
        <section className="mt-5">
          <div className="card-customer overflow-hidden p-5">
            <div className="border-b border-dashed border-cream-border pb-3 text-center">
              <p className="font-display text-2xl font-extrabold uppercase text-forest">
                {restaurant?.name ?? 'Restaurant'}
              </p>
              <p className="text-xs font-semibold text-stone-500">
                {table?.label ?? 'Table'} · Combined Mobile Bill
              </p>
            </div>

            {combinedBillItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">
                No items ordered yet.
              </p>
            ) : (
              <>
                <ul className="divide-y divide-cream-border/70 py-2">
                  {combinedBillItems.map((item) => (
                    <li
                      key={`${item.name}-${item.unitPricePaise}`}
                      className="flex items-start justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-stone-900">{item.name}</p>
                        <p className="text-xs text-stone-500">
                          {item.quantity} × {formatINR(item.unitPricePaise)}
                        </p>
                      </div>
                      <span className="shrink-0 font-bold text-stone-900">
                        {formatINR(item.lineTotalPaise)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="space-y-1.5 border-t border-dashed border-cream-border pt-3 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>Subtotal</span>
                    <span>{formatINR(session?.subtotal_paise ?? 0)}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>GST ({gstPercent}%)</span>
                    <span>{formatINR(session?.tax_paise ?? 0)}</span>
                  </div>
                  {(session?.paid_paise ?? 0) > 0 && (
                    <div className="flex justify-between font-bold text-emerald-700">
                      <span>Paid</span>
                      <span>−{formatINR(session?.paid_paise ?? 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-cream-border pt-2 text-lg font-extrabold text-forest">
                    <span>{balanceDuePaise > 0 ? 'Balance Due' : 'Total Paid'}</span>
                    <span>
                      {formatINR(balanceDuePaise > 0 ? balanceDuePaise : session?.total_paise ?? 0)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      ) : (
      /* Order Rounds Grouped */
      <section className="mt-5">
        <h2 className="mb-3 font-display text-2xl font-extrabold uppercase text-forest">
          Order Rounds
        </h2>

        {orders.length === 0 ? (
          <div className="card-customer p-8 text-center">
            <ReceiptText className="mx-auto h-10 w-10 text-stone-300" />
            <p className="mt-2 font-display text-2xl font-bold uppercase text-forest">
              No Rounds Sent Yet
            </p>
            <p className="mt-1 text-sm text-stone-500">
              Add dishes from the menu — every phone at this table updates live here!
            </p>
            <Link to={`/t/${qrToken}/menu`} className="btn-primary mt-5">
              Browse Menu
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const items = itemsByOrder.get(order.id) ?? [];
              const meta = STATUS_META[order.status];
              const isFromOtherPhone = order.client_device_id !== deviceId;
              const timeStr = new Date(order.created_at).toLocaleTimeString('en-IN', {
                hour: 'numeric',
                minute: '2-digit',
              });

              return (
                <article key={order.id} className="card-customer overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-border bg-cream-muted/60 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-xl font-extrabold uppercase text-forest">
                        Round {order.round_number}
                      </span>
                      <span className="text-xs text-stone-500">{timeStr}</span>
                      {isFromOtherPhone && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-amberx-dark shadow-sm">
                          <Smartphone className="h-3 w-3" />
                          Another phone
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>

                  {/* Subtle progress indicator */}
                  {order.status !== 'cancelled' && (
                    <div className="flex gap-1 px-4 pt-3">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 flex-1 rounded-full ${
                            step <= meta.step ? 'bg-forest' : 'bg-cream-border'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  <ul className="divide-y divide-cream-border/70 px-4 py-2">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-start justify-between gap-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-stone-900">
                            <span className="mr-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded bg-forest-light px-1 text-xs font-extrabold text-forest">
                              {item.quantity}×
                            </span>
                            {item.item_name}
                          </p>
                          {item.notes && (
                            <p className="mt-0.5 text-xs italic text-amberx-dark">
                              Note: {item.notes}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-bold text-stone-800">
                          {formatINR(item.line_total_paise)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {(() => {
                    const pref = extractPaymentPreference(order.notes);
                    return (
                      <>
                        {pref.label && (
                          <div className="flex items-center justify-between border-t border-cream-border/70 bg-forest-light/50 px-4 py-1.5 text-xs">
                            <span className="font-semibold text-stone-600">Selected Payment</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-white ${
                                pref.method === 'cash'
                                  ? 'bg-emerald-700'
                                  : pref.method === 'gpay'
                                    ? 'bg-sky-600'
                                    : 'bg-purple-600'
                              }`}
                            >
                              {pref.method === 'cash' ? 'Cash' : `Account (${pref.label})`}
                            </span>
                          </div>
                        )}
                        {pref.cleanNotes && (
                          <p className="border-t border-cream-border/70 bg-amberx-light/40 px-4 py-2 text-xs text-amberx-dark">
                            Round note: {pref.cleanNotes}
                          </p>
                        )}
                      </>
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cream-border bg-white px-4 py-2.5 text-sm">
                    <button
                      type="button"
                      onClick={() => setShowPayCheckModal(true)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase ${
                        paymentSummary.accountPaise > 0
                          ? 'bg-sky-100 text-sky-800'
                          : paymentSummary.cashPaise > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-cream-muted text-stone-600'
                      }`}
                    >
                      {paymentSummary.cashPaise > 0 && paymentSummary.accountPaise === 0 ? (
                        <Banknote className="h-3.5 w-3.5" />
                      ) : (
                        <Landmark className="h-3.5 w-3.5" />
                      )}
                      {paymentSummary.mode} · Check
                    </button>
                    <span className="font-extrabold text-forest">
                      {formatINR(order.subtotal_paise)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      )}

      {/* Add Other Types of Food Modal */}
      {showOtherFoodModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-[2px] sm:items-center"
          onClick={() => setShowOtherFoodModal(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
                  {table?.label ?? 'Table'} · Other Foods
                </p>
                <h2 className="font-display text-3xl font-extrabold uppercase text-forest">
                  Add Other Food
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowOtherFoodModal(false)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-cream-muted text-stone-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isPreviewMode ? (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-stone-600">
                  Browse all food types on the full menu (prices stay verified by the server).
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {OTHER_FOOD_TYPES.map((type) => (
                    <span
                      key={type}
                      className="rounded-full bg-forest-light px-3 py-1 text-xs font-bold text-forest"
                    >
                      {type}
                    </span>
                  ))}
                </div>
                <Link to={`/t/${qrToken}/menu`} className="btn-primary w-full">
                  Open Full Menu
                </Link>
              </div>
            ) : (
              <form onSubmit={handleAddOtherFood} className="mt-4 space-y-4">
                {otherFoodError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {otherFoodError}
                  </p>
                )}

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase text-stone-600">
                    Food Type
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {OTHER_FOOD_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setOtherFoodType(type)}
                        className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                          otherFoodType === type
                            ? 'bg-forest text-white'
                            : 'border border-cream-border bg-cream text-stone-700'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                    Food Name
                  </label>
                  <input
                    type="text"
                    required
                    value={otherFoodName}
                    onChange={(e) => setOtherFoodName(e.target.value)}
                    placeholder="e.g. Hyderabadi Biryani, Fresh Lime Soda…"
                    className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={otherFoodPrice}
                      onChange={(e) => setOtherFoodPrice(e.target.value)}
                      placeholder="180"
                      className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      required
                      value={otherFoodQty}
                      onChange={(e) => setOtherFoodQty(Math.max(1, Number(e.target.value) || 1))}
                      className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm font-bold"
                    />
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase text-stone-600">
                    Payment Method
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {PREFERRED_PAY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOtherFoodPay(opt.id)}
                        className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold uppercase ${
                          otherFoodPay === opt.id
                            ? 'border-amberx bg-amberx-light text-amberx-dark'
                            : 'border-cream-border bg-white text-stone-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={otherFoodNote}
                    onChange={(e) => setOtherFoodNote(e.target.value)}
                    placeholder='e.g. "less spicy", "extra raita"'
                    className="min-h-[44px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm"
                  />
                </div>

                <button type="submit" className="btn-amber w-full">
                  <Plus className="h-5 w-5" />
                  Add to Table Tab
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Account vs Cash Check Modal */}
      {showPayCheckModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-[2px] sm:items-center"
          onClick={() => setShowPayCheckModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
                  {table?.label ?? 'Table'} · Payment Check
                </p>
                <h2 className="font-display text-3xl font-extrabold uppercase text-forest">
                  Account or Cash
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPayCheckModal(false)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-cream-muted text-stone-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5">
                <p className="flex items-center gap-1 text-[11px] font-extrabold uppercase text-sky-800">
                  <Landmark className="h-3.5 w-3.5" />
                  Account
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-sky-950">
                  {formatINR(paymentSummary.accountPaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                <p className="flex items-center gap-1 text-[11px] font-extrabold uppercase text-emerald-800">
                  <Banknote className="h-3.5 w-3.5" />
                  Cash
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-emerald-950">
                  {formatINR(paymentSummary.cashPaise)}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-1 rounded-2xl bg-cream-muted p-3.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Status</span>
                <span className="font-extrabold text-forest">{paymentSummary.mode}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Balance Due</span>
                <span className="font-extrabold text-amberx-dark">
                  {formatINR(balanceDuePaise)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPayCheckModal(false)}
              className="btn-primary mt-5 w-full"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
