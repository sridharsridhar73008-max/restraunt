import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  ReceiptText,
  RefreshCw,
  Users,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import {
  closeTableTab,
  fetchLiveFloor,
  markSessionCashPaid,
  resolveServiceRequest,
  subscribeToFloorRealtime,
  type FloorTableCard,
  type FloorTableStatus,
  type LiveFloorSnapshot,
} from '@/lib/floorApi';
import { playUrgentBellChime } from '@/lib/sound';
import { formatINR } from '@/lib/format';
import { CashChangeCalculator } from '@/components/CashChangeCalculator';

const STATUS_STYLE: Record<FloorTableStatus, { label: string; cardCls: string; badgeCls: string }> = {
  needs_help: {
    label: 'Needs Help',
    cardCls: 'border-amberx bg-amber-950/35 ring-2 ring-amberx/60',
    badgeCls: 'bg-amberx text-white',
  },
  ordering: {
    label: 'Ordering',
    cardCls: 'border-sky-500/70 bg-sky-950/25',
    badgeCls: 'bg-sky-600 text-white',
  },
  paid: {
    label: 'Paid',
    cardCls: 'border-emerald-500 bg-emerald-950/35',
    badgeCls: 'bg-emerald-600 text-white',
  },
  free: {
    label: 'Free',
    cardCls: 'border-staff-border bg-staff-card opacity-80',
    badgeCls: 'bg-staff-bg text-stone-400',
  },
};

function requestLabel(type: string) {
  switch (type) {
    case 'call_waiter':
      return 'Call Waiter';
    case 'ask_bill':
      return 'Bill Request';
    case 'cash_payment':
      return 'Pay Waiter (Cash)';
    case 'water':
      return 'Water';
    case 'cutlery':
      return 'Cutlery';
    default:
      return type;
  }
}

