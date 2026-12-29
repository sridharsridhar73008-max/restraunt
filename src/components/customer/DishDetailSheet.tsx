import { useEffect, useState } from 'react';
import { Clock, Flame, Minus, Plus, X } from 'lucide-react';
import { formatINR } from '@/lib/format';
import type { MenuItem } from '@/types/database';

interface DishDetailSheetProps {
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (item: MenuItem, quantity: number, notes: string) => void;
}

export function DishDetailSheet({ item, onClose, onAdd }: DishDetailSheetProps) {
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    setQuantity(1);
    setNotes('');
  }, [item?.id]);

  if (!item) return null;

  const handleConfirm = () => {
    onAdd(item, quantity, notes);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-t-3xl bg-cream shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative h-56 w-full bg-cream-muted">
          {item.image_url && (
            <img
              src={item.image_url}
              alt={item.name}
              className="h-full w-full object-cover"
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-stone-800 shadow"
          >
            <X className="h-5 w-5" />
          </button>
          <span
            className={`absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow ${
              item.is_veg
                ? 'bg-emerald-700 text-white'
                : 'bg-red-700 text-white'
            }`}
          >
            {item.is_veg ? 'VEG' : 'NON-VEG'}
          </span>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-3xl font-extrabold uppercase leading-tight text-forest">
              {item.name}
            </h2>
            <p className="shrink-0 font-display text-2xl font-bold text-amberx-dark">
              {formatINR(item.price_paise)}
            </p>
          </div>

          <p className="mt-2 text-sm leading-relaxed text-stone-600">{item.description}</p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-stone-600">
            <span className="inline-flex items-center gap-1 rounded-full bg-cream-muted px-3 py-1">
              <Clock className="h-3.5 w-3.5 text-forest" />
              ~{item.prep_time_mins} mins
            </span>
            {item.spice_level > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amberx-light px-3 py-1 text-amberx-dark">
                <Flame className="h-3.5 w-3.5" />
                {item.spice_level === 1
                  ? 'Mild'
                  : item.spice_level === 2
                    ? 'Medium Spice'
                    : 'Spicy'}
              </span>
            )}
            {item.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-cream-border bg-white px-2.5 py-1 capitalize text-stone-500"
              >
                {tag}
              </span>
            ))}
          </div>

          <div className="mt-5">
            <label
              htmlFor="dish-notes"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-stone-600"
            >
              Special instructions (optional)
            </label>
            <input
              id="dish-notes"
              type="text"
              maxLength={200}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder='e.g. "no onions", "less spicy", "extra chutney"'
              className="min-h-[48px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm text-stone-900 placeholder-stone-400 focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
            />
          </div>

          <div className="mt-5 flex items-center gap-3">
            <div className="flex items-center rounded-2xl border border-cream-border bg-white p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-forest hover:bg-cream-muted"
              >
                <Minus className="h-5 w-5" />
              </button>
              <span className="w-8 text-center text-base font-bold text-stone-900">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                aria-label="Increase quantity"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-forest hover:bg-cream-muted"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              disabled={!item.is_available}
              onClick={handleConfirm}
              className="btn-primary flex-1"
            >
              {item.is_available
                ? `Add · ${formatINR(item.price_paise * quantity)}`
                : 'Sold Out'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
