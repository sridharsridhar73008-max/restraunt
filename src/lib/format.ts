import type { StaffRole } from '@/types/database';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatINR(paise: number): string {
  return inrFormatter.format(paise / 100);
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  admin: 'Admin',
  counter: 'Counter',
  kitchen: 'Kitchen',
  waiter: 'Waiter',
};

export function defaultRouteForRole(role: StaffRole): string {
  switch (role) {
    case 'admin':
      return '/staff/admin';
    case 'counter':
      return '/staff/orders';
    case 'kitchen':
      return '/staff/kitchen';
    case 'waiter':
      return '/staff/waiter';
  }
}

export const ROLE_ACCESS_SUMMARY: Record<StaffRole, string[]> = {
  admin: ['Orders', 'Kitchen', 'Waiter Floor', 'Live Floor', 'Admin Panel'],
  counter: ['Orders', 'Bookings', 'Live Floor', 'Reviews'],
  kitchen: ['Kitchen Display'],
  waiter: ['Waiter Floor', 'Live Floor', 'Cash Payments'],
};
