import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CalendarRange,
  Download,
  IndianRupee,
  Loader2,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  DATE_RANGE_OPTIONS,
  getRangeStartIso,
  type DateRangeKey,
} from '@/lib/dateRange';
import {
  deleteQuizQuestion,
  deleteReview,
  fetchAdminBookings,
  fetchAdminQuizAndQuestions,
  fetchAdminReviews,
  fetchSalesReport,
  saveQuizQuestion,
  updateBookingStatus,
} from '@/lib/adminApi';
import { formatINR } from '@/lib/format';
import type {
  Booking,
  Payment,
  Quiz,
  QuizQuestionAdmin,
  Review,
} from '@/types/database';

export function QuizAdminTab() {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [questions, setQuestions] = useState<QuizQuestionAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [opts, setOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<0 | 1 | 2 | 3>(0);

  const load = useCallback(async () => {
    const res = await fetchAdminQuizAndQuestions();
    setQuiz(res.quiz);
    setQuestions(res.questions);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!quiz || !prompt.trim() || opts.some((o) => !o.trim())) return;
    await saveQuizQuestion({
      quiz_id: quiz.id,
      prompt: prompt.trim(),
      options: opts.map((o) => o.trim()) as [string, string, string, string],
      correct_index: correctIndex,
      explanation: '',
      sort_order: questions.length + 1,
      is_active: true,
    });
    setPrompt('');
    setOpts(['', '', '', '']);
    setCorrectIndex(0);
    await load();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-14 text-stone-400">
        <Loader2 className="h-5 w-5 animate-spin text-amberx" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="card-staff space-y-3 p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase text-white">
          Add Trivia Question ({quiz?.title ?? 'Quiz'})
        </h2>
        <input
          type="text"
          required
          placeholder="Question prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
        />
        <div className="grid gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="radio"
                name="correct"
                checked={correctIndex === idx}
                onChange={() => setCorrectIndex(idx as 0 | 1 | 2 | 3)}
                aria-label={`Mark option ${idx + 1} correct`}
              />
              <input
                type="text"
                required
                placeholder={`Option ${idx + 1}`}
                value={opts[idx]}
                onChange={(e) => {
                  const next = [...opts] as [string, string, string, string];
                  next[idx] = e.target.value;
                  setOpts(next);
                }}
                className="min-h-[42px] flex-1 rounded-xl border border-staff-border bg-staff-bg px-3 text-sm text-white"
              />
            </div>
          ))}
        </div>
        <p className="text-xs text-stone-400">
          Select the radio button next to the correct answer (never exposed to customer browsers).
        </p>
        <button type="submit" className="btn-amber">
          <Plus className="h-4 w-4" />
          Add Question
        </button>
      </form>

      <div className="space-y-3">
        {questions.map((q, i) => (
          <div key={q.id} className="card-staff flex items-start justify-between gap-3 p-4">
            <div>
              <p className="font-bold text-white">
                {i + 1}. {q.prompt}
              </p>
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {q.options.map((opt, idx) => (
                  <span
                    key={idx}
                    className={`rounded-full px-2.5 py-0.5 ${
                      idx === q.correct_index
                        ? 'bg-emerald-700 font-bold text-white'
                        : 'bg-staff-bg text-stone-400'
                    }`}
                  >
                    {opt}
                  </span>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await deleteQuizQuestion(q.id);
                await load();
              }}
              className="rounded-lg border border-red-500/30 p-2 text-red-300 hover:bg-red-950/60"
              aria-label="Delete question"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReviewsAndBookingsTab() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [r, b] = await Promise.all([fetchAdminReviews(), fetchAdminBookings()]);
    setReviews(r);
    setBookings(b);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return '—';
    return (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1);
  }, [reviews]);

  if (loading) {
    return (
      <div className="flex justify-center py-14 text-stone-400">
        <Loader2 className="h-5 w-5 animate-spin text-amberx" />
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Bookings */}
      <section className="card-staff p-5">
        <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-white">
          <CalendarClock className="h-5 w-5 text-amberx" />
          Bookings ({bookings.length})
        </h2>
        {bookings.length === 0 ? (
          <p className="mt-4 text-sm text-stone-400">No bookings yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-staff-border bg-staff-bg p-3.5 text-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold text-white">
                    {b.guest_name} ({b.guest_count}p)
                  </p>
                  <span className="rounded-full bg-amberx/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-300">
                    {b.status}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-stone-400">
                  {b.booking_date} · {b.time_slot} · {b.guest_phone} · #{b.confirmation_code}
                </p>
                {b.status === 'pending' && (
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateBookingStatus(b.id, 'confirmed');
                        await load();
                      }}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateBookingStatus(b.id, 'cancelled');
                        await load();
                      }}
                      className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-bold text-red-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reviews */}
      <section className="card-staff p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-white">
            <Star className="h-5 w-5 text-amberx" />
            Reviews ({reviews.length})
          </h2>
          <span className="rounded-full bg-amberx px-3 py-1 text-xs font-extrabold text-white">
            Avg {avgRating} ★
          </span>
        </div>
        {reviews.length === 0 ? (
          <p className="mt-4 text-sm text-stone-400">
            Customer reviews submitted from tables will show here.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {reviews.map((r) => (
              <div
                key={r.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-staff-border bg-staff-bg p-3.5 text-sm"
              >
                <div>
                  <p className="font-bold text-amberx">
                    {'★'.repeat(r.rating)}
                    {'☆'.repeat(5 - r.rating)}
                  </p>
                  {r.comment && <p className="mt-1 text-stone-200">{r.comment}</p>}
                  <p className="mt-1 text-xs text-stone-500">
                    {r.guest_name || 'Guest'} · {new Date(r.created_at).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteReview(r.id);
                    await load();
                  }}
                  className="rounded-lg p-1.5 text-stone-500 hover:text-red-400"
                  aria-label="Delete review"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function SalesReportTab() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [dateRange, setDateRange] = useState<DateRangeKey>('1d');
  const [modeFilter, setModeFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchSalesReport(getRangeStartIso(dateRange))
      .then(setPayments)
      .finally(() => setLoading(false));
  }, [dateRange]);

  const activeRangeLabel =
    DATE_RANGE_OPTIONS.find((o) => o.key === dateRange)?.label ?? '1 Day';

  const visiblePayments = useMemo(() => {
    if (modeFilter === 'online') return payments.filter((p) => p.provider === 'razorpay');
    if (modeFilter === 'offline') return payments.filter((p) => p.provider !== 'razorpay');
    return payments;
  }, [payments, modeFilter]);

  const summary = useMemo(() => {
    const total = visiblePayments.reduce((s, p) => s + p.amount_paise, 0);
    const onlineTotal = payments
      .filter((p) => p.provider === 'razorpay')
      .reduce((s, p) => s + p.amount_paise, 0);
    const offlineTotal = payments
      .filter((p) => p.provider !== 'razorpay')
      .reduce((s, p) => s + p.amount_paise, 0);
    const byProvider = new Map<string, number>();
    for (const p of visiblePayments) {
      byProvider.set(p.provider, (byProvider.get(p.provider) ?? 0) + p.amount_paise);
    }
    return {
      total,
      onlineTotal,
      offlineTotal,
      count: visiblePayments.length,
      avg: visiblePayments.length > 0 ? Math.round(total / visiblePayments.length) : 0,
      byProvider: [...byProvider.entries()],
    };
  }, [payments, visiblePayments]);

  const exportCsv = () => {
    const header = 'id,verified_at,mode,provider,method,amount_inr,razorpay_payment_id\n';
    const rows = visiblePayments
      .map(
        (p) =>
          `${p.id},${p.verified_at ?? p.created_at},${p.provider === 'razorpay' ? 'online' : 'offline'},${p.provider},${p.method ?? ''},${(p.amount_paise / 100).toFixed(2)},${p.razorpay_payment_id ?? ''}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-report-${dateRange}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-14 text-stone-400">
        <Loader2 className="h-5 w-5 animate-spin text-amberx" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Date Range Filter: 1 Day, 2 Days, 3 Days, 1 Week, 1 Month, 1 Year */}
      <div className="card-staff flex flex-wrap items-center gap-2 p-3.5">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amberx">
          <CalendarRange className="h-4 w-4" />
          Period:
        </span>
        {DATE_RANGE_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setDateRange(opt.key)}
            className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold uppercase transition ${
              dateRange === opt.key
                ? 'bg-amberx text-white'
                : 'border border-staff-border bg-staff-bg text-stone-300 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card-staff border-emerald-600/50 bg-emerald-950/30 p-5">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-300">
            <IndianRupee className="h-4 w-4" />
            Verified Revenue ({activeRangeLabel})
          </p>
          <p className="mt-2 font-display text-5xl font-extrabold text-white">
            {formatINR(summary.total)}
          </p>
        </div>
        <div className="card-staff p-5">
          <p className="text-xs font-bold uppercase text-stone-400">Verified Payments</p>
          <p className="mt-2 font-display text-5xl font-extrabold text-white">{summary.count}</p>
        </div>
        <div className="card-staff p-5">
          <p className="text-xs font-bold uppercase text-stone-400">Avg Ticket</p>
          <p className="mt-2 font-display text-5xl font-extrabold text-amberx">
            {formatINR(summary.avg)}
          </p>
        </div>
      </div>

      <div className="card-staff p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-2 font-display text-2xl font-extrabold uppercase text-white">
              Payment Breakdown
            </h2>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'online', label: `Online (${formatINR(summary.onlineTotal)})` },
                { id: 'offline', label: `Offline (${formatINR(summary.offlineTotal)})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-extrabold uppercase transition ${
                  modeFilter === tab.id
                    ? 'bg-amberx text-white'
                    : 'border border-staff-border bg-staff-bg text-stone-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={visiblePayments.length === 0}
            onClick={exportCsv}
            className="btn-amber"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {summary.byProvider.map(([provider, amt]) => (
            <span
              key={provider}
              className="rounded-full bg-forest px-3.5 py-1.5 text-xs font-bold uppercase text-emerald-100"
            >
              {provider}: {formatINR(amt)}
            </span>
          ))}
        </div>

        {visiblePayments.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-400">
            No {modeFilter === 'all' ? '' : `${modeFilter} `}verified payments yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-staff-border text-xs uppercase text-stone-400">
                <tr>
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Mode</th>
                  <th className="py-2 pr-4">Provider</th>
                  <th className="py-2 pr-4">Reference</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-staff-border/60">
                {visiblePayments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 text-xs text-stone-300">
                      {new Date(p.verified_at ?? p.created_at).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          p.provider === 'razorpay'
                            ? 'bg-sky-900/70 text-sky-200'
                            : 'bg-amber-900/60 text-amber-200'
                        }`}
                      >
                        {p.provider === 'razorpay' ? 'Online' : 'Offline'}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-semibold uppercase text-emerald-300">
                      {p.provider}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-stone-400">
                      {p.razorpay_payment_id ?? 'counter/cash'}
                    </td>
                    <td className="py-2.5 text-right font-extrabold text-white">
                      {formatINR(p.amount_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
