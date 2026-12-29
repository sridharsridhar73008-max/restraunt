import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, QrCode } from 'lucide-react';
import { formatINR } from '@/lib/format';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';

interface UpiQrPaymentCardProps {
  amountPaise: number;
  restaurantName?: string;
  tableLabel?: string;
  appLabel?: 'UPI' | 'GPay' | 'PhonePe' | 'GPay / PhonePe';
  compact?: boolean;
}

const DEFAULT_UPI_ID =
  (import.meta.env.VITE_UPI_ID as string | undefined)?.trim() ||
  'yourrestaurant@okicici';

export function buildUpiPaymentUri(params: {
  upiId: string;
  merchantName: string;
  amountPaise: number;
  note: string;
}): string {
  const amount = (Math.max(0, params.amountPaise) / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: params.upiId,
    pn: params.merchantName,
    am: amount,
    cu: 'INR',
    tn: params.note,
  });
  return `upi://pay?${query.toString()}`;
}

export function UpiQrPaymentCard({
  amountPaise,
  restaurantName = DEFAULT_BRAND_NAME,
  tableLabel = 'Table Bill',
  appLabel = 'GPay / PhonePe',
  compact = false,
}: UpiQrPaymentCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const upiId = DEFAULT_UPI_ID;
  const isPlaceholder = upiId === 'yourrestaurant@okicici';

  const upiUri = useMemo(
    () =>
      buildUpiPaymentUri({
        upiId,
        merchantName: restaurantName,
        amountPaise,
        note: `${tableLabel} bill`,
      }),
    [upiId, restaurantName, amountPaise, tableLabel],
  );

  useEffect(() => {
    if (amountPaise <= 0) {
      setQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(upiUri, {
      width: compact ? 260 : 340,
      margin: 2,
      color: { dark: '#1A1719', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [upiUri, amountPaise, compact]);

  if (amountPaise <= 0) return null;

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#E4CFE0] bg-[#F6EBF3]/70 text-center ${
        compact ? 'p-3.5' : 'p-5'
      }`}
    >
      <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1A1719]">
        <QrCode className="h-4 w-4 text-[#9B6A8E]" />
        Scan with {appLabel} to Pay {formatINR(amountPaise)}
      </div>

      {qrDataUrl && (
        <div className="mx-auto mt-3 inline-block rounded-2xl border border-[#E4CFE0] bg-white p-2.5 shadow-sm">
          <img
            src={qrDataUrl}
            alt={`UPI QR code to pay ${formatINR(amountPaise)} via ${appLabel}`}
            className={compact ? 'h-36 w-36' : 'h-48 w-48'}
          />
        </div>
      )}

      <div className="mt-3 flex items-center justify-center gap-2">
        <code className="rounded-lg border border-[#E8D5E4] bg-white px-2.5 py-1 text-xs font-bold text-[#1A1719] shadow-sm">
          {upiId}
        </code>
        <button
          type="button"
          onClick={() => void handleCopyUpi()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#9B6A8E] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#825477]"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <a
        href={upiUri}
        className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#9B6A8E] px-4 text-xs font-extrabold uppercase tracking-wide text-white transition hover:bg-[#825477] active:scale-[0.98]"
      >
        <ExternalLink className="h-4 w-4" />
        Open {appLabel} App · {formatINR(amountPaise)}
      </a>

      <p className="mt-2 text-[10px] leading-snug text-[#5F545B]">
        {isPlaceholder
          ? 'Set VITE_UPI_ID in .env with your real business UPI ID. '
          : ''}
        Manual UPI QR payments are confirmed by staff (or use Razorpay for instant auto-verification).
      </p>
    </div>
  );
}
