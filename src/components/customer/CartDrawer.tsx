import { useState } from 'react';
import {
  AlertCircle,
  Banknote,
  ChefHat,
  Loader2,
  Minus,
  Plus,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { formatINR } from '@/lib/format';
import {
  encodePaymentPreference,
  PREFERRED_PAY_OPTIONS,
  type PreferredPayMethod,
} from '@/lib/paymentChoice';
import { UpiQrPaymentCard } from '@/components/customer/UpiQrPaymentCard';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onOrderSent: (roundNumber: number) => void;
}

export function CartDrawer({ open, onClose, onOrderSent }: CartDrawerProps) {
  const {
    cart,
    cartSubtotalPaise,
    cartTaxPaise,
    cartTotalPaise,
    restaurant,
    session,
    table,
    updateCartQty,
    updateCartNotes,
    removeFromCart,
    submitOrder,
  } = useTableSession();

  const [roundNotes, setRoundNotes] = useState('');
  const [payMethod, setPayMethod] = useState<PreferredPayMethod>('gpay');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const gstPercent = ((restaurant?.tax_rate_bps ?? 500) / 100).toFixed(0);

  const handleSend = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const notesWithPay = encodePaymentPreference(payMethod, roundNotes);
      const { roundNumber } = await submitOrder(notesWithPay);
      setRoundNotes('');
      onClose();
      onOrderSent(roundNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send order to kitchen.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-cream shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-cream-border bg-white px-5 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-amberx-dark">
              {table?.label ?? 'Your Table'} · New Round
            </p>
            <h2 className="font-display text-2xl font-extrabold uppercase text-forest">
              Review Your Order
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-cream-muted text-stone-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {session?.status === 'paid' && (
            <div className="mb-4 rounded-2xl border border-amberx/40 bg-amberx-light px-3.5 py-3 text-xs font-semibold text-amberx-dark">
              Previous bill is already paid ({formatINR(session.paid_paise)}). Sending this round
              reopens your tab for only the new balance due.
            </div>
          )}

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {cart.length === 0 ? (
            <p className="py-10 text-center text-sm text-stone-500">
              Your cart is empty. Add a dish from the menu to send a round!
            </p>
          ) : (
            <div className="space-y-3">
              {cart.map((entry) => (
                <div
                  key={entry.key}
                  className="rounded-2xl border border-cream-border bg-white p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-stone-900">{entry.menuItem.name}</p>
                      <p className="text-sm font-bold text-amberx-dark">
                        {formatINR(entry.menuItem.price_paise * entry.quantity)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 rounded-xl bg-cream-muted p-1">
                      <button
                        type="button"
                        onClick={() => updateCartQty(entry.key, -1)}
                        aria-label={`Decrease ${entry.menuItem.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-forest shadow-sm"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-7 text-center text-sm font-bold">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(entry.key, 1)}
                        aria-label={`Increase ${entry.menuItem.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest text-white shadow-sm"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(entry.key)}
                        aria-label={`Remove ${entry.menuItem.name}`}
                        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-stone-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    maxLength={200}
                    value={entry.notes}
                    onChange={(e) => updateCartNotes(entry.key, e.target.value)}
                    placeholder='Add note (e.g. "no onions")'
                    className="mt-2.5 min-h-[40px] w-full rounded-xl border border-cream-border bg-cream px-3 text-xs text-stone-800 placeholder-stone-400 focus:border-forest focus:outline-none"
                  />
                </div>
              ))}

              <div className="pt-1">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-600">
                  Preferred Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {PREFERRED_PAY_OPTIONS.map((opt) => {
                    const selected = payMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPayMethod(opt.id)}
                        className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border-2 px-2 py-2 text-center transition active:scale-95 ${
                          selected
                            ? opt.id === 'cash'
                              ? 'border-emerald-700 bg-emerald-50 text-emerald-900 shadow-sm'
                              : opt.id === 'gpay'
                                ? 'border-sky-600 bg-sky-50 text-sky-900 shadow-sm'
                                : 'border-purple-600 bg-purple-50 text-purple-900 shadow-sm'
                            : 'border-cream-border bg-white text-stone-600 hover:border-forest/40'
                        }`}
                      >
                        {opt.id === 'cash' ? (
                          <Banknote className="mb-1 h-5 w-5" />
                        ) : (
                          <Smartphone className="mb-1 h-5 w-5" />
                        )}
                        <span className="text-xs font-extrabold uppercase leading-none">
                          {opt.label}
                        </span>
                        <span className="mt-0.5 text-[10px] font-medium opacity-75">
                          {opt.sublabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-stone-500">
                  Sent to the counter with your round so staff knows how you&apos;d like to pay.
                </p>

                {(payMethod === 'gpay' || payMethod === 'phonepe') && (
                  <div className="mt-3">
                    <UpiQrPaymentCard
                      amountPaise={cartTotalPaise}
                      restaurantName={restaurant?.name}
                      tableLabel={table?.label}
                      appLabel={payMethod === 'gpay' ? 'GPay' : 'PhonePe'}
                      compact
                    />
                  </div>
                )}
              </div>

              <div className="pt-1">
                <label
                  htmlFor="round-notes"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-stone-500"
                >
                  Kitchen note for this round (optional)
                </label>
                <input
                  id="round-notes"
                  type="text"
                  maxLength={300}
                  value={roundNotes}
                  onChange={(e) => setRoundNotes(e.target.value)}
                  placeholder='e.g. "Serve starters together"'
                  className="min-h-[44px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm text-stone-800 placeholder-stone-400 focus:border-forest focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <div className="border-t border-cream-border bg-white px-5 pb-6 pt-4">
            <div className="space-y-1 text-sm text-stone-600">
              <div className="flex justify-between">
                <span>Round subtotal</span>
                <span className="font-medium text-stone-800">{formatINR(cartSubtotalPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span>Est. GST ({gstPercent}%)</span>
                <span className="font-medium text-stone-800">{formatINR(cartTaxPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-cream-border pt-2 text-base font-bold text-forest">
                <span>Round Total</span>
                <span>{formatINR(cartTotalPaise)}</span>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-stone-400">
              Final prices and GST are verified on the server when sent.
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSend()}
              className="btn-amber mt-3 w-full text-base"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Sending to Kitchen…
                </>
              ) : (
                <>
                  <ChefHat className="h-5 w-5" />
                  Send to Kitchen · {formatINR(cartTotalPaise)}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
