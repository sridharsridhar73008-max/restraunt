import { useCallback, useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Loader2, Plus, RefreshCw } from 'lucide-react';
import {
  createOrUpdateTable,
  fetchAdminTables,
  rotateTableQrToken,
} from '@/lib/adminApi';
import type { RestaurantTable } from '@/types/database';

export function TablesAdminTab() {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [qrImages, setQrImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [newNumber, setNewNumber] = useState('');
  const [newZone, setNewZone] = useState('Main Dining');
  const [newCapacity, setNewCapacity] = useState('4');

  const buildUrl = (token: string) => `${window.location.origin}/t/${token}`;

  const renderQRs = useCallback(async (list: RestaurantTable[]) => {
    const entries = await Promise.all(
      list.map(async (t) => {
        const dataUrl = await QRCode.toDataURL(buildUrl(t.qr_token), {
          width: 420,
          margin: 2,
          color: { dark: '#164234', light: '#FFFFFF' },
        });
        return [t.id, dataUrl] as const;
      }),
    );
    setQrImages(Object.fromEntries(entries));
  }, []);

  const load = useCallback(async () => {
    try {
      const list = await fetchAdminTables();
      setTables(list);
      await renderQRs(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tables.');
    } finally {
      setLoading(false);
    }
  }, [renderQRs]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(newNumber);
    if (!Number.isInteger(num) || num <= 0) {
      setError('Enter a valid table number.');
      return;
    }
    try {
      await createOrUpdateTable({
        table_number: num,
        label: `Table ${num}`,
        zone: newZone.trim() || 'Main Dining',
        capacity: Math.max(1, Number(newCapacity) || 4),
      });
      setNewNumber('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add table.');
    }
  };

  const handleDownloadQr = (t: RestaurantTable) => {
    const url = qrImages[t.id];
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `table-${t.table_number}-qr.png`;
    link.click();
  };

  const handleCopyLink = async (t: RestaurantTable) => {
    await navigator.clipboard.writeText(buildUrl(t.qr_token));
    setCopiedId(t.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleRotate = async (t: RestaurantTable) => {
    if (
      !window.confirm(
        `Generate a new QR/NFC token for ${t.label}? Old printed QR codes for ${t.label} will stop working immediately.`,
      )
    ) {
      return;
    }
    await rotateTableQrToken(t.id);
    await load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-stone-400">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amberx" />
        Generating table QR codes…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <form onSubmit={handleAdd} className="card-staff flex flex-wrap items-end gap-3 p-5">
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
            Table #
          </label>
          <input
            type="number"
            min="1"
            required
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
            placeholder="9"
            className="min-h-[44px] w-24 rounded-xl border border-staff-border bg-staff-bg px-3 text-sm text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
            Zone
          </label>
          <input
            type="text"
            value={newZone}
            onChange={(e) => setNewZone(e.target.value)}
            className="min-h-[44px] w-40 rounded-xl border border-staff-border bg-staff-bg px-3 text-sm text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase text-stone-400">
            Seats
          </label>
          <input
            type="number"
            min="1"
            max="20"
            value={newCapacity}
            onChange={(e) => setNewCapacity(e.target.value)}
            className="min-h-[44px] w-24 rounded-xl border border-staff-border bg-staff-bg px-3 text-sm text-white"
          />
        </div>
        <button type="submit" className="btn-amber">
          <Plus className="h-4 w-4" />
          Add Table
        </button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tables.map((t) => (
          <article key={t.id} className="card-staff flex flex-col items-center p-4 text-center">
            <div className="flex w-full items-center justify-between">
              <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                {t.label}
              </h3>
              <span className="text-xs font-semibold text-stone-400">
                {t.zone} · {t.capacity}p
              </span>
            </div>

            {qrImages[t.id] && (
              <div className="my-3 overflow-hidden rounded-2xl bg-white p-2 shadow">
                <img
                  src={qrImages[t.id]}
                  alt={`${t.label} QR code`}
                  className="h-40 w-40"
                />
              </div>
            )}

            <p className="mb-3 w-full truncate rounded-lg bg-staff-bg px-2 py-1 font-mono text-[10px] text-emerald-300">
              /t/{t.qr_token}
            </p>

            <div className="grid w-full grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDownloadQr(t)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-amberx px-2 text-xs font-extrabold text-white hover:bg-amberx-dark"
              >
                <Download className="h-3.5 w-3.5" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => void handleCopyLink(t)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-staff-border bg-staff-bg px-2 text-xs font-bold text-stone-200 hover:border-amberx"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedId === t.id ? 'Copied!' : 'NFC URL'}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleRotate(t)}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-stone-400 hover:text-amberx"
            >
              <RefreshCw className="h-3 w-3" />
              Rotate QR Token
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
