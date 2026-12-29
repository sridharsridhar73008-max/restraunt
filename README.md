# QR/NFC Table-Ordering & Restaurant Management System

A production-ready, mobile-first QR & NFC table-ordering web app built with **React + Vite + TypeScript + Tailwind CSS**, **Supabase** (Postgres, RLS, Auth, Realtime, Storage, Edge Functions), and **Razorpay** (UPI, Google Pay, cards in INR).

Customers simply scan the table QR code or tap the NFC tag (`/t/{token}`) — **no app install, no customer login**. All phones at the same table share **one live tab and bill**.

---

## Features Built

### Customer Screens (`/t/:token/*`)
- **Home** (`/t/:token`): restaurant brand, logo, table badge, live shared tab pill, and four big buttons (**View Menu**, **Leave a Review**, **Connect to Wi-Fi**, **Play Games**).
- **Menu** (`/t/:token/menu`): sticky live tab total, search, Veg Only filter, category pills, **Popular** section, dish cards (photo, description, price, Add/stepper, Details sheet), item notes (e.g. `"no onions"`), round note, floating cart bar, **Send to Kitchen**.
- **Your Tab** (`/t/:token/tab`): items grouped by order round (marking rounds sent from **another phone**), live status progress bar, Subtotal + GST + Total, **Add More**, **Call Waiter**, **Ask for Bill**, **Pay at Table**.
- **Pay** (`/t/:token/pay`): INR amount due, **UPI / Google Pay / Card via Razorpay** (server-side signature & webhook verification), **Pay the Waiter**, **Not now**.
- **Review** (`/t/:token/review`): 1–5 star rating, comment, and direct link to your Google review page.
- **Wi-Fi** (`/t/:token/wifi`): SSID, password with one-tap **Copy**, and scannable `WIFI:` auto-join QR code (protected behind table token Edge Function).
- **Games** (`/t/:token/games`): **Foodie Showdown** — 10 timed questions across **Solo**, **Play With Your Table**, and **Join Venue Game**, with server-only answers/scoring and a live table leaderboard.

### Public Table Booking (`/book`)
- Date, time slot, guests, name, phone, special request.
- Prevents double booking via atomic table assignment + Postgres unique partial index `bookings_no_double_book_idx`.

### Staff Screens (Role-Based Login at `/staff/login`)
- **Orders (Counter)** (`/staff/orders`): incoming rounds with table # and notes, **Accept Order**, cancel option, Web Audio bell chime alert + mute/test sound toggle.
- **Kitchen Display** (`/staff/kitchen`): live 4-stage board (**New → Preparing → Ready → Served**), one tap per stage, elapsed timers, highlighted dish notes.
- **Waiter Floor** (`/staff/waiter`): active waiter calls & bill requests queue with sound alert, zone-grouped table map, **Mark Cash / POS Paid**, **Close Tab & Reset Table**.
- **Live Floor** (`/staff/floor`): table grid colour-coded by **Ordering**, **Paid**, **Needs Help**, **Free**, **Today's Sales Total**, and **Upcoming Bookings**.
- **Admin Panel** (`/staff/admin`): menu & categories CRUD, dish photo upload to Supabase Storage (`dish-photos`), availability toggles, tables with **downloadable PNG QR codes** + NFC URL copy + token rotation, staff roles, brand/GST/Wi-Fi settings, quiz question bank, reviews & bookings moderation, sales report with CSV export.

---

## Brand Customization

Set your restaurant name in **two places**:
1. Environment variable: `VITE_RESTAURANT_NAME="Your Restaurant Name"` (used on landing/booking/login screens before settings load).
2. Database: update `restaurants_settings.name` via **Admin → Brand, Wi-Fi & Staff** (used across all customer table pages).

---

## Local Preview (Zero Setup Needed)

```bash
npm install
npm run dev
```

When `.env` is not configured yet, the app automatically runs in **Local Preview Mode** (`localStorage` + `BroadcastChannel` cross-tab sync):
- Open `http://localhost:5173/t/demo-table-5` in **two browser tabs** to simulate two phones sharing Table 5.
- Open `http://localhost:5173/staff/login` and click **Enter as counter / kitchen / waiter / admin** to test the live staff screens alongside Table 5.

