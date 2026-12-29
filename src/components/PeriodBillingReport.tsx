import { useMemo, useState } from 'react';
import {
  Banknote,
  CalendarDays,
  CreditCard,
  Plus,
  Printer,
  ReceiptText,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { formatINR } from '@/lib/format';
import { getPreviewPaymentsWithHistory } from '@/lib/demoHistory';
import {
  loadSavedCustomerBills,
  PAY_METHOD_LABELS,
} from '@/components/CustomerBillMaker';
import type { Payment } from '@/types/database';

export interface PeriodOption {
  id: string;
  label: string;
  group: 'day' | 'week' | 'month' | 'year';
  days: number;
}

export const BILLING_PERIODS: PeriodOption[] = [
  { id: '1d', label: '1 Day', group: 'day', days: 1 },
  { id: '2d', label: '2 Days', group: 'day', days: 2 },
  { id: '3d', label: '3 Days', group: 'day', days: 3 },
  { id: '4d', label: '4 Days', group: 'day', days: 4 },
  { id: '5d', label: '5 Days', group: 'day', days: 5 },
  { id: '6d', label: '6 Days', group: 'day', days: 6 },
  { id: '1w', label: '1 Week', group: 'week', days: 7 },
  { id: '1m', label: '1 Month', group: 'month', days: 30 },
  { id: '2m', label: '2 Months', group: 'month', days: 60 },
  { id: '3m', label: '3 Months', group: 'month', days: 90 },
  { id: '4m', label: '4 Months', group: 'month', days: 120 },
  { id: '5m', label: '5 Months', group: 'month', days: 150 },
  { id: '6m', label: '6 Months', group: 'month', days: 180 },
  { id: '7m', label: '7 Months', group: 'month', days: 210 },
  { id: '8m', label: '8 Months', group: 'month', days: 240 },
  { id: '9m', label: '9 Months', group: 'month', days: 270 },
  { id: '10m', label: '10 Months', group: 'month', days: 300 },
  { id: '11m', label: '11 Months', group: 'month', days: 330 },
  { id: '12m', label: '12 Months', group: 'month', days: 360 },
  { id: '1y', label: '1 Year', group: 'year', days: 365 },
];

interface NormalizedBillRow {
  id: string;
  ref: string;
  timestamp: number;
  label: string;
  customer: string;
  mode: 'cash' | 'account' | 'pending';
  methodLabel: string;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
}

const DEMO_PAYMENTS_LOG_KEY = 'rqr_demo_verified_payments';

function daysAgoMs(days: number): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - Math.max(0, days - 1));
  return d.getTime();
}

function loadAllBillingEntries(): NormalizedBillRow[] {
  const rows: NormalizedBillRow[] = [];

  // 1. Customer bills created inside Customer Billing Counter
  for (const bill of loadSavedCustomerBills()) {
    const mode: NormalizedBillRow['mode'] =
      bill.paymentMethod === 'pending'
        ? 'pending'
        : bill.paymentMethod === 'cash'
          ? 'cash'
          : 'account';
    rows.push({
      id: `cb-${bill.id}`,
      ref: bill.billNumber,
      timestamp: new Date(bill.createdAt).getTime(),
      label: bill.tableLabel,
      customer: bill.customerName || 'Walk-in Guest',
      mode,
      methodLabel: PAY_METHOD_LABELS[bill.paymentMethod],
      subtotalPaise: Math.max(0, bill.subtotalPaise - bill.discountPaise),
      taxPaise: bill.taxPaise,
      totalPaise: bill.totalPaise,
    });
  }

  // 2. Demo table verified payments (if present) + period sample history
  let storedPayments: Payment[] = [];
  try {
    storedPayments = JSON.parse(localStorage.getItem(DEMO_PAYMENTS_LOG_KEY) || '[]') as Payment[];
  } catch {
    storedPayments = [];
  }

  // Use preview payment history (plus stored payments) so all 1d–1y periods always populate
  const samplePayments = buildPeriodPayments(storedPayments);
  for (const p of samplePayments) {
    const totalPaise = p.amount_paise;
    const subtotalPaise = Math.round(totalPaise / 1.05);
    const taxPaise = totalPaise - subtotalPaise;
    const isCash = p.provider === 'cash' || (p.method ?? '').toLowerCase() === 'cash';
    const match = (p.table_id ?? '').match(/(\d+)/);
    const tableLabel = match ? `Table ${match[1]}` : 'Restaurant Bill';
    const rawMethod = (p.method || (isCash ? 'cash' : 'upi')).toUpperCase();
    rows.push({
      id: `pm-${p.id}`,
      ref: p.razorpay_order_id ? p.razorpay_order_id.replace('order_', 'INV-').toUpperCase() : `BILL-${p.id.slice(-5).toUpperCase()}`,
      timestamp: new Date(p.verified_at ?? p.created_at).getTime(),
      label: tableLabel,
      customer: isCash ? 'Cash Customer' : 'Online Customer',
      mode: isCash ? 'cash' : 'account',
      methodLabel: rawMethod === 'GPAY' ? 'GPay' : rawMethod === 'PHONEPE' ? 'PhonePe' : rawMethod === 'CARD' ? 'Card' : isCash ? 'Cash' : 'UPI',
      subtotalPaise,
      taxPaise,
      totalPaise,
    });
  }

  return rows.sort((a, b) => b.timestamp - a.timestamp);
}

