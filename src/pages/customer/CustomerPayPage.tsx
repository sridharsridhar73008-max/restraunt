import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { formatINR } from '@/lib/format';
import { makeRequestId } from '@/lib/device';
import { placeOrder } from '@/lib/tableApi';
import { CashChangeCalculator } from '@/components/CashChangeCalculator';
import { UpiQrPaymentCard } from '@/components/customer/UpiQrPaymentCard';
import {
  createRazorpayOrder,
  loadRazorpayScript,
  simulatePreviewRazorpayPayment,
  verifyRazorpayPayment,
} from '@/lib/razorpay';

export function CustomerPayPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    qrToken,
    deviceId,
    table,
    restaurant,
    session,
    sessionSecret,
    isPreviewMode,
    requestService,
    refreshTab,
  } = useTableSession();

  const initialMode = searchParams.get('mode') === 'offline' ? 'offline' : 'online';
  const initialMethodParam = searchParams.get('method');
  const initialMethod: 'upi' | 'gpay' | 'phonepe' | 'card' =
    initialMethodParam === 'upi' ||
    initialMethodParam === 'gpay' ||
    initialMethodParam === 'phonepe' ||
    initialMethodParam === 'card'
      ? initialMethodParam
      : 'gpay';

  const [paymentMode, setPaymentMode] = useState<'online' | 'offline'>(initialMode);
  const [selectedOnlineMethod, setSelectedOnlineMethod] = useState<
    'upi' | 'gpay' | 'phonepe' | 'card'
  >(initialMethod);
  const [busy, setBusy] = useState(false);
  const [waiterSent, setWaiterSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  useEffect(() => {
    const modeParam = searchParams.get('mode');
    if (modeParam === 'offline' || modeParam === 'online') {
      setPaymentMode(modeParam);
    }
    const methodParam = searchParams.get('method');
    if (
      methodParam === 'upi' ||
      methodParam === 'gpay' ||
      methodParam === 'phonepe' ||
      methodParam === 'card'
    ) {
      setSelectedOnlineMethod(methodParam);
    }
  }, [searchParams]);

  const switchPaymentMode = (mode: 'online' | 'offline') => {
    setPaymentMode(mode);
    const next = new URLSearchParams(searchParams);
    next.set('mode', mode);
    setSearchParams(next, { replace: true });
  };

  const amountDuePaise = Math.max(
    0,
    (session?.total_paise ?? 0) - (session?.paid_paise ?? 0),
  );
  const isPaid = session?.status === 'paid' || ((session?.total_paise ?? 0) > 0 && amountDuePaise === 0);
  const gstPercent = ((restaurant?.tax_rate_bps ?? 500) / 100).toFixed(0);

  const upiAppLabel: 'UPI' | 'GPay' | 'PhonePe' | 'GPay / PhonePe' =
    selectedOnlineMethod === 'upi'
      ? 'UPI'
      : selectedOnlineMethod === 'gpay'
        ? 'GPay'
        : selectedOnlineMethod === 'phonepe'
          ? 'PhonePe'
          : 'GPay / PhonePe';

  const handleLoadSampleBill = async () => {
    if (!isPreviewMode || !session || !sessionSecret) return;
    setBusy(true);
    setError(null);
    try {
      await placeOrder({
        qrToken,
        sessionId: session.id,
        sessionSecret,
        clientDeviceId: deviceId,
        clientRequestId: makeRequestId(),
        notes: 'Sample bill for payment preview',
        items: [
          { menu_item_id: 'm-1', quantity: 1, notes: '' },
          { menu_item_id: 'm-5', quantity: 1, notes: '' },
          { menu_item_id: 'm-16', quantity: 1, notes: '' },
        ],
      });
      await refreshTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample bill.');
    } finally {
      setBusy(false);
    }
  };

  const handlePayWithRazorpay = async () => {
    if (!session || !sessionSecret) return;
    setError(null);

    if (isPreviewMode) {
      setShowPreviewModal(true);
      return;
    }

    setBusy(true);
    try {
      const [loaded, order] = await Promise.all([
        loadRazorpayScript(),
        createRazorpayOrder({ qrToken, sessionId: session.id, sessionSecret }),
      ]);

      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout. Check your connection.');
      }

      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: order.restaurant_name,
        description: order.description,
        order_id: order.razorpay_order_id,
        theme: { color: '#164234' },
        method: { upi: true, card: true, netbanking: true, wallet: true },
        handler: async (res) => {
          try {
            await verifyRazorpayPayment({
              qrToken,
              sessionId: session.id,
              sessionSecret,
              razorpayOrderId: res.razorpay_order_id,
              razorpayPaymentId: res.razorpay_payment_id,
              razorpaySignature: res.razorpay_signature,
            });
            await refreshTab();
          } catch (verifyErr) {
            setError(
              verifyErr instanceof Error
                ? verifyErr.message
                : 'Payment received, awaiting server verification. Check your tab in a moment.',
            );
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => setBusy(false),
        },
      });

      checkout.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed. Please try again.');
        setBusy(false);
      });

      checkout.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate payment.');
      setBusy(false);
    }
  };

  const handlePreviewConfirm = async (method: 'upi' | 'gpay' | 'card') => {
    setBusy(true);
    setError(null);
    try {
      simulatePreviewRazorpayPayment(qrToken, method);
      await refreshTab();
      setShowPreviewModal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePayWaiter = async (label: string, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await requestService('cash_payment', message);
      setWaiterSent(label);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not alert waiter.');
    } finally {
      setBusy(false);
    }
  };

  if (isPaid) {
    return (
      <div className="px-4 py-10">
        <div className="card-customer p-7 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <h1 className="mt-4 font-display text-4xl font-extrabold uppercase text-forest">
            Payment Verified!
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Thank you for dining at {restaurant?.name ?? 'our restaurant'} ({table?.label}).
            Your bill of <strong>{formatINR(session?.total_paise ?? 0)}</strong> is paid in full.
          </p>

          <div className="mt-6 space-y-3">
            <Link to={`/t/${qrToken}/review`} className="btn-amber w-full">
              <Sparkles className="h-5 w-5" />
              Leave a Quick Review
            </Link>
            <Link to={`/t/${qrToken}/tab`} className="btn-secondary w-full">
              View Receipt on Your Tab
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pb-10 pt-4">
      <header className="flex items-center gap-3">
        <Link
          to={`/t/${qrToken}/tab`}
          aria-label="Back to tab"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-cream-border bg-white text-forest"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
            {table?.label ?? 'Table'} · Checkout
          </p>
          <h1 className="font-display text-3xl font-extrabold uppercase leading-none text-forest">
            Pay Your Bill
          </h1>
        </div>
      </header>

      {/* Bill Amount Card */}
      <div className="mt-5 rounded-3xl bg-[#1A1719] p-6 text-white shadow-card">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#DEC2D7]">
          Amount Due (INR)
        </p>
        <p className="mt-1 font-display text-6xl font-extrabold leading-none">
          {formatINR(amountDuePaise)}
        </p>

        <div className="mt-5 space-y-1.5 border-t border-white/15 pt-3 text-sm text-[#F5EBF2]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatINR(session?.subtotal_paise ?? 0)}</span>
          </div>
          <div className="flex justify-between">
            <span>GST ({gstPercent}%)</span>
            <span>{formatINR(session?.tax_paise ?? 0)}</span>
          </div>
          {(session?.paid_paise ?? 0) > 0 && (
            <div className="flex justify-between font-bold text-[#DEC2D7]">
              <span>Already Paid</span>
              <span>−{formatINR(session?.paid_paise ?? 0)}</span>
            </div>
          )}
        </div>
      </div>

      {amountDuePaise === 0 && (
        <div className="mt-4 rounded-2xl border border-[#E4CFE0] bg-white p-5 text-center shadow-card">
          <p className="text-sm font-semibold text-[#1A1719]">
            No active balance yet on {table?.label ?? 'this table'}.
          </p>
          <p className="mt-1 text-xs text-[#5F545B]">
            Add dishes from the menu{isPreviewMode ? ' or load a sample bill' : ''} to test the live GPay / PhonePe QR, Razorpay Checkout, and Cash Change Calculator.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {isPreviewMode && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleLoadSampleBill()}
                className="btn-leaf-dark"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Load Sample Bill (₹721)
              </button>
            )}
            <Link to={`/t/${qrToken}/menu`} className="btn-leaf-blush">
              Open Menu to Order
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {waiterSent && (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
          Offline payment selected ({waiterSent})! Our team will assist {table?.label} shortly.
        </div>
      )}

      {/* Online vs Offline Switcher */}
      <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E8D5E4] bg-[#F6EBF3] p-1">
        <button
          type="button"
          onClick={() => switchPaymentMode('online')}
          className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold uppercase tracking-wide transition ${
            paymentMode === 'online' ? 'bg-[#1A1719] text-white shadow' : 'text-[#5F545B] hover:text-[#1A1719]'
          }`}
        >
          <Smartphone className="h-4 w-4" />
          Online
        </button>
        <button
          type="button"
          onClick={() => switchPaymentMode('offline')}
          className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl text-sm font-extrabold uppercase tracking-wide transition ${
            paymentMode === 'offline' ? 'bg-[#1A1719] text-white shadow' : 'text-[#5F545B] hover:text-[#1A1719]'
          }`}
        >
          <Banknote className="h-4 w-4" />
          Offline
        </button>
      </div>

      {paymentMode === 'online' ? (
        <div className="mt-4 space-y-3">
          {/* Interactive Online Method Chips */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(
              [
                { id: 'upi', label: 'UPI' },
                { id: 'gpay', label: 'Google Pay' },
                { id: 'phonepe', label: 'PhonePe' },
                { id: 'card', label: 'Credit / Debit Card' },
              ] as const
            ).map((method) => {
              const active = selectedOnlineMethod === method.id;
              return (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setSelectedOnlineMethod(method.id)}
                  className={`min-h-[36px] rounded-full border px-3.5 text-xs font-bold transition ${
                    active
                      ? 'border-[#9B6A8E] bg-[#9B6A8E] text-white shadow-sm'
                      : 'border-[#E4CFE0] bg-white text-[#4F464C] hover:border-[#C89EC0] hover:bg-[#F6EBF3]'
                  }`}
                >
                  {method.label}
                </button>
              );
            })}
          </div>

          {amountDuePaise > 0 && selectedOnlineMethod !== 'card' && (
            <UpiQrPaymentCard
              amountPaise={amountDuePaise}
              restaurantName={restaurant?.name}
              tableLabel={table?.label}
              appLabel={upiAppLabel}
            />
          )}

          {amountDuePaise > 0 && selectedOnlineMethod === 'card' && (
            <div className="rounded-2xl border border-[#E8D5E4] bg-white p-5 text-center shadow-card">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
                <CreditCard className="h-6 w-6" />
              </div>
              <p className="mt-3 font-serif text-xl font-semibold text-[#1A1719]">
                Pay by Credit / Debit Card
              </p>
              <p className="mt-1 text-xs text-[#5F545B]">
                Visa, Mastercard &amp; RuPay processed securely via Razorpay Checkout.
              </p>
            </div>
          )}

          <button
            type="button"
            disabled={busy || amountDuePaise < 100}
            onClick={() => void handlePayWithRazorpay()}
            className="btn-amber w-full min-h-[60px] text-lg"
          >
            {busy ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Opening Razorpay…
              </>
            ) : (
              <>
                {selectedOnlineMethod === 'card' ? (
                  <CreditCard className="h-5 w-5" />
                ) : (
                  <Smartphone className="h-5 w-5" />
                )}
                Pay Online · {formatINR(amountDuePaise)}
              </>
            )}
          </button>

          <p className="text-center text-[11px] font-medium text-[#6B5D66]">
            Supports UPI · Google Pay · PhonePe · Credit / Debit Cards · Netbanking
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {amountDuePaise > 0 && (
            <CashChangeCalculator
              amountDuePaise={amountDuePaise}
              variant="light"
              title="Cash Change Calculator"
            />
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void handlePayWaiter('Cash to Waiter', 'Guest selected offline Cash payment.')
            }
            className="btn-primary w-full min-h-[54px]"
          >
            <Banknote className="h-5 w-5" />
            Pay Cash to Waiter
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void handlePayWaiter(
                  'Card / UPI Machine',
                  'Guest requested POS Card / UPI machine at table.',
                )
              }
              className="btn-secondary text-sm"
            >
              <CreditCard className="h-4 w-4" />
              POS Machine
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void handlePayWaiter('Pay at Counter', 'Guest will pay offline at the counter.')
              }
              className="btn-secondary text-sm"
            >
              Pay at Counter
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => navigate(`/t/${qrToken}/tab`)}
        className="mt-4 min-h-[48px] w-full rounded-2xl text-sm font-bold text-stone-500 transition hover:bg-cream-muted hover:text-stone-800"
      >
        Not now
      </button>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-stone-500">
        <ShieldCheck className="h-4 w-4 text-forest" />
        Secured by Razorpay · Server verifies signature &amp; webhook before marking Paid.
      </p>

      {/* Local Preview Simulator Modal (only shown when Supabase is not configured) */}
      {showPreviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          onClick={() => setShowPreviewModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="inline-block rounded-full bg-amberx-light px-3 py-1 text-xs font-bold uppercase text-amberx-dark">
              Razorpay Test Mode Preview
            </span>
            <h2 className="mt-2 font-display text-3xl font-extrabold uppercase text-forest">
              Pay {formatINR(amountDuePaise)}
            </h2>
            <p className="mt-1 text-xs text-stone-500">
              Choose a test method to simulate verified Razorpay capture &amp; turn {table?.label}{' '}
              to Paid on the Live Floor.
            </p>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePreviewConfirm('gpay')}
                className="btn-primary w-full"
              >
                <Smartphone className="h-5 w-5" />
                Simulate Google Pay (UPI)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePreviewConfirm('upi')}
                className="btn-secondary w-full"
              >
                Simulate UPI App
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePreviewConfirm('card')}
                className="btn-secondary w-full"
              >
                <CreditCard className="h-5 w-5" />
                Simulate Test Card
              </button>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="min-h-[40px] w-full text-xs font-bold text-stone-400"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
