import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, Star } from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Review } from '@/types/database';

export function CustomerReviewPage() {
  const { qrToken, table, restaurant, session } = useTableSession();
  const [rating, setRating] = useState(5);
  const [guestName, setGuestName] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const googleUrl = restaurant?.google_review_url?.trim();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (!isSupabaseConfigured) {
        const key = 'rqr_demo_reviews';
        const existing = JSON.parse(localStorage.getItem(key) || '[]') as Review[];
        existing.unshift({
          id: `demo-rev-${Date.now().toString(36)}`,
          session_id: session?.id ?? null,
          table_id: table?.id ?? null,
          rating,
          comment: comment.trim(),
          guest_name: guestName.trim(),
          created_at: new Date().toISOString(),
        });
        localStorage.setItem(key, JSON.stringify(existing));
        setSubmitted(true);
        return;
      }

      const { data, error: fnErr } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>(
        'submit-review',
        {
          body: {
            qr_token: qrToken,
            session_id: session?.id ?? null,
            rating,
            comment: comment.trim(),
            guest_name: guestName.trim(),
          },
        },
      );
      if (fnErr || data?.error) throw new Error(data?.error || fnErr?.message || 'Could not submit review.');
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="px-4 pb-10 pt-4">
      <header className="flex items-center gap-3">
        <Link
          to={`/t/${qrToken}`}
          aria-label="Back home"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-cream-border bg-white text-forest"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
            {table?.label ?? 'Table'} · Feedback
          </p>
          <h1 className="font-display text-3xl font-extrabold uppercase leading-none text-forest">
            Leave a Review
          </h1>
        </div>
      </header>

      {submitted ? (
        <div className="card-customer mt-6 p-7 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
          <h2 className="mt-3 font-display text-3xl font-extrabold uppercase text-forest">
            Thank You!
          </h2>
          <p className="mt-2 text-sm text-stone-600">
            We really appreciate your {rating}-star feedback for {restaurant?.name}.
          </p>

          {googleUrl && (
            <a
              href={googleUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-amber mt-6 w-full"
            >
              <ExternalLink className="h-5 w-5" />
              Also Share on Google Reviews
            </a>
          )}

          <Link to={`/t/${qrToken}`} className="btn-secondary mt-3 w-full">
            Back to Table Home
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="card-customer mt-5 space-y-5 p-6">
          <div>
            <p className="text-center text-sm font-semibold text-stone-600">
              How was your experience at <strong>{restaurant?.name}</strong>?
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                  className="p-1 transition active:scale-90"
                >
                  <Star
                    className={`h-11 w-11 ${
                      star <= rating
                        ? 'fill-amberx text-amberx'
                        : 'text-stone-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <p className="mt-1 text-center text-xs font-bold text-amberx-dark">
              {rating === 5
                ? 'Loved it!'
                : rating === 4
                  ? 'Really good'
                  : rating === 3
                    ? 'Good'
                    : rating === 2
                      ? 'Could be better'
                      : 'Tell us what went wrong'}
            </p>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </p>
          )}

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-stone-500">
              Your Name (optional)
            </label>
            <input
              type="text"
              maxLength={80}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="e.g. Priya"
              className="min-h-[46px] w-full rounded-2xl border border-cream-border bg-white px-4 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-stone-500">
              Comment
            </label>
            <textarea
              rows={4}
              maxLength={600}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Favourite dish, service shoutout, or suggestions…"
              className="w-full rounded-2xl border border-cream-border bg-white p-4 text-sm"
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Submit Review'}
          </button>

          {googleUrl && (
            <a
              href={googleUrl}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary w-full"
            >
              <ExternalLink className="h-4 w-4 text-amberx-dark" />
              Post on Google Reviews
            </a>
          )}
        </form>
      )}
    </div>
  );
}