export function WaiterFloorPage() {
  const [snapshot, setSnapshot] = useState<LiveFloorSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const seenReqIdsRef = useRef<Set<string>>(new Set());
  const initRef = useRef(false);
  const soundRef = useRef(soundEnabled);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  const loadFloor = useCallback(async () => {
    try {
      const data = await fetchLiveFloor();
      setSnapshot(data);
      setError(null);

      if (initRef.current) {
        const hasNewReq = data.openRequests.some((r) => !seenReqIdsRef.current.has(r.id));
        if (hasNewReq && soundRef.current) {
          playUrgentBellChime();
        }
      } else {
        initRef.current = true;
      }
      for (const r of data.openRequests) seenReqIdsRef.current.add(r.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load waiter floor.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFloor();
    return subscribeToFloorRealtime(() => void loadFloor());
  }, [loadFloor]);

  const zones = useMemo(() => {
    const map = new Map<string, FloorTableCard[]>();
    for (const t of snapshot?.tables ?? []) {
      const arr = map.get(t.table.zone) ?? [];
      arr.push(t);
      map.set(t.table.zone, arr);
    }
    return [...map.entries()];
  }, [snapshot]);

  const selectedCard = useMemo(
    () => snapshot?.tables.find((t) => t.table.id === selectedTableId) ?? null,
    [snapshot, selectedTableId],
  );

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  };

  const handleResolve = async (requestId: string) => {
    setBusyKey(requestId);
    setError(null);
    try {
      await resolveServiceRequest(requestId, 'resolved');
      await loadFloor();
      flash('Request marked handled.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve request.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkPaid = async (
    card: FloorTableCard,
    provider: 'cash' | 'card_pos' | 'upi_pos',
  ) => {
    if (!card.session) return;
    setBusyKey(`pay-${card.session.id}`);
    setError(null);
    try {
      await markSessionCashPaid(card.session.id, provider);
      await loadFloor();
      flash(`${card.table.label} marked Paid (${provider.toUpperCase()}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record payment.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCloseTab = async (card: FloorTableCard) => {
    if (!card.session) return;
    const due = Math.max(0, card.session.total_paise - card.session.paid_paise);
    const msg =
      due > 0
        ? `${card.table.label} still has ${formatINR(due)} unpaid. Close tab anyway?`
        : `Close ${card.table.label}'s tab and reset the table to Free?`;
    if (!window.confirm(msg)) return;

    setBusyKey(`close-${card.session.id}`);
    setError(null);
    try {
      await closeTableTab(card.session.id);
      await loadFloor();
      setSelectedTableId(null);
      flash(`${card.table.label} tab closed — table is now Free.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not close tab.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <StaffShell
      title="Waiter Floor"
      subtitle="Handle waiter calls, bill requests, cash payments, and close tabs cleanly."
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          {(['needs_help', 'ordering', 'paid', 'free'] as FloorTableStatus[]).map((st) => (
            <span
              key={st}
              className={`rounded-full px-3 py-1 uppercase ${STATUS_STYLE[st].badgeCls}`}
            >
              {STATUS_STYLE[st].label}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSoundEnabled((p) => {
                const next = !p;
                if (next) playUrgentBellChime();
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
            <span>{soundEnabled ? 'Bell On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={() => void loadFloor()}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-staff-border bg-staff-card px-3 text-stone-200 hover:border-amberx"
            aria-label="Refresh floor"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {toast && (
        <div className="mb-4 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white">
          {toast}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading || !snapshot ? (
        <div className="flex items-center justify-center py-24 text-stone-400">
          <Loader2 className="mr-2 h-6 w-6 animate-spin text-amberx" />
          Loading waiter floor…
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left 2 cols: Open Calls + Table Map */}
          <div className="space-y-6 lg:col-span-2">
            {/* Active Requests Banner */}
            <section className="card-staff p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-white">
                  <BellRing className="h-5 w-5 text-amberx" />
                  Calls &amp; Bill Requests ({snapshot.openRequests.length})
                </h2>
              </div>

              {snapshot.openRequests.length === 0 ? (
                <p className="py-4 text-sm text-stone-400">
                  All quiet — no open waiter calls or bill requests right now.
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {snapshot.openRequests.map((req) => {
                    const mins = Math.max(
                      0,
                      Math.floor((Date.now() - new Date(req.created_at).getTime()) / 60000),
                    );
                    return (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-amberx/50 bg-amber-950/40 p-3.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display text-2xl font-extrabold uppercase text-white">
                              {req.table_label}
                            </span>
                            <span className="rounded-full bg-amberx px-2 py-0.5 text-[11px] font-extrabold text-white">
                              {requestLabel(req.type)}
                            </span>
                          </div>
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-amber-200">
                            <Clock className="h-3 w-3" />
                            {mins === 0 ? 'Just now' : `${mins} min ago`}
                            {req.message ? ` · ${req.message}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyKey === req.id}
                          onClick={() => void handleResolve(req.id)}
                          className="min-h-[42px] shrink-0 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold uppercase text-white hover:bg-emerald-500 disabled:opacity-50"
                        >
                          {busyKey === req.id ? '…' : 'Done'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Zone-grouped Table Map */}
            <div className="space-y-4">
              {zones.map(([zoneName, cards]) => (
                <section key={zoneName}>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-stone-400">
                    {zoneName}
                  </h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {cards.map((card) => {
                      const st = STATUS_STYLE[card.status];
                      const selected = selectedTableId === card.table.id;
                      return (
                        <button
                          key={card.table.id}
                          type="button"
                          onClick={() => setSelectedTableId(card.table.id)}
                          className={`rounded-2xl border p-4 text-left transition active:scale-[0.98] ${st.cardCls} ${
                            selected ? 'ring-2 ring-white' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-display text-2xl font-extrabold uppercase text-white">
                              {card.table.label}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${st.badgeCls}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <p className="mt-2 font-display text-3xl font-extrabold leading-none text-white">
                            {formatINR(card.session?.total_paise ?? 0)}
                          </p>
                          <div className="mt-2 flex items-center justify-between text-xs text-stone-300">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5" />
                              {card.table.capacity} seats
                            </span>
                            {card.openRequests.length > 0 && (
                              <span className="font-bold text-amber-300">
                                {card.openRequests.length} alert
                                {card.openRequests.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>

          {/* Right Col: Selected Table Actions */}
          <aside className="card-staff h-fit p-5 lg:sticky lg:top-24">
            {!selectedCard ? (
              <div className="py-12 text-center text-stone-400">
                <ReceiptText className="mx-auto h-10 w-10 text-stone-600" />
                <p className="mt-3 font-display text-2xl font-bold uppercase text-stone-300">
                  Select a Table
                </p>
                <p className="mt-1 text-xs">
                  Tap any table card to mark cash paid, resolve calls, or close the tab.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                      {selectedCard.table.zone} · {selectedCard.table.capacity} seats
                    </p>
                    <h2 className="font-display text-4xl font-extrabold uppercase leading-none text-white">
                      {selectedCard.table.label}
                    </h2>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase ${STATUS_STYLE[selectedCard.status].badgeCls}`}
                  >
                    {STATUS_STYLE[selectedCard.status].label}
                  </span>
                </div>

                {!selectedCard.session ? (
                  <p className="mt-6 rounded-xl bg-staff-bg p-4 text-sm text-stone-400">
                    This table is currently free. Scanning its QR or NFC tag opens a new shared tab.
                  </p>
                ) : (
                  <div className="mt-5 space-y-4">
                    <div className="rounded-xl bg-staff-bg p-4 text-sm">
                      <div className="flex justify-between text-stone-400">
                        <span>Subtotal</span>
                        <span>{formatINR(selectedCard.session.subtotal_paise)}</span>
                      </div>
                      <div className="mt-1 flex justify-between text-stone-400">
                        <span>GST</span>
                        <span>{formatINR(selectedCard.session.tax_paise)}</span>
                      </div>
                      <div className="mt-2 flex justify-between border-t border-staff-border pt-2 text-lg font-extrabold text-white">
                        <span>Total Bill</span>
                        <span>{formatINR(selectedCard.session.total_paise)}</span>
                      </div>
                      {selectedCard.session.paid_paise > 0 && (
                        <div className="mt-1 flex justify-between text-sm font-bold text-emerald-400">
                          <span>Paid</span>
                          <span>−{formatINR(selectedCard.session.paid_paise)}</span>
                        </div>
                      )}
                      <div className="mt-1 flex justify-between text-xs text-stone-400">
                        <span>Rounds</span>
                        <span>{selectedCard.orderCount}</span>
                      </div>
                    </div>

                    {selectedCard.openRequests.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-amberx">
                          Active Alerts
                        </p>
                        {selectedCard.openRequests.map((req) => (
                          <div
                            key={req.id}
                            className="flex items-center justify-between rounded-xl border border-amberx/40 bg-amber-950/30 px-3 py-2"
                          >
                            <span className="text-xs font-bold text-amber-200">
                              {requestLabel(req.type)}
                            </span>
                            <button
                              type="button"
                              disabled={busyKey === req.id}
                              onClick={() => void handleResolve(req.id)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                            >
                              Done
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedCard.session.status !== 'paid' &&
                      selectedCard.session.total_paise > selectedCard.session.paid_paise && (
                        <div className="space-y-3">
                          <CashChangeCalculator
                            amountDuePaise={
                              selectedCard.session.total_paise - selectedCard.session.paid_paise
                            }
                            variant="dark"
                            title="Cash Change to Return"
                          />
                          <p className="text-xs font-bold uppercase tracking-wider text-stone-400">
                            Mark Paid at Counter / Waiter
                          </p>
                          <button
                            type="button"
                            disabled={busyKey === `pay-${selectedCard.session.id}`}
                            onClick={() => void handleMarkPaid(selectedCard, 'cash')}
                            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-extrabold uppercase text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <Banknote className="h-5 w-5" />
                            Mark Cash Paid ·{' '}
                            {formatINR(
                              selectedCard.session.total_paise - selectedCard.session.paid_paise,
                            )}
                          </button>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={busyKey === `pay-${selectedCard.session.id}`}
                              onClick={() => void handleMarkPaid(selectedCard, 'upi_pos')}
                              className="min-h-[42px] rounded-xl border border-staff-border bg-staff-bg text-xs font-bold text-stone-200 hover:border-emerald-500"
                            >
                              UPI / QR Machine
                            </button>
                            <button
                              type="button"
                              disabled={busyKey === `pay-${selectedCard.session.id}`}
                              onClick={() => void handleMarkPaid(selectedCard, 'card_pos')}
                              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border border-staff-border bg-staff-bg text-xs font-bold text-stone-200 hover:border-emerald-500"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              Card Machine
                            </button>
                          </div>
                        </div>
                      )}

                    {selectedCard.session.status === 'paid' && (
                      <div className="flex items-center gap-2 rounded-xl bg-emerald-950/60 px-3.5 py-2.5 text-sm font-bold text-emerald-300">
                        <CheckCircle2 className="h-5 w-5 shrink-0" />
                        Payment verified! Ready to close tab.
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={busyKey === `close-${selectedCard.session.id}`}
                      onClick={() => void handleCloseTab(selectedCard)}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-red-500/40 bg-red-950/40 px-4 text-sm font-bold uppercase text-red-200 hover:bg-red-900/50 disabled:opacity-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Close Tab &amp; Reset Table
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </StaffShell>
  );
}
