import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import {
  advanceOrderStatus,
  fetchStaffOrders,
  subscribeToOrdersRealtime,
  type StaffOrderView,
} from '@/lib/staffApi';
import { playOrderAlertChime } from '@/lib/sound';
import type { OrderStatus } from '@/types/database';

type LaneKey = 'new' | 'preparing' | 'ready' | 'served';

const LANES: Array<{
  key: LaneKey;
  title: string;
  accent: string;
  nextStatus?: Exclude<OrderStatus, 'new'>;
  actionLabel?: string;
  actionCls?: string;
}> = [
  {
    key: 'new',
    title: 'New',
    accent: 'border-t-amberx',
    nextStatus: 'preparing',
    actionLabel: 'Start Preparing',
    actionCls: 'bg-amberx hover:bg-amberx-dark text-white',
  },
  {
    key: 'preparing',
    title: 'Preparing',
    accent: 'border-t-orange-500',
    nextStatus: 'ready',
    actionLabel: 'Mark Ready',
    actionCls: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  },
  {
    key: 'ready',
    title: 'Ready',
    accent: 'border-t-emerald-500',
    nextStatus: 'served',
    actionLabel: 'Mark Served',
    actionCls: 'bg-forest hover:bg-forest-mid text-white',
  },
  {
    key: 'served',
    title: 'Served',
    accent: 'border-t-stone-500',
  },
];

function elapsedMinutes(iso: string, nowMs: number) {
  return Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
}

export function KitchenPage() {
  const [orders, setOrders] = useState<StaffOrderView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mobileLane, setMobileLane] = useState<LaneKey>('new');
  const [nowMs, setNowMs] = useState(Date.now());
  const [error, setError] = useState<string | null>(null);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const loadOrders = useCallback(async () => {
    try {
      const list = await fetchStaffOrders();
      setOrders(list.filter((o) => o.status !== 'cancelled'));
      setError(null);

      const incoming = list.filter((o) => o.status === 'new' || o.status === 'accepted');
      if (initializedRef.current) {
        const fresh = incoming.some((o) => !seenIdsRef.current.has(o.id));
        if (fresh && soundEnabledRef.current) {
          playOrderAlertChime();
        }
      } else {
        initializedRef.current = true;
      }
      for (const o of incoming) seenIdsRef.current.add(o.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load kitchen queue.');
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

  const laneOrders = useMemo(() => {
    return {
      new: orders.filter((o) => o.status === 'new' || o.status === 'accepted'),
      preparing: orders.filter((o) => o.status === 'preparing'),
      ready: orders.filter((o) => o.status === 'ready'),
      served: orders.filter((o) => o.status === 'served').slice(-12).reverse(),
    };
  }, [orders]);

  const handleTapAdvance = async (
    orderId: string,
    nextStatus: Exclude<OrderStatus, 'new'>,
  ) => {
    setBusyId(orderId);
    setError(null);
    try {
      await advanceOrderStatus(orderId, nextStatus);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update ticket.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <StaffShell
      title="Kitchen Display"
      subtitle="One tap advances every ticket: New → Preparing → Ready → Served."
    >
      {/* Top Controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 lg:hidden">
          {LANES.map((lane) => (
            <button
              key={lane.key}
              type="button"
              onClick={() => setMobileLane(lane.key)}
              className={`min-h-[42px] rounded-xl px-3.5 text-sm font-bold ${
                mobileLane === lane.key
                  ? 'bg-amberx text-white'
                  : 'border border-staff-border bg-staff-card text-stone-300'
              }`}
            >
              {lane.title} ({laneOrders[lane.key].length})
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-4 text-sm font-semibold text-stone-300 lg:flex">
          <span className="inline-flex items-center gap-1.5">
            <ChefHat className="h-4 w-4 text-amberx" />
            New: <strong className="text-white">{laneOrders.new.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-orange-400" />
            Preparing: <strong className="text-white">{laneOrders.preparing.length}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCheck className="h-4 w-4 text-emerald-400" />
            Ready: <strong className="text-white">{laneOrders.ready.length}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSoundEnabled((p) => {
                const next = !p;
                if (next) playOrderAlertChime();
                return next;
              });
            }}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-sm font-semibold ${
              soundEnabled
                ? 'border-emerald-600/60 bg-emerald-950/60 text-emerald-300'
                : 'border-staff-border bg-staff-card text-stone-400'
            }`}
          >
            {soundEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadOrders()}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-staff-border bg-staff-card px-3 text-stone-200 hover:border-amberx"
            aria-label="Refresh kitchen"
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
        <div className="flex items-center justify-center py-24 text-stone-400">
          <Loader2 className="mr-2 h-6 w-6 animate-spin text-amberx" />
          Loading kitchen tickets…
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-4">
          {LANES.map((lane) => {
            const tickets = laneOrders[lane.key];
            return (
              <section
                key={lane.key}
                className={`${
                  mobileLane === lane.key ? 'block' : 'hidden'
                } lg:block`}
              >
                <div
                  className={`mb-3 flex items-center justify-between rounded-xl border border-staff-border border-t-4 ${lane.accent} bg-staff-header px-4 py-2.5`}
                >
                  <h2 className="font-display text-2xl font-extrabold uppercase text-white">
                    {lane.title}
                  </h2>
                  <span className="rounded-lg bg-staff-bg px-2.5 py-0.5 text-sm font-extrabold text-amberx">
                    {tickets.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {tickets.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-staff-border p-6 text-center text-xs text-stone-500">
                      Clear
                    </div>
                  ) : (
                    tickets.map((order) => {
                      const mins = elapsedMinutes(order.created_at, nowMs);
                      const late = lane.key !== 'served' && mins >= 12;
                      const warn = lane.key !== 'served' && mins >= 6 && mins < 12;
                      const isBusy = busyId === order.id;

                      return (
                        <article key={order.id} className="card-staff overflow-hidden">
                          <div className="flex items-center justify-between border-b border-staff-border bg-black/25 px-3.5 py-2.5">
                            <div>
                              <span className="font-display text-2xl font-extrabold uppercase leading-none text-white">
                                {order.table_label}
                              </span>
                              <span className="ml-2 text-xs font-semibold text-stone-400">
                                R{order.round_number}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                                late
                                  ? 'bg-red-600 text-white'
                                  : warn
                                    ? 'bg-amberx/25 text-amber-300'
                                    : 'bg-staff-bg text-stone-300'
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              {mins}m
                            </span>
                          </div>

                          <ul className="divide-y divide-staff-border/60 px-3.5 py-1.5">
                            {order.items.map((item) => (
                              <li key={item.id} className="py-2">
                                <p className="text-base font-bold leading-snug text-white">
                                  <span className="mr-1.5 text-amberx">
                                    {item.quantity}×
                                  </span>
                                  {item.item_name}
                                </p>
                                {item.notes && (
                                  <p className="mt-0.5 rounded bg-amberx/15 px-2 py-0.5 text-xs font-bold text-amber-300">
                                    ★ {item.notes}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>

                          {order.notes && (
                            <p className="mx-3.5 mb-2 rounded-lg bg-sky-950/60 px-2.5 py-1.5 text-xs font-semibold text-sky-200">
                              {order.notes}
                            </p>
                          )}

                          {lane.nextStatus && (
                            <div className="p-2.5 pt-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleTapAdvance(order.id, lane.nextStatus!)}
                                className={`inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-extrabold uppercase tracking-wide transition active:scale-[0.98] disabled:opacity-60 ${lane.actionCls}`}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-5 w-5 animate-spin" />
                                ) : (
                                  lane.actionLabel
                                )}
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </StaffShell>
  );
}
