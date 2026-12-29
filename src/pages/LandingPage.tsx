import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  ChevronRight,
  Clock,
  Gamepad2,
  MapPin,
  Phone,
  QrCode,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  Star,
  UtensilsCrossed,
  Wifi,
} from 'lucide-react';
import { DEFAULT_BRAND_NAME, isSupabaseConfigured } from '@/lib/supabase';
import { WebsiteQrModal } from '@/components/WebsiteQrModal';
import { DEMO_MENU_ITEMS } from '@/lib/demoSeed';
import { formatINR } from '@/lib/format';
import { PeriodBillingReport } from '@/components/PeriodBillingReport';

const GALLERY_PHOTOS = [
  { src: '/images/hero-dining.jpg', title: 'Warm Dining Space' },
  { src: '/images/desserts.jpg', title: 'Handcrafted Desserts' },
  { src: '/images/fresh-juice.jpg', title: 'Specialty Drinks' },
  { src: '/images/north-indian.jpg', title: 'Signature Mains' },
  { src: '/images/south-indian.jpg', title: 'Crisp Classics' },
  { src: '/images/pub-lounge.jpg', title: 'Cozy Lounge' },
];

export function LandingPage() {
  const [showSiteQr, setShowSiteQr] = useState(false);
  const orderHref = '/order';
  const menuHref = '/order';
  const siteUrl = isSupabaseConfigured
    ? window.location.origin
    : `${window.location.origin}/order`;

  const featuredDishes = DEMO_MENU_ITEMS.filter((item) => item.is_popular).slice(0, 6);

  return (
    <div className="min-h-screen bg-[#FCF7FA] text-[#1A1719]">
      {/* Airy Minimal Header matching the reference */}
      <header className="sticky top-0 z-40 border-b border-[#EFE2EC] bg-[#FCF7FA]/95 backdrop-blur-md">
        <div className="mx-auto flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-10 lg:px-16">
          <Link to="/" className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1A1719] text-[#F9F2F7]">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <span className="font-serif text-lg font-semibold uppercase leading-tight tracking-wider text-[#1A1719] sm:text-xl">
              {DEFAULT_BRAND_NAME}
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-xs font-medium uppercase tracking-[0.16em] text-[#4F464C] md:flex">
            <a href="#about" className="transition hover:text-[#9B6A8E]">
              About
            </a>
            <a href="#menu" className="transition hover:text-[#9B6A8E]">
              Menu
            </a>
            <Link to="/billing" className="transition hover:text-[#9B6A8E]">
              Create Bill
            </Link>
            <a href="#gallery" className="transition hover:text-[#9B6A8E]">
              Gallery
            </a>
            <a href="#contact" className="transition hover:text-[#9B6A8E]">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowSiteQr(true)}
              className="hidden min-h-[42px] items-center gap-1.5 rounded-full border border-[#DEC2D7] bg-white px-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1A1719] transition hover:bg-[#F6EBF3] sm:inline-flex"
            >
              <QrCode className="h-3.5 w-3.5 text-[#9B6A8E]" />
              Scan QR
            </button>
            <Link to={orderHref} className="btn-leaf-dark">
              Order Now
            </Link>
          </div>
        </div>
      </header>

      {/* Signature Hero with Dual Overlapping Arch Photos */}
      <section className="relative overflow-hidden px-5 pb-16 pt-12 sm:px-10 lg:px-16 lg:pb-24 lg:pt-16">
        <div className="mx-auto grid w-full items-center gap-12 lg:grid-cols-12">
          {/* Left Editorial Column */}
          <div className="lg:col-span-5">
            <h1 className="font-serif text-4xl font-medium leading-[1.15] text-[#9B6A8E] sm:text-5xl xl:text-[56px]">
              Warm Up with Us.
              <br />
              Your Cozy Table Retreat
            </h1>

            {/* Delicate curved flourish matching the reference */}
            <svg
              viewBox="0 0 260 22"
              className="mt-2 h-5 w-48 text-[#9B6A8E]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 15 C55 4, 120 20, 175 10 C205 5, 228 16, 256 8"
                stroke="#4F464C"
                strokeWidth="1.2"
                strokeLinecap="round"
                opacity="0.55"
              />
              <path
                d="M110 12 C138 2, 165 20, 198 11"
                stroke="#C89EC0"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>

            <p className="mt-5 max-w-md text-sm leading-relaxed text-[#4F464C] sm:text-base">
              Enjoy freshly plated dishes, specialty drinks, and seamless QR &amp; NFC
              table ordering in a chic, welcoming space. Scan, order together on one
              shared tab, and pay online or with cash.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/billing" className="btn-leaf-blush">
                <ReceiptText className="h-4 w-4" />
                Create Customer Bill
              </Link>
              <Link to={menuHref} className="btn-secondary">
                Explore Menu
              </Link>
              <button
                type="button"
                onClick={() => setShowSiteQr(true)}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#DEC2D7] bg-white px-4 text-xs font-semibold uppercase tracking-wider text-[#1A1719] transition hover:bg-[#F6EBF3] sm:hidden"
              >
                <QrCode className="h-4 w-4 text-[#9B6A8E]" />
                Scan QR
              </button>
            </div>

            <div className="mt-7 flex flex-wrap gap-2 text-[11px] font-medium text-[#6B5D66]">
              <Link
                to={isSupabaseConfigured ? '/book' : '/t/demo-table-5/pay?mode=online'}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E4CFE0] bg-white px-3.5 py-2 transition hover:border-[#9B6A8E] hover:bg-[#F6EBF3] hover:text-[#1A1719]"
              >
                <Smartphone className="h-3.5 w-3.5 text-[#9B6A8E]" />
                Online: UPI · GPay · PhonePe · Cards
              </Link>
              <Link
                to={isSupabaseConfigured ? '/book' : '/t/demo-table-5/pay?mode=offline'}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E4CFE0] bg-white px-3.5 py-2 transition hover:border-[#9B6A8E] hover:bg-[#F6EBF3] hover:text-[#1A1719]"
              >
                <Banknote className="h-3.5 w-3.5 text-[#9B6A8E]" />
                Offline: Cash &amp; Change Calculator
              </Link>
            </div>
          </div>

          {/* Right Overlapping Dual Arch Photos */}
          <div className="relative mx-auto flex w-full max-w-xl items-center justify-center py-6 lg:col-span-7 lg:max-w-2xl">
            <div className="relative h-[380px] w-full sm:h-[460px] lg:h-[520px]">
              {/* Left Upward Arch Photo + Offset Frame */}
              <div className="absolute bottom-2 left-2 z-10 h-[76%] w-[52%] sm:left-6">
                <div className="pointer-events-none absolute -left-3 -top-5 bottom-4 right-4 rounded-t-full border border-[#D8B4CF]" />
                <div className="h-full w-full overflow-hidden rounded-t-full bg-[#1A1719] shadow-[0_18px_40px_rgba(155,106,142,0.18)]">
                  <img
                    src="/images/desserts.jpg"
                    alt="Signature plated dessert"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              {/* Right Downward Arch Photo + Offset Frame */}
              <div className="absolute right-2 top-6 h-[74%] w-[52%] sm:right-6">
                <div className="pointer-events-none absolute -left-5 -top-5 bottom-4 right-5 border border-[#D8B4CF]" />
                <div className="h-full w-full overflow-hidden rounded-b-full bg-[#F2E6EE] shadow-[0_18px_40px_rgba(155,106,142,0.16)]">
                  <img
                    src="/images/pub-cocktail.jpg"
                    alt="Crafted specialty beverage"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About / How Ordering Works */}
      <section id="about" className="border-t border-[#EFE2EC] bg-white/70 px-5 py-14 sm:px-10 lg:px-16">
        <div className="grid gap-5 md:grid-cols-3">
          <button
            type="button"
            onClick={() => setShowSiteQr(true)}
            className="group rounded-3xl border border-[#E8D5E4] bg-white p-6 text-left shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
                <QrCode className="h-6 w-6" />
              </div>
              <span className="font-serif text-3xl font-semibold text-[#E2C8DC]">01</span>
            </div>
            <h2 className="mt-4 font-serif text-2xl font-semibold text-[#1A1719]">
              Scan Table QR / NFC
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5F545B]">
              Every phone at your table opens the same link and joins one shared live bill — no app needed.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#9B6A8E]">
              Show QR Code
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <Link
            to={menuHref}
            className="group rounded-3xl border border-[#E8D5E4] bg-white p-6 text-left shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
                <ReceiptText className="h-6 w-6" />
              </div>
              <span className="font-serif text-3xl font-semibold text-[#E2C8DC]">02</span>
            </div>
            <h2 className="mt-4 font-serif text-2xl font-semibold text-[#1A1719]">
              Order Fresh Rounds
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5F545B]">
              Add dishes with custom notes like &quot;no onions&quot;. Kitchen receives your rounds instantly.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#9B6A8E]">
              Open Menu
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            to="/billing"
            className="group rounded-3xl border border-[#E8D5E4] bg-white p-6 text-left shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
          >
            <div className="flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#C89EC0] text-white">
                <Smartphone className="h-6 w-6" />
              </div>
              <span className="font-serif text-3xl font-semibold text-[#E2C8DC]">03</span>
            </div>
            <h2 className="mt-4 font-serif text-2xl font-semibold text-[#1A1719]">
              Pay Online or Cash
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5F545B]">
              Scan GPay / PhonePe QR, pay via Razorpay, or check exact cash change on your phone.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#9B6A8E]">
              Open Pay &amp; Billing
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
      </section>

      {/* Signature Menu Grid */}
      <section id="menu" className="px-5 py-14 sm:px-10 lg:px-16">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#9B6A8E]">
              Chef&apos;s Highlights
            </p>
            <h2 className="mt-1 font-serif text-4xl font-medium text-[#1A1719] sm:text-5xl">
              Signature Menu
            </h2>
          </div>
          <Link
            to={menuHref}
            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#9B6A8E] hover:text-[#1A1719]"
          >
            Explore Full Menu
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {featuredDishes.map((dish) => (
            <article
              key={dish.id}
              className="group overflow-hidden rounded-3xl border border-[#E8D5E4] bg-white shadow-card transition hover:-translate-y-0.5"
            >
              <div className="relative h-52 overflow-hidden bg-[#F6EBF3]">
                {dish.image_url && (
                  <img
                    src={dish.image_url}
                    alt={dish.name}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                )}
                <span
                  className={`absolute left-3.5 top-3.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase text-white shadow ${
                    dish.is_veg ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {dish.is_veg ? 'Veg' : 'Non-Veg'}
                </span>
                <span className="absolute bottom-3.5 right-3.5 rounded-full bg-white/95 px-3.5 py-1 font-serif text-lg font-semibold text-[#1A1719] shadow">
                  {formatINR(dish.price_paise)}
                </span>
              </div>

              <div className="p-5">
                <h3 className="font-serif text-2xl font-semibold text-[#1A1719]">
                  {dish.name}
                </h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5F545B]">
                  {dish.description}
                </p>
                <Link
                  to={menuHref}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#9B6A8E] hover:text-[#1A1719]"
                >
                  Order at Table
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Day, Week, Month & Year Billing Amount Table */}
      <section id="billing" className="border-t border-[#EFE2EC] bg-white/60 px-5 py-14 sm:px-10 lg:px-16">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#9B6A8E]">
              1–6 Days · 1 Week · 1–12 Months · 1 Year
            </p>
            <h2 className="mt-1 font-serif text-4xl font-medium text-[#1A1719] sm:text-5xl">
              Billing Amount Table
            </h2>
          </div>
          <Link
            to="/billing"
            className="btn-leaf-blush"
          >
            + Create Customer Bill
          </Link>
        </div>

        <PeriodBillingReport />
      </section>

      {/* At Your Table Interactive Highlights */}
      <section className="border-y border-[#EFE2EC] bg-[#F6EBF3]/60 px-5 py-14 sm:px-10 lg:px-16">
        <div className="mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#9B6A8E]">
            More Than Ordering
          </p>
          <h2 className="mt-1 font-serif text-4xl font-medium text-[#1A1719] sm:text-5xl">
            At Your Table
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: 'Live Shared Tab',
              desc: 'Track rounds from every phone at your table & split Account vs Cash cleanly.',
              cta: 'Open Your Tab',
              href: isSupabaseConfigured ? '/book' : '/t/demo-table-5/tab',
              icon: ReceiptText,
            },
            {
              title: 'Instant Wi-Fi',
              desc: 'Copy password in one tap or scan the auto-join Wi-Fi QR code.',
              cta: 'Connect Wi-Fi',
              href: isSupabaseConfigured ? '/book' : '/t/demo-table-5/wifi',
              icon: Wifi,
            },
            {
              title: 'Food Trivia Games',
              desc: '10 timed questions — Solo, Table vs Table, or Restaurant-Wide Leaderboard.',
              cta: 'Play Trivia Now',
              href: isSupabaseConfigured ? '/book' : '/t/demo-table-5/games',
              icon: Gamepad2,
            },
            {
              title: '5-Star Reviews',
              desc: 'Share feedback directly from your seat or post straight to Google Reviews.',
              cta: 'Leave a Review',
              href: isSupabaseConfigured ? '/book' : '/t/demo-table-5/review',
              icon: Star,
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <Link
                key={feat.title}
                to={feat.href}
                className="group flex flex-col justify-between rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-[#C89EC0]"
              >
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
                    <Icon className="h-6 w-6" />
                  </div>
                  <h3 className="mt-4 font-serif text-2xl font-semibold text-[#1A1719]">
                    {feat.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#5F545B]">{feat.desc}</p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-[#9B6A8E]">
                  {feat.cta}
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Gallery */}
      <section id="gallery" className="px-5 py-14 sm:px-10 lg:px-16">
        <div className="mb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#9B6A8E]">
            Atmosphere &amp; Craft
          </p>
          <h2 className="mt-1 font-serif text-4xl font-medium text-[#1A1719] sm:text-5xl">
            Gallery
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-3">
          {GALLERY_PHOTOS.map((photo) => (
            <div
              key={photo.src}
              className="group relative aspect-[4/3] overflow-hidden rounded-3xl border border-[#E8D5E4] bg-[#F6EBF3] shadow-card"
            >
              <img
                src={photo.src}
                alt={photo.title}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1A1719]/70 via-transparent to-transparent" />
              <p className="absolute bottom-3.5 left-4 right-4 font-serif text-xl font-medium text-white">
                {photo.title}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Contact / Footer */}
      <footer id="contact" className="border-t border-[#E8D5E4] bg-white px-5 py-12 sm:px-10 lg:px-16">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1A1719] text-[#F9F2F7]">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <p className="font-serif text-2xl font-semibold text-[#1A1719]">
                {DEFAULT_BRAND_NAME}
              </p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#5F545B]">
              12 dining tables across Window, Main Dining, Patio &amp; Lounge. Reserve ahead or
              scan your table QR code when seated.
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-[#4F464C]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9B6A8E]">
              Visit Us
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#9B6A8E]" />
              42 Residency Road, Bengaluru
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#9B6A8E]" />
              Open Daily · 11:30 AM – 11:00 PM
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-[#9B6A8E]" />
              +91 80 4123 5678
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#9B6A8E]">
              Quick Actions
            </p>
            <Link to="/book" className="btn-leaf-blush w-full">
              Book a Table (T1–T12)
            </Link>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowSiteQr(true)}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#DEC2D7] bg-[#FCF7FA] text-xs font-semibold text-[#1A1719] hover:bg-[#F6EBF3]"
              >
                <QrCode className="h-3.5 w-3.5 text-[#9B6A8E]" />
                Website QR
              </button>
              <Link
                to="/staff/login"
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#DEC2D7] bg-[#FCF7FA] text-xs font-semibold text-[#1A1719] hover:bg-[#F6EBF3]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#9B6A8E]" />
                Staff Portal
              </Link>
            </div>
          </div>
        </div>

        <p className="mt-10 border-t border-[#F0E3EC] pt-5 text-center text-[11px] text-[#7D6F78]">
          © {new Date().getFullYear()} {DEFAULT_BRAND_NAME} · QR &amp; NFC Table Ordering
        </p>
      </footer>

      <WebsiteQrModal
        open={showSiteQr}
        onClose={() => setShowSiteQr(false)}
        url={siteUrl}
        title={DEFAULT_BRAND_NAME}
        subtitle="Scan this QR code with any phone camera to open the customer website directly."
        downloadName="restaurant-website-qr.png"
      />
    </div>
  );
}
