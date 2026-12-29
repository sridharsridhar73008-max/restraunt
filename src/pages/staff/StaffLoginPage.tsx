import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Loader2, Lock, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { defaultRouteForRole } from '@/lib/format';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';
import type { StaffRole } from '@/types/database';

export function StaffLoginPage() {
  const { signIn, signInPreviewRole, profile, configured, error: authError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (profile) {
    return <Navigate to={from || defaultRouteForRole(profile.role)} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const { error } = await signIn(email, password);
    setSubmitting(false);
    if (error) {
      setFormError(error);
      return;
    }
    navigate(from || '/staff', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-staff-bg px-4 py-10 text-stone-100">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-stone-400 transition hover:text-amberx"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Restaurant Home
        </Link>

        <div className="card-staff p-7 sm:p-8">
          <div className="mb-6 flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest text-amberx">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-amberx">
                {DEFAULT_BRAND_NAME}
              </p>
              <h1 className="font-display text-3xl font-bold uppercase leading-none text-white">
                Staff Sign In
              </h1>
            </div>
          </div>

          {!configured && (
            <div className="mb-5 rounded-xl border border-amberx/40 bg-amberx/10 p-3.5 text-sm text-amber-200">
              <p className="font-semibold">Supabase Not Connected Yet</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-100/90">
                Copy <code className="rounded bg-black/30 px-1">.env.example</code> to{' '}
                <code className="rounded bg-black/30 px-1">.env</code>, add{' '}
                <code className="rounded bg-black/30 px-1">VITE_SUPABASE_URL</code> and{' '}
                <code className="rounded bg-black/30 px-1">VITE_SUPABASE_ANON_KEY</code>,
                then restart Vite.
              </p>
            </div>
          )}

          {(formError || authError) && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{formError || authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="staff-email"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-300"
              >
                Staff Email
              </label>
              <input
                id="staff-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@yourrestaurant.com"
                className="min-h-[50px] w-full rounded-xl border border-staff-border bg-staff-bg px-4 text-base text-white placeholder-stone-500 focus:border-amberx focus:outline-none focus:ring-2 focus:ring-amberx/30"
              />
            </div>

            <div>
              <label
                htmlFor="staff-password"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-stone-300"
              >
                Password
              </label>
              <input
                id="staff-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-[50px] w-full rounded-xl border border-staff-border bg-staff-bg px-4 text-base text-white placeholder-stone-500 focus:border-amberx focus:outline-none focus:ring-2 focus:ring-amberx/30"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-amber mt-2 w-full text-base"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Signing In…
                </>
              ) : (
                <>
                  <Lock className="h-5 w-5" />
                  Sign In to Staff Portal
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-stone-400">
            Role access is enforced by Postgres RLS via{' '}
            <code className="text-stone-300">staff_profiles</code> (admin, counter, kitchen, waiter).
          </p>

          {!configured && (
            <div className="mt-5 border-t border-staff-border pt-5">
              <p className="mb-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-amberx">
                Local Preview Quick Login (no Supabase connected)
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['counter', 'kitchen', 'waiter', 'admin'] as StaffRole[]).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => {
                      signInPreviewRole(role);
                      navigate(defaultRouteForRole(role), { replace: true });
                    }}
                    className="min-h-[42px] rounded-xl border border-staff-border bg-staff-bg px-3 text-sm font-bold capitalize text-stone-200 transition hover:border-amberx hover:text-white"
                  >
                    Enter as {role}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
