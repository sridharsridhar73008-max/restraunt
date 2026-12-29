-- Phase 1: Row Level Security (RLS), Principle-of-Least-Privilege Grants, and Storage Policies
-- Customers NEVER query sensitive tables directly; they go through Edge Functions that validate table QR token + session_secret.

-- =========================================================================
-- 1. Private RBAC helper functions (non-exposed schema, no recursion)
-- =========================================================================
grant usage on schema private to authenticated;

create or replace function private.current_staff_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select sp.role
  from public.staff_profiles sp
  where sp.id = (select auth.uid())
    and sp.is_active = true
  limit 1;
$$;

revoke execute on function private.current_staff_role() from public, anon;
grant execute on function private.current_staff_role() to authenticated;

create or replace function private.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.staff_profiles sp
      where sp.id = (select auth.uid())
        and sp.is_active = true
    );
$$;

revoke execute on function private.is_active_staff() from public, anon;
grant execute on function private.is_active_staff() to authenticated;

create or replace function private.has_staff_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1
      from public.staff_profiles sp
      where sp.id = (select auth.uid())
        and sp.is_active = true
        and sp.role = any(allowed_roles)
    );
$$;

revoke execute on function private.has_staff_role(text[]) from public, anon;
grant execute on function private.has_staff_role(text[]) to authenticated;

-- =========================================================================
-- 2. Enable RLS on EVERY table in public schema
-- =========================================================================
alter table public.restaurants_settings enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.tables enable row level security;
alter table public.table_sessions enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.service_requests enable row level security;
alter table public.payments enable row level security;
alter table public.reviews enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.game_rooms enable row level security;
alter table public.game_players enable row level security;
alter table public.bookings enable row level security;

-- =========================================================================
-- 3. Revoke default broad privileges, then grant minimal explicit access
-- =========================================================================
revoke all on all tables in schema public from anon, authenticated;

-- restaurants_settings: public gets ONLY non-secret branding columns (never wifi_password!)
grant select (
  id, name, tagline, logo_url, address, phone, currency, tax_rate_bps,
  google_review_url, opening_hours_json, booking_slot_minutes,
  booking_open_time, booking_close_time, updated_at
) on public.restaurants_settings to anon;
grant select, update on public.restaurants_settings to authenticated;

-- staff_profiles: staff can read own profile; admin manages all
grant select, insert, update, delete on public.staff_profiles to authenticated;

-- tables: NEVER readable by anon (qr_token must not be scraped)
grant select, insert, update, delete on public.tables to authenticated;

-- table_sessions: NEVER readable by anon; staff read, waiter/counter/admin update lifecycle cols only
grant select on public.table_sessions to authenticated;
grant update (status, bill_requested_at, closed_at, closed_by) on public.table_sessions to authenticated;

-- categories & menu_items: public menu read, admin write
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;

grant select on public.menu_items to anon, authenticated;
grant insert, update, delete on public.menu_items to authenticated;

-- orders & order_items: NEVER readable by anon; staff read/update workflow status
grant select on public.orders to authenticated;
grant update (status, accepted_by, accepted_at, preparing_at, ready_at, served_at, cancelled_at) on public.orders to authenticated;

grant select on public.order_items to authenticated;
grant update (status) on public.order_items to authenticated;

-- service_requests: NEVER readable by anon; staff read/resolve
grant select on public.service_requests to authenticated;
grant update (status, resolved_by, resolved_at) on public.service_requests to authenticated;

-- payments: NEVER readable by anon; staff read & cash/POS insert only (Razorpay via Edge Function)
grant select on public.payments to authenticated;
grant insert (session_id, table_id, provider, method, amount_paise, currency, status, recorded_by, verified_at, raw_metadata)
  on public.payments to authenticated;

-- reviews: submitted via Edge Function; admin/counter read, admin delete
grant select, delete on public.reviews to authenticated;

-- quizzes: public can see active quiz metadata; admin manages
grant select on public.quizzes to anon, authenticated;
grant insert, update, delete on public.quizzes to authenticated;

-- questions: NEVER accessible to anon (correct_index stays strictly server-side!)
grant select, insert, update, delete on public.questions to authenticated;

-- game_rooms & game_players: managed via Edge Functions; staff can view
grant select on public.game_rooms to authenticated;
grant insert, update, delete on public.game_rooms to authenticated;
grant select on public.game_players to authenticated;

-- bookings: NEVER accessible to anon (guest phone privacy); staff read/manage
grant select, update, delete on public.bookings to authenticated;

-- =========================================================================
-- 4. Explicit RLS Policies (always using TO clause and wrapped auth.uid())
-- =========================================================================

-- restaurants_settings
create policy "public_read_restaurant_branding"
  on public.restaurants_settings for select
  to anon
  using (id = 1);

create policy "staff_read_settings"
  on public.restaurants_settings for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "admin_update_settings"
  on public.restaurants_settings for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

-- staff_profiles
create policy "staff_read_own_profile"
  on public.staff_profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "admin_counter_read_all_staff"
  on public.staff_profiles for select
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter'])));

create policy "admin_insert_staff"
  on public.staff_profiles for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_update_staff"
  on public.staff_profiles for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_delete_staff"
  on public.staff_profiles for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- tables
