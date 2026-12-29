-- Phase 1: Initial Database Schema, Constraints, Indexes, and Integrity Triggers
-- All monetary values are stored in integer INR paise (100 paise = ₹1.00) to avoid floating-point errors.

create extension if not exists pgcrypto with schema extensions;

-- Private schema for internal SECURITY DEFINER helpers (never exposed via PostgREST)
create schema if not exists private;
revoke all on schema private from public;

-- Utility trigger to keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

-- 1. Restaurant settings (singleton row id = 1)
create table public.restaurants_settings (
  id smallint primary key default 1 check (id = 1),
  name text not null,
  tagline text not null default 'Order from your table, no app needed.',
  logo_url text,
  address text not null default '',
  phone text not null default '',
  currency text not null default 'INR' check (currency = 'INR'),
  tax_rate_bps integer not null default 500 check (tax_rate_bps between 0 and 5000),
  google_review_url text not null default '',
  wifi_ssid text not null default '',
  wifi_password text not null default '',
  wifi_security text not null default 'WPA' check (wifi_security in ('WPA', 'WEP', 'nopass')),
  opening_hours_json jsonb not null default '{"open":"11:00","close":"23:00"}'::jsonb,
  booking_slot_minutes integer not null default 60 check (booking_slot_minutes in (30, 45, 60, 90, 120)),
  booking_open_time text not null default '12:00',
  booking_close_time text not null default '22:00',
  updated_at timestamptz not null default now()
);

create trigger trg_restaurants_settings_updated_at
  before update on public.restaurants_settings
  for each row execute function public.set_updated_at();

-- 2. Staff profiles (authorization source of truth; NEVER use user_metadata)
create table public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('admin', 'counter', 'kitchen', 'waiter')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index staff_profiles_role_active_idx on public.staff_profiles (role, is_active);

create trigger trg_staff_profiles_updated_at
  before update on public.staff_profiles
  for each row execute function public.set_updated_at();

-- 3. Physical tables (permanent random QR/NFC token per table)
create table public.tables (
  id uuid primary key default gen_random_uuid(),
  table_number integer not null unique check (table_number > 0),
  label text not null,
  zone text not null default 'Main Dining',
  capacity integer not null default 4 check (capacity between 1 and 20),
  qr_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  is_active boolean not null default true,
  pos_x integer not null default 0,
  pos_y integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index tables_active_number_idx on public.tables (is_active, table_number);

create trigger trg_tables_updated_at
  before update on public.tables
  for each row execute function public.set_updated_at();

-- 4. Table sessions (one shared tab per table; closing ends session_secret permanently)
create table public.table_sessions (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables(id) on delete restrict,
  session_secret text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  status text not null default 'open' check (status in ('open', 'bill_requested', 'paid', 'closed')),
  subtotal_paise integer not null default 0 check (subtotal_paise >= 0),
  tax_paise integer not null default 0 check (tax_paise >= 0),
  total_paise integer not null default 0 check (total_paise >= 0),
  paid_paise integer not null default 0 check (paid_paise >= 0),
  active_phone_count integer not null default 1 check (active_phone_count >= 0),
  opened_at timestamptz not null default now(),
  bill_requested_at timestamptz,
  paid_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references public.staff_profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Guarantees at most ONE active tab per physical table at a time
create unique index table_sessions_one_active_per_table_idx
  on public.table_sessions (table_id)
  where status in ('open', 'bill_requested', 'paid');

create index table_sessions_table_id_idx on public.table_sessions (table_id);
create index table_sessions_status_opened_idx on public.table_sessions (status, opened_at desc);
create index table_sessions_closed_by_idx on public.table_sessions (closed_by);

create trigger trg_table_sessions_updated_at
  before update on public.table_sessions
  for each row execute function public.set_updated_at();

-- 5. Menu categories
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  image_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index categories_active_sort_idx on public.categories (is_active, sort_order);

create trigger trg_categories_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- 6. Menu items
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete restrict,
  name text not null,
  description text not null default '',
  price_paise integer not null check (price_paise >= 0),
  image_url text,
  is_veg boolean not null default true,
  spice_level integer not null default 0 check (spice_level between 0 and 3),
  is_popular boolean not null default false,
  is_available boolean not null default true,
  prep_time_mins integer not null default 15 check (prep_time_mins between 1 and 180),
  tags text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_category_id_idx on public.menu_items (category_id);
create index menu_items_available_popular_idx on public.menu_items (is_available, is_popular, sort_order);

create trigger trg_menu_items_updated_at
  before update on public.menu_items
  for each row execute function public.set_updated_at();

-- 7. Orders (each phone submission creates an order round on the shared session)
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.table_sessions(id) on delete restrict,
  table_id uuid not null references public.tables(id) on delete restrict,
  round_number integer not null check (round_number > 0),
  client_device_id text not null,
  client_request_id text unique,
  status text not null default 'new' check (status in ('new', 'accepted', 'preparing', 'ready', 'served', 'cancelled')),
  subtotal_paise integer not null default 0 check (subtotal_paise >= 0),
  notes text not null default '',
  accepted_by uuid references public.staff_profiles(id) on delete set null,
  accepted_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, round_number)
);

