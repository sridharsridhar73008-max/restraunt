import { NavLink, useNavigate } from 'react-router-dom';
import {
  ChefHat,
  ClipboardList,
  LayoutGrid,
  LogOut,
  Settings,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_LABELS } from '@/lib/format';
import { DEFAULT_BRAND_NAME } from '@/lib/supabase';
import type { StaffRole } from '@/types/database';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: StaffRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/staff/orders', label: 'Orders', icon: ClipboardList, roles: ['admin', 'counter'] },
  { to: '/staff/kitchen', label: 'Kitchen', icon: ChefHat, roles: ['admin', 'kitchen'] },
  { to: '/staff/waiter', label: 'Waiter', icon: Users, roles: ['admin', 'waiter', 'counter'] },
  { to: '/staff/floor', label: 'Live Floor', icon: LayoutGrid, roles: ['admin', 'counter', 'waiter'] },
  { to: '/staff/admin', label: 'Admin', icon: Settings, roles: ['admin'] },
];

export function StaffShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { profile, signOut, hasRole } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/staff/login');
  };

  return (
    <div className="min-h-screen bg-staff-bg text-stone-100">
      <header className="sticky top-0 z-30 border-b border-staff-border bg-staff-header/95 backdrop-blur">
        <div className="mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-forest text-amberx">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-amberx">
                {DEFAULT_BRAND_NAME} · Staff
              </p>
              <h1 className="font-display text-2xl font-bold uppercase leading-none text-white">
                {title}
              </h1>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-1.5">
            {NAV_ITEMS.filter((item) => hasRole(item.roles)).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                      isActive
                        ? 'bg-amberx text-white'
                        : 'text-stone-300 hover:bg-staff-card hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            {profile && (
              <div className="hidden text-right sm:block">
                <p className="text-sm font-semibold text-white">{profile.full_name}</p>
                <p className="text-xs uppercase tracking-wider text-emerald-400">
                  {ROLE_LABELS[profile.role]}
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-staff-border bg-staff-card px-3.5 py-2 text-sm font-semibold text-stone-200 transition hover:border-amberx hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
        {subtitle && (
          <div className="border-t border-staff-border/60 bg-staff-bg/60 px-4 py-2 sm:px-6 lg:px-10">
            <p className="w-full text-xs text-stone-400">{subtitle}</p>
          </div>
        )}
      </header>

      <main className="w-full px-4 py-6 sm:px-6 lg:px-10">{children}</main>
    </div>
  );
}
