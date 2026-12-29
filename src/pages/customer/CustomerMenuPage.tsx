import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Flame,
  ImagePlus,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { formatINR } from '@/lib/format';
import { DishDetailSheet } from '@/components/customer/DishDetailSheet';
import { CartDrawer } from '@/components/customer/CartDrawer';
import { addCustomDemoFoodOrder } from '@/lib/tableApi';
import {
  encodePaymentPreference,
  PREFERRED_PAY_OPTIONS,
  type PreferredPayMethod,
} from '@/lib/paymentChoice';
import type { MenuItem } from '@/types/database';

const OTHER_FOOD_TYPES = [
  'South Indian',
  'North Indian',
  'Indo-Chinese',
  'Burgers & Pizza',
  'Biryani & Rice',
  'Snacks & Starters',
  'Desserts',
  'Drinks & Juices',
  'Bakery',
  'Custom',
];

const CUSTOM_ITEMS_KEY = 'rqr_custom_menu_items_v1';

const PRESET_FOOD_PHOTOS = [
  { label: 'North', src: '/images/north-indian.jpg' },
  { label: 'South', src: '/images/south-indian.jpg' },
  { label: 'Chinese', src: '/images/chinese.jpg' },
  { label: 'Fast Food', src: '/images/pizza-burger.jpg' },
  { label: 'Dessert', src: '/images/desserts.jpg' },
  { label: 'Drink', src: '/images/fresh-juice.jpg' },
];

function loadCustomMenuItems(): MenuItem[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ITEMS_KEY);
    return raw ? (JSON.parse(raw) as MenuItem[]) : [];
  } catch {
    return [];
  }
}