create index orders_session_id_idx on public.orders (session_id);
create index orders_table_id_idx on public.orders (table_id);
create index orders_accepted_by_idx on public.orders (accepted_by);
create index orders_status_created_idx on public.orders (status, created_at asc);

create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- 8. Order items (server snapshots dish name & unit price at order time)
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  session_id uuid not null references public.table_sessions(id) on delete restrict,
  menu_item_id uuid not null references public.menu_items(id) on delete restrict,
  item_name text not null,
  unit_price_paise integer not null check (unit_price_paise >= 0),
  quantity integer not null check (quantity between 1 and 50),
  line_total_paise integer generated always as (unit_price_paise * quantity) stored,
  notes text not null default '',
  status text not null default 'new' check (status in ('new', 'accepted', 'preparing', 'ready', 'served', 'cancelled')),
  created_at timestamptz not null default now()
);

create index order_items_order_id_idx on public.order_items (order_id);
create index order_items_session_id_idx on public.order_items (session_id);
create index order_items_menu_item_id_idx on public.order_items (menu_item_id);

-- 9. Service requests (call waiter, ask for bill, pay waiter cash)
create table public.service_requests (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.table_sessions(id) on delete restrict,
  table_id uuid not null references public.tables(id) on delete restrict,
  type text not null check (type in ('call_waiter', 'ask_bill', 'water', 'cutlery', 'cash_payment')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  message text not null default '',
  resolved_by uuid references public.staff_profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index service_requests_session_id_idx on public.service_requests (session_id);
create index service_requests_table_id_idx on public.service_requests (table_id);
create index service_requests_resolved_by_idx on public.service_requests (resolved_by);
create index service_requests_open_idx on public.service_requests (status, created_at asc)
  where status in ('open', 'acknowledged');

create trigger trg_service_requests_updated_at
  before update on public.service_requests
  for each row execute function public.set_updated_at();

-- 10. Payments (Razorpay verified server-side, or cash/POS recorded by waiter/counter/admin)
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.table_sessions(id) on delete restrict,
  table_id uuid not null references public.tables(id) on delete restrict,
  provider text not null check (provider in ('razorpay', 'cash', 'card_pos', 'upi_pos')),
  method text,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'created' check (status in ('created', 'pending', 'verified', 'failed', 'refunded')),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  webhook_event_id text unique,
  recorded_by uuid references public.staff_profiles(id) on delete set null,
  verified_at timestamptz,
  raw_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_session_id_idx on public.payments (session_id);
create index payments_table_id_idx on public.payments (table_id);
create index payments_recorded_by_idx on public.payments (recorded_by);
create index payments_verified_at_idx on public.payments (status, verified_at desc)
  where status = 'verified';

create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- 11. Reviews
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.table_sessions(id) on delete set null,
  table_id uuid references public.tables(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  guest_name text not null default '',
  created_at timestamptz not null default now()
);

create index reviews_session_id_idx on public.reviews (session_id);
create index reviews_table_id_idx on public.reviews (table_id);
create index reviews_created_idx on public.reviews (created_at desc);

-- 12. Quizzes
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  question_count integer not null default 10 check (question_count between 1 and 50),
  seconds_per_question integer not null default 15 check (seconds_per_question between 5 and 60),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_quizzes_updated_at
  before update on public.quizzes
  for each row execute function public.set_updated_at();

-- 13. Quiz questions (correct_index MUST NEVER be exposed to anon/customers)
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  prompt text not null,
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_index integer not null check (correct_index between 0 and 3),
  explanation text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index questions_quiz_active_idx on public.questions (quiz_id, is_active, sort_order);

-- 14. Game rooms (solo, table, venue)
create table public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  mode text not null check (mode in ('solo', 'table', 'venue')),
  quiz_id uuid not null references public.quizzes(id) on delete restrict,
  table_id uuid references public.tables(id) on delete set null,
  session_id uuid references public.table_sessions(id) on delete set null,
  status text not null default 'lobby' check (status in ('lobby', 'active', 'finished')),
  question_ids uuid[] not null default '{}',
  current_question_index integer not null default 0 check (current_question_index >= 0),
  question_started_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index game_rooms_quiz_id_idx on public.game_rooms (quiz_id);
create index game_rooms_table_id_idx on public.game_rooms (table_id);
create index game_rooms_session_id_idx on public.game_rooms (session_id);
create index game_rooms_mode_status_idx on public.game_rooms (mode, status, created_at desc);

create trigger trg_game_rooms_updated_at
  before update on public.game_rooms
  for each row execute function public.set_updated_at();

-- 15. Game players
create table public.game_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  table_id uuid references public.tables(id) on delete set null,
  client_device_id text not null,
  display_name text not null,
  score integer not null default 0 check (score >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  answers_json jsonb not null default '{}'::jsonb,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (room_id, client_device_id)
);

create index game_players_room_score_idx on public.game_players (room_id, score desc);
create index game_players_table_id_idx on public.game_players (table_id);

create trigger trg_game_players_updated_at
  before update on public.game_players
  for each row execute function public.set_updated_at();

-- 16. Table bookings (prevent double booking per table + date + slot)
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  table_id uuid references public.tables(id) on delete set null,
  booking_date date not null,
  time_slot text not null,
  guest_count integer not null check (guest_count between 1 and 20),
  guest_name text not null,
  guest_phone text not null,
  special_request text not null default '',
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'seated', 'cancelled', 'completed', 'no_show')),
  handled_by uuid references public.staff_profiles(id) on delete set null,
  confirmation_code text not null unique default upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index bookings_no_double_book_idx
  on public.bookings (table_id, booking_date, time_slot)
  where table_id is not null and status in ('pending', 'confirmed', 'seated');

