import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Plus,
  ReceiptText,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react';
import { formatINR } from '@/lib/format';
import type { OrderItem, TableSession } from '@/types/database';
import type { FloorTableCard, FloorTableStatus } from '@/lib/floorApi';

export interface BillingRow {
  tableNumber: number;
  label: string;
  zone: string;
  capacity: number;
  qrToken: string;
  status: FloorTableStatus;
  orderCount: number;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
  items?: Array<Pick<OrderItem, 'id' | 'item_name' | 'quantity' | 'unit_price_paise' | 'line_total_paise'>>;
}

const DEMO_TABLES = [
  { num: 1, zone: 'Window', cap: 2 },
  { num: 2, zone: 'Window', cap: 2 },
  { num: 3, zone: 'Window', cap: 4 },
  { num: 4, zone: 'Main Dining', cap: 4 },
  { num: 5, zone: 'Main Dining', cap: 4 },
  { num: 6, zone: 'Main Dining', cap: 6 },
  { num: 7, zone: 'Main Dining', cap: 4 },
  { num: 8, zone: 'Patio', cap: 4 },
  { num: 9, zone: 'Patio', cap: 6 },
  { num: 10, zone: 'Patio', cap: 2 },
  { num: 11, zone: 'Lounge', cap: 6 },
  { num: 12, zone: 'Lounge', cap: 8 },
];

const DEMO_STORE_PREFIX = 'rqr_demo_table_';

interface DemoStateShape {
  session?: TableSession;
  orders?: Array<{ id: string }>;
  order_items?: OrderItem[];
  service_requests?: Array<{ status: string }>;
}

export function loadPreviewBillingRows(): BillingRow[] {
  const byNumber = new Map<number, { token: string; state: DemoStateShape }>();

  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(DEMO_STORE_PREFIX)) continue;
      const token = key.slice(DEMO_STORE_PREFIX.length);
      const match = token.match(/(\d+)/);
      const num = match ? parseInt(match[1], 10) : 5;
      if (num < 1 || num > 12) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as DemoStateShape;
      if (parsed?.session?.status === 'closed') continue;
      byNumber.set(num, { token, state: parsed });
    }
  } catch {
    // ignore invalid localStorage rows
  }

  return DEMO_TABLES.map((t) => {
    const entry = byNumber.get(t.num);
    const session = entry?.state?.session;
    const subtotalPaise = session?.subtotal_paise ?? 0;
    const taxPaise = session?.tax_paise ?? 0;
    const totalPaise = session?.total_paise ?? 0;
    const paidPaise = session?.paid_paise ?? 0;
    const duePaise = Math.max(0, totalPaise - paidPaise);
    const hasOpenReq = (entry?.state?.service_requests ?? []).some((r) => r.status === 'open');

    let status: FloorTableStatus = 'free';
    if (hasOpenReq) status = 'needs_help';
    else if (session?.status === 'paid' || (totalPaise > 0 && duePaise === 0)) status = 'paid';
    else if (session && (totalPaise > 0 || (entry?.state?.orders?.length ?? 0) > 0)) status = 'ordering';

    return {
      tableNumber: t.num,
      label: `Table ${t.num}`,
      zone: t.zone,
      capacity: t.cap,
      qrToken: entry?.token ?? `demo-table-${t.num}`,
      status,
      orderCount: entry?.state?.orders?.length ?? 0,
      subtotalPaise,
      taxPaise,
      totalPaise,
      paidPaise,
      duePaise,
      items: entry?.state?.order_items ?? [],
    };
  });
}

export function billingRowsFromFloorCards(cards: FloorTableCard[]): BillingRow[] {
  return cards.map((card) => {
    const subtotalPaise = card.session?.subtotal_paise ?? 0;
    const taxPaise = card.session?.tax_paise ?? 0;
    const totalPaise = card.session?.total_paise ?? 0;
    const paidPaise = card.session?.paid_paise ?? 0;
    const duePaise = Math.max(0, totalPaise - paidPaise);
    return {
      tableNumber: card.table.table_number,
      label: card.table.label,
      zone: card.table.zone,
      capacity: card.table.capacity,
      qrToken: card.qrTokenPreview ?? `demo-table-${card.table.table_number}`,
      status: card.status,
      orderCount: card.orderCount,
      subtotalPaise,
      taxPaise,
      totalPaise,
      paidPaise,
      duePaise,
    };
  });
}

