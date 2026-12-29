import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  IndianRupee,
  Loader2,
  RefreshCw,
  Users,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import {
  fetchLiveFloor,
  subscribeToFloorRealtime,
  type FloorTableStatus,
  type LiveFloorSnapshot,
} from '@/lib/floorApi';
import { formatINR } from '@/lib/format';
import {
  BillingAmountTable,
  billingRowsFromFloorCards,
} from '@/components/BillingAmountTable';

const TILE_STYLE: Record<FloorTableStatus, { label: string; tileCls: string; pillCls: string }> = {
  ordering: {
    label: 'Ordering',
    tileCls: 'border-sky-500 bg-sky-950/40',
    pillCls: 'bg-sky-500 text-white',
  },
  paid: {
    label: 'Paid',
    tileCls: 'border-emerald-500 bg-emerald-950/50',
    pillCls: 'bg-emerald-500 text-white',
  },
  needs_help: {
    label: 'Needs Help',
    tileCls: 'border-amberx bg-amber-950/50 ring-2 ring-amberx/70',
    pillCls: 'bg-amberx text-white',
  },
  free: {
    label: 'Free',
    tileCls: 'border-staff-border bg-staff-card',
    pillCls: 'bg-staff-bg text-stone-400',
  },
};

export function LiveFloorPage() {
  const [snapshot, setSnapshot] = useState<LiveFloorSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await fetchLiveFloor();
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load live floor.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return subscribeToFloorRealtime(() => void load());
  }, [load]);

  const counts = snapshot
    ? {
        ordering: snapshot.tables.filter((t) => t.status === 'ordering').length,
        paid: snapshot.tables.filter((t) => t.status === 'paid').length,
        needs_help: snapshot.tables.filter((t) => t.status === 'needs_help').length,
        free: snapshot.tables.filter((t) => t.status === 'free').length,
      }
    : { ordering: 0, paid: 0, needs_help: 0, free: 0 };

  return (
    <StaffShell
      title="Live Floor"
      subtitle="Real-time table grid, status colours, upcoming bookings, and today's sales total."
    >
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading || !snapshot ? (
        <div className="flex items-center justify-center py-24 text-stone-400">
          <Loader2 className="mr-2 h-6 w-6 animate-spin text-amberx" />
          Loading live floor…
        </div>
      ) : (
        <div className="space-y-6">
          {/* Today's Sales KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card-staff border-emerald-600/50 bg-emerald-950/25 p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                  Today&apos;s Sales Total
                </p>
                <IndianRupee className="h-5 w-5 text-emerald-400" />
              </div>
              <p className="mt-2 font-display text-5xl font-extrabold leading-none text-white">
                {formatINR(snapshot.todaySalesPaise)}
              </p>
              <p className="mt-1 text-xs text-emerald-200/80">
                {snapshot.paidTabsToday} verified paid tab
                {snapshot.paidTabsToday === 1 ? '' : 's'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="rounded-full bg-sky-900/70 px-2.5 py-0.5 text-sky-200">
                  Online {formatINR(snapshot.onlineSalesPaise)} ({snapshot.onlineCount})
                </span>
                <span className="rounded-full bg-amber-900/60 px-2.5 py-0.5 text-amber-200">
                  Offline {formatINR(snapshot.offlineSalesPaise)} ({snapshot.offlineCount})
                </span>
              </div>
            </div>

            <div className="card-staff p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-sky-300">
                Open Tabs Value
              </p>
              <p className="mt-2 font-display text-4xl font-extrabold leading-none text-white">
                {formatINR(snapshot.openBillTotalPaise)}
              </p>
              <p className="mt-1 text-xs text-stone-400">
                {counts.ordering + counts.needs_help} active table
                {counts.ordering + counts.needs_help === 1 ? '' : 's'}
              </p>
            </div>

            <div className="card-staff p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-amberx">
                Needs Help
              </p>
              <p className="mt-2 font-display text-4xl font-extrabold leading-none text-amberx">
                {counts.needs_help}
              </p>
              <p className="mt-1 text-xs text-stone-400">
                {snapshot.openRequests.length} open alert
                {snapshot.openRequests.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="card-staff flex flex-col justify-between p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-widest text-stone-400">
                  Tables Paid / Free
                </p>
                <button
                  type="button"
                  onClick={() => void load()}
                  className="text-stone-400 hover:text-amberx"
                  aria-label="Refresh live floor"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 font-display text-4xl font-extrabold leading-none text-white">
                <span className="text-emerald-400">{counts.paid}</span>
                <span className="mx-1.5 text-stone-600">/</span>
                <span className="text-stone-300">{counts.free}</span>
              </p>
              <Link
                to="/staff/waiter"
                className="mt-1 text-xs font-bold text-amberx hover:underline"
              >
                Open Waiter Actions →
              </Link>
            </div>
          </div>

          {/* Colour Legend */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
            {(['ordering', 'paid', 'needs_help', 'free'] as FloorTableStatus[]).map((st) => (
              <span
                key={st}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 uppercase ${TILE_STYLE[st].pillCls}`}
              >
                {TILE_STYLE[st].label} ({counts[st]})
              </span>
            ))}
          </div>

          {/* Live Table Grid */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {snapshot.tables.map((card) => {
              const st = TILE_STYLE[card.status];
              return (
                <article
                  key={card.table.id}
                  className={`flex min-h-[160px] flex-col justify-between rounded-2xl border-2 p-5 transition ${st.tileCls}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-3xl font-extrabold uppercase leading-none text-white">
                        {card.table.label}
                      </h2>
                      <p className="mt-1 text-xs text-stone-400">{card.table.zone}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider ${st.pillCls}`}
                    >
                      {card.status === 'needs_help' && (
                        <BellRing className="h-3 w-3 animate-pulse" />
                      )}
                      {card.status === 'paid' && <CheckCircle2 className="h-3 w-3" />}
                      {st.label}
                    </span>
                  </div>

                  <div className="my-3">
                    <p className="font-display text-4xl font-extrabold leading-none text-white">
                      {card.session ? formatINR(card.session.total_paise) : '—'}
                    </p>
                    {card.session && card.orderCount > 0 && (
                      <p className="mt-1 text-xs text-stone-300">
                        {card.orderCount} round{card.orderCount > 1 ? 's' : ''}
                        {card.unservedCount > 0 ? ` · ${card.unservedCount} active` : ' · all served'}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-xs text-stone-400">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {card.table.capacity}
                    </span>
                    {card.session ? (
                      <span className="text-stone-300">
                        {card.session.active_phone_count} phone
                        {card.session.active_phone_count === 1 ? '' : 's'}
                      </span>
                    ) : (
                      <span>Available</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Table Billing Amount Summary Table */}
          <BillingAmountTable
            rows={billingRowsFromFloorCards(snapshot.tables)}
            variant="staff"
            onRefresh={() => void load()}
            title="All Tables Billing Amount Table"
          />

          {/* Upcoming Bookings Strip */}
          <section className="card-staff p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-white">
                <CalendarClock className="h-5 w-5 text-amberx" />
                Upcoming Bookings ({snapshot.upcomingBookings.length})
              </h2>
            </div>

            {snapshot.upcomingBookings.length === 0 ? (
              <p className="text-sm text-stone-400">No upcoming reservations.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {snapshot.upcomingBookings.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl border border-staff-border bg-staff-bg p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xl font-extrabold text-amberx">
                        {b.time_slot}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          b.status === 'confirmed'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-amberx/25 text-amber-200'
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <p className="mt-1 font-bold text-white">{b.guest_name}</p>
                    <p className="text-xs text-stone-400">
                      {b.booking_date} · {b.guest_count} guests
                      {b.table_label ? ` · ${b.table_label}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </StaffShell>
  );
}