> Preview quick-login and demo fallbacks are strictly disabled once real `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured.

---

## Production Setup: Supabase

### 1. Create a Supabase Project & Run SQL Migrations
Run these files in order via **Supabase Dashboard → SQL Editor** (or `supabase db push`):
1. `supabase/migrations/20261223000001_initial_schema.sql` — 16 tables, indexes, triggers, Realtime publication
2. `supabase/migrations/20261223000002_rls_and_security.sql` — RLS on all 16 tables, `private` RBAC helpers, `dish-photos` Storage policies
3. `supabase/seed.sql` — 12 tables with random tokens, 6 categories, 18 dishes, trivia quiz + 12 questions, 2 sample bookings

### 2. Create Staff Auth Users
In **Supabase Dashboard → Authentication → Users**, create accounts for your staff, then assign their roles in `public.staff_profiles` (see the commented SQL block at the bottom of `supabase/seed.sql`):
- `admin`
- `counter`
- `kitchen`
- `waiter`

### 3. Deploy Edge Functions & Set Secrets
```bash
supabase link --project-ref YOUR_PROJECT_REF

supabase secrets set \
  RAZORPAY_KEY_ID=rzp_test_XXXXXXXXXXXXXX \
  RAZORPAY_KEY_SECRET=YOUR_SECRET \
  RAZORPAY_WEBHOOK_SECRET=YOUR_WEBHOOK_SECRET \
  ALLOWED_ORIGINS=https://your-app.vercel.app,http://localhost:5173

supabase functions deploy join-table-session
supabase functions deploy get-table-tab
supabase functions deploy place-order
supabase functions deploy service-request
supabase functions deploy update-order-status
supabase functions deploy manage-tab
supabase functions deploy create-razorpay-order
supabase functions deploy verify-razorpay-payment
supabase functions deploy razorpay-webhook --no-verify-jwt
supabase functions deploy create-booking
supabase functions deploy submit-review
supabase functions deploy get-wifi
supabase functions deploy game-engine
```

> **Important:** `razorpay-webhook` must be deployed with `--no-verify-jwt` because Razorpay calls it server-to-server; authenticity is verified via `x-razorpay-signature` HMAC-SHA256 against the raw body.

### 4. Configure Razorpay Test Mode & Webhook
1. Generate **Test Mode** API keys in Razorpay Dashboard → Settings → API Keys.
2. Create a Webhook pointing to:
   ```
   https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-webhook
   ```
3. Enable events: `payment.captured`, `order.paid`, `payment.failed`.
4. Save the webhook secret into `RAZORPAY_WEBHOOK_SECRET` in Supabase secrets.

---

## Deploy on Vercel

1. Push this repo to GitHub/GitLab/Bitbucket and import it into Vercel.
2. Framework preset: **Vite** (`npm run build`, output directory `dist`).
3. Add **Environment Variables** in Vercel Project Settings (matching `.env.example`):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_RESTAURANT_NAME`
   - `VITE_RAZORPAY_KEY_ID` (public `rzp_test_...` key only!)
4. `vercel.json` is already configured with SPA rewrites so `/t/:token`, `/book`, and `/staff/*` routes work on hard refresh, plus security & immutable cache headers.

---

## Security Checklist
- [x] RLS enabled on all 16 tables with explicit `REVOKE ALL` + least-privilege `GRANT`s
- [x] RBAC helpers in non-exposed `private` schema using `(select auth.uid())` and `TO authenticated` (no `auth.role()`, no `user_metadata`)
- [x] Customers never access sensitive tables directly; Edge Functions validate `qr_token` + `session_secret`
- [x] Prices, GST, and totals computed strictly on the server (Postgres triggers + Edge Functions)
- [x] Razorpay signature & webhook verified with HMAC-SHA256 + constant-time compare + idempotency
- [x] `correct_index` (trivia answers) & `wifi_password` never exposed to `anon`
- [x] Closing a tab invalidates its session so stale links cannot order onto a new customer's bill
- [x] Secret keys live strictly in server environment variables

---

## Acceptance Test Checklist

Run the automated checks + build:
```bash
npm run verify:all
npm run build
```

Then run the live **two-phone Table 5 acceptance test**:
1. Open Table 5's `/t/<token>` URL on **Phone A** and **Phone B**.
2. Order Dish 1 from Phone A → confirm Kitchen & Counter receive Round 1 (with sound alert).
3. Order Dish 2 from Phone B → confirm Kitchen receives Round 2, and **Your Tab** on both phones combines both rounds (marking the other phone's round as **"Another phone"**) with accurate Subtotal + GST.
4. Advance both rounds in Kitchen (`New → Preparing → Ready → Served`) and confirm customer phones update live.
5. Pay via Razorpay Test Mode (or **Mark Cash Paid** in Waiter Floor) → confirm Table 5 immediately turns **Paid** on **Live Floor** and **Today's Sales Total** increments.
6. Tap **Close Tab & Reset Table** → confirm Table 5 returns to **Free** and the old phone session shows **"This Tab Is Closed"**.
#   r e s t r a u n t  
 #   r e s t r a u n t  
 