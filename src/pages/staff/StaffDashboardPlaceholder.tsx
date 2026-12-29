import { CheckCircle2, ShieldCheck, Layers } from 'lucide-react';
import { StaffShell } from '@/components/StaffShell';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_ACCESS_SUMMARY, ROLE_LABELS } from '@/lib/format';

export function StaffDashboardPlaceholder({
  screenTitle,
  phaseNote,
}: {
  screenTitle: string;
  phaseNote: string;
}) {
  const { profile, configured } = useAuth();

  return (
    <StaffShell
      title={screenTitle}
      subtitle="Phase 1 complete — role-based staff authentication & RLS policies are wired."
    >
      <div className="grid gap-5 md:grid-cols-3">
        <div className="card-staff p-6 md:col-span-2">
          <div className="flex items-center gap-3">
            <Layers className="h-6 w-6 text-amberx" />
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              {screenTitle} Screen Ready for Build
            </h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-stone-300">{phaseNote}</p>

          <div className="mt-6 rounded-xl border border-staff-border bg-staff-bg/70 p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              Permissions Granted to Your Role
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {profile &&
                ROLE_ACCESS_SUMMARY[profile.role].map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3 py-1 text-xs font-semibold text-emerald-100"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-amberx" />
                    {item}
                  </span>
                ))}
            </div>
          </div>
        </div>

        <div className="card-staff p-6">
          <div className="flex items-center gap-2.5 text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Session Security
            </span>
          </div>
          {profile && (
            <dl className="mt-4 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-stone-400">Signed in as</dt>
                <dd className="font-semibold text-white">{profile.full_name}</dd>
                <dd className="text-xs text-stone-400">{profile.email}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-400">Role</dt>
                <dd className="font-semibold uppercase text-amberx">
                  {ROLE_LABELS[profile.role]}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-400">Database Status</dt>
                <dd className={configured ? 'text-emerald-400' : 'text-amber-300'}>
                  {configured ? 'Connected to Supabase' : 'Awaiting .env config'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>
    </StaffShell>
  );
}
