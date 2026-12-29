import type { Category, MenuItem, RestaurantSettings } from '@/types/database';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';

const now = new Date().toISOString();

export const DEMO_RESTAURANT: RestaurantSettings = {
  id: 1,
  name: DEFAULT_BRAND_NAME,
  tagline: 'Fresh plates, warm hospitality, instant table ordering.',
  logo_url: null,
  address: '42 Residency Road, Bengaluru',
  phone: '+91 80 4123 5678',
  currency: 'INR',
  tax_rate_bps: 500,
  google_review_url: 'https://g.page/r/YOUR_GOOGLE_REVIEW_PLACE_ID/review',
  opening_hours_json: { open: '11:30', close: '23:00', note: 'Open all days' },
  booking_slot_minutes: 60,
  booking_open_time: '12:00',
  booking_close_time: '22:00',
  updated_at: now,
};

export const DEMO_CATEGORIES: Category[] = [
  { id: 'cat-south', name: 'South Indian', slug: 'south-indian', description: 'Crisp dosas, fluffy idlis & coastal curries.', image_url: '/images/south-indian.jpg', sort_order: 1, is_active: true, created_at: now, updated_at: now },
  { id: 'cat-north', name: 'North Indian', slug: 'north-indian', description: 'Charcoal tandoor classics, rich gravies & warm naan.', image_url: '/images/north-indian.jpg', sort_order: 2, is_active: true, created_at: now, updated_at: now },
  { id: 'cat-chinese', name: 'Indo-Chinese', slug: 'indo-chinese', description: 'Smoky wok-tossed noodles, rice & crispy starters.', image_url: '/images/chinese.jpg', sort_order: 3, is_active: true, created_at: now, updated_at: now },
  { id: 'cat-pizza', name: 'Burgers & Pizza', slug: 'burgers-pizza', description: 'Wood-fired crusts & smash burgers made to order.', image_url: '/images/pizza-burger.jpg', sort_order: 4, is_active: true, created_at: now, updated_at: now },
  { id: 'cat-desserts', name: 'Desserts', slug: 'desserts', description: 'Warm gulab jamun, artisanal gelato & baked treats.', image_url: '/images/desserts.jpg', sort_order: 5, is_active: true, created_at: now, updated_at: now },
  { id: 'cat-drinks', name: 'Drinks', slug: 'drinks', description: 'Cold-pressed juices, mocktails & craft coolers.', image_url: '/images/pub-cocktail.jpg', sort_order: 6, is_active: true, created_at: now, updated_at: now },
];