create policy "staff_read_tables"
  on public.tables for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "admin_insert_tables"
  on public.tables for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_update_tables"
  on public.tables for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_delete_tables"
  on public.tables for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- table_sessions
create policy "staff_read_sessions"
  on public.table_sessions for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "floor_staff_update_sessions"
  on public.table_sessions for update
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter', 'waiter'])))
  with check ((select private.has_staff_role(array['admin', 'counter', 'waiter'])));

-- categories
create policy "anon_read_active_categories"
  on public.categories for select
  to anon
  using (is_active = true);

create policy "staff_read_all_categories"
  on public.categories for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "admin_insert_categories"
  on public.categories for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_update_categories"
  on public.categories for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_delete_categories"
  on public.categories for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- menu_items
create policy "anon_read_active_menu_items"
  on public.menu_items for select
  to anon
  using (
    exists (
      select 1 from public.categories c
      where c.id = category_id and c.is_active = true
    )
  );

create policy "staff_read_all_menu_items"
  on public.menu_items for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "admin_insert_menu_items"
  on public.menu_items for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_update_menu_items"
  on public.menu_items for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_delete_menu_items"
  on public.menu_items for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- orders
create policy "staff_read_orders"
  on public.orders for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "staff_update_orders"
  on public.orders for update
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter', 'kitchen', 'waiter'])))
  with check ((select private.has_staff_role(array['admin', 'counter', 'kitchen', 'waiter'])));

-- order_items
create policy "staff_read_order_items"
  on public.order_items for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "staff_update_order_items"
  on public.order_items for update
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter', 'kitchen', 'waiter'])))
  with check ((select private.has_staff_role(array['admin', 'counter', 'kitchen', 'waiter'])));

-- service_requests
create policy "staff_read_service_requests"
  on public.service_requests for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "floor_staff_update_service_requests"
  on public.service_requests for update
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter', 'waiter'])))
  with check ((select private.has_staff_role(array['admin', 'counter', 'waiter'])));

-- payments (Razorpay payments can ONLY be inserted/verified by service_role Edge Functions)
create policy "staff_read_payments"
  on public.payments for select
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter', 'waiter'])));

create policy "floor_staff_record_cash_payment"
  on public.payments for insert
  to authenticated
  with check (
    (select private.has_staff_role(array['admin', 'counter', 'waiter']))
    and provider in ('cash', 'card_pos', 'upi_pos')
    and status = 'verified'
    and currency = 'INR'
    and recorded_by = (select auth.uid())
  );

-- reviews
create policy "admin_counter_read_reviews"
  on public.reviews for select
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter'])));

create policy "admin_delete_reviews"
  on public.reviews for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- quizzes
create policy "anon_read_active_quizzes"
  on public.quizzes for select
  to anon
  using (is_active = true);

create policy "staff_read_all_quizzes"
  on public.quizzes for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "admin_insert_quizzes"
  on public.quizzes for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_update_quizzes"
  on public.quizzes for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_delete_quizzes"
  on public.quizzes for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- questions (admin ONLY — correct_index never exposed to anon or non-admin!)
create policy "admin_read_questions"
  on public.questions for select
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

create policy "admin_insert_questions"
  on public.questions for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_update_questions"
  on public.questions for update
  to authenticated
  using ((select private.has_staff_role(array['admin'])))
  with check ((select private.has_staff_role(array['admin'])));

create policy "admin_delete_questions"
  on public.questions for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- game_rooms
create policy "staff_read_game_rooms"
  on public.game_rooms for select
  to authenticated
  using ((select private.is_active_staff()));

create policy "admin_manage_game_rooms_insert"
  on public.game_rooms for insert
  to authenticated
  with check ((select private.has_staff_role(array['admin', 'counter'])));

create policy "admin_manage_game_rooms_update"
  on public.game_rooms for update
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter'])))
  with check ((select private.has_staff_role(array['admin', 'counter'])));

create policy "admin_manage_game_rooms_delete"
  on public.game_rooms for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- game_players
create policy "staff_read_game_players"
  on public.game_players for select
  to authenticated
  using ((select private.is_active_staff()));

-- bookings
create policy "staff_read_bookings"
  on public.bookings for select
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter', 'waiter'])));

create policy "counter_admin_update_bookings"
  on public.bookings for update
  to authenticated
  using ((select private.has_staff_role(array['admin', 'counter'])))
  with check ((select private.has_staff_role(array['admin', 'counter'])));

create policy "admin_delete_bookings"
  on public.bookings for delete
  to authenticated
  using ((select private.has_staff_role(array['admin'])));

-- =========================================================================
-- 5. Storage bucket: dish-photos (public read, admin upsert = INSERT+SELECT+UPDATE)
-- =========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dish-photos',
  'dish-photos',
  true,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy "public_read_dish_photos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'dish-photos');

create policy "admin_upload_dish_photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'dish-photos'
    and (select private.has_staff_role(array['admin']))
  );

create policy "admin_update_dish_photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'dish-photos'
    and (select private.has_staff_role(array['admin']))
  )
  with check (
    bucket_id = 'dish-photos'
    and (select private.has_staff_role(array['admin']))
  );

create policy "admin_delete_dish_photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'dish-photos'
    and (select private.has_staff_role(array['admin']))
  );