export function CustomerMenuPage() {
  const navigate = useNavigate();
  const {
    qrToken,
    deviceId,
    isPreviewMode,
    table,
    session,
    categories,
    menuItems,
    cart,
    cartItemCount,
    cartSubtotalPaise,
    addToCart,
    updateCartQty,
    refreshTab,
  } = useTableSession();

  const [search, setSearch] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Add Other Foods modal state
  const [customItems, setCustomItems] = useState<MenuItem[]>(() =>
    isPreviewMode ? loadCustomMenuItems() : [],
  );
  const [showOtherFood, setShowOtherFood] = useState(false);
  const [foodType, setFoodType] = useState('Biryani & Rice');
  const [foodName, setFoodName] = useState('');
  const [foodPrice, setFoodPrice] = useState('');
  const [foodQty, setFoodQty] = useState(1);
  const [foodIsVeg, setFoodIsVeg] = useState(true);
  const [foodPhoto, setFoodPhoto] = useState<string>('/images/north-indian.jpg');
  const [foodPay, setFoodPay] = useState<PreferredPayMethod>('gpay');
  const [foodNote, setFoodNote] = useState('');
  const [foodError, setFoodError] = useState<string | null>(null);

  const handleFoodPhotoFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFoodError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFoodError('Photo must be smaller than 3 MB.');
      return;
    }
    setFoodError(null);
    const reader = new FileReader();
    reader.onload = () => setFoodPhoto(String(reader.result));
    reader.onerror = () => setFoodError('Could not read the selected photo.');
    reader.readAsDataURL(file);
  };

  const saveCustomFood = (mode: 'cart' | 'order') => {
    setFoodError(null);
    const name = foodName.trim();
    const priceInr = Number(foodPrice);
    if (name.length < 2) {
      setFoodError('Please enter a food name.');
      return;
    }
    if (!Number.isFinite(priceInr) || priceInr <= 0) {
      setFoodError('Please enter a valid price in INR.');
      return;
    }
    try {
      const unitPricePaise = Math.round(priceInr * 100);
      const now = new Date().toISOString();
      const newMenuEntry: MenuItem = {
        id: `custom-menu-${Date.now().toString(36)}`,
        category_id: 'custom-other',
        name,
        description: `${foodType}${foodNote.trim() ? ` · ${foodNote.trim()}` : ''}`,
        price_paise: unitPricePaise,
        image_url: foodPhoto.trim() || '/images/north-indian.jpg',
        is_veg: foodIsVeg,
        spice_level: 1,
        is_popular: false,
        is_available: true,
        prep_time_mins: 15,
        tags: [foodType.toLowerCase()],
        sort_order: customItems.length + 1,
        created_at: now,
        updated_at: now,
      };
      const updatedCustom = [newMenuEntry, ...customItems];
      setCustomItems(updatedCustom);
      try {
        localStorage.setItem(CUSTOM_ITEMS_KEY, JSON.stringify(updatedCustom));
      } catch {
        // ignore storage quota errors on very large photos
      }

      if (mode === 'cart') {
        addToCart(newMenuEntry, foodQty, foodNote.trim());
        setToast(`Added "${name}" (${formatINR(unitPricePaise)} × ${foodQty}) to Menu & Cart!`);
      } else {
        const encodedNotes = encodePaymentPreference(foodPay, foodNote);
        addCustomDemoFoodOrder({
          qrToken,
          clientDeviceId: deviceId,
          foodType,
          itemName: name,
          unitPricePaise,
          quantity: foodQty,
          notes: encodedNotes,
        });
        void refreshTab();
        setToast(`Ordered "${name}" (${formatINR(unitPricePaise * foodQty)} + GST) to ${table?.label ?? 'your tab'}!`);
      }

      setFoodName('');
      setFoodPrice('');
      setFoodQty(1);
      setFoodNote('');
      setFoodPhoto('/images/north-indian.jpg');
      setShowOtherFood(false);
      window.setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setFoodError(err instanceof Error ? err.message : 'Could not add food.');
    }
  };

  const handleAddOtherFood = (e: FormEvent) => {
    e.preventDefault();
    saveCustomFood('order');
  };

  const customPriceInr = Number(foodPrice);
  const customSubtotalPaise =
    Number.isFinite(customPriceInr) && customPriceInr > 0
      ? Math.round(customPriceInr * 100) * foodQty
      : 0;
  const customGstPaise = Math.round(customSubtotalPaise * 0.05);
  const customTotalPaise = customSubtotalPaise + customGstPaise;

  const handleRemoveCustomItem = (id: string) => {
    const next = customItems.filter((c) => c.id !== id);
    setCustomItems(next);
    try {
      localStorage.setItem(CUSTOM_ITEMS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const qtyByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of cart) {
      map.set(entry.menuItem.id, (map.get(entry.menuItem.id) ?? 0) + entry.quantity);
    }
    return map;
  }, [cart]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (vegOnly && !item.is_veg) return false;
      if (activeCategory !== 'all' && item.category_id !== activeCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [menuItems, search, vegOnly, activeCategory]);

  const popularItems = useMemo(
    () => filteredItems.filter((i) => i.is_popular && i.is_available),
    [filteredItems],
  );

  const groupedByCategory = useMemo(() => {
    return categories
      .map((cat) => ({
        category: cat,
        items: filteredItems.filter((i) => i.category_id === cat.id),
      }))
      .filter((group) => group.items.length > 0);
  }, [categories, filteredItems]);

  const handleQuickDecrement = (itemId: string) => {
    // Decrement the last matching entry for this dish
    const matches = cart.filter((c) => c.menuItem.id === itemId);
    if (matches.length === 0) return;
    updateCartQty(matches[matches.length - 1].key, -1);
  };

  const handleOrderSent = (roundNumber: number) => {
    setToast(`Round ${roundNumber} sent to the kitchen!`);
    window.setTimeout(() => {
      navigate(`/t/${qrToken}/tab`);
    }, 650);
  };

  const renderDishCard = (item: MenuItem) => {
    const qtyInCart = qtyByItemId.get(item.id) ?? 0;
    return (
      <article
        key={item.id}
        className={`card-customer flex gap-3.5 rounded-3xl p-3 transition hover:border-[#C89EC0] ${!item.is_available ? 'opacity-60' : ''}`}
      >
        <button
          type="button"
          onClick={() => setSelectedDish(item)}
          className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#F6EBF3]"
        >
          {item.image_url && (
            <img
              src={item.image_url}
              alt={item.name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          )}
          <span
            className={`absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-sm border bg-white ${
              item.is_veg ? 'border-emerald-700' : 'border-rose-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                item.is_veg ? 'bg-emerald-700' : 'bg-rose-700'
              }`}
            />
          </span>
        </button>

        <div className="flex min-w-0 flex-1 flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-serif text-xl font-semibold leading-tight text-[#1A1719]">
                {item.name}
              </h3>
              {item.spice_level >= 2 && (
                <Flame className="mt-0.5 h-4 w-4 shrink-0 text-[#9B6A8E]" />
              )}
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[#5F545B]">
              {item.description}
            </p>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div>
              <span className="font-serif text-xl font-semibold text-[#9B6A8E]">
                {formatINR(item.price_paise)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDish(item)}
                className="ml-2.5 text-xs font-medium text-[#4F464C] underline underline-offset-2 hover:text-[#9B6A8E]"
              >
                Details
              </button>
            </div>

            {!item.is_available ? (
              <span className="rounded-xl bg-[#F2E6EE] px-3 py-1.5 text-xs font-semibold text-[#7D6F78]">
                Sold Out
              </span>
            ) : qtyInCart > 0 ? (
              <div className="flex items-center gap-1 rounded-tl-xl rounded-br-xl bg-[#C89EC0] p-1 text-white">
                <button
                  type="button"
                  onClick={() => handleQuickDecrement(item.id)}
                  aria-label={`Remove one ${item.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/10"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center text-sm font-bold">{qtyInCart}</span>
                <button
                  type="button"
                  onClick={() => addToCart(item, 1)}
                  aria-label={`Add one more ${item.name}`}
                  className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-black/10"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => addToCart(item, 1)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-tl-xl rounded-br-xl bg-[#C89EC0] px-4 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#9B6A8E] active:scale-95"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className={cartItemCount > 0 ? 'pb-28 text-[#1A1719]' : 'pb-10 text-[#1A1719]'}>
      {/* Sticky Top Header with Live Tab Total */}
      <header className="sticky top-0 z-30 border-b border-[#EFE2EC] bg-[#FCF7FA]/95 px-4 pb-3 pt-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Link
              to={`/t/${qrToken}`}
              aria-label="Back to table home"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4CFE0] bg-white text-[#1A1719] shadow-sm transition hover:bg-[#F6EBF3]"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#9B6A8E]">
                {table?.label ?? 'Table'}
              </p>
              <h1 className="font-serif text-3xl font-semibold leading-none text-[#1A1719]">
                Menu
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setFoodError(null);
                setShowOtherFood(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-tl-2xl rounded-br-2xl bg-[#C89EC0] px-4 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#9B6A8E]"
            >
              <Plus className="h-4 w-4" />
              <span>Other Food</span>
            </button>
            <Link
              to={`/t/${qrToken}/tab`}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-tl-2xl rounded-br-2xl bg-[#1A1719] px-4 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#3A3137]"
            >
              <ReceiptText className="h-4 w-4 text-[#DEC2D7]" />
              <span>Tab {formatINR(session?.total_paise ?? 0)}</span>
            </Link>
          </div>
        </div>

        {/* Search + Veg Toggle */}
        <div className="mt-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B6A8E]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dosa, paneer, fries…"
              className="min-h-[44px] w-full rounded-full border border-[#E4CFE0] bg-white pl-10 pr-4 text-sm text-[#1A1719] placeholder-[#9B8D96] focus:border-[#9B6A8E] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`min-h-[44px] shrink-0 rounded-full border px-4 text-xs font-semibold uppercase tracking-wider transition ${
              vegOnly
                ? 'border-emerald-700 bg-emerald-700 text-white'
                : 'border-[#E4CFE0] bg-white text-emerald-800 hover:bg-emerald-50'
            }`}
          >
            Veg Only
          </button>
        </div>

        {/* Category Pills */}
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-0.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`min-h-[36px] shrink-0 rounded-full px-4 text-xs font-semibold transition ${
              activeCategory === 'all'
                ? 'bg-[#1A1719] text-white'
                : 'border border-[#E4CFE0] bg-white text-[#4F464C] hover:bg-[#F6EBF3]'
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              className={`min-h-[36px] shrink-0 rounded-full px-4 text-xs font-semibold transition ${
                activeCategory === cat.id
                  ? 'bg-[#1A1719] text-white'
                  : 'border border-[#E4CFE0] bg-white text-[#4F464C] hover:bg-[#F6EBF3]'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </header>

      {toast && (
        <div className="mx-4 mt-3 rounded-2xl bg-emerald-700 px-4 py-3 text-center text-sm font-bold text-white shadow">
          {toast}
        </div>
      )}

      <div className="space-y-6 px-4 pt-5">
        {/* Custom Added Foods with Photos (Preview Mode) */}
        {isPreviewMode && customItems.length > 0 && activeCategory === 'all' && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImagePlus className="h-5 w-5 text-[#9B6A8E]" />
                <h2 className="font-serif text-2xl font-semibold text-[#1A1719]">
                  Added Other Foods ({customItems.length})
                </h2>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {customItems.map((item) => (
                <article key={item.id} className="card-customer flex gap-3.5 rounded-3xl p-3">
                  <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-[#F6EBF3]">
                    {item.image_url && (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span
                      className={`absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-sm border bg-white ${
                        item.is_veg ? 'border-emerald-700' : 'border-rose-700'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          item.is_veg ? 'bg-emerald-700' : 'bg-rose-700'
                        }`}
                      />
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between">
                    <div>
                      <h3 className="font-serif text-xl font-semibold leading-tight text-[#1A1719]">
                        {item.name}
                      </h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#5F545B]">
                        {item.description}
                      </p>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="font-serif text-xl font-semibold text-[#9B6A8E]">
                        {formatINR(item.price_paise)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomItem(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        {(qtyByItemId.get(item.id) ?? 0) > 0 ? (
                          <div className="flex items-center gap-1 rounded-tl-xl rounded-br-xl bg-[#C89EC0] p-1 text-white">
                            <button
                              type="button"
                              onClick={() => handleQuickDecrement(item.id)}
                              aria-label={`Remove one ${item.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/10"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-5 text-center text-xs font-bold">
                              {qtyByItemId.get(item.id)}
                            </span>
                            <button
                              type="button"
                              onClick={() => addToCart(item, 1)}
                              aria-label={`Add one more ${item.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-black/10"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(item, 1)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-tl-xl rounded-br-xl bg-[#C89EC0] px-3 text-xs font-semibold text-white hover:bg-[#9B6A8E]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Popular Section */}
        {activeCategory === 'all' && !search.trim() && popularItems.length > 0 && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#9B6A8E]" />
              <h2 className="font-serif text-3xl font-semibold text-[#1A1719]">
                Popular at {table?.label ?? 'Our Tables'}
              </h2>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{popularItems.map(renderDishCard)}</div>
          </section>
        )}

        {/* Categories Sections */}
        {groupedByCategory.map(({ category, items }) => (
          <section key={category.id}>
            <div className="mb-3">
              <h2 className="font-serif text-3xl font-semibold text-[#1A1719]">
                {category.name}
              </h2>
              {category.description && (
                <p className="text-xs text-[#6B5D66]">{category.description}</p>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(renderDishCard)}</div>
          </section>
        ))}

        {groupedByCategory.length === 0 && (
          <div className="card-customer rounded-3xl p-8 text-center">
            <p className="font-serif text-2xl font-semibold text-[#1A1719]">
              No Dishes Found
            </p>
            <p className="mt-1 text-sm text-[#5F545B]">
              Try clearing your search or veg filter.
            </p>
          </div>
        )}
      </div>

      {/* Floating Bottom Cart Bar */}
      {cartItemCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 px-4 pb-4 pt-2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex min-h-[58px] w-full max-w-2xl items-center justify-between rounded-2xl bg-amberx px-5 text-forest-dark shadow-bar transition hover:bg-amberx-dark hover:text-white active:scale-[0.99]"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest/15">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <div className="text-left">
                <p className="text-xs font-bold uppercase tracking-wider opacity-85">
                  {cartItemCount} item{cartItemCount > 1 ? 's' : ''} in cart
                </p>
                <p className="font-display text-xl font-extrabold leading-none">
                  {formatINR(cartSubtotalPaise)} + GST
                </p>
              </div>
            </div>
            <span className="text-sm font-extrabold uppercase tracking-wider">
              Review Order →
            </span>
          </button>
        </div>
      )}

      {/* Add Other Foods Modal */}
      {showOtherFood && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-[2px] sm:items-center"
          onClick={() => setShowOtherFood(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
                  {table?.label ?? 'Table'} · Menu
                </p>
                <h2 className="font-display text-3xl font-extrabold uppercase text-forest">
                  Add Other Foods
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowOtherFood(false)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-cream-muted text-stone-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isPreviewMode ? (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-stone-600">
                  In live mode, new menu dishes &amp; categories are added from{' '}
                  <strong>Admin → Menu &amp; Photos</strong> so prices stay server-verified.
                </p>
                <Link to="/staff/admin" className="btn-primary w-full">
                  <UtensilsCrossed className="h-4 w-4" />
                  Open Admin Menu
                </Link>
              </div>
            ) : (
              <form onSubmit={handleAddOtherFood} className="mt-4 space-y-4">
                {foodError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {foodError}
                  </p>
                )}

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase text-stone-600">
                    Food Type
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {OTHER_FOOD_TYPES.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setFoodType(type)}
                        className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                          foodType === type
                            ? 'bg-forest text-white'
                            : 'border border-cream-border bg-cream text-stone-700'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dish Photo Uploader + Preview + Preset Picker */}
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase text-stone-600">
                    Food Photo
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-cream-border bg-cream">
                      {foodPhoto ? (
                        <img
                          src={foodPhoto}
                          alt="Dish preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-stone-400">
                          <ImagePlus className="h-6 w-6" />
                        </div>
                      )}
                      {foodPhoto && (
                        <button
                          type="button"
                          onClick={() => setFoodPhoto('')}
                          aria-label="Remove photo"
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex-1 space-y-2">
                      <label className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-forest/40 bg-forest-light/60 px-3 text-xs font-extrabold uppercase text-forest transition hover:border-forest">
                        <ImagePlus className="h-4 w-4" />
                        <span>Upload Photo / Camera</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handleFoodPhotoFile(e.target.files?.[0])}
                        />
                      </label>
                      <input
                        type="url"
                        value={foodPhoto.startsWith('data:') ? '' : foodPhoto}
                        onChange={(e) => setFoodPhoto(e.target.value)}
                        placeholder="Or paste photo URL…"
                        className="min-h-[36px] w-full rounded-xl border border-cream-border bg-cream px-3 text-[11px] text-stone-800"
                      />
                    </div>
                  </div>

                  {/* Quick Preset Food Photos */}
                  <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                    {PRESET_FOOD_PHOTOS.map((preset) => (
                      <button
                        key={preset.src}
                        type="button"
                        onClick={() => setFoodPhoto(preset.src)}
                        className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                          foodPhoto === preset.src
                            ? 'border-amberx ring-1 ring-amberx'
                            : 'border-cream-border opacity-80 hover:opacity-100'
                        }`}
                        title={preset.label}
                      >
                        <img
                          src={preset.src}
                          alt={preset.label}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Veg / Non-Veg Toggle */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFoodIsVeg(true)}
                    className={`min-h-[38px] flex-1 rounded-xl border-2 text-xs font-extrabold uppercase ${
                      foodIsVeg
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                        : 'border-cream-border bg-white text-stone-500'
                    }`}
                  >
                    ● Veg
                  </button>
                  <button
                    type="button"
                    onClick={() => setFoodIsVeg(false)}
                    className={`min-h-[38px] flex-1 rounded-xl border-2 text-xs font-extrabold uppercase ${
                      !foodIsVeg
                        ? 'border-red-700 bg-red-50 text-red-800'
                        : 'border-cream-border bg-white text-stone-500'
                    }`}
                  >
                    ● Non-Veg
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                    Food Name
                  </label>
                  <input
                    type="text"
                    required
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    placeholder="e.g. Chicken Biryani, Masala Tea, Momos…"
                    className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm text-stone-900"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                      Price (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={foodPrice}
                      onChange={(e) => setFoodPrice(e.target.value)}
                      placeholder="180"
                      className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm font-bold text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      required
                      value={foodQty}
                      onChange={(e) => setFoodQty(Math.max(1, Number(e.target.value) || 1))}
                      className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm font-bold text-stone-900"
                    />
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase text-stone-600">
                    Payment Method
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {PREFERRED_PAY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFoodPay(opt.id)}
                        className={`min-h-[42px] rounded-xl border-2 text-xs font-extrabold uppercase ${
                          foodPay === opt.id
                            ? 'border-amberx bg-amberx-light text-forest-dark'
                            : 'border-cream-border bg-white text-stone-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={foodNote}
                    onChange={(e) => setFoodNote(e.target.value)}
                    placeholder='e.g. "extra spicy", "no onions"'
                    className="min-h-[44px] w-full rounded-2xl border border-cream-border bg-cream px-4 text-sm text-stone-900"
                  />
                </div>

                {customSubtotalPaise > 0 && (
                  <div className="rounded-2xl border border-[#E4CFE0] bg-[#FCF7FA] p-3.5 text-sm">
                    <div className="flex items-center justify-between text-[#5F545B]">
                      <span>
                        {formatINR(Math.round(customPriceInr * 100))} × {foodQty}
                      </span>
                      <span className="font-semibold text-[#1A1719]">
                        {formatINR(customSubtotalPaise)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-[#6B5D66]">
                      <span>GST (5%)</span>
                      <span>{formatINR(customGstPaise)}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[#EFE2EC] pt-2">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#9B6A8E]">
                        Order Total
                      </span>
                      <span className="font-serif text-2xl font-semibold text-[#1A1719]">
                        {formatINR(customTotalPaise)}
                      </span>
                    </div>
                  </div>
                )}

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => saveCustomFood('cart')}
                    className="btn-secondary w-full"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Add to Menu &amp; Cart
                  </button>
                  <button type="submit" className="btn-amber w-full">
                    <Plus className="h-4 w-4" />
                    {customTotalPaise > 0
                      ? `Order Now · ${formatINR(customTotalPaise)}`
                      : `Add to ${table?.label ?? 'Table'} Tab`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      <DishDetailSheet
        item={selectedDish}
        onClose={() => setSelectedDish(null)}
        onAdd={(item, qty, notes) => addToCart(item, qty, notes)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onOrderSent={handleOrderSent}
      />
    </div>
  );
}
