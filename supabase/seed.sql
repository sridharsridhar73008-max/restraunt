-- Phase 1 Seed Data: 1 restaurant profile, 12 tables, 6 categories, 18 dishes, 1 trivia quiz (12 questions), 2 sample bookings.
-- Replace 'The Courtyard Kitchen' and URLs/Wi-Fi with your own brand anytime via Admin Settings.

insert into public.restaurants_settings (
  id, name, tagline, address, phone, currency, tax_rate_bps,
  google_review_url, wifi_ssid, wifi_password, wifi_security,
  opening_hours_json, booking_slot_minutes, booking_open_time, booking_close_time
)
values (
  1,
  'The Courtyard Kitchen',
  'Fresh plates, warm hospitality, instant table ordering.',
  '42 Residency Road, Bengaluru',
  '+91 80 4123 5678',
  'INR',
  500,
  'https://g.page/r/YOUR_GOOGLE_REVIEW_PLACE_ID/review',
  'Courtyard-Guest-5G',
  'spiceandtable2026',
  'WPA',
  '{"open":"11:30","close":"23:00","note":"Open all days"}'::jsonb,
  60,
  '12:00',
  '22:00'
)
on conflict (id) do nothing;

-- 12 Tables with cryptographically random QR/NFC tokens (never predictable numbers!)
insert into public.tables (table_number, label, zone, capacity, pos_x, pos_y)
values
  (1,  'Table 1',  'Window',      2, 1, 1),
  (2,  'Table 2',  'Window',      2, 2, 1),
  (3,  'Table 3',  'Window',      4, 3, 1),
  (4,  'Table 4',  'Main Dining', 4, 1, 2),
  (5,  'Table 5',  'Main Dining', 4, 2, 2),
  (6,  'Table 6',  'Main Dining', 6, 3, 2),
  (7,  'Table 7',  'Main Dining', 4, 1, 3),
  (8,  'Table 8',  'Patio',       4, 2, 3),
  (9,  'Table 9',  'Patio',       6, 3, 3),
  (10, 'Table 10', 'Patio',       2, 1, 4),
  (11, 'Table 11', 'Lounge',      6, 2, 4),
  (12, 'Table 12', 'Lounge',      8, 3, 4)
on conflict (table_number) do nothing;

-- 6 Categories reusing existing food photography in /public/images/
insert into public.categories (name, slug, description, image_url, sort_order)
values
  ('South Indian',  'south-indian',  'Crisp dosas, fluffy idlis & aromatic coastal curries.', '/images/south-indian.jpg', 1),
  ('North Indian',  'north-indian',  'Charcoal tandoor classics, rich gravies & warm naan.',  '/images/north-indian.jpg', 2),
  ('Indo-Chinese',  'indo-chinese',  'Smoky wok-tossed noodles, rice & crispy starters.',    '/images/chinese.jpg',      3),
  ('Burgers & Pizza','burgers-pizza','Wood-fired crusts & smash burgers made to order.',     '/images/pizza-burger.jpg', 4),
  ('Desserts',      'desserts',      'Warm gulab jamun, artisanal gelato & baked treats.',   '/images/desserts.jpg',     5),
  ('Drinks',        'drinks',        'Cold-pressed juices, mocktails & craft coolers.',      '/images/pub-cocktail.jpg', 6)
on conflict (slug) do nothing;

-- 18 Menu Items (prices stored in integer INR paise)
insert into public.menu_items (
  category_id, name, description, price_paise, image_url,
  is_veg, spice_level, is_popular, is_available, prep_time_mins, tags, sort_order
)
select c.id, v.name, v.description, v.price_paise, v.image_url,
       v.is_veg, v.spice_level, v.is_popular, true, v.prep_time_mins, v.tags, v.sort_order
