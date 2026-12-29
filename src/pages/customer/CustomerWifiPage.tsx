import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import QRCode from 'qrcode';
import { ArrowLeft, Check, Copy, Loader2, Wifi } from 'lucide-react';
import { useTableSession } from '@/contexts/TableSessionContext';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

interface WifiInfo {
  wifi_ssid: string;
  wifi_password: string;
  wifi_security: 'WPA' | 'WEP' | 'nopass';
}

function buildWifiQrString(info: WifiInfo): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  if (info.wifi_security === 'nopass') {
    return `WIFI:T:nopass;S:${esc(info.wifi_ssid)};;`;
  }
  return `WIFI:T:${info.wifi_security};S:${esc(info.wifi_ssid)};P:${esc(info.wifi_password)};;`;
}

export function CustomerWifiPage() {
  const { qrToken, table } = useTableSession();
  const [wifi, setWifi] = useState<WifiInfo | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let info: WifiInfo;
        if (!isSupabaseConfigured) {
          const saved = JSON.parse(localStorage.getItem('rqr_admin_demo_settings') || '{}');
          info = {
            wifi_ssid: saved.wifi_ssid || 'Courtyard-Guest-5G',
            wifi_password: saved.wifi_password || 'spiceandtable2026',
            wifi_security: saved.wifi_security || 'WPA',
          };
        } else {
          const { data, error: fnErr } = await supabase.functions.invoke<WifiInfo & { error?: string }>(
            'get-wifi',
            { body: { qr_token: qrToken } },
          );
          if (fnErr || !data || data.error) {
            throw new Error(data?.error || fnErr?.message || 'Could not load Wi-Fi details.');
          }
          info = {
            wifi_ssid: data.wifi_ssid,
            wifi_password: data.wifi_password,
            wifi_security: data.wifi_security || 'WPA',
          };
        }

        const qr = await QRCode.toDataURL(buildWifiQrString(info), {
          width: 420,
          margin: 2,
          color: { dark: '#164234', light: '#FFFFFF' },
        });
        if (active) {
          setWifi(info);
          setQrDataUrl(qr);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Wi-Fi unavailable.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [qrToken]);

  const handleCopy = async () => {
    if (!wifi?.wifi_password) return;
    await navigator.clipboard.writeText(wifi.wifi_password);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="px-4 pb-10 pt-4">
      <header className="flex items-center gap-3">
        <Link
          to={`/t/${qrToken}`}
          aria-label="Back home"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-cream-border bg-white text-forest"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
            {table?.label ?? 'Table'} · Guest Internet
          </p>
          <h1 className="font-display text-3xl font-extrabold uppercase leading-none text-forest">
            Connect to Wi-Fi
          </h1>
        </div>
      </header>

      {loading ? (
        <div className="flex justify-center py-20 text-forest">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      ) : error || !wifi ? (
        <div className="card-customer mt-6 p-6 text-center text-sm text-stone-600">
          {error ?? 'Wi-Fi details have not been configured yet.'}
        </div>
      ) : (
        <div className="card-customer mt-5 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-light text-forest">
            <Wifi className="h-6 w-6" />
          </div>

          <div className="mt-4 space-y-3 text-left">
            <div className="rounded-2xl bg-cream-muted p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Network Name
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-forest">{wifi.wifi_ssid}</p>
            </div>

            {wifi.wifi_security !== 'nopass' && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-cream-muted p-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                    Password
                  </p>
                  <p className="mt-0.5 truncate font-mono text-lg font-bold text-stone-900">
                    {wifi.wifi_password}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="btn-amber shrink-0 px-4 text-sm"
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>

          {qrDataUrl && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-stone-500">
                Scan with Camera to Auto-Join
              </p>
              <div className="inline-block rounded-3xl border border-cream-border bg-white p-3 shadow-card">
                <img src={qrDataUrl} alt="Wi-Fi join QR code" className="h-52 w-52" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
