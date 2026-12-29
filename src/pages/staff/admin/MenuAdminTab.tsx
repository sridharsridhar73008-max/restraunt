import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ImagePlus, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  deleteMenuItem,
  fetchAdminCategories,
  fetchAdminMenuItems,
  uploadDishPhoto,
  upsertCategory,
  upsertMenuItem,
} from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import type { Category, MenuItem } from '@/types/database';

export function MenuAdminTab() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [newCatName, setNewCatName] = useState('');
  const [editing, setEditing] = useState<Partial<MenuItem> | null>(null);
  const [priceInr, setPriceInr] = useState('199');

  const load = useCallback(async () => {
    try {
      const [c, m] = await Promise.all([fetchAdminCategories(), fetchAdminMenuItems()]);
      setCategories(c);
      setItems(m);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load menu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await upsertCategory({ name: newCatName.trim(), sort_order: categories.length + 1 });
      setNewCatName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category.');
    }
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || !editing) return;
    setUploading(true);
    setError(null);
    try {
      const url = await uploadDishPhoto(file);
      setEditing((prev) => ({ ...prev, image_url: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing?.name?.trim() || !editing.category_id) return;
    const paise = Math.round(Number(priceInr) * 100);
    if (!Number.isFinite(paise) || paise < 0) {
      setError('Enter a valid price in INR.');
      return;
    }
    try {
      await upsertMenuItem({
        ...editing,
        name: editing.name.trim(),
        category_id: editing.category_id,
        price_paise: paise,
      });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save dish.');
    }
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    await upsertMenuItem({ ...item, is_available: !item.is_available });
    await load();
  };

  const handleDelete = async (item: MenuItem) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    await deleteMenuItem(item.id);
    await load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-stone-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amberx" />
        Loading menu &amp; categories…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Categories Strip */}
      <section className="card-staff p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase text-white">
          Categories ({categories.length})
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {categories.map((cat) => (
            <span
              key={cat.id}
              className="rounded-full border border-staff-border bg-staff-bg px-3.5 py-1.5 text-xs font-bold text-stone-200"
            >
              {cat.name}
            </span>
          ))}
        </div>
        <form onSubmit={handleAddCategory} className="mt-4 flex flex-wrap gap-2">
          <input
            type="text"
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            placeholder="New category name (e.g. Tandoor Specials)"
            className="min-h-[44px] flex-1 rounded-xl border border-staff-border bg-staff-bg px-4 text-sm text-white placeholder-stone-500 focus:border-amberx focus:outline-none"
          />
          <button type="submit" className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Category
          </button>
        </form>
      </section>

      {/* Dishes Header + Editor */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-extrabold uppercase text-white">
          Menu Items ({items.length})
        </h2>
        <button
          type="button"
          onClick={() => {
            setPriceInr('199');
            setEditing({
              category_id: categories[0]?.id ?? '',
              name: '',
              description: '',
              is_veg: true,
              spice_level: 1,
              is_popular: false,
              is_available: true,
              prep_time_mins: 15,
              image_url: '/images/north-indian.jpg',
            });
          }}
          className="btn-amber"
        >
          <Plus className="h-5 w-5" />
          Add Dish
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSaveItem} className="card-staff space-y-4 border-amberx/60 p-5">
          <h3 className="font-display text-2xl font-bold uppercase text-amberx">
            {editing.id ? 'Edit Dish' : 'New Dish'}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              placeholder="Dish name"
              value={editing.name ?? ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="min-h-[44px] rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
            />
            <select
              required
              value={editing.category_id ?? ''}
              onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}
              className="min-h-[44px] rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0"
              step="1"
              required
              placeholder="Price in INR (e.g. 249)"
              value={priceInr}
              onChange={(e) => setPriceInr(e.target.value)}
              className="min-h-[44px] rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
            />
            <input
              type="number"
              min="1"
              max="180"
              placeholder="Prep time (mins)"
              value={editing.prep_time_mins ?? 15}
              onChange={(e) =>
                setEditing({ ...editing, prep_time_mins: Number(e.target.value) || 15 })
              }
              className="min-h-[44px] rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
            />
          </div>

          <textarea
            rows={2}
            placeholder="Dish description"
            value={editing.description ?? ''}
            onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            className="w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 py-2.5 text-sm text-white"
          />

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-staff-border bg-staff-bg px-4 text-sm font-semibold text-stone-200 hover:border-amberx">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4 text-amberx" />
              )}
              <span>{uploading ? 'Uploading…' : 'Upload Photo to Storage'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
              />
            </label>
            <input
              type="text"
              placeholder="Or paste image URL"
              value={editing.image_url ?? ''}
              onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
              className="min-h-[44px] flex-1 rounded-xl border border-staff-border bg-staff-bg px-3.5 text-xs text-stone-200"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-stone-200">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.is_veg ?? true}
                onChange={(e) => setEditing({ ...editing, is_veg: e.target.checked })}
              />
              Vegetarian
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.is_popular ?? false}
                onChange={(e) => setEditing({ ...editing, is_popular: e.target.checked })}
              />
              Popular
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.is_available ?? true}
                onChange={(e) => setEditing({ ...editing, is_available: e.target.checked })}
              />
              Available
            </label>
          </div>

          <div className="flex gap-2">
            <button type="submit" className="btn-amber">
              Save Dish
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="min-h-[48px] rounded-2xl border border-staff-border px-5 text-sm font-bold text-stone-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Dishes Grid */}
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const catName = categories.find((c) => c.id === item.category_id)?.name ?? '—';
          return (
            <div key={item.id} className="card-staff flex items-center gap-3.5 p-3.5">
              {item.image_url && (
                <img
                  src={item.image_url}
                  alt={item.name}
                  className="h-20 w-20 shrink-0 rounded-xl object-cover"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="truncate font-bold text-white">{item.name}</p>
                    <p className="text-xs text-stone-400">
                      {catName} · {formatINR(item.price_paise)}
                      {item.is_popular ? ' · ★ Popular' : ''}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleAvailable(item)}
                    className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase ${
                      item.is_available
                        ? 'bg-emerald-700 text-white'
                        : 'bg-red-900/70 text-red-200'
                    }`}
                  >
                    {item.is_available ? 'Available' : 'Sold Out'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPriceInr(String(item.price_paise / 100));
                      setEditing(item);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-staff-border px-2.5 py-1 text-xs font-semibold text-stone-200 hover:border-amberx"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 px-2.5 py-1 text-xs font-semibold text-red-300 hover:bg-red-950/60"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
