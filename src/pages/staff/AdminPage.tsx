import { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Gamepad2,
  QrCode,
  Settings,
  Star,
} from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { MenuAdminTab } from '@/pages/staff/admin/MenuAdminTab';
import { TablesAdminTab } from '@/pages/staff/admin/TablesAdminTab';
import { SettingsAdminTab } from '@/pages/staff/admin/SettingsAdminTab';
import {
  QuizAdminTab,
  ReviewsAndBookingsTab,
  SalesReportTab,
} from '@/pages/staff/admin/OperationsAdminTab';

type AdminTab = 'menu' | 'tables' | 'settings' | 'quiz' | 'reviews' | 'sales';

const TABS: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'menu', label: 'Menu & Photos', icon: BookOpen },
  { id: 'tables', label: 'Tables & QRs', icon: QrCode },
  { id: 'settings', label: 'Brand, Wi-Fi & Staff', icon: Settings },
  { id: 'quiz', label: 'Quiz Questions', icon: Gamepad2 },
  { id: 'reviews', label: 'Reviews & Bookings', icon: Star },
  { id: 'sales', label: 'Sales Report', icon: BarChart3 },
];

export function AdminPage() {
  const [active, setActive] = useState<AdminTab>('menu');

  return (
    <StaffShell
      title="Admin Panel"
      subtitle="Manage menu, dish photos, downloadable table QR codes, staff roles, Wi-Fi, trivia, reviews & sales."
    >
      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActive(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
                active === tab.id
                  ? 'bg-amberx text-white'
                  : 'border border-staff-border bg-staff-card text-stone-300 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {active === 'menu' && <MenuAdminTab />}
      {active === 'tables' && <TablesAdminTab />}
      {active === 'settings' && <SettingsAdminTab />}
      {active === 'quiz' && <QuizAdminTab />}
      {active === 'reviews' && <ReviewsAndBookingsTab />}
      {active === 'sales' && <SalesReportTab />}
    </StaffShell>
  );
}
