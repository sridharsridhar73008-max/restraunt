import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Users,
} from 'lucide-react';
import { DEFAULT_BRAND_NAME, isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Booking } from '@/types/database';

const TIME_SLOTS = [
  '12:00',
  '13:00',
  '14:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
];

interface BookableTable {
  id: string;
  table_number: number;
  label: string;
  zone: string;
  capacity: number;
  is_booked: boolean;
}

const DEMO_TABLES_BASE: Array<Omit<BookableTable, 'is_booked'>> = [
  { id: 'demo-table-1', table_number: 1, label: 'Table 1', zone: 'Window', capacity: 2 },
  { id: 'demo-table-2', table_number: 2, label: 'Table 2', zone: 'Window', capacity: 2 },
  { id: 'demo-table-3', table_number: 3, label: 'Table 3', zone: 'Window', capacity: 4 },
  { id: 'demo-table-4', table_number: 4, label: 'Table 4', zone: 'Main Dining', capacity: 4 },
  { id: 'demo-table-5', table_number: 5, label: 'Table 5', zone: 'Main Dining', capacity: 4 },
  { id: 'demo-table-6', table_number: 6, label: 'Table 6', zone: 'Main Dining', capacity: 6 },
  { id: 'demo-table-7', table_number: 7, label: 'Table 7', zone: 'Main Dining', capacity: 4 },
  { id: 'demo-table-8', table_number: 8, label: 'Table 8', zone: 'Patio', capacity: 4 },
  { id: 'demo-table-9', table_number: 9, label: 'Table 9', zone: 'Patio', capacity: 6 },
  { id: 'demo-table-10', table_number: 10, label: 'Table 10', zone: 'Patio', capacity: 2 },
  { id: 'demo-table-11', table_number: 11, label: 'Table 11', zone: 'Lounge', capacity: 6 },
  { id: 'demo-table-12', table_number: 12, label: 'Table 12', zone: 'Lounge', capacity: 8 },
];