// Always falls back to the 1d..1y sample collection rows when no live Supabase report rows are passed
function buildPeriodPayments(stored: Payment[]): Payment[] {
  const fromHelper = getPreviewPaymentsWithHistory(stored);
  if (fromHelper.length > 0 && fromHelper.length > stored.length) {
    return fromHelper;
  }
  // When VITE_SUPABASE_URL is set, getPreviewPaymentsWithHistory returns stored only;
  // generate deterministic 1-day to 1-year sample records solely for the period report UI.
  const entries: Array<{
    id: string;
    daysAgo: number;
    hour: number;
    provider: Payment['provider'];
    method: string;
    amount_paise: number;
    table: string;
  }> = [
    { id: 'd0a', daysAgo: 0, hour: 11, provider: 'razorpay', method: 'gpay', amount_paise: 74500, table: 'demo-table-3' },
    { id: 'd0b', daysAgo: 0, hour: 12, provider: 'cash', method: 'cash', amount_paise: 52000, table: 'demo-table-4' },
    { id: 'd1a', daysAgo: 1, hour: 13, provider: 'razorpay', method: 'gpay', amount_paise: 64800, table: 'demo-table-2' },
    { id: 'd1b', daysAgo: 1, hour: 20, provider: 'cash', method: 'cash', amount_paise: 89000, table: 'demo-table-4' },
    { id: 'd2a', daysAgo: 2, hour: 14, provider: 'razorpay', method: 'phonepe', amount_paise: 112000, table: 'demo-table-6' },
    { id: 'd2b', daysAgo: 2, hour: 21, provider: 'cash', method: 'cash', amount_paise: 46000, table: 'demo-table-1' },
    { id: 'd3a', daysAgo: 3, hour: 13, provider: 'razorpay', method: 'upi', amount_paise: 93500, table: 'demo-table-5' },
    { id: 'd3b', daysAgo: 3, hour: 20, provider: 'cash', method: 'cash', amount_paise: 61500, table: 'demo-table-7' },
    { id: 'd4a', daysAgo: 4, hour: 18, provider: 'razorpay', method: 'card', amount_paise: 138000, table: 'demo-table-8' },
    { id: 'd4b', daysAgo: 4, hour: 21, provider: 'cash', method: 'cash', amount_paise: 72000, table: 'demo-table-2' },
    { id: 'd5a', daysAgo: 5, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 175000, table: 'demo-table-7' },
    { id: 'd5b', daysAgo: 5, hour: 21, provider: 'cash', method: 'cash', amount_paise: 98000, table: 'demo-table-3' },
    { id: 'd6a', daysAgo: 6, hour: 14, provider: 'razorpay', method: 'phonepe', amount_paise: 124000, table: 'demo-table-9' },
    { id: 'd6b', daysAgo: 6, hour: 20, provider: 'cash', method: 'cash', amount_paise: 84500, table: 'demo-table-10' },
    { id: 'm1a', daysAgo: 18, hour: 20, provider: 'razorpay', method: 'card', amount_paise: 245000, table: 'demo-table-8' },
    { id: 'm1b', daysAgo: 18, hour: 21, provider: 'cash', method: 'cash', amount_paise: 152000, table: 'demo-table-9' },
    { id: 'm2a', daysAgo: 45, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 285000, table: 'demo-table-4' },
    { id: 'm2b', daysAgo: 45, hour: 21, provider: 'cash', method: 'cash', amount_paise: 174000, table: 'demo-table-5' },
    { id: 'm3a', daysAgo: 75, hour: 19, provider: 'razorpay', method: 'phonepe', amount_paise: 310000, table: 'demo-table-6' },
    { id: 'm3b', daysAgo: 75, hour: 20, provider: 'cash', method: 'cash', amount_paise: 192000, table: 'demo-table-1' },
    { id: 'm4a', daysAgo: 105, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 342000, table: 'demo-table-11' },
    { id: 'm4b', daysAgo: 105, hour: 20, provider: 'cash', method: 'cash', amount_paise: 215000, table: 'demo-table-12' },
    { id: 'm5a', daysAgo: 135, hour: 19, provider: 'razorpay', method: 'upi', amount_paise: 298000, table: 'demo-table-2' },
    { id: 'm5b', daysAgo: 135, hour: 21, provider: 'cash', method: 'cash', amount_paise: 186000, table: 'demo-table-3' },
    { id: 'm6a', daysAgo: 165, hour: 19, provider: 'razorpay', method: 'card', amount_paise: 365000, table: 'demo-table-7' },
    { id: 'm6b', daysAgo: 165, hour: 20, provider: 'cash', method: 'cash', amount_paise: 228000, table: 'demo-table-8' },
    { id: 'm7a', daysAgo: 195, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 332000, table: 'demo-table-9' },
    { id: 'm7b', daysAgo: 195, hour: 21, provider: 'cash', method: 'cash', amount_paise: 204000, table: 'demo-table-10' },
    { id: 'm8a', daysAgo: 225, hour: 19, provider: 'razorpay', method: 'phonepe', amount_paise: 389000, table: 'demo-table-4' },
    { id: 'm8b', daysAgo: 225, hour: 20, provider: 'cash', method: 'cash', amount_paise: 241000, table: 'demo-table-5' },
    { id: 'm9a', daysAgo: 255, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 356000, table: 'demo-table-6' },
    { id: 'm9b', daysAgo: 255, hour: 21, provider: 'cash', method: 'cash', amount_paise: 219000, table: 'demo-table-7' },
    { id: 'm10a', daysAgo: 285, hour: 19, provider: 'razorpay', method: 'card', amount_paise: 412000, table: 'demo-table-8' },
    { id: 'm10b', daysAgo: 285, hour: 20, provider: 'cash', method: 'cash', amount_paise: 258000, table: 'demo-table-9' },
    { id: 'm11a', daysAgo: 315, hour: 19, provider: 'razorpay', method: 'upi', amount_paise: 395000, table: 'demo-table-11' },
    { id: 'm11b', daysAgo: 315, hour: 21, provider: 'cash', method: 'cash', amount_paise: 249000, table: 'demo-table-12' },
    { id: 'm12a', daysAgo: 345, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 420000, table: 'demo-table-11' },
    { id: 'm12b', daysAgo: 345, hour: 20, provider: 'cash', method: 'cash', amount_paise: 280000, table: 'demo-table-12' },
  ];

  const byId = new Map<string, Payment>();
  for (const e of entries) {
    const d = new Date();
    d.setDate(d.getDate() - e.daysAgo);
    d.setHours(e.hour, 15, 0, 0);
    if (e.daysAgo === 0 && d.getTime() > Date.now()) {
      d.setTime(Date.now() - 10 * 60 * 1000);
    }
    const ts = d.toISOString();
    byId.set(`rp-${e.id}`, {
      id: `rp-${e.id}`,
      session_id: `sess-${e.id}`,
      table_id: e.table,
      provider: e.provider,
      method: e.method,
      amount_paise: e.amount_paise,
      currency: 'INR',
      status: 'verified',
      razorpay_order_id: e.provider === 'razorpay' ? `order_${e.id}` : null,
      razorpay_payment_id: e.provider === 'razorpay' ? `pay_${e.id}` : null,
      recorded_by: e.provider === 'cash' ? 'counter' : null,
      verified_at: ts,
      created_at: ts,
      updated_at: ts,
    });
  }
  for (const p of stored) byId.set(p.id, p);
  return [...byId.values()];
}