from (
  values
    ('south-indian', 'Ghee Roast Masala Dosa', 'Golden fermented crepe drizzled with cultured ghee, seasoned potato masala, coconut & tomato chutneys.', 19900, '/images/south-indian.jpg', true, 1, true, 12, array['bestseller','gluten-free'], 1),
    ('south-indian', 'Podi Idli Toss',         'Steamed mini idlis tossed in house roasted lentil podi and warm sesame ghee.',                          16500, '/images/south-indian.jpg', true, 2, false, 10, array['comfort'], 2),
    ('south-indian', 'Malabar Pepper Chicken', 'Slow-braised chicken thighs in freshly cracked Tellicherry pepper and curry leaf masala.',              32900, '/images/south-indian.jpg', false, 3, true, 20, array['spicy','chef-special'], 3),

    ('north-indian', 'Butter Chicken Masala',  'Char-grilled tandoori chicken simmered in velvety tomato-cashew butter gravy.',                       36900, '/images/north-indian.jpg', false, 1, true, 18, array['bestseller'], 1),
    ('north-indian', 'Paneer Tikka Lababdar',  'Smoky cottage cheese cubes simmered in rich onion-tomato cream gravy with kasuri methi.',             32900, '/images/north-indian.jpg', true, 1, true, 16, array['bestseller','veg'], 2),
    ('north-indian', 'Garlic Butter Naan',     'Hand-stretched tandoor flatbread brushed with roasted garlic and coriander butter.',                  7900,  '/images/north-indian.jpg', true, 0, false, 8, array['side'], 3),
    ('north-indian', 'Dal Courtyard',          'Black urad lentils slow-simmered for 18 hours with white butter and cream.',                          26900, '/images/north-indian.jpg', true, 1, false, 12, array['signature'], 4),

    ('indo-chinese', 'Crispy Chilli Paneer',   'Golden batter-fried paneer tossed in wok with bell peppers, soy-garlic glaze and spring onions.',     27900, '/images/chinese.jpg', true, 2, true, 14, array['starter'], 1),
    ('indo-chinese', 'Burnt Garlic Hakka Noodles','High-flame wok noodles with crisp veggies, toasted garlic and house chilli oil.',                  24900, '/images/chinese.jpg', true, 2, false, 14, array['veg'], 2),
    ('indo-chinese', 'Schezwan Chicken Dumplings','Pan-seared dumplings filled with minced chicken, ginger and fiery Schezwan dip.',                  26900, '/images/chinese.jpg', false, 2, false, 15, array['starter'], 3),

    ('burgers-pizza','Wood-Fired Margherita',  'San Marzano tomato sauce, fresh buffalo mozzarella, basil leaves and extra-virgin olive oil.',        34900, '/images/pizza-burger.jpg', true, 0, true, 16, array['classic'], 1),
    ('burgers-pizza','Smoked Peri-Peri Burger','Crispy grilled chicken fillet, charred jalapenos, slaw and house peri-peri mayo on brioche.',         29900, '/images/pizza-burger.jpg', false, 2, false, 15, array['combo-ready'], 2),
    ('burgers-pizza','Loaded Masala Fries',    'Triple-cooked skin-on fries dusted with chatpata spice, cheddar sauce and pickled onions.',           17900, '/images/fast-food.jpg', true, 1, true, 10, array['shareable'], 3),

    ('desserts',     'Warm Gulab Jamun Cheesecake','Classic cardamom syrup gulab jamun layered over baked vanilla bean cheesecake.',                  22900, '/images/desserts.jpg', true, 0, true, 8, array['chef-special'], 1),
    ('desserts',     'Belgian Chocolate Scoop','Double-scoop dark chocolate gelato topped with roasted hazelnut crunch.',                             18900, '/images/ice-cream.jpg', true, 0, false, 5, array['cold'], 2),

    ('drinks',       'Fresh Alphonso Mango Cooler','Chilled seasonal mango puree whipped with lime zest and sparkling soda.',                         15900, '/images/fresh-juice.jpg', true, 0, true, 5, array['refreshing'], 1),
    ('drinks',       'Smoked Kokum Spritz',    'House kokum reduction shaken with crushed mint, black salt and fizz.',                                16900, '/images/pub-cocktail.jpg', true, 0, false, 5, array['zero-proof'], 2),
    ('drinks',       'Classic Cold Coffee',    'Double espresso blended with velvety chilled milk and jaggery caramel.',                              14900, '/images/fresh-juice.jpg', true, 0, false, 6, array['caffeinated'], 3)
) as v(slug, name, description, price_paise, image_url, is_veg, spice_level, is_popular, prep_time_mins, tags, sort_order)
join public.categories c on c.slug = v.slug
where not exists (
  select 1 from public.menu_items m where m.name = v.name and m.category_id = c.id
);

-- 1 Trivia Quiz + 12 Food Questions (10 selected per room server-side)
insert into public.quizzes (title, description, question_count, seconds_per_question, is_active)
select 'Foodie Showdown', '10 quick-fire questions on Indian & global flavours. Faster correct answers earn bonus points!', 10, 15, true
where not exists (select 1 from public.quizzes where title = 'Foodie Showdown');

