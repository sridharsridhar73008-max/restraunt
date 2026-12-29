import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, QrCode } from 'lucide-react';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';

export function PhasePlaceholder({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  const { token } = useParams();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-5 py-10 text-stone-900">
      <div className="card-customer w-full max-w-md p-6 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-light text-forest">
          <QrCode className="h-7 w-7" />
        </div>
        <span className="inline-block rounded-full bg-amberx-light px-3 py-1 text-xs font-bold uppercase tracking-wider text-amberx-dark">
          {phase}
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold uppercase text-forest">
          {title}
        </h1>
        <p className="mt-2 text-sm text-stone-600">{description}</p>
        {token && (
          <p className="mt-3 rounded-xl bg-cream-muted px-3 py-2 text-xs text-stone-600">
            Table token detected: <code className="font-mono text-forest">{token}</code>
          </p>
        )}
        <p className="mt-4 text-xs text-stone-400">{DEFAULT_BRAND_NAME}</p>
        <Link to="/" className="btn-secondary mt-5 w-full">
          <ArrowLeft className="h-4 w-4" />
          Back Home
        </Link>
      </div>
    </div>
  );
}
