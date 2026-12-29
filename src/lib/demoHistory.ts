import { isSupabaseConfigured } from '@/lib/supabase';
import type { Payment } from '@/types/database';

const DEMO_PAYMENTS_LOG_KEY = 'rqr_demo_verified_payments';

function daysAgoIso(daysAgo: number, hour = 19, minute = 30): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  if (daysAgo === 0 && d.getTime() > Date.now()) {
    d.setTime(Date.now() - 15 * 60 * 1000);
  }
  return d.toISOString();
}

function buildSampleHistory(): Payment[] {
  const entries: Array<{
    id: string;
    daysAgo: number;
    hour: number;
    provider: Payment['provider'];
    method: string;
    amount_paise: number;
    table: string;
  }> = [
    // Day 1 (today)
    { id: 'hist-d0-a', daysAgo: 0, hour: 11, provider: 'razorpay', method: 'gpay', amount_paise: 74500, table: 'demo-table-3' },
    { id: 'hist-d0-b', daysAgo: 0, hour: 12, provider: 'cash', method: 'cash', amount_paise: 52000, table: 'demo-table-4' },
    // Day 2 (1 day ago)
    { id: 'hist-d1-a', daysAgo: 1, hour: 13, provider: 'razorpay', method: 'gpay', amount_paise: 64800, table: 'demo-table-2' },
    { id: 'hist-d1-b', daysAgo: 1, hour: 20, provider: 'cash', method: 'cash', amount_paise: 89000, table: 'demo-table-4' },
    // Day 3 (2 days ago)
    { id: 'hist-d2-a', daysAgo: 2, hour: 14, provider: 'razorpay', method: 'phonepe', amount_paise: 112000, table: 'demo-table-6' },
    { id: 'hist-d2-b', daysAgo: 2, hour: 21, provider: 'cash', method: 'cash', amount_paise: 46000, table: 'demo-table-1' },
    // Day 4 (3 days ago)
    { id: 'hist-d3-a', daysAgo: 3, hour: 13, provider: 'razorpay', method: 'upi', amount_paise: 93500, table: 'demo-table-5' },
    { id: 'hist-d3-b', daysAgo: 3, hour: 20, provider: 'cash', method: 'cash', amount_paise: 61500, table: 'demo-table-7' },
    // Day 5 (4 days ago)
    { id: 'hist-d4-a', daysAgo: 4, hour: 18, provider: 'razorpay', method: 'card', amount_paise: 138000, table: 'demo-table-8' },
    { id: 'hist-d4-b', daysAgo: 4, hour: 21, provider: 'cash', method: 'cash', amount_paise: 72000, table: 'demo-table-2' },
    // Day 6 (5 days ago)
    { id: 'hist-d5-a', daysAgo: 5, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 175000, table: 'demo-table-7' },
    { id: 'hist-d5-b', daysAgo: 5, hour: 21, provider: 'cash', method: 'cash', amount_paise: 98000, table: 'demo-table-3' },
    // 1 Week (6 days ago)
    { id: 'hist-d6-a', daysAgo: 6, hour: 14, provider: 'razorpay', method: 'phonepe', amount_paise: 124000, table: 'demo-table-9' },
    { id: 'hist-d6-b', daysAgo: 6, hour: 20, provider: 'cash', method: 'cash', amount_paise: 84500, table: 'demo-table-10' },
    // 1 Month (18 days ago)
    { id: 'hist-m1-a', daysAgo: 18, hour: 20, provider: 'razorpay', method: 'card', amount_paise: 245000, table: 'demo-table-8' },
    { id: 'hist-m1-b', daysAgo: 18, hour: 21, provider: 'cash', method: 'cash', amount_paise: 152000, table: 'demo-table-9' },
    // 2 Months (45 days ago)
    { id: 'hist-m2-a', daysAgo: 45, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 285000, table: 'demo-table-4' },
    { id: 'hist-m2-b', daysAgo: 45, hour: 21, provider: 'cash', method: 'cash', amount_paise: 174000, table: 'demo-table-5' },
    // 3 Months (75 days ago)
    { id: 'hist-m3-a', daysAgo: 75, hour: 19, provider: 'razorpay', method: 'phonepe', amount_paise: 310000, table: 'demo-table-6' },
    { id: 'hist-m3-b', daysAgo: 75, hour: 20, provider: 'cash', method: 'cash', amount_paise: 192000, table: 'demo-table-1' },
    // 4 Months (105 days ago)
    { id: 'hist-m4-a', daysAgo: 105, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 342000, table: 'demo-table-11' },
    { id: 'hist-m4-b', daysAgo: 105, hour: 20, provider: 'cash', method: 'cash', amount_paise: 215000, table: 'demo-table-12' },
    // 5 Months (135 days ago)
    { id: 'hist-m5-a', daysAgo: 135, hour: 19, provider: 'razorpay', method: 'upi', amount_paise: 298000, table: 'demo-table-2' },
    { id: 'hist-m5-b', daysAgo: 135, hour: 21, provider: 'cash', method: 'cash', amount_paise: 186000, table: 'demo-table-3' },
    // 6 Months (165 days ago)
    { id: 'hist-m6-a', daysAgo: 165, hour: 19, provider: 'razorpay', method: 'card', amount_paise: 365000, table: 'demo-table-7' },
    { id: 'hist-m6-b', daysAgo: 165, hour: 20, provider: 'cash', method: 'cash', amount_paise: 228000, table: 'demo-table-8' },
    // 7 Months (195 days ago)
    { id: 'hist-m7-a', daysAgo: 195, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 332000, table: 'demo-table-9' },
    { id: 'hist-m7-b', daysAgo: 195, hour: 21, provider: 'cash', method: 'cash', amount_paise: 204000, table: 'demo-table-10' },
    // 8 Months (225 days ago)
    { id: 'hist-m8-a', daysAgo: 225, hour: 19, provider: 'razorpay', method: 'phonepe', amount_paise: 389000, table: 'demo-table-4' },
    { id: 'hist-m8-b', daysAgo: 225, hour: 20, provider: 'cash', method: 'cash', amount_paise: 241000, table: 'demo-table-5' },
    // 9 Months (255 days ago)
    { id: 'hist-m9-a', daysAgo: 255, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 356000, table: 'demo-table-6' },
    { id: 'hist-m9-b', daysAgo: 255, hour: 21, provider: 'cash', method: 'cash', amount_paise: 219000, table: 'demo-table-7' },
    // 10 Months (285 days ago)
    { id: 'hist-m10-a', daysAgo: 285, hour: 19, provider: 'razorpay', method: 'card', amount_paise: 412000, table: 'demo-table-8' },
    { id: 'hist-m10-b', daysAgo: 285, hour: 20, provider: 'cash', method: 'cash', amount_paise: 258000, table: 'demo-table-9' },
    // 11 Months (315 days ago)
    { id: 'hist-m11-a', daysAgo: 315, hour: 19, provider: 'razorpay', method: 'upi', amount_paise: 395000, table: 'demo-table-11' },
    { id: 'hist-m11-b', daysAgo: 315, hour: 21, provider: 'cash', method: 'cash', amount_paise: 249000, table: 'demo-table-12' },
    // 12 Months / 1 Year (345 days ago)
    { id: 'hist-m12-a', daysAgo: 345, hour: 19, provider: 'razorpay', method: 'gpay', amount_paise: 420000, table: 'demo-table-11' },
    { id: 'hist-m12-b', daysAgo: 345, hour: 20, provider: 'cash', method: 'cash', amount_paise: 280000, table: 'demo-table-12' },
  ];

  return entries.map((e) => {
    const ts = daysAgoIso(e.daysAgo, e.hour, 15);
    return {
      id: e.id,
      session_id: `sess-${e.id}`,
      table_id: e.table,
      provider: e.provider,
      method: e.method,
      amount_paise: e.amount_paise,
      currency: 'INR',
      status: 'verified',
      razorpay_order_id: e.provider === 'razorpay' ? `order_${e.id}` : null,
      razorpay_payment_id: e.provider === 'razorpay' ? `pay_${e.id}` : null,
      recorded_by: e.provider === 'cash' ? 'preview-waiter' : null,
      verified_at: ts,
      created_at: ts,
      updated_at: ts,
    };
  });
}

// Returns live local preview payments merged with multi-day sample history
// (Strictly disabled when real Supabase credentials are configured)
export function getPreviewPaymentsWithHistory(sessionPayments: Payment[] = []): Payment[] {
  if (isSupabaseConfigured) return sessionPayments;

  let stored: Payment[] = [];
  try {
    stored = JSON.parse(localStorage.getItem(DEMO_PAYMENTS_LOG_KEY) || '[]') as Payment[];
  } catch {
    stored = [];
  }

  const byId = new Map<string, Payment>();
  for (const p of buildSampleHistory()) byId.set(p.id, p);
  for (const p of stored) byId.set(p.id, p);
  for (const p of sessionPayments) byId.set(p.id, p);

  return [...byId.values()].sort(
    (a, b) =>
      new Date(b.verified_at ?? b.created_at).getTime() -
      new Date(a.verified_at ?? a.created_at).getTime(),
  );
}
