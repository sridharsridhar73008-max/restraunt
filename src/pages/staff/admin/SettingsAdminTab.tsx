import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Save, ShieldCheck, Wifi } from 'lucide-react';
import {
  fetchAdminSettings,
  fetchAdminStaff,
  saveAdminSettings,
  updateStaffMember,
} from '@/lib/adminApi';
import type { RestaurantSettings, StaffProfile, StaffRole } from '@/types/database';

export function SettingsAdminTab() {
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, st] = await Promise.all([fetchAdminSettings(), fetchAdminStaff()]);
      setSettings(s);
      setStaff(st);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await saveAdminSettings({
        name: settings.name,
        tagline: settings.tagline,
        address: settings.address,
        phone: settings.phone,
        tax_rate_bps: Number(settings.tax_rate_bps) || 0,
        google_review_url: settings.google_review_url,
        wifi_ssid: settings.wifi_ssid ?? '',
        wifi_password: settings.wifi_password ?? '',
        wifi_security: settings.wifi_security ?? 'WPA',
      });
      setSettings(updated);
      setSavedMsg('Restaurant & Wi-Fi settings saved!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (id: string, role: StaffRole) => {
    await updateStaffMember(id, { role });
    await load();
  };

  const handleToggleActive = async (member: StaffProfile) => {
    await updateStaffMember(member.id, { is_active: !member.is_active });
    await load();
  };

  if (loading || !settings) {
    return (
      <div className="flex items-center justify-center py-16 text-stone-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amberx" />
        Loading settings &amp; staff…
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Brand + Wi-Fi Settings */}
      <form onSubmit={handleSave} className="card-staff space-y-4 p-5">
        <h2 className="font-display text-2xl font-extrabold uppercase text-white">
          Brand, GST &amp; Wi-Fi Details
        </h2>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-950/60 px-3 py-2 text-xs font-bold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {savedMsg}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
            Restaurant Name
          </label>
          <input
            type="text"
            required
            value={settings.name}
            onChange={(e) => setSettings({ ...settings, name: e.target.value })}
            className="min-h-[44px] w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
            Tagline
          </label>
          <input
            type="text"
            value={settings.tagline}
            onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
            className="min-h-[44px] w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
              GST Rate (bps: 500 = 5%)
            </label>
            <input
              type="number"
              min="0"
              max="5000"
              value={settings.tax_rate_bps}
              onChange={(e) =>
                setSettings({ ...settings, tax_rate_bps: Number(e.target.value) || 0 })
              }
              className="min-h-[44px] w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
              Phone
            </label>
            <input
              type="text"
              value={settings.phone}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
            Google Review URL
          </label>
          <input
            type="url"
            value={settings.google_review_url}
            onChange={(e) =>
              setSettings({ ...settings, google_review_url: e.target.value })
            }
            placeholder="https://g.page/r/..."
            className="min-h-[44px] w-full rounded-xl border border-staff-border bg-staff-bg px-3.5 text-sm text-white"
          />
        </div>

        <div className="rounded-xl border border-staff-border bg-staff-bg/60 p-4 space-y-3">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amberx">
            <Wifi className="h-4 w-4" />
            Guest Wi-Fi (never exposed to unauthenticated scrapers)
          </p>
          <input
            type="text"
            placeholder="Wi-Fi Network Name (SSID)"
            value={settings.wifi_ssid ?? ''}
            onChange={(e) => setSettings({ ...settings, wifi_ssid: e.target.value })}
            className="min-h-[42px] w-full rounded-xl border border-staff-border bg-staff-card px-3 text-sm text-white"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Wi-Fi Password"
              value={settings.wifi_password ?? ''}
              onChange={(e) => setSettings({ ...settings, wifi_password: e.target.value })}
              className="min-h-[42px] w-full rounded-xl border border-staff-border bg-staff-card px-3 text-sm text-white"
            />
            <select
              value={settings.wifi_security ?? 'WPA'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  wifi_security: e.target.value as 'WPA' | 'WEP' | 'nopass',
                })
              }
              className="min-h-[42px] rounded-xl border border-staff-border bg-staff-card px-3 text-sm text-white"
            >
              <option value="WPA">WPA / WPA2 / WPA3</option>
              <option value="WEP">WEP</option>
              <option value="nopass">Open (no password)</option>
            </select>
          </div>
        </div>

        <button type="submit" disabled={saving} className="btn-amber w-full">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Settings
        </button>
      </form>

      {/* Staff Role Management */}
      <section className="card-staff h-fit space-y-4 p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-extrabold uppercase text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            Staff Accounts ({staff.length})
          </h2>
        </div>

        <p className="rounded-xl bg-staff-bg p-3 text-xs leading-relaxed text-stone-400">
          To invite new staff, create their Auth user in{' '}
          <strong className="text-stone-200">Supabase Dashboard → Authentication → Users</strong>,
          then assign their role in <code className="text-amberx">public.staff_profiles</code>.
        </p>

        <div className="space-y-3">
          {staff.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-staff-border bg-staff-bg p-3.5"
            >
              <div>
                <p className="font-bold text-white">{m.full_name}</p>
                <p className="text-xs text-stone-400">{m.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => void handleRoleChange(m.id, e.target.value as StaffRole)}
                  className="min-h-[38px] rounded-lg border border-staff-border bg-staff-card px-2.5 text-xs font-bold uppercase text-amberx"
                >
                  <option value="admin">admin</option>
                  <option value="counter">counter</option>
                  <option value="kitchen">kitchen</option>
                  <option value="waiter">waiter</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleToggleActive(m)}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-bold ${
                    m.is_active
                      ? 'bg-emerald-800/70 text-emerald-200'
                      : 'bg-red-900/60 text-red-200'
                  }`}
                >
                  {m.is_active ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