export const DEMO_MENU_ITEMS: MenuItem[] = [
  { id: 'm-1', category_id: 'cat-south', name: 'Ghee Roast Masala Dosa', description: 'Golden fermented crepe drizzled with cultured ghee, spiced potato masala, coconut & tomato chutneys.', price_paise: 19900, image_url: '/images/south-indian.jpg', is_veg: true, spice_level: 1, is_popular: true, is_available: true, prep_time_mins: 12, tags: ['bestseller', 'gluten-free'], sort_order: 1, created_at: now, updated_at: now },
  { id: 'm-2', category_id: 'cat-south', name: 'Podi Idli Toss', description: 'Steamed mini idlis tossed in house roasted lentil podi and warm sesame ghee.', price_paise: 16500, image_url: '/images/south-indian.jpg', is_veg: true, spice_level: 2, is_popular: false, is_available: true, prep_time_mins: 10, tags: ['comfort'], sort_order: 2, created_at: now, updated_at: now },
  { id: 'm-3', category_id: 'cat-south', name: 'Malabar Pepper Chicken', description: 'Slow-braised chicken thighs in freshly cracked Tellicherry pepper and curry leaf masala.', price_paise: 32900, image_url: '/images/south-indian.jpg', is_veg: false, spice_level: 3, is_popular: true, is_available: true, prep_time_mins: 20, tags: ['spicy', 'chef-special'], sort_order: 3, created_at: now, updated_at: now },

  { id: 'm-4', category_id: 'cat-north', name: 'Butter Chicken Masala', description: 'Char-grilled tandoori chicken simmered in velvety tomato-cashew butter gravy.', price_paise: 36900, image_url: '/images/north-indian.jpg', is_veg: false, spice_level: 1, is_popular: true, is_available: true, prep_time_mins: 18, tags: ['bestseller'], sort_order: 1, created_at: now, updated_at: now },
  { id: 'm-5', category_id: 'cat-north', name: 'Paneer Tikka Lababdar', description: 'Smoky cottage cheese cubes folded into spiced onion-tomato cream gravy with kasuri methi.', price_paise: 32900, image_url: '/images/north-indian.jpg', is_veg: true, spice_level: 1, is_popular: true, is_available: true, prep_time_mins: 16, tags: ['bestseller', 'veg'], sort_order: 2, created_at: now, updated_at: now },
  { id: 'm-6', category_id: 'cat-north', name: 'Garlic Butter Naan', description: 'Hand-stretched tandoor flatbread brushed with roasted garlic and coriander butter.', price_paise: 7900, image_url: '/images/north-indian.jpg', is_veg: true, spice_level: 0, is_popular: false, is_available: true, prep_time_mins: 8, tags: ['side'], sort_order: 3, created_at: now, updated_at: now },
  { id: 'm-7', category_id: 'cat-north', name: 'Dal Courtyard', description: 'Black urad lentils slow-simmered for 18 hours with white butter and cream.', price_paise: 26900, image_url: '/images/north-indian.jpg', is_veg: true, spice_level: 1, is_popular: false, is_available: true, prep_time_mins: 12, tags: ['signature'], sort_order: 4, created_at: now, updated_at: now },

  { id: 'm-8', category_id: 'cat-chinese', name: 'Crispy Chilli Paneer', description: 'Golden batter-fried paneer tossed in wok with bell peppers, soy-garlic glaze and spring onions.', price_paise: 27900, image_url: '/images/chinese.jpg', is_veg: true, spice_level: 2, is_popular: true, is_available: true, prep_time_mins: 14, tags: ['starter'], sort_order: 1, created_at: now, updated_at: now },
  { id: 'm-9', category_id: 'cat-chinese', name: 'Burnt Garlic Hakka Noodles', description: 'High-flame wok noodles with crisp veggies, toasted garlic and house chilli oil.', price_paise: 24900, image_url: '/images/chinese.jpg', is_veg: true, spice_level: 2, is_popular: false, is_available: true, prep_time_mins: 14, tags: ['veg'], sort_order: 2, created_at: now, updated_at: now },
  { id: 'm-10', category_id: 'cat-chinese', name: 'Schezwan Chicken Dumplings', description: 'Pan-seared dumplings filled with minced chicken, ginger and fiery Schezwan dip.', price_paise: 26900, image_url: '/images/chinese.jpg', is_veg: false, spice_level: 2, is_popular: false, is_available: true, prep_time_mins: 15, tags: ['starter'], sort_order: 3, created_at: now, updated_at: now },

  { id: 'm-11', category_id: 'cat-pizza', name: 'Wood-Fired Margherita', description: 'San Marzano tomato sauce, fresh buffalo mozzarella, basil leaves and extra-virgin olive oil.', price_paise: 34900, image_url: '/images/pizza-burger.jpg', is_veg: true, spice_level: 0, is_popular: true, is_available: true, prep_time_mins: 16, tags: ['classic'], sort_order: 1, created_at: now, updated_at: now },
  { id: 'm-12', category_id: 'cat-pizza', name: 'Smoked Peri-Peri Burger', description: 'Crispy grilled chicken fillet, charred jalapenos, slaw and house peri-peri mayo on brioche.', price_paise: 29900, image_url: '/images/pizza-burger.jpg', is_veg: false, spice_level: 2, is_popular: false, is_available: true, prep_time_mins: 15, tags: ['combo-ready'], sort_order: 2, created_at: now, updated_at: now },
  { id: 'm-13', category_id: 'cat-pizza', name: 'Loaded Masala Fries', description: 'Triple-cooked skin-on fries dusted with chatpata spice, cheddar sauce and pickled onions.', price_paise: 17900, image_url: '/images/fast-food.jpg', is_veg: true, spice_level: 1, is_popular: true, is_available: true, prep_time_mins: 10, tags: ['shareable'], sort_order: 3, created_at: now, updated_at: now },

  { id: 'm-14', category_id: 'cat-desserts', name: 'Warm Gulab Jamun Cheesecake', description: 'Classic cardamom syrup gulab jamun layered over baked vanilla bean cheesecake.', price_paise: 22900, image_url: '/images/desserts.jpg', is_veg: true, spice_level: 0, is_popular: true, is_available: true, prep_time_mins: 8, tags: ['chef-special'], sort_order: 1, created_at: now, updated_at: now },
  { id: 'm-15', category_id: 'cat-desserts', name: 'Belgian Chocolate Scoop', description: 'Double-scoop dark chocolate gelato topped with roasted hazelnut crunch.', price_paise: 18900, image_url: '/images/ice-cream.jpg', is_veg: true, spice_level: 0, is_popular: false, is_available: true, prep_time_mins: 5, tags: ['cold'], sort_order: 2, created_at: now, updated_at: now },

  { id: 'm-16', category_id: 'cat-drinks', name: 'Fresh Alphonso Mango Cooler', description: 'Chilled seasonal mango puree whipped with lime zest and sparkling soda.', price_paise: 15900, image_url: '/images/fresh-juice.jpg', is_veg: true, spice_level: 0, is_popular: true, is_available: true, prep_time_mins: 5, tags: ['refreshing'], sort_order: 1, created_at: now, updated_at: now },
  { id: 'm-17', category_id: 'cat-drinks', name: 'Smoked Kokum Spritz', description: 'House kokum reduction shaken with crushed mint, black salt and fizz.', price_paise: 16900, image_url: '/images/pub-cocktail.jpg', is_veg: true, spice_level: 0, is_popular: false, is_available: true, prep_time_mins: 5, tags: ['zero-proof'], sort_order: 2, created_at: now, updated_at: now },
  { id: 'm-18', category_id: 'cat-drinks', name: 'Classic Cold Coffee', description: 'Double espresso blended with velvety chilled milk and jaggery caramel.', price_paise: 14900, image_url: '/images/fresh-juice.jpg', is_veg: true, spice_level: 0, is_popular: false, is_available: true, prep_time_mins: 6, tags: ['caffeinated'], sort_order: 3, created_at: now, updated_at: now },
];
