import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Bell,
  BellOff,
  CalendarRange,
  CheckCircle2,
  ChefHat,
  Clock,
  Landmark,
  Loader2,
  RefreshCw,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import {
  DATE_RANGE_OPTIONS,
  isWithinDateRange,
  type DateRangeKey,
} from '@/lib/dateRange';
import {
  advanceOrderStatus,
  fetchStaffOrders,
  subscribeToOrdersRealtime,
  type PaymentCheckMode,
  type StaffOrderView,
} from '@/lib/staffApi';
import { playOrderAlertChime } from '@/lib/sound';
import { formatINR } from '@/lib/format';
import { extractPaymentPreference } from '@/lib/paymentChoice';
import type { OrderStatus } from '@/types/database';

type FilterTab = 'incoming' | 'active' | 'completed' | 'all';

function elapsedMinutes(iso: string, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
}

const STATUS_BADGE: Record<OrderStatus, { label: string; cls: string }> = {
  new: { label: 'New Order', cls: 'bg-amberx text-white' },
  accepted: { label: 'Accepted', cls: 'bg-sky-600 text-white' },
  preparing: { label: 'Preparing', cls: 'bg-orange-600 text-white' },
  ready: { label: 'Ready', cls: 'bg-emerald-600 text-white' },
  served: { label: 'Served', cls: 'bg-forest text-emerald-100' },
  cancelled: { label: 'Cancelled', cls: 'bg-red-900/60 text-red-200' },
};

const PAYMENT_BADGE: Record<PaymentCheckMode, { label: string; cls: string }> = {
  account: { label: 'Account', cls: 'bg-sky-900/70 text-sky-200 border border-sky-500/40' },
  cash: { label: 'Cash', cls: 'bg-emerald-900/70 text-emerald-200 border border-emerald-500/40' },
  mixed: { label: 'Account + Cash', cls: 'bg-indigo-900/70 text-indigo-200 border border-indigo-500/40' },
  unpaid: { label: 'Unpaid', cls: 'bg-staff-bg text-stone-400 border border-staff-border' },
};