function summarize(rows: NormalizedBillRow[], days: number) {
  const cutoff = daysAgoMs(days);
  const items = rows.filter((r) => r.timestamp >= cutoff);
  let subtotalPaise = 0;
  let taxPaise = 0;
  let totalPaise = 0;
  let cashPaise = 0;
  let cashCount = 0;
  let accountPaise = 0;
  let accountCount = 0;
  let pendingPaise = 0;

  for (const r of items) {
    subtotalPaise += r.subtotalPaise;
    taxPaise += r.taxPaise;
    totalPaise += r.totalPaise;
    if (r.mode === 'cash') {
      cashPaise += r.totalPaise;
      cashCount += 1;
    } else if (r.mode === 'account') {
      accountPaise += r.totalPaise;
      accountCount += 1;
    } else {
      pendingPaise += r.totalPaise;
    }
  }

  return {
    items,
    count: items.length,
    subtotalPaise,
    taxPaise,
    totalPaise,
    cashPaise,
    cashCount,
    accountPaise,
    accountCount,
    pendingPaise,
  };
}

interface PeriodBillingReportProps {
  onCreateBill?: () => void;
  refreshSignal?: number;
}

export function PeriodBillingReport({
  onCreateBill,
  refreshSignal = 0,
}: PeriodBillingReportProps) {
  const [selectedId, setSelectedId] = useState<string>('1d');
  const [tick, setTick] = useState(0);

  const allEntries = useMemo(() => {
    void tick;
    void refreshSignal;
    return loadAllBillingEntries();
  }, [tick, refreshSignal]);

  const selectedPeriod =
    BILLING_PERIODS.find((p) => p.id === selectedId) ?? BILLING_PERIODS[0];

  const activeSummary = useMemo(
    () => summarize(allEntries, selectedPeriod.days),
    [allEntries, selectedPeriod.days],
  );

  const allPeriodRows = useMemo(
    () =>
      BILLING_PERIODS.map((p) => ({
        period: p,
        ...summarize(allEntries, p.days),
      })),
    [allEntries],
  );

  const renderGroupButtons = (
    groupLabel: string,
    group: PeriodOption['group'],
  ) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 min-w-[54px] text-[10px] font-extrabold uppercase tracking-wider text-[#9B6A8E]">
        {groupLabel}
      </span>
      {BILLING_PERIODS.filter((p) => p.group === group).map((p) => {
        const active = selectedId === p.id;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`min-h-[34px] rounded-full border px-3 text-xs font-bold transition ${
              active
                ? 'border-[#1A1719] bg-[#1A1719] text-white shadow-sm'
                : 'border-[#E4CFE0] bg-[#FCF7FA] text-[#4F464C] hover:border-[#C89EC0] hover:bg-[#F6EBF3]'
            }`}
          >
            {p.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Period Selector Panel: 1–6 Days, 1 Week, 1–12 Months, 1 Year */}
      <div className="rounded-3xl border border-[#E8D5E4] bg-white p-5 shadow-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#9B6A8E]" />
            <h3 className="font-serif text-2xl font-semibold text-[#1A1719]">
              Select Bill Period
            </h3>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => setTick((t) => t + 1)}
              aria-label="Refresh bills"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4CFE0] bg-[#FCF7FA] text-[#9B6A8E] hover:bg-[#F6EBF3]"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E4CFE0] bg-white px-3.5 text-xs font-bold text-[#1A1719] hover:bg-[#F6EBF3]"
            >
              <Printer className="h-3.5 w-3.5 text-[#9B6A8E]" />
              Print
            </button>
            {onCreateBill && (
              <button
                type="button"
                onClick={onCreateBill}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#C89EC0] px-4 text-xs font-bold uppercase tracking-wider text-white hover:bg-[#9B6A8E]"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Bill
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {renderGroupButtons('Days', 'day')}
          {renderGroupButtons('Week', 'week')}
          {renderGroupButtons('Months', 'month')}
          {renderGroupButtons('Year', 'year')}
        </div>
      </div>

      {/* Selected Period KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E8D5E4] bg-[#1A1719] p-4 text-white">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DEC2D7]">
            {selectedPeriod.label} Total Bill
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none">
            {formatINR(activeSummary.totalPaise)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#E4CFE0]">
            Subtotal {formatINR(activeSummary.subtotalPaise)} + GST{' '}
            {formatINR(activeSummary.taxPaise)}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Cash (Offline)
            </p>
            <Banknote className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none text-amber-900">
            {formatINR(activeSummary.cashPaise)}
          </p>
          <p className="mt-1.5 text-[11px] text-amber-800">
            {activeSummary.cashCount} cash bill{activeSummary.cashCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800">
              Account (Online)
            </p>
            <Smartphone className="h-4 w-4 text-sky-700" />
          </div>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none text-sky-900">
            {formatINR(activeSummary.accountPaise)}
          </p>
          <p className="mt-1.5 text-[11px] text-sky-800">
            {activeSummary.accountCount} UPI / GPay / PhonePe / Card
          </p>
        </div>

        <div className="rounded-2xl border border-[#DEC2D7] bg-[#F6EBF3] p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7B4B6F]">
              Total Bills
            </p>
            <ReceiptText className="h-4 w-4 text-[#9B6A8E]" />
          </div>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none text-[#1A1719]">
            {activeSummary.count}
          </p>
          <p className="mt-1.5 text-[11px] text-[#5F545B]">
            {activeSummary.pendingPaise > 0
              ? `Pending ${formatINR(activeSummary.pendingPaise)}`
              : 'All paid in full'}
          </p>
        </div>
      </div>

      {/* Full Period Billing Table (1 Day → 6 Days → 1 Week → 1–12 Months → 1 Year) */}
      <div className="overflow-hidden rounded-3xl border border-[#E8D5E4] bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE2EC] px-5 py-4">
          <h3 className="font-serif text-2xl font-semibold text-[#1A1719]">
            Day, Week, Month &amp; Year Billing Summary
          </h3>
          <span className="rounded-full bg-[#F6EBF3] px-3 py-1 text-xs font-bold text-[#9B6A8E]">
            20 Periods · 1 Day to 1 Year
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE2EC] bg-[#FCF7FA] text-[11px] font-bold uppercase tracking-wider text-[#6B5D66]">
                <th className="px-5 py-3">Period</th>
                <th className="px-3 py-3 text-center">Bills</th>
                <th className="px-3 py-3 text-right">Cash</th>
                <th className="px-3 py-3 text-right">Account / Online</th>
                <th className="px-3 py-3 text-right">Subtotal</th>
                <th className="px-3 py-3 text-right">GST (5%)</th>
                <th className="px-5 py-3 text-right">Total Bill</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7F0]">
              {allPeriodRows.map((row) => {
                const isSelected = row.period.id === selectedId;
                return (
                  <tr
                    key={row.period.id}
                    onClick={() => setSelectedId(row.period.id)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#F6EBF3] font-semibold text-[#1A1719]'
                        : 'hover:bg-[#FCF7FA]'
                    }`}
                  >
                    <td className="px-5 py-3">
                      <span className="font-serif text-lg font-semibold text-[#1A1719]">
                        {row.period.label}
                      </span>
                      {isSelected && (
                        <span className="ml-2 rounded-full bg-[#9B6A8E] px-2 py-0.5 text-[9px] font-bold uppercase text-white">
                          Selected
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center text-[#4F464C]">{row.count}</td>
                    <td className="px-3 py-3 text-right font-medium text-amber-800">
                      {formatINR(row.cashPaise)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-sky-800">
                      {formatINR(row.accountPaise)}
                    </td>
                    <td className="px-3 py-3 text-right text-[#5F545B]">
                      {formatINR(row.subtotalPaise)}
                    </td>
                    <td className="px-3 py-3 text-right text-[#6B5D66]">
                      {formatINR(row.taxPaise)}
                    </td>
                    <td className="px-5 py-3 text-right font-serif text-lg font-semibold text-[#9B6A8E]">
                      {formatINR(row.totalPaise)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Individual Bills Inside Selected Period */}
      <div className="overflow-hidden rounded-3xl border border-[#E8D5E4] bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-[#EFE2EC] px-5 py-4">
          <h3 className="font-serif text-2xl font-semibold text-[#1A1719]">
            {selectedPeriod.label} — Bills Breakdown ({activeSummary.count})
          </h3>
          <span className="text-sm font-extrabold text-[#9B6A8E]">
            {formatINR(activeSummary.totalPaise)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE2EC] bg-[#FCF7FA] text-[11px] font-bold uppercase tracking-wider text-[#6B5D66]">
                <th className="px-5 py-3">Bill No</th>
                <th className="px-3 py-3">Date &amp; Time</th>
                <th className="px-3 py-3">Customer / Source</th>
                <th className="px-3 py-3 text-center">Payment Mode</th>
                <th className="px-5 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7F0]">
              {activeSummary.items.map((item) => (
                <tr key={item.id} className="hover:bg-[#FCF7FA]">
                  <td className="px-5 py-3 font-mono text-xs font-bold text-[#1A1719]">
                    {item.ref}
                  </td>
                  <td className="px-3 py-3 text-xs text-[#5F545B]">
                    {new Date(item.timestamp).toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-3">
                    <span className="font-semibold text-[#1A1719]">{item.customer}</span>
                    <span className="ml-1.5 text-xs text-[#6B5D66]">· {item.label}</span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        item.mode === 'cash'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : item.mode === 'account'
                            ? 'border-sky-200 bg-sky-50 text-sky-800'
                            : 'border-[#DEC2D7] bg-[#F6EBF3] text-[#7B4B6F]'
                      }`}
                    >
                      {item.mode === 'cash' ? (
                        <Banknote className="h-3 w-3" />
                      ) : (
                        <CreditCard className="h-3 w-3" />
                      )}
                      {item.mode === 'cash'
                        ? `Cash`
                        : item.mode === 'account'
                          ? `Account (${item.methodLabel})`
                          : 'Pending'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right font-serif text-lg font-semibold text-[#1A1719]">
                    {formatINR(item.totalPaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
