import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Gamepad2,
  QrCode,
  ReceiptText,
  Star,
  Users,
  UtensilsCrossed,
  Wifi,
} from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { formatINR } from '@/lib/format';
import { WebsiteQrModal } from '@/components/WebsiteQrModal';

export function CustomerHomePage() {
  const { qrToken, table, restaurant, session, orders } = useTableSession();
  const [showTableQr, setShowTableQr] = useState(false);
  const base = `/t/${qrToken}`;
  const hasOrders = orders.length > 0;
  const tableUrl = `${window.location.origin}${base}`;

  return (
    <div className="min-h-screen bg-[#FCF7FA] px-4 pb-10 pt-5 text-[#1A1719] sm:px-6 lg:px-8">
      {/* Airy Blush Hero Card with Arch-inspired Accent */}
      <div className="overflow-hidden rounded-[28px] border border-[#E8D5E4] bg-white shadow-card">
        <div className="relative h-56 sm:h-64">
          <img
            src="/images/hero-dining.jpg"
            alt={restaurant?.name ?? 'The Courtyard Kitchen'}
            className="h-full w-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1A1719]/80 via-[#9B6A8E]/25 to-transparent" />

          {/* Top Bar Pills */}
          <div className="absolute left-4 right-4 top-4 flex items-center justify-between gap-2">
            <span className="inline-flex items-center rounded-full bg-[#FCF7FA]/95 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#1A1719] shadow-sm">
              {table?.label ?? 'Table'} · {table?.zone ?? 'Main Dining'}
            </span>
            <div className="flex items-center gap-1.5">
              {session && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#C89EC0] px-3 py-1.5 text-xs font-bold text-white shadow-sm">
                  <Users className="h-3.5 w-3.5" />
                  {Math.max(1, session.active_phone_count)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowTableQr(true)}
                aria-label="Open Table QR Code"
                className="inline-flex items-center gap-1 rounded-full bg-[#FCF7FA]/95 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-[#1A1719] shadow-sm transition hover:bg-[#C89EC0] hover:text-white"
              >
                <QrCode className="h-3.5 w-3.5" />
                QR
              </button>
            </div>
          </div>

          {/* Brand Icon + Title */}
          <div className="absolute bottom-5 left-5 right-5 flex items-center gap-3.5 text-white">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#FCF7FA] text-[#9B6A8E] shadow-md">
              {restaurant?.logo_url ? (
                <img
                  src={restaurant.logo_url}
                  alt={restaurant.name}
                  className="h-full w-full rounded-2xl object-cover"
                />
              ) : (
                <UtensilsCrossed className="h-7 w-7 stroke-[2]" />
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-serif text-3xl font-semibold leading-tight text-white drop-shadow sm:text-4xl">
                {restaurant?.name ?? 'The Courtyard Kitchen'}
              </h1>
              <p className="mt-0.5 text-xs text-[#F9F2F7]/95 sm:text-sm">
                {restaurant?.tagline ?? 'Fresh plates, warm hospitality, instant table ordering.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Shared Table Tab Bar */}
      {session && (
        <Link
          to={`${base}/tab`}
          className="mt-4 flex min-h-[72px] items-center justify-between gap-3 rounded-[22px] border border-[#E4CFE0] bg-white px-4 py-3 shadow-card transition hover:border-[#C89EC0] active:scale-[0.99]"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F6EBF3] text-[#9B6A8E]">
              <ReceiptText className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#9B6A8E]">
                {session.status === 'paid'
                  ? 'Tab Paid'
                  : session.status === 'bill_requested'
                    ? 'Bill Requested'
                    : 'Shared Table Tab'}
              </p>
              <p className="mt-0.5 text-xs text-[#5F545B]">
                {hasOrders
                  ? `${orders.length} round${orders.length > 1 ? 's' : ''} · Tap to view & pay`
                  : 'One shared bill for this table'}
              </p>
            </div>
          </div>
          <span className="font-serif text-2xl font-semibold text-[#1A1719] sm:text-3xl">
            {formatINR(session.total_paise)}
          </span>
        </Link>
      )}

      {/* Action Grid (2x2 mobile, 4-col laptop) */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Link
          to={`${base}/menu`}
          className="group flex min-h-[144px] flex-col justify-between rounded-[24px] border border-[#E4CFE0] bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C89EC0] text-white">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <div className="mt-4">
            <p className="font-serif text-2xl font-semibold leading-tight text-[#1A1719]">
              View Menu
            </p>
            <p className="mt-1 text-[11px] text-[#6B5D66]">
              Browse dishes &amp; order live
            </p>
          </div>
        </Link>

        <Link
          to={`${base}/review`}
          className="group flex min-h-[144px] flex-col justify-between rounded-[24px] border border-[#E4CFE0] bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
            <Star className="h-6 w-6" />
          </div>
          <div className="mt-4">
            <p className="font-serif text-2xl font-semibold leading-tight text-[#1A1719]">
              Leave a Review
            </p>
            <p className="mt-1 text-[11px] text-[#6B5D66]">
              Rate your meal in seconds
            </p>
          </div>
        </Link>

        <Link
          to={`${base}/wifi`}
          className="group flex min-h-[144px] flex-col justify-between rounded-[24px] border border-[#E4CFE0] bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
            <Wifi className="h-6 w-6" />
          </div>
          <div className="mt-4">
            <p className="font-serif text-2xl font-semibold leading-tight text-[#1A1719]">
              Connect to Wi-Fi
            </p>
            <p className="mt-1 text-[11px] text-[#6B5D66]">
              One-tap copy or join QR
            </p>
          </div>
        </Link>

        <Link
          to={`${base}/games`}
          className="group flex min-h-[144px] flex-col justify-between rounded-[24px] border border-[#E4CFE0] bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1A1719] text-white">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <div className="mt-4">
            <p className="font-serif text-2xl font-semibold leading-tight text-[#1A1719]">
              Play Games
            </p>
            <p className="mt-1 text-[11px] text-[#6B5D66]">
              Food trivia &amp; live leaderboard
            </p>
          </div>
        </Link>
      </div>

      {/* Bottom Action Buttons */}
      <div className="mt-5 grid gap-3 lg:grid-cols-2 lg:gap-4">
        <Link to={`${base}/tab`} className="btn-leaf-blush min-h-[54px] w-full text-sm">
          <ReceiptText className="h-5 w-5" />
          Open Your Tab · {formatINR(session?.total_paise ?? 0)}
        </Link>

        <button
          type="button"
          onClick={() => setShowTableQr(true)}
          className="btn-leaf-dark min-h-[54px] w-full"
        >
          <QrCode className="h-4 w-4" />
          Show {table?.label ?? 'Table'} QR to Open on Another Phone
        </button>
      </div>

      <WebsiteQrModal
        open={showTableQr}
        onClose={() => setShowTableQr(false)}
        url={tableUrl}
        title={`${table?.label ?? 'Table'} QR`}
        subtitle={`Scan this QR from any phone at ${table?.label ?? 'this table'} to open ${restaurant?.name ?? 'the website'} and share this live tab.`}
        downloadName={`table-${table?.table_number ?? 'qr'}-open-website.png`}
      />
    </div>
  );
}
