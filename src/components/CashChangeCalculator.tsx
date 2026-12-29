import { useMemo, useState } from 'react';
import { Banknote, RotateCcw } from 'lucide-react';
import { formatINR } from '@/lib/format';

interface CashChangeCalculatorProps {
  amountDuePaise: number;
  variant?: 'light' | 'dark';
  title?: string;
}

const STANDARD_NOTES_INR = [200, 500, 1000, 2000];

export function CashChangeCalculator({
  amountDuePaise,
  variant = 'light',
  title = 'Cash Change Calculator',
}: CashChangeCalculatorProps) {
  const [cashInput, setCashInput] = useState('');

  const dueInr = Math.max(0, amountDuePaise / 100);
  const tenderedPaise = useMemo(() => {
    const cleaned = cashInput.replace(/[^0-9.]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Math.round(parsed * 100);
  }, [cashInput]);

  const quickNotes = useMemo(() => {
    const notes = new Set<number>();
    const ceilExact = Math.ceil(dueInr);
    if (ceilExact > 0) notes.add(ceilExact);

    for (const n of STANDARD_NOTES_INR) {
      if (n >= dueInr) notes.add(n);
    }

    // Add rounded-up ₹500 step if the bill exceeds ₹2000
    if (dueInr > 2000) {
      notes.add(Math.ceil(dueInr / 500) * 500);
      notes.add(Math.ceil(dueInr / 1000) * 1000);
    }

    return [...notes].sort((a, b) => a - b).slice(0, 4);
  }, [dueInr]);

  if (amountDuePaise <= 0) return null;

  const diffPaise = tenderedPaise === null ? null : tenderedPaise - amountDuePaise;
  const isDark = variant === 'dark';

  return (
    <div
      className={`rounded-2xl border p-4 ${
        isDark
          ? 'border-staff-border bg-staff-bg text-stone-100'
          : 'border-[#E8D5E4] bg-white text-[#1A1719] shadow-card'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={`flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider ${
            isDark ? 'text-amberx' : 'text-[#9B6A8E]'
          }`}
        >
          <Banknote className="h-4 w-4" />
          {title}
        </p>
        {cashInput && (
          <button
            type="button"
            onClick={() => setCashInput('')}
            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
              isDark ? 'text-stone-400 hover:text-white' : 'text-[#6B5D66] hover:text-[#1A1719]'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {/* Quick INR Note Chips */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {quickNotes.map((note, idx) => {
          const isExact = idx === 0 && note === Math.ceil(dueInr);
          const selected = cashInput === String(note);
          return (
            <button
              key={note}
              type="button"
              onClick={() => setCashInput(String(note))}
              className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold transition active:scale-95 ${
                selected
                  ? 'bg-[#9B6A8E] text-white shadow-sm'
                  : isDark
                    ? 'border border-staff-border bg-staff-card text-stone-200 hover:border-amberx'
                    : 'border border-[#E8D5E4] bg-[#FCF7FA] text-[#1A1719] hover:bg-[#F6EBF3]'
              }`}
            >
              {isExact ? `Exact ₹${note}` : `₹${note}`}
            </button>
          );
        })}
      </div>

      {/* Custom Cash Input */}
      <div className="mt-3">
        <label
          className={`mb-1 block text-[11px] font-semibold uppercase tracking-wider ${
            isDark ? 'text-stone-400' : 'text-[#6B5D66]'
          }`}
        >
          Cash Given (INR)
        </label>
        <div className="relative">
          <span
            className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-bold ${
              isDark ? 'text-stone-400' : 'text-[#6B5D66]'
            }`}
          >
            ₹
          </span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={cashInput}
            onChange={(e) => setCashInput(e.target.value)}
            placeholder={Math.ceil(dueInr / 100) * 100 >= dueInr ? String(Math.ceil(dueInr / 100) * 100) : String(Math.ceil(dueInr))}
            className={`min-h-[46px] w-full rounded-xl border pl-8 pr-3 text-base font-bold focus:outline-none focus:ring-2 ${
              isDark
                ? 'border-staff-border bg-staff-card text-white placeholder-stone-500 focus:border-amberx focus:ring-amberx/30'
                : 'border-[#E8D5E4] bg-[#FCF7FA] text-[#1A1719] placeholder-[#9B8E97] focus:border-[#9B6A8E] focus:ring-[#C89EC0]/30'
            }`}
          />
        </div>
      </div>

      {/* Result Banner */}
      {diffPaise !== null && (
        <div
          className={`mt-3 flex items-center justify-between rounded-xl px-3.5 py-2.5 ${
            diffPaise >= 0
              ? isDark
                ? 'bg-emerald-950/70 text-emerald-300'
                : 'bg-emerald-50 text-emerald-800'
              : isDark
                ? 'bg-red-950/60 text-red-300'
                : 'bg-red-50 text-red-700'
          }`}
        >
          <span className="text-xs font-bold uppercase tracking-wider">
            {diffPaise >= 0 ? 'Change to Return' : 'Short By'}
          </span>
          <span className="font-display text-3xl font-extrabold leading-none">
            {formatINR(Math.abs(diffPaise))}
          </span>
        </div>
      )}
    </div>
  );
}
