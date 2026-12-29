import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { StaffRole } from '@/types/database';
import { ROLE_LABELS, defaultRouteForRole } from '@/lib/format';

interface StaffProtectedRouteProps {
  allowedRoles: StaffRole[];
  children: React.ReactNode;
}

export function StaffProtectedRoute({
  allowedRoles,
  children,
}: StaffProtectedRouteProps) {
  const { profile, loading, hasRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-staff-bg text-stone-200">
        <div className="flex items-center gap-3 text-base">
          <Loader2 className="h-5 w-5 animate-spin text-amberx" />
          <span>Checking staff access…</span>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/staff/login" state={{ from: location.pathname }} replace />;
  }

  if (!hasRole(allowedRoles)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-staff-bg px-6 text-center text-stone-100">
        <div className="card-staff max-w-md p-8">
          <ShieldAlert className="mx-auto mb-4 h-12 w-12 text-amberx" />
          <h1 className="font-display text-3xl font-bold uppercase tracking-wide">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-stone-300">
            Your role ({ROLE_LABELS[profile.role]}) cannot open this screen.
          </p>
          <a
            href={defaultRouteForRole(profile.role)}
            className="btn-amber mt-6 w-full"
          >
            Go to Your Workspace
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