const STATUS_META: Record<FloorTableStatus, { label: string; cls: string }> = {
  ordering: { label: 'Ordering', cls: 'bg-[#F6EBF3] text-[#7B4B6F] border border-[#DEC2D7]' },
  paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  needs_help: { label: 'Needs Help', cls: 'bg-amber-50 text-amber-800 border border-amber-200' },
  free: { label: 'Free', cls: 'bg-stone-100 text-stone-500 border border-stone-200' },
};

interface BillingAmountTableProps {
  rows?: BillingRow[];
  variant?: 'public' | 'staff';
  onRefresh?: () => void;
  onCreateBill?: (tableNumber: number) => void;
  title?: string;
}

export function BillingAmountTable({
  rows,
  variant = 'public',
  onRefresh,
  onCreateBill,
  title = 'Table Billing Amount Table',
}: BillingAmountTableProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'paid' | 'free'>('all');
  const [expandedTable, setExpandedTable] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  const computedRows = useMemo(() => {
    if (rows) return rows;
    void tick;
    return loadPreviewBillingRows();
  }, [rows, tick]);

  const filteredRows = useMemo(() => {
    if (filter === 'all') return computedRows;
    if (filter === 'active') {
      return computedRows.filter((r) => r.status === 'ordering' || r.status === 'needs_help');
    }
    return computedRows.filter((r) => r.status === filter);
  }, [computedRows, filter]);

  const totals = useMemo(() => {
    return computedRows.reduce(
      (acc, r) => ({
        subtotalPaise: acc.subtotalPaise + r.subtotalPaise,
        taxPaise: acc.taxPaise + r.taxPaise,
        totalPaise: acc.totalPaise + r.totalPaise,
        paidPaise: acc.paidPaise + r.paidPaise,
        duePaise: acc.duePaise + r.duePaise,
        activeCount: acc.activeCount + (r.status === 'ordering' || r.status === 'needs_help' ? 1 : 0),
        paidCount: acc.paidCount + (r.status === 'paid' ? 1 : 0),
      }),
      {
        subtotalPaise: 0,
        taxPaise: 0,
        totalPaise: 0,
        paidPaise: 0,
        duePaise: 0,
        activeCount: 0,
        paidCount: 0,
      },
    );
  }, [computedRows]);

  const handleRefresh = () => {
    setTick((t) => t + 1);
    onRefresh?.();
  };

  return (
    <div className="space-y-4">
      {/* KPI Totals Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E8D5E4] bg-white p-4 shadow-card">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9B6A8E]">
            Total Billing
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none text-[#1A1719]">
            {formatINR(totals.totalPaise)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B5D66]">Across 12 tables</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
            Total Paid
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none text-emerald-800">
            {formatINR(totals.paidPaise)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-700">
            {totals.paidCount} paid table{totals.paidCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DEC2D7] bg-[#F6EBF3] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7B4B6F]">
            Balance Due
          </p>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none text-[#1A1719]">
            {formatINR(totals.duePaise)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B5D66]">
            {totals.activeCount} active bill{totals.activeCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E8D5E4] bg-[#1A1719] p-4 text-white">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#DEC2D7]">
              GST (5%)
            </p>
            <IndianRupee className="h-4 w-4 text-[#DEC2D7]" />
          </div>
          <p className="mt-1 font-serif text-3xl font-semibold leading-none">
            {formatINR(totals.taxPaise)}
          </p>
          <p className="mt-1 text-[11px] text-[#E4CFE0]">
            Subtotal {formatINR(totals.subtotalPaise)}
          </p>
        </div>
      </div>

      {/* Header Controls + Filter Chips */}
      <div className="overflow-hidden rounded-3xl border border-[#E8D5E4] bg-white shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE2EC] px-5 py-4">
          <div className="flex items-center gap-2">
            <ReceiptText className="h-5 w-5 text-[#9B6A8E]" />
            <h3 className="font-serif text-2xl font-semibold text-[#1A1719]">{title}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${computedRows.length})` },
                { id: 'active', label: `Open (${totals.activeCount})` },
                { id: 'paid', label: `Paid (${totals.paidCount})` },
                {
                  id: 'free',
                  label: `Free (${computedRows.filter((r) => r.status === 'free').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] rounded-full border px-3 text-xs font-bold transition ${
                  filter === tab.id
                    ? 'border-[#9B6A8E] bg-[#9B6A8E] text-white'
                    : 'border-[#E4CFE0] bg-[#FCF7FA] text-[#5F545B] hover:bg-[#F6EBF3]'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Refresh billing table"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4CFE0] bg-[#FCF7FA] text-[#9B6A8E] transition hover:bg-[#F6EBF3]"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Responsive Billing Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFE2EC] bg-[#FCF7FA] text-[11px] font-bold uppercase tracking-wider text-[#6B5D66]">
                <th className="px-5 py-3.5">Table</th>
                <th className="px-3 py-3.5 text-center">Rounds</th>
                <th className="px-3 py-3.5 text-right">Subtotal</th>
                <th className="px-3 py-3.5 text-right">GST (5%)</th>
                <th className="px-3 py-3.5 text-right">Total Bill</th>
                <th className="px-3 py-3.5 text-right">Paid</th>
                <th className="px-3 py-3.5 text-right">Balance Due</th>
                <th className="px-3 py-3.5 text-center">Status</th>
                {variant === 'public' && <th className="px-5 py-3.5 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7F0]">
              {filteredRows.map((row) => {
                const st = STATUS_META[row.status];
                const isExpanded = expandedTable === row.tableNumber;
                const hasItems = (row.items?.length ?? 0) > 0;

                return (
                  <FragmentRow
                    key={row.tableNumber}
                    row={row}
                    statusLabel={st.label}
                    statusCls={st.cls}
                    variant={variant}
                    hasItems={hasItems}
                    isExpanded={isExpanded}
                    onToggleExpand={() =>
                      setExpandedTable(isExpanded ? null : row.tableNumber)
                    }
                    onCreateBill={onCreateBill}
                  />
                );
              })}

              {filteredRows.length === 0 && (
                <tr>
                  <td
                    colSpan={variant === 'public' ? 9 : 8}
                    className="px-5 py-10 text-center text-sm text-[#6B5D66]"
                  >
                    No tables match this filter.
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#E4CFE0] bg-[#F6EBF3]/80 font-semibold text-[#1A1719]">
                <td className="px-5 py-3.5 font-serif text-lg">Grand Total</td>
                <td className="px-3 py-3.5 text-center">
                  {computedRows.reduce((s, r) => s + r.orderCount, 0)}
                </td>
                <td className="px-3 py-3.5 text-right">{formatINR(totals.subtotalPaise)}</td>
                <td className="px-3 py-3.5 text-right">{formatINR(totals.taxPaise)}</td>
                <td className="px-3 py-3.5 text-right font-serif text-xl font-bold text-[#9B6A8E]">
                  {formatINR(totals.totalPaise)}
                </td>
                <td className="px-3 py-3.5 text-right text-emerald-700">
                  {formatINR(totals.paidPaise)}
                </td>
                <td className="px-3 py-3.5 text-right font-bold text-[#1A1719]">
                  {formatINR(totals.duePaise)}
                </td>
                <td className="px-3 py-3.5 text-center text-xs text-[#5F545B]">
                  {totals.activeCount} open
                </td>
                {variant === 'public' && <td className="px-5 py-3.5" />}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

function FragmentRow({
  row,
  statusLabel,
  statusCls,
  variant,
  hasItems,
  isExpanded,
  onToggleExpand,
  onCreateBill,
}: {
  row: BillingRow;
  statusLabel: string;
  statusCls: string;
  variant: 'public' | 'staff';
  hasItems: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onCreateBill?: (tableNumber: number) => void;
}) {
  return (
    <>
      <tr
        onClick={hasItems ? onToggleExpand : undefined}
        className={`transition hover:bg-[#FCF7FA] ${hasItems ? 'cursor-pointer' : ''}`}
      >
        <td className="px-5 py-3.5">
          <div className="font-serif text-lg font-semibold leading-tight text-[#1A1719]">
            {row.label}
          </div>
          <div className="text-[11px] text-[#6B5D66]">
            {row.zone} · {row.capacity} seats
            {hasItems ? (isExpanded ? ' · Hide items ▲' : ' · View items ▼') : ''}
          </div>
        </td>
        <td className="px-3 py-3.5 text-center font-medium text-[#4F464C]">
          {row.orderCount > 0 ? row.orderCount : '—'}
        </td>
        <td className="px-3 py-3.5 text-right text-[#4F464C]">
          {row.subtotalPaise > 0 ? formatINR(row.subtotalPaise) : '—'}
        </td>
        <td className="px-3 py-3.5 text-right text-[#6B5D66]">
          {row.taxPaise > 0 ? formatINR(row.taxPaise) : '—'}
        </td>
        <td className="px-3 py-3.5 text-right font-serif text-lg font-semibold text-[#1A1719]">
          {row.totalPaise > 0 ? formatINR(row.totalPaise) : '—'}
        </td>
        <td className="px-3 py-3.5 text-right font-medium text-emerald-700">
          {row.paidPaise > 0 ? formatINR(row.paidPaise) : '—'}
        </td>
        <td className="px-3 py-3.5 text-right font-bold text-[#9B6A8E]">
          {row.duePaise > 0 ? formatINR(row.duePaise) : row.totalPaise > 0 ? '₹0' : '—'}
        </td>
        <td className="px-3 py-3.5 text-center">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusCls}`}
          >
            {row.status === 'needs_help' && <BellRing className="h-3 w-3" />}
            {row.status === 'paid' && <CheckCircle2 className="h-3 w-3" />}
            {statusLabel}
          </span>
        </td>
        {variant === 'public' && (
          <td
            className="px-5 py-3.5 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inline-flex items-center justify-end gap-1.5">
              {onCreateBill ? (
                <button
                  type="button"
                  onClick={() => onCreateBill(row.tableNumber)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#9B6A8E] px-2.5 text-[11px] font-bold text-white hover:bg-[#825477]"
                >
                  <Plus className="h-3 w-3" />
                  Bill
                </button>
              ) : (
                <Link
                  to={`/billing?table=${row.tableNumber}`}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#9B6A8E] px-2.5 text-[11px] font-bold text-white hover:bg-[#825477]"
                >
                  <Plus className="h-3 w-3" />
                  Bill
                </Link>
              )}
              <Link
                to={`/t/${row.qrToken}/menu`}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E4CFE0] bg-white px-2.5 text-[11px] font-bold text-[#1A1719] hover:bg-[#F6EBF3]"
              >
                <UtensilsCrossed className="h-3 w-3 text-[#9B6A8E]" />
                Order
              </Link>
              <Link
                to={`/t/${row.qrToken}/pay`}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E4CFE0] bg-[#FCF7FA] px-2.5 text-[11px] font-bold text-[#1A1719] hover:bg-[#F6EBF3]"
              >
                <CreditCard className="h-3 w-3 text-[#9B6A8E]" />
                Pay
              </Link>
            </div>
          </td>
        )}
      </tr>

      {isExpanded && row.items && row.items.length > 0 && (
        <tr className="bg-[#FCF7FA]/80">
          <td colSpan={variant === 'public' ? 9 : 8} className="px-6 py-3">
            <div className="rounded-2xl border border-[#EFE2EC] bg-white p-3.5">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#9B6A8E]">
                {row.label} — Ordered Items
              </p>
              <div className="divide-y divide-[#F5EBF2] text-xs">
                {row.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-1.5">
                    <span className="font-medium text-[#1A1719]">
                      {item.quantity}× {item.item_name}
                    </span>
                    <span className="font-semibold text-[#5F545B]">
                      {formatINR(item.unit_price_paise)} each ·{' '}
                      <strong className="text-[#1A1719]">{formatINR(item.line_total_paise)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
