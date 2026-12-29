import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { DEMO_CATEGORIES, DEMO_MENU_ITEMS, DEMO_RESTAURANT } from '@/lib/demoSeed';
import { getPreviewPaymentsWithHistory } from '@/lib/demoHistory';
import type {
  Booking,
  BookingStatus,
  Category,
  MenuItem,
  Payment,
  Quiz,
  QuizQuestionAdmin,
  RestaurantSettings,
  RestaurantTable,
  Review,
  StaffProfile,
  StaffRole,
} from '@/types/database';

const nowIso = () => new Date().toISOString();

function demoLoad<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function demoSave<T>(key: string, value: T): T {
  localStorage.setItem(key, JSON.stringify(value));
  return value;
}

function randomHexToken(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const DEMO_TABLES_KEY = 'rqr_admin_demo_tables';
const DEMO_SETTINGS_KEY = 'rqr_admin_demo_settings';
const DEMO_CATS_KEY = 'rqr_admin_demo_categories';
const DEMO_MENU_KEY = 'rqr_admin_demo_menu';
const DEMO_STAFF_KEY = 'rqr_admin_demo_staff';
const DEMO_QUESTIONS_KEY = 'rqr_admin_demo_questions';
const DEMO_REVIEWS_KEY = 'rqr_demo_reviews';
const DEMO_BOOKINGS_KEY = 'rqr_demo_bookings';

function defaultDemoTables(): RestaurantTable[] {
  const now = nowIso();
  const layouts: Array<{ n: number; zone: string; cap: number }> = [
    { n: 1, zone: 'Window', cap: 2 },
    { n: 2, zone: 'Window', cap: 2 },
    { n: 3, zone: 'Window', cap: 4 },
    { n: 4, zone: 'Main Dining', cap: 4 },
    { n: 5, zone: 'Main Dining', cap: 4 },
    { n: 6, zone: 'Main Dining', cap: 6 },
    { n: 7, zone: 'Main Dining', cap: 4 },
    { n: 8, zone: 'Patio', cap: 4 },
    { n: 9, zone: 'Patio', cap: 6 },
    { n: 10, zone: 'Patio', cap: 2 },
    { n: 11, zone: 'Lounge', cap: 6 },
    { n: 12, zone: 'Lounge', cap: 8 },
  ];
  return layouts.map(({ n, zone, cap }) => ({
    id: `demo-table-${n}`,
    table_number: n,
    label: `Table ${n}`,
    zone,
    capacity: cap,
    qr_token: `demo-table-${n}`,
    is_active: true,
    pos_x: ((n - 1) % 3) + 1,
    pos_y: Math.floor((n - 1) / 3) + 1,
    created_at: now,
    updated_at: now,
  }));
}

function defaultDemoStaff(): StaffProfile[] {
  const now = nowIso();
  return [
    { id: 's-1', email: 'admin@courtyard.local', full_name: 'Owner Admin', role: 'admin', is_active: true, created_at: now, updated_at: now },
    { id: 's-2', email: 'counter@courtyard.local', full_name: 'Front Counter', role: 'counter', is_active: true, created_at: now, updated_at: now },
    { id: 's-3', email: 'kitchen@courtyard.local', full_name: 'Head Chef', role: 'kitchen', is_active: true, created_at: now, updated_at: now },
    { id: 's-4', email: 'waiter@courtyard.local', full_name: 'Floor Captain', role: 'waiter', is_active: true, created_at: now, updated_at: now },
  ];
}

function defaultDemoQuestions(): QuizQuestionAdmin[] {
  const now = nowIso();
  return [
    { id: 'q-1', quiz_id: 'quiz-demo', prompt: 'Which spice gives traditional Hyderabadi biryani its golden aroma?', options: ['Turmeric only', 'Saffron', 'Paprika', 'Star anise'], correct_index: 1, explanation: 'Saffron steeped in warm milk gives biryani its golden tint.', sort_order: 1, is_active: true, created_at: now },
    { id: 'q-2', quiz_id: 'quiz-demo', prompt: 'Which lentil ferments traditional dosa batter with rice?', options: ['Masoor dal', 'Toor dal', 'Urad dal', 'Chana dal'], correct_index: 2, explanation: 'Urad dal brings crispness and natural fermentation.', sort_order: 2, is_active: true, created_at: now },
    { id: 'q-3', quiz_id: 'quiz-demo', prompt: 'What is the Japanese term for the fifth savory taste?', options: ['Kawaii', 'Umami', 'Tempura', 'Dashi'], correct_index: 1, explanation: 'Umami means pleasant savory taste.', sort_order: 3, is_active: true, created_at: now },
  ];
}

// =========================================================================
// Upload dish photo to Supabase Storage (bucket: dish-photos)
// =========================================================================
export async function uploadDishPhoto(file: File): Promise<string> {
  if (!isSupabaseConfigured) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.readAsDataURL(file);
    });
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg';
  const path = `menu/${Date.now()}-${randomHexToken(6)}.${safeExt}`;

  const { error } = await supabase.storage
    .from('dish-photos')
    .upload(path, file, { upsert: true, contentType: file.type });

  if (error) throw error;
  const { data } = supabase.storage.from('dish-photos').getPublicUrl(path);
  return data.publicUrl;
}