insert into public.questions (quiz_id, prompt, options, correct_index, explanation, sort_order)
select q.id, v.prompt, v.options::jsonb, v.correct_index, v.explanation, v.sort_order
from public.quizzes q
cross join (
  values
    (1,  'Which spice gives traditional Hyderabadi biryani its golden aroma and tint?', '["Turmeric only","Saffron","Paprika","Star anise"]', 1, 'Saffron threads steeped in warm milk give authentic biryani its aroma and golden streaks.'),
    (2,  'In South Indian cooking, what lentil is traditionally paired with rice to ferment dosa batter?', '["Masoor dal","Toor dal","Urad dal","Chana dal"]', 2, 'Split husked black gram (urad dal) provides the natural wild yeasts and crisp texture.'),
    (3,  'What is the Japanese cooking term for the savory fifth basic taste?', '["Kawaii","Umami","Tempura","Dashi"]', 1, 'Umami was identified in 1908 by Kikunae Ikeda and means pleasant savory taste.'),
    (4,  'Which country is the birthplace of the croissant?', '["France","Italy","Austria","Belgium"]', 2, 'The croissant evolved from the Austrian kipferl before becoming a French bakery icon.'),
    (5,  'Which nut forms the creamy base of traditional Korma and Butter Chicken gravies?', '["Almond","Cashew","Pistachio","Peanut"]', 1, 'Blanched cashew paste creates the silky richness of North Indian makhani gravies.'),
    (6,  'What does "Al Dente" literally translate to in Italian pasta cooking?', '["To the fork","To the tooth","Soft & silky","Lightly salted"]', 1, 'It describes pasta cooked firm enough to offer a gentle bite.'),
    (7,  'Tellicherry black pepper comes from which Indian state?', '["Goa","Kerala","Assam","Gujarat"]', 1, 'Malabar / Tellicherry pepper is grown along the Thalassery coast of Kerala.'),
    (8,  'Which classic dessert uses ladyfingers soaked in espresso and mascarpone cream?', '["Panna Cotta","Tiramisu","Cannoli","Crème Brûlée"]', 1, 'Tiramisu literally means "pick me up" in Italian.'),
    (9,  'What gives traditional Neapolitan Margherita pizza its green colour?', '["Spinach","Coriander","Fresh Basil","Oregano oil"]', 2, 'Red tomato, white mozzarella, and green basil mirror the Italian flag.'),
    (10, 'Which city is famed for inventing the fiery Indo-Chinese dish Gobi Manchurian?', '["Mumbai","Kolkata","Bengaluru","Delhi"]', 0, 'Nelson Wang popularized Manchurian-style dishes in Mumbai in 1975.'),
    (11, 'What is the main ingredient in Japanese miso paste?', '["Seaweed","Fermented soybeans","Sweet potato","Buckwheat"]', 1, 'Miso is fermented soybean paste aged with koji and salt.'),
    (12, 'Which fruit is traditionally used to make tangy kokum sharbat?', '["Mangosteen relative","Tamarind","Pomegranate","Starfruit"]', 0, 'Kokum (Garcinia indica) grows along India''s Konkan coast.')
) as v(sort_order, prompt, options, correct_index, explanation)
where q.title = 'Foodie Showdown'
  and not exists (
    select 1 from public.questions ex where ex.quiz_id = q.id and ex.sort_order = v.sort_order
  );

-- 2 Sample upcoming bookings for today/tomorrow
insert into public.bookings (table_id, booking_date, time_slot, guest_count, guest_name, guest_phone, special_request, status)
select t.id, current_date, '19:00', 4, 'Ananya Rao', '+91 98450 11223', 'Window seat if available', 'confirmed'
from public.tables t
where t.table_number = 3
  and not exists (
    select 1 from public.bookings b where b.table_id = t.id and b.booking_date = current_date and b.time_slot = '19:00'
  );

insert into public.bookings (table_id, booking_date, time_slot, guest_count, guest_name, guest_phone, special_request, status)
select t.id, current_date, '20:00', 2, 'Karthik Menon', '+91 99001 44556', 'Anniversary dessert note', 'pending'
from public.tables t
where t.table_number = 1
  and not exists (
    select 1 from public.bookings b where b.table_id = t.id and b.booking_date = current_date and b.time_slot = '20:00'
  );

-- =========================================================================
-- Staff Auth Bootstrap Helper
-- Create auth users in Supabase Dashboard -> Authentication -> Users (or Admin API),
-- then run this statement replacing the UUIDs & emails to assign staff roles:
--
-- insert into public.staff_profiles (id, email, full_name, role) values
--   ('<ADMIN_AUTH_USER_UUID>',   'admin@yourrestaurant.com',   'Owner Admin',   'admin'),
--   ('<COUNTER_AUTH_USER_UUID>', 'counter@yourrestaurant.com', 'Front Counter', 'counter'),
--   ('<KITCHEN_AUTH_USER_UUID>', 'kitchen@yourrestaurant.com', 'Head Chef',     'kitchen'),
--   ('<WAITER_AUTH_USER_UUID>',  'waiter@yourrestaurant.com',  'Floor Captain', 'waiter')
-- on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, is_active = true;
-- =========================================================================
