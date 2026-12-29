import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode, X } from 'lucide-react';

interface WebsiteQrModalProps {
  open: boolean;
  onClose: () => void;
  url: string;
  title: string;
  subtitle?: string;
  downloadName?: string;
}

export function WebsiteQrModal({
  open,
  onClose,
  url,
  title,
  subtitle = 'Scan with any phone camera to open this page directly.',
  downloadName = 'table-qr.png',
}: WebsiteQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !url) return;
    let active = true;
    QRCode.toDataURL(url, {
      width: 480,
      margin: 2,
      color: { dark: '#164234', light: '#FFFFFF' },
    })
      .then((img) => {
        if (active) setQrDataUrl(img);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open, url]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = downloadName;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-[2px] sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 text-left">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amberx-dark">
              <QrCode className="h-3.5 w-3.5" />
              Scan to Open
            </p>
            <h2 className="font-display text-3xl font-extrabold uppercase leading-none text-forest">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-cream-muted text-stone-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-left text-xs text-stone-500">{subtitle}</p>

        {qrDataUrl && (
          <div className="mx-auto my-4 inline-block rounded-3xl border border-cream-border bg-white p-3 shadow-card">
            <img src={qrDataUrl} alt={title} className="h-52 w-52" />
          </div>
        )}

        <p className="mb-4 truncate rounded-xl bg-cream-muted px-3 py-2 font-mono text-[11px] text-forest">
          {url}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => void handleCopy()} className="btn-secondary text-sm">
            {copied ? <Check className="h-4 w-4 text-emerald-700" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
          <button type="button" onClick={handleDownload} className="btn-amber text-sm">
            <Download className="h-4 w-4" />
            Save PNG
          </button>
        </div>

        <a
          href={url}
          className="mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-forest text-sm font-bold text-white hover:bg-forest-dark"
        >
          <ExternalLink className="h-4 w-4" />
          Open Website Directly
        </a>
      </div>
    </div>
  );
}