// =========================================================================
// Categories & Menu Items
// =========================================================================
export async function fetchAdminCategories(): Promise<Category[]> {
  if (!isSupabaseConfigured) return demoLoad(DEMO_CATS_KEY, DEMO_CATEGORIES);
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as Category[];
}

export async function upsertCategory(input: Partial<Category> & { name: string }): Promise<Category> {
  const slug =
    input.slug?.trim() ||
    input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_CATS_KEY, DEMO_CATEGORIES);
    const row: Category = {
      id: input.id ?? `cat-${Date.now().toString(36)}`,
      name: input.name.trim(),
      slug,
      description: input.description ?? '',
      image_url: input.image_url ?? null,
      sort_order: input.sort_order ?? list.length + 1,
      is_active: input.is_active ?? true,
      created_at: input.created_at ?? nowIso(),
      updated_at: nowIso(),
    };
    const next = input.id ? list.map((c) => (c.id === input.id ? row : c)) : [...list, row];
    demoSave(DEMO_CATS_KEY, next);
    return row;
  }

  const payload = {
    name: input.name.trim(),
    slug,
    description: input.description ?? '',
    image_url: input.image_url ?? null,
    sort_order: input.sort_order ?? 0,
    is_active: input.is_active ?? true,
  };
  const { data, error } = input.id
    ? await supabase.from('categories').update(payload).eq('id', input.id).select().single()
    : await supabase.from('categories').insert(payload).select().single();
  if (error) throw error;
  return data as Category;
}

export async function fetchAdminMenuItems(): Promise<MenuItem[]> {
  if (!isSupabaseConfigured) return demoLoad(DEMO_MENU_KEY, DEMO_MENU_ITEMS);
  const { data, error } = await supabase
    .from('menu_items')
    .select('*')
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []) as MenuItem[];
}

export async function upsertMenuItem(
  input: Partial<MenuItem> & { category_id: string; name: string; price_paise: number },
): Promise<MenuItem> {
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_MENU_KEY, DEMO_MENU_ITEMS);
    const row: MenuItem = {
      id: input.id ?? `m-${Date.now().toString(36)}`,
      category_id: input.category_id,
      name: input.name.trim(),
      description: input.description ?? '',
      price_paise: Math.max(0, Math.round(input.price_paise)),
      image_url: input.image_url ?? null,
      is_veg: input.is_veg ?? true,
      spice_level: input.spice_level ?? 0,
      is_popular: input.is_popular ?? false,
      is_available: input.is_available ?? true,
      prep_time_mins: input.prep_time_mins ?? 15,
      tags: input.tags ?? [],
      sort_order: input.sort_order ?? list.length + 1,
      created_at: input.created_at ?? nowIso(),
      updated_at: nowIso(),
    };
    const next = input.id ? list.map((m) => (m.id === input.id ? row : m)) : [...list, row];
    demoSave(DEMO_MENU_KEY, next);
    return row;
  }

  const payload = {
    category_id: input.category_id,
    name: input.name.trim(),
    description: input.description ?? '',
    price_paise: Math.max(0, Math.round(input.price_paise)),
    image_url: input.image_url ?? null,
    is_veg: input.is_veg ?? true,
    spice_level: input.spice_level ?? 0,
    is_popular: input.is_popular ?? false,
    is_available: input.is_available ?? true,
    prep_time_mins: input.prep_time_mins ?? 15,
    tags: input.tags ?? [],
    sort_order: input.sort_order ?? 0,
  };
  const { data, error } = input.id
    ? await supabase.from('menu_items').update(payload).eq('id', input.id).select().single()
    : await supabase.from('menu_items').insert(payload).select().single();
  if (error) throw error;
  return data as MenuItem;
}

export async function deleteMenuItem(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_MENU_KEY, DEMO_MENU_ITEMS);
    demoSave(DEMO_MENU_KEY, list.filter((m) => m.id !== id));
    return;
  }
  const { error } = await supabase.from('menu_items').delete().eq('id', id);
  if (error) throw error;
}