create index bookings_date_slot_status_idx on public.bookings (booking_date, time_slot, status);
create index bookings_table_id_idx on public.bookings (table_id);
create index bookings_handled_by_idx on public.bookings (handled_by);

create trigger trg_bookings_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- Server-side total recalculation (prices NEVER trusted from browser)
create or replace function private.recalculate_order_and_session_totals(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_order_subtotal integer;
  v_session_subtotal integer;
  v_tax_rate_bps integer;
  v_tax_paise integer;
begin
  select session_id into v_session_id
  from public.orders
  where id = p_order_id;

  if v_session_id is null then
    return;
  end if;

  select coalesce(sum(line_total_paise), 0)::integer into v_order_subtotal
  from public.order_items
  where order_id = p_order_id and status <> 'cancelled';

  update public.orders
  set subtotal_paise = v_order_subtotal
  where id = p_order_id;

  select coalesce(sum(subtotal_paise), 0)::integer into v_session_subtotal
  from public.orders
  where session_id = v_session_id and status <> 'cancelled';

  select coalesce(tax_rate_bps, 0) into v_tax_rate_bps
  from public.restaurants_settings
  where id = 1;

  v_tax_paise := round((v_session_subtotal::numeric * v_tax_rate_bps::numeric) / 10000.0)::integer;

  update public.table_sessions
  set
    subtotal_paise = v_session_subtotal,
    tax_paise = v_tax_paise,
    total_paise = v_session_subtotal + v_tax_paise
  where id = v_session_id;
end;
$$;

revoke execute on function private.recalculate_order_and_session_totals(uuid) from public, anon, authenticated;

create or replace function private.trg_sync_totals_from_order_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.recalculate_order_and_session_totals(old.order_id);
    return old;
  end if;
  perform private.recalculate_order_and_session_totals(new.order_id);
  return new;
end;
$$;

revoke execute on function private.trg_sync_totals_from_order_items() from public, anon, authenticated;

create trigger trg_order_items_totals
  after insert or update of quantity, unit_price_paise, status or delete on public.order_items
  for each row execute function private.trg_sync_totals_from_order_items();

create or replace function private.trg_sync_totals_from_orders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    perform private.recalculate_order_and_session_totals(new.id);
  end if;
  return new;
end;
$$;

revoke execute on function private.trg_sync_totals_from_orders() from public, anon, authenticated;

create trigger trg_orders_status_totals
  after update of status on public.orders
  for each row execute function private.trg_sync_totals_from_orders();

-- Sync paid_paise & mark table_session as 'paid' ONLY after a payment row becomes 'verified'
create or replace function private.sync_session_paid_amount(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid integer;
  v_total integer;
  v_status text;
begin
  select coalesce(sum(amount_paise), 0)::integer into v_paid
  from public.payments
  where session_id = p_session_id and status = 'verified';

  select total_paise, status into v_total, v_status
  from public.table_sessions
  where id = p_session_id;

  if v_status = 'closed' then
    return;
  end if;

  update public.table_sessions
  set
    paid_paise = v_paid,
    status = case
      when v_total > 0 and v_paid >= v_total then 'paid'
      else status
    end,
    paid_at = case
      when v_total > 0 and v_paid >= v_total and paid_at is null then pg_catalog.now()
      else paid_at
    end
  where id = p_session_id;
end;
$$;

revoke execute on function private.sync_session_paid_amount(uuid) from public, anon, authenticated;

create or replace function private.trg_sync_paid_from_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.sync_session_paid_amount(old.session_id);
    return old;
  end if;
  perform private.sync_session_paid_amount(new.session_id);
  return new;
end;
$$;

revoke execute on function private.trg_sync_paid_from_payments() from public, anon, authenticated;

create trigger trg_payments_sync_paid
  after insert or update of status, amount_paise or delete on public.payments
  for each row execute function private.trg_sync_paid_from_payments();

-- Enable Realtime publication for staff & game tables (RLS still filters every subscription)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'table_sessions',
    'orders',
    'order_items',
    'service_requests',
    'payments',
    'bookings',
    'game_rooms',
    'game_players'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