export function OrdersPage() {
  const [orders, setOrders] = useState<StaffOrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('incoming');
  const [payFilter, setPayFilter] = useState<'all' | PaymentCheckMode>('all');
  const [dateRange, setDateRange] = useState<DateRangeKey>('1d');
  const [checkOrder, setCheckOrder] = useState<StaffOrderView | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const seenNewIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const loadOrders = useCallback(async () => {
    try {
      const list = await fetchStaffOrders();
      setOrders(list);
      setError(null);

      const newOrders = list.filter((o) => o.status === 'new');
      if (initializedRef.current) {
        const hasFreshOrder = newOrders.some((o) => !seenNewIdsRef.current.has(o.id));
        if (hasFreshOrder && soundEnabledRef.current) {
          playOrderAlertChime();
        }
      } else {
        initializedRef.current = true;
      }

      for (const o of newOrders) {
        seenNewIdsRef.current.add(o.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incoming orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
    const unsub = subscribeToOrdersRealtime(() => {
      void loadOrders();
    });
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [loadOrders]);

  const handleAction = async (orderId: string, nextStatus: Exclude<OrderStatus, 'new'>) => {
    setBusyId(orderId);
    setError(null);
    try {
      await advanceOrderStatus(orderId, nextStatus);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update order.');
    } finally {
      setBusyId(null);
    }
  };

  const rangeOrders = useMemo(
    () => orders.filter((o) => isWithinDateRange(o.created_at, dateRange)),
    [orders, dateRange],
  );

  const counts = useMemo(
    () => ({
      incoming: rangeOrders.filter((o) => o.status === 'new').length,
      active: rangeOrders.filter((o) => ['accepted', 'preparing', 'ready'].includes(o.status)).length,
      completed: rangeOrders.filter((o) => ['served', 'cancelled'].includes(o.status)).length,
      all: rangeOrders.length,
    }),
    [rangeOrders],
  );

  const visibleOrders = useMemo(() => {
    const filtered = rangeOrders.filter((o) => {
      if (payFilter !== 'all' && o.payment_mode !== payFilter) return false;
      if (filter === 'incoming') return o.status === 'new';
      if (filter === 'active') return ['accepted', 'preparing', 'ready'].includes(o.status);
      if (filter === 'completed') return ['served', 'cancelled'].includes(o.status);
      return true;
    });
    return filter === 'completed' ? [...filtered].reverse() : filtered;
  }, [rangeOrders, filter, payFilter]);

  return (
    <StaffShell
      title="Orders Queue"
      subtitle="Live counter view · Accept incoming rounds to send straight to the kitchen."
    >
      {/* Date Range Filter Bar: 1 Day, 2 Days, 3 Days, 1 Week, 1 Month, 1 Year */}
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-staff-border bg-staff-card p-3">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amberx">
          <CalendarRange className="h-4 w-4" />
          Period:
        </span>
        {DATE_RANGE_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setDateRange(opt.key)}
            className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold uppercase transition ${
              dateRange === opt.key
                ? 'bg-amberx text-white'
                : 'border border-staff-border bg-staff-bg text-stone-300 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Pay' },
              { id: 'account', label: 'Account' },
              { id: 'cash', label: 'Cash' },
              { id: 'unpaid', label: 'Unpaid' },
            ] as const
          ).map((pf) => (
            <button
              key={pf.id}
              type="button"
              onClick={() => setPayFilter(pf.id)}
              className={`min-h-[34px] rounded-lg px-2.5 text-[11px] font-extrabold uppercase transition ${
                payFilter === pf.id
                  ? 'bg-forest text-emerald-100 ring-1 ring-emerald-500/60'
                  : 'bg-staff-bg text-stone-400 hover:text-white'
              }`}
            >
              {pf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top Toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'incoming', label: `Incoming (${counts.incoming})` },
              { id: 'active', label: `In Kitchen (${counts.active})` },
              { id: 'completed', label: `Done (${counts.completed})` },
              { id: 'all', label: `All (${counts.all})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-bold transition ${
                filter === tab.id
                  ? 'bg-amberx text-white'
                  : 'border border-staff-border bg-staff-card text-stone-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSoundEnabled((prev) => {
                const next = !prev;
                if (next) playOrderAlertChime();
                return next;
              });
            }}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold transition ${
              soundEnabled
                ? 'border-emerald-600/60 bg-emerald-950/60 text-emerald-300'
                : 'border-staff-border bg-staff-card text-stone-400'
            }`}
          >
            {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            <span>{soundEnabled ? 'Alert On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            onClick={playOrderAlertChime}
            title="Test order alert chime"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-staff-border bg-staff-card px-3 text-sm font-semibold text-stone-200 hover:border-amberx"
          >
            <Volume2 className="h-4 w-4 text-amberx" />
            <span className="hidden sm:inline">Test Sound</span>
          </button>

          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-staff-border bg-staff-card px-3 text-stone-200 hover:border-amberx"
            aria-label="Refresh orders"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-stone-400">
          <Loader2 className="mr-2 h-6 w-6 animate-spin text-amberx" />
          Loading live orders…
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="card-staff py-16 text-center">
          <ChefHat className="mx-auto h-12 w-12 text-stone-600" />
          <p className="mt-3 font-display text-3xl font-bold uppercase text-stone-300">
            {filter === 'incoming' ? 'No New Orders Waiting' : 'No Orders in This View'}
          </p>
          <p className="mt-1 text-sm text-stone-500">
            New table orders appear here instantly with a sound alert.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleOrders.map((order) => {
            const mins = elapsedMinutes(order.created_at, nowMs);
            const badge = STATUS_BADGE[order.status];
            const isUrgent = order.status === 'new' && mins >= 3;
            const isBusy = busyId === order.id;

            return (
              <article
                key={order.id}
                className={`card-staff flex flex-col justify-between overflow-hidden ${
                  order.status === 'new' ? 'ring-2 ring-amberx/80' : ''
                }`}
              >
                <div>
                  <div className="flex items-center justify-between border-b border-staff-border bg-black/25 px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-3xl font-extrabold uppercase leading-none text-white">
                          {order.table_label}
                        </span>
                        <span className="rounded-lg bg-staff-bg px-2 py-0.5 text-xs font-bold text-stone-300">
                          Round {order.round_number}
                        </span>
                      </div>
                      <p
                        className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${
                          isUrgent ? 'text-red-400' : 'text-stone-400'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {mins === 0 ? 'Just now' : `${mins} min ago`}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <ul className="divide-y divide-staff-border/60 px-4 py-2">
                    {order.items.map((item) => (
                      <li key={item.id} className="py-2.5">
                        <div className="flex items-start justify-between gap-2 text-base">
                          <p className="font-semibold text-white">
                            <span className="mr-2 inline-flex h-6 min-w-[26px] items-center justify-center rounded-md bg-amberx/20 px-1.5 text-sm font-extrabold text-amberx">
                              {item.quantity}×
                            </span>
                            {item.item_name}
                          </p>
                          <span className="shrink-0 text-sm text-stone-300">
                            {formatINR(item.line_total_paise)}
                          </span>
                        </div>
                        {item.notes && (
                          <p className="mt-1 rounded-lg bg-amberx/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                            Note: {item.notes}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>

                  {(() => {
                    const pref = extractPaymentPreference(order.notes);
                    return (
                      <>
                        {pref.label && (
                          <div className="mx-4 mb-2 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3 py-1.5 text-xs font-bold text-emerald-200">
                            <span>Guest Selected</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                                pref.method === 'cash'
                                  ? 'bg-emerald-600 text-white'
                                  : pref.method === 'gpay'
                                    ? 'bg-sky-600 text-white'
                                    : 'bg-purple-600 text-white'
                              }`}
                            >
                              {pref.label}
                            </span>
                          </div>
                        )}
                        {pref.cleanNotes && (
                          <div className="mx-4 mb-3 rounded-xl border border-amberx/30 bg-amberx/10 px-3 py-2 text-xs font-semibold text-amber-200">
                            Round Note: {pref.cleanNotes}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="border-t border-staff-border bg-black/20 p-3.5">
                  <div className="mb-2.5 flex items-center justify-between gap-2 text-sm">
                    <span className="text-stone-400">Round Subtotal</span>
                    <span className="font-extrabold text-white">
                      {formatINR(order.subtotal_paise)}
                    </span>
                  </div>

                  {/* Account vs Cash Payment Check Button */}
                  <button
                    type="button"
                    onClick={() => setCheckOrder(order)}
                    className={`mb-2.5 flex min-h-[38px] w-full items-center justify-between rounded-xl px-3 text-xs font-extrabold uppercase tracking-wide transition hover:brightness-110 ${PAYMENT_BADGE[order.payment_mode].cls}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {order.payment_mode === 'cash' ? (
                        <Banknote className="h-4 w-4" />
                      ) : (
                        <Landmark className="h-4 w-4" />
                      )}
                      {PAYMENT_BADGE[order.payment_mode].label}
                    </span>
                    <span className="underline underline-offset-2">Check Payment</span>
                  </button>

                  {order.status === 'new' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAction(order.id, 'accepted')}
                        className="btn-amber flex-1 text-base"
                      >
                        {isBusy ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-5 w-5" />
                        )}
                        Accept Order
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          if (window.confirm(`Cancel ${order.table_label} Round ${order.round_number}?`)) {
                            void handleAction(order.id, 'cancelled');
                          }
                        }}
                        aria-label="Cancel order"
                        className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-red-500/40 bg-red-950/40 px-3.5 text-red-300 hover:bg-red-900/50"
                      >
                        <XCircle className="h-5 w-5" />
                      </button>
                    </div>
                  )}

                  {order.status === 'accepted' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction(order.id, 'preparing')}
                      className="btn-primary w-full"
                    >
                      Send to Preparing
                    </button>
                  )}

                  {order.status === 'preparing' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction(order.id, 'ready')}
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-emerald-600 px-4 text-base font-bold text-white hover:bg-emerald-500"
                    >
                      Mark Ready
                    </button>
                  )}

                  {order.status === 'ready' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAction(order.id, 'served')}
                      className="inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-forest px-4 text-base font-bold text-white hover:bg-forest-mid"
                    >
                      Mark Served
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Account vs Cash Payment Check Modal */}
      {checkOrder && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setCheckOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-staff-border bg-staff-header p-6 text-stone-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amberx">
                  {checkOrder.table_label} · Round {checkOrder.round_number}
                </p>
                <h2 className="font-display text-3xl font-extrabold uppercase text-white">
                  Account / Cash Check
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckOrder(null)}
                aria-label="Close modal"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-staff-card text-stone-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div
                className={`rounded-2xl border p-3.5 ${
                  checkOrder.payment_mode === 'account' || checkOrder.payment_mode === 'mixed'
                    ? 'border-sky-500 bg-sky-950/50 text-sky-200'
                    : 'border-staff-border bg-staff-bg text-stone-500'
                }`}
              >
                <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase">
                  <Landmark className="h-4 w-4" />
                  Account
                </p>
                <p className="mt-1 text-lg font-extrabold text-white">
                  {formatINR(
                    checkOrder.verified_payments
                      .filter((p) => p.provider !== 'cash')
                      .reduce((s, p) => s + p.amount_paise, 0),
                  )}
                </p>
              </div>
              <div
                className={`rounded-2xl border p-3.5 ${
                  checkOrder.payment_mode === 'cash' || checkOrder.payment_mode === 'mixed'
                    ? 'border-emerald-500 bg-emerald-950/50 text-emerald-200'
                    : 'border-staff-border bg-staff-bg text-stone-500'
                }`}
              >
                <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase">
                  <Banknote className="h-4 w-4" />
                  Cash
                </p>
                <p className="mt-1 text-lg font-extrabold text-white">
                  {formatINR(
                    checkOrder.verified_payments
                      .filter((p) => p.provider === 'cash')
                      .reduce((s, p) => s + p.amount_paise, 0),
                  )}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 rounded-2xl bg-staff-bg p-4 text-sm">
              <div className="flex justify-between text-stone-400">
                <span>This Round Subtotal</span>
                <span className="font-bold text-white">
                  {formatINR(checkOrder.subtotal_paise)}
                </span>
              </div>
              <div className="flex justify-between text-stone-400">
                <span>Full Table Bill</span>
                <span className="font-bold text-white">
                  {formatINR(checkOrder.session_total_paise)}
                </span>
              </div>
              <div className="flex justify-between text-stone-400">
                <span>Verified Paid</span>
                <span className="font-bold text-emerald-400">
                  {formatINR(checkOrder.session_paid_paise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-staff-border pt-2 font-extrabold text-amberx">
                <span>Balance Due</span>
                <span>
                  {formatINR(Math.max(0, checkOrder.session_total_paise - checkOrder.session_paid_paise))}
                </span>
              </div>
            </div>

            {checkOrder.verified_payments.length > 0 ? (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                  Verified Transactions
                </p>
                {checkOrder.verified_payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-staff-border bg-staff-card px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold uppercase text-white">
                        {p.provider === 'cash' ? 'Cash' : `Account (${p.provider})`}
                      </p>
                      <p className="font-mono text-[10px] text-stone-400">
                        {p.razorpay_payment_id ?? p.method ?? 'Counter'}
                      </p>
                    </div>
                    <span className="font-extrabold text-emerald-300">
                      {formatINR(p.amount_paise)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-amberx/10 px-3.5 py-2.5 text-xs font-semibold text-amber-200">
                Not paid yet — collect cash or verify Account (UPI / Card) on Waiter Floor.
              </p>
            )}

            <div className="mt-5 flex gap-2">
              {checkOrder.session_paid_paise < checkOrder.session_total_paise && (
                <Link to="/staff/waiter" className="btn-primary flex-1 text-sm">
                  Open Waiter Floor
                </Link>
              )}
              <button
                type="button"
                onClick={() => setCheckOrder(null)}
                className="btn-amber flex-1 text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}