// =========================================================================
// Tables & QR Tokens
// =========================================================================
export async function fetchAdminTables(): Promise<RestaurantTable[]> {
  if (!isSupabaseConfigured) return demoLoad(DEMO_TABLES_KEY, defaultDemoTables());
  const { data, error } = await supabase
    .from('tables')
    .select('*')
    .order('table_number', { ascending: true });
  if (error) throw error;
  return (data ?? []) as RestaurantTable[];
}

export async function createOrUpdateTable(
  input: Partial<RestaurantTable> & { table_number: number; label: string; zone: string; capacity: number },
): Promise<RestaurantTable> {
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_TABLES_KEY, defaultDemoTables());
    const row: RestaurantTable = {
      id: input.id ?? `demo-table-${Date.now().toString(36)}`,
      table_number: input.table_number,
      label: input.label.trim(),
      zone: input.zone.trim(),
      capacity: input.capacity,
      qr_token: input.qr_token ?? randomHexToken(16),
      is_active: input.is_active ?? true,
      pos_x: input.pos_x ?? 1,
      pos_y: input.pos_y ?? 1,
      created_at: input.created_at ?? nowIso(),
      updated_at: nowIso(),
    };
    const next = input.id ? list.map((t) => (t.id === input.id ? row : t)) : [...list, row];
    demoSave(DEMO_TABLES_KEY, next.sort((a, b) => a.table_number - b.table_number));
    return row;
  }

  const payload = {
    table_number: input.table_number,
    label: input.label.trim(),
    zone: input.zone.trim(),
    capacity: input.capacity,
    is_active: input.is_active ?? true,
  };
  const { data, error } = input.id
    ? await supabase.from('tables').update(payload).eq('id', input.id).select().single()
    : await supabase.from('tables').insert({ ...payload, qr_token: randomHexToken(16) }).select().single();
  if (error) throw error;
  return data as RestaurantTable;
}

export async function rotateTableQrToken(tableId: string): Promise<string> {
  const newToken = randomHexToken(16);
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_TABLES_KEY, defaultDemoTables());
    demoSave(
      DEMO_TABLES_KEY,
      list.map((t) => (t.id === tableId ? { ...t, qr_token: newToken, updated_at: nowIso() } : t)),
    );
    return newToken;
  }
  const { data, error } = await supabase
    .from('tables')
    .update({ qr_token: newToken })
    .eq('id', tableId)
    .select('qr_token')
    .single();
  if (error) throw error;
  return data.qr_token;
}

// =========================================================================
// Settings (Brand + Wi-Fi + GST + Google Review URL)
// =========================================================================
export async function fetchAdminSettings(): Promise<RestaurantSettings> {
  if (!isSupabaseConfigured) {
    return demoLoad(DEMO_SETTINGS_KEY, {
      ...DEMO_RESTAURANT,
      wifi_ssid: 'Courtyard-Guest-5G',
      wifi_password: 'spiceandtable2026',
      wifi_security: 'WPA',
    });
  }
  const { data, error } = await supabase
    .from('restaurants_settings')
    .select('*')
    .eq('id', 1)
    .single();
  if (error) throw error;
  return data as RestaurantSettings;
}

export async function saveAdminSettings(patch: Partial<RestaurantSettings>): Promise<RestaurantSettings> {
  if (!isSupabaseConfigured) {
    const current = await fetchAdminSettings();
    return demoSave(DEMO_SETTINGS_KEY, { ...current, ...patch, updated_at: nowIso() });
  }
  const { data, error } = await supabase
    .from('restaurants_settings')
    .update(patch)
    .eq('id', 1)
    .select()
    .single();
  if (error) throw error;
  return data as RestaurantSettings;
}

// =========================================================================
// Staff Profiles
// =========================================================================
export async function fetchAdminStaff(): Promise<StaffProfile[]> {
  if (!isSupabaseConfigured) return demoLoad(DEMO_STAFF_KEY, defaultDemoStaff());
  const { data, error } = await supabase
    .from('staff_profiles')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as StaffProfile[];
}

export async function updateStaffMember(
  id: string,
  patch: { role?: StaffRole; is_active?: boolean; full_name?: string },
): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_STAFF_KEY, defaultDemoStaff());
    demoSave(
      DEMO_STAFF_KEY,
      list.map((s) => (s.id === id ? { ...s, ...patch, updated_at: nowIso() } : s)),
    );
    return;
  }
  const { error } = await supabase.from('staff_profiles').update(patch).eq('id', id);
  if (error) throw error;
}

