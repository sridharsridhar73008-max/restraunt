import { Outlet, useParams, Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2, QrCode, RefreshCw } from 'lucide-react';
import { TableSessionProvider, useTableSession } from '@/contexts/TableSessionContext';

function CustomerGuard() {
  const {
    loading,
    error,
    sessionClosed,
    isPreviewMode,
    table,
    startNewSessionAfterClose,
  } = useTableSession();

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FCF7FA] px-6 text-center text-[#1A1719]">
        <Loader2 className="h-9 w-9 animate-spin text-[#9B6A8E]" />
        <p className="mt-3 font-serif text-2xl font-semibold text-[#9B6A8E]">
          Opening Your Table…
        </p>
        <p className="mt-1 text-sm text-[#5F545B]">Connecting to your shared table tab.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FCF7FA] px-5 py-10 text-[#1A1719]">
        <div className="card-customer w-full max-w-sm p-6 text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-[#9B6A8E]" />
          <h1 className="mt-3 font-serif text-3xl font-semibold text-[#1A1719]">
            Invalid Table Link
          </h1>
          <p className="mt-2 text-sm text-[#5F545B]">{error}</p>
          <Link to="/" className="btn-leaf-dark mt-6 w-full">
            Go Home
          </Link>
        </div>
      </div>
    );
  }

  if (sessionClosed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#FCF7FA] px-5 py-10 text-[#1A1719]">
        <div className="card-customer w-full max-w-sm p-7 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F6EBF3] text-[#9B6A8E]">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-serif text-3xl font-semibold text-[#1A1719]">
            This Tab Is Closed
          </h1>
          <p className="mt-2 text-sm text-[#5F545B]">
            Thanks for dining at {table?.label ?? 'our table'}! For security, this old session
            has ended and cannot add items to a new guest&apos;s bill.
          </p>
          <button
            type="button"
            onClick={() => void startNewSessionAfterClose()}
            className="btn-leaf-blush mt-6 w-full"
          >
            <QrCode className="h-5 w-5" />
            Start a New Tab at {table?.label ?? 'This Table'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FCF7FA] text-[#1A1719]">
      {isPreviewMode && (
        <div className="border-b border-[#EFE2EC] bg-[#F6EBF3] px-3 py-1.5 text-center text-[11px] font-medium text-[#7F5274]">
          Local Preview Mode · Open this same URL in a second browser tab to test two phones sharing a tab!
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ml-2 inline-flex items-center gap-0.5 font-semibold text-[#1A1719] underline"
          >
            <RefreshCw className="h-3 w-3" /> Sync
          </button>
        </div>
      )}
      <div className="mx-auto min-h-screen w-full max-w-7xl pb-6">
        <Outlet />
      </div>
    </div>
  );
}

export function CustomerLayout() {
  const { token } = useParams();
  const safeToken = token?.trim() || 'demo-table-5';

  return (
    <TableSessionProvider qrToken={safeToken}>
      <CustomerGuard />
    </TableSessionProvider>
  );
}