function formatSlot(slot: string) {
  const [h, m] = slot.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr = h % 12 || 12;
  return `${hr}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function BookingPage() {
  const [searchParams] = useSearchParams();
  const initialTableParam = Number(searchParams.get('table'));
  const today = new Date().toISOString().slice(0, 10);

  const [bookingDate, setBookingDate] = useState(today);
  const [timeSlot, setTimeSlot] = useState('19:00');
  const [guestCount, setGuestCount] = useState(2);
  const [selectedTableNumber, setSelectedTableNumber] = useState<number | null>(
    Number.isInteger(initialTableParam) && initialTableParam >= 1 && initialTableParam <= 12
      ? initialTableParam
      : null,
  );
  const [tables, setTables] = useState<BookableTable[]>(
    DEMO_TABLES_BASE.map((t) => ({ ...t, is_booked: false })),
  );
  const [loadingTables, setLoadingTables] = useState(false);

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [specialRequest, setSpecialRequest] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{
    confirmation_code: string;
    booking_date: string;
    time_slot: string;
    guest_count: number;
    table_label?: string;
  } | null>(null);

  // Load live availability for selected date & time slot
  useEffect(() => {
    let active = true;
    const loadAvailability = async () => {
      setLoadingTables(true);
      try {
        if (!isSupabaseConfigured) {
          const existing = JSON.parse(
            localStorage.getItem('rqr_demo_bookings') || '[]',
          ) as Booking[];
          const bookedIds = new Set(
            existing
              .filter(
                (b) =>
                  b.booking_date === bookingDate &&
                  b.time_slot === timeSlot &&
                  ['pending', 'confirmed', 'seated'].includes(b.status),
              )
              .map((b) => b.table_id)
              .filter(Boolean),
          );
          if (active) {
            setTables(
              DEMO_TABLES_BASE.map((t) => ({
                ...t,
                is_booked: bookedIds.has(t.id),
              })),
            );
          }
          return;
        }

        const { data, error: fnErr } = await supabase.functions.invoke<{
          tables?: BookableTable[];
        }>('create-booking', {
          body: {
            action: 'availability',
            booking_date: bookingDate,
            time_slot: timeSlot,
          },
        });
        if (!fnErr && data?.tables && active) {
          setTables(data.tables);
        }
      } finally {
        if (active) setLoadingTables(false);
      }
    };
    void loadAvailability();
    return () => {
      active = false;
    };
  }, [bookingDate, timeSlot]);

  // Clear selected table if it becomes booked or too small for guest count
  useEffect(() => {
    if (selectedTableNumber === null) return;
    const match = tables.find((t) => t.table_number === selectedTableNumber);
    if (match && (match.is_booked || match.capacity < guestCount)) {
      setSelectedTableNumber(null);
    }
  }, [tables, guestCount, selectedTableNumber]);

  const freeCount = useMemo(
    () => tables.filter((t) => !t.is_booked && t.capacity >= guestCount).length,
    [tables, guestCount],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (!isSupabaseConfigured) {
        const key = 'rqr_demo_bookings';
        const existing = JSON.parse(localStorage.getItem(key) || '[]') as Booking[];
        const bookedIds = new Set(
          existing
            .filter(
              (b) =>
                b.booking_date === bookingDate &&
                b.time_slot === timeSlot &&
                ['pending', 'confirmed', 'seated'].includes(b.status),
            )
            .map((b) => b.table_id)
            .filter(Boolean),
        );

        const fitting = tables
          .filter((t) => !bookedIds.has(t.id) && t.capacity >= guestCount)
          .sort((a, b) => a.capacity - b.capacity || a.table_number - b.table_number);

        let chosen = fitting[0];
        if (selectedTableNumber !== null) {
          const requested = fitting.find((t) => t.table_number === selectedTableNumber);
          if (!requested) {
            throw new Error(
              `Table ${selectedTableNumber} is already booked or too small for ${guestCount} guests at that slot.`,
            );
          }
          chosen = requested;
        }

        if (!chosen) {
          throw new Error(
            'No tables are free for that time slot and party size. Please choose another time.',
          );
        }

        const code = Math.random().toString(36).slice(2, 8).toUpperCase();
        const row: Booking = {
          id: `demo-bk-${Date.now().toString(36)}`,
          table_id: chosen.id,
          booking_date: bookingDate,
          time_slot: timeSlot,
          guest_count: guestCount,
          guest_name: guestName.trim(),
          guest_phone: guestPhone.trim(),
          special_request: specialRequest.trim(),
          status: 'pending',
          handled_by: null,
          confirmation_code: code,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        localStorage.setItem(key, JSON.stringify([row, ...existing]));
        setConfirmed({
          confirmation_code: code,
          booking_date: bookingDate,
          time_slot: timeSlot,
          guest_count: guestCount,
          table_label: chosen.label,
        });
        return;
      }

      const { data, error: fnErr } = await supabase.functions.invoke<{
        booking?: {
          confirmation_code: string;
          booking_date: string;
          time_slot: string;
          guest_count: number;
          table_label?: string;
        };
        error?: string;
      }>('create-booking', {
        body: {
          action: 'create',
          booking_date: bookingDate,
          time_slot: timeSlot,
          guest_count: guestCount,
          guest_name: guestName,
          guest_phone: guestPhone,
          special_request: specialRequest,
          preferred_table_number: selectedTableNumber,
        },
      });

      if (fnErr || !data?.booking) {
        let detail = data?.error || fnErr?.message || 'Could not complete reservation.';
        let status: number | undefined;
        try {
          const ctx = (fnErr as { context?: Response } | null)?.context;
          if (ctx) {
            status = ctx.status;
            const json = (await ctx.json()) as { error?: string; message?: string };
            if (json?.error) detail = json.error;
            else if (json?.message) detail = json.message;
          }
        } catch {
          // keep default error text
        }
        if (status === 404 || /non-2xx/i.test(detail)) {
          detail =
            'The booking Edge Function (create-booking) is not deployed on your Supabase project yet, or the database tables are not created yet. Deploy the Supabase Edge Functions and run the SQL migrations first.';
        }
        throw new Error(detail);
      }
      setConfirmed(data.booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream px-4 py-8 text-stone-900 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <Link
          to="/"
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {DEFAULT_BRAND_NAME}
        </Link>

        {confirmed ? (
          <div className="card-customer p-7 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-10 w-10" />
            </div>
            <h1 className="mt-4 font-display text-4xl font-extrabold uppercase text-forest">
              Request Received!
            </h1>
            <p className="mt-2 text-sm text-stone-600">
              Your table request at <strong>{DEFAULT_BRAND_NAME}</strong> is saved. Our counter
              team will confirm it shortly.
            </p>

            <div className="mt-5 rounded-2xl bg-forest-light p-4 text-left text-sm text-forest">
              <div className="flex justify-between">
                <span>Confirmation Code</span>
                <span className="font-mono font-extrabold">{confirmed.confirmation_code}</span>
              </div>
              <div className="mt-1.5 flex justify-between">
                <span>Date &amp; Time</span>
                <span className="font-bold">
                  {confirmed.booking_date} · {formatSlot(confirmed.time_slot)}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between">
                <span>Party Size</span>
                <span className="font-bold">{confirmed.guest_count} guests</span>
              </div>
              {confirmed.table_label && (
                <div className="mt-1.5 flex justify-between">
                  <span>Reserved Table</span>
                  <span className="font-bold">{confirmed.table_label}</span>
                </div>
              )}
            </div>

            <Link to="/" className="btn-primary mt-6 w-full">
              Back Home
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card-customer space-y-5 p-6">
            <div>
              <span className="inline-block rounded-full bg-amberx-light px-3 py-1 text-xs font-bold uppercase tracking-wider text-amberx-dark">
                Reserve Ahead
              </span>
              <h1 className="mt-2 font-display text-4xl font-extrabold uppercase leading-none text-forest">
                Book a Table
              </h1>
              <p className="mt-1 text-sm text-stone-500">
                Choose your preferred table (Table 1–12) or let us auto-assign the best fit.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-stone-600">
                  <CalendarDays className="h-4 w-4 text-forest" />
                  Date
                </label>
                <input
                  type="date"
                  min={today}
                  required
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="min-h-[48px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm text-stone-900"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase text-stone-600">
                  <Users className="h-4 w-4 text-forest" />
                  Guests
                </label>
                <select
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value))}
                  className="min-h-[48px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm font-semibold text-stone-900"
                >
                  {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} Guest{n > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase text-stone-600">
                <Clock className="h-4 w-4 text-forest" />
                Time Slot
              </label>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {TIME_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setTimeSlot(slot)}
                    className={`min-h-[44px] rounded-xl border text-xs font-bold transition ${
                      timeSlot === slot
                        ? 'border-forest bg-forest text-white'
                        : 'border-cream-border bg-white text-stone-700 hover:bg-cream-muted'
                    }`}
                  >
                    {formatSlot(slot)}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Table Picker (Table 1 - Table 12) */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-stone-600">
                  <MapPin className="h-4 w-4 text-forest" />
                  Pick Your Table
                </label>
                <span className="text-[11px] font-bold text-emerald-700">
                  {loadingTables ? 'Checking…' : `${freeCount} available`}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTableNumber(null)}
                className={`mb-2.5 flex min-h-[40px] w-full items-center justify-between rounded-xl border px-3.5 text-xs font-bold transition ${
                  selectedTableNumber === null
                    ? 'border-forest bg-forest-light text-forest'
                    : 'border-cream-border bg-white text-stone-600'
                }`}
              >
                <span>Auto-assign best available table</span>
                {selectedTableNumber === null && <CheckCircle2 className="h-4 w-4" />}
              </button>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {tables.map((t) => {
                  const tooSmall = t.capacity < guestCount;
                  const disabled = t.is_booked || tooSmall;
                  const isSelected = selectedTableNumber === t.table_number;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setSelectedTableNumber(t.table_number)}
                      className={`flex min-h-[62px] flex-col items-center justify-center rounded-xl border p-2 text-center transition ${
                        isSelected
                          ? 'border-amberx bg-amberx text-white shadow'
                          : disabled
                            ? 'cursor-not-allowed border-cream-border bg-cream-muted/70 text-stone-400 line-through'
                            : 'border-cream-border bg-white text-forest hover:border-forest'
                      }`}
                    >
                      <span className="font-display text-lg font-extrabold leading-none">
                        T{t.table_number}
                      </span>
                      <span
                        className={`mt-1 text-[10px] font-semibold ${
                          isSelected ? 'text-amber-50' : disabled ? 'text-stone-400' : 'text-stone-500'
                        }`}
                      >
                        {t.is_booked ? 'Booked' : tooSmall ? `Max ${t.capacity}` : `${t.capacity}p · ${t.zone}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Full name"
                  className="min-h-[48px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="+91 98xxx xxxxx"
                  className="min-h-[48px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-stone-600">
                Special Request (optional)
              </label>
              <input
                type="text"
                maxLength={250}
                value={specialRequest}
                onChange={(e) => setSpecialRequest(e.target.value)}
                placeholder="Birthday, high chair, window seat…"
                className="min-h-[48px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || freeCount === 0}
              className="btn-amber w-full text-base"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Booking…
                </>
              ) : selectedTableNumber ? (
                `Book Table ${selectedTableNumber}`
              ) : (
                'Confirm Booking Request'
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