// =========================================================================
// Quiz & Questions
// =========================================================================
export async function fetchAdminQuizAndQuestions(): Promise<{
  quiz: Quiz | null;
  questions: QuizQuestionAdmin[];
}> {
  if (!isSupabaseConfigured) {
    return {
      quiz: {
        id: 'quiz-demo',
        title: 'Foodie Showdown',
        description: '10 quick-fire questions on Indian & global flavours.',
        question_count: 10,
        seconds_per_question: 15,
        is_active: true,
        created_at: nowIso(),
        updated_at: nowIso(),
      },
      questions: demoLoad(DEMO_QUESTIONS_KEY, defaultDemoQuestions()),
    };
  }
  const [quizRes, qRes] = await Promise.all([
    supabase.from('quizzes').select('*').limit(1).maybeSingle(),
    supabase.from('questions').select('*').order('sort_order', { ascending: true }),
  ]);
  if (quizRes.error) throw quizRes.error;
  if (qRes.error) throw qRes.error;
  return {
    quiz: (quizRes.data as Quiz) ?? null,
    questions: (qRes.data ?? []) as QuizQuestionAdmin[],
  };
}

export async function saveQuizQuestion(
  input: Omit<QuizQuestionAdmin, 'id' | 'created_at'> & { id?: string },
): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_QUESTIONS_KEY, defaultDemoQuestions());
    const row: QuizQuestionAdmin = {
      ...input,
      id: input.id ?? `q-${Date.now().toString(36)}`,
      created_at: nowIso(),
    };
    const next = input.id ? list.map((q) => (q.id === input.id ? row : q)) : [...list, row];
    demoSave(DEMO_QUESTIONS_KEY, next);
    return;
  }
  const payload = {
    quiz_id: input.quiz_id,
    prompt: input.prompt.trim(),
    options: input.options,
    correct_index: input.correct_index,
    explanation: input.explanation,
    sort_order: input.sort_order,
    is_active: input.is_active,
  };
  const { error } = input.id
    ? await supabase.from('questions').update(payload).eq('id', input.id)
    : await supabase.from('questions').insert(payload);
  if (error) throw error;
}

export async function deleteQuizQuestion(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = demoLoad(DEMO_QUESTIONS_KEY, defaultDemoQuestions());
    demoSave(DEMO_QUESTIONS_KEY, list.filter((q) => q.id !== id));
    return;
  }
  const { error } = await supabase.from('questions').delete().eq('id', id);
  if (error) throw error;
}

// =========================================================================
// Reviews, Bookings & Sales Report
// =========================================================================
export async function fetchAdminReviews(): Promise<Review[]> {
  if (!isSupabaseConfigured) return demoLoad<Review[]>(DEMO_REVIEWS_KEY, []);
  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as Review[];
}

export async function deleteReview(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = demoLoad<Review[]>(DEMO_REVIEWS_KEY, []);
    demoSave(DEMO_REVIEWS_KEY, list.filter((r) => r.id !== id));
    return;
  }
  const { error } = await supabase.from('reviews').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchAdminBookings(): Promise<Booking[]> {
  if (!isSupabaseConfigured) return demoLoad<Booking[]>(DEMO_BOOKINGS_KEY, []);
  const { data, error } = await supabase
    .from('bookings')
    .select('*')
    .order('booking_date', { ascending: false })
    .order('time_slot', { ascending: true })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as Booking[];
}

export async function updateBookingStatus(id: string, status: BookingStatus): Promise<void> {
  if (!isSupabaseConfigured) {
    const list = demoLoad<Booking[]>(DEMO_BOOKINGS_KEY, []);
    demoSave(
      DEMO_BOOKINGS_KEY,
      list.map((b) => (b.id === id ? { ...b, status, updated_at: nowIso() } : b)),
    );
    return;
  }
  const { error } = await supabase.from('bookings').update({ status }).eq('id', id);
  if (error) throw error;
}

export async function fetchSalesReport(sinceIso?: string | null): Promise<Payment[]> {
  if (!isSupabaseConfigured) {
    const all = getPreviewPaymentsWithHistory();
    if (!sinceIso) return all;
    const cutoff = new Date(sinceIso).getTime();
    return all.filter((p) => new Date(p.verified_at ?? p.created_at).getTime() >= cutoff);
  }
  let query = supabase
    .from('payments')
    .select('*')
    .eq('status', 'verified')
    .order('verified_at', { ascending: false })
    .limit(2000);
  if (sinceIso) {
    query = query.gte('verified_at', sinceIso);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Payment[];
}
