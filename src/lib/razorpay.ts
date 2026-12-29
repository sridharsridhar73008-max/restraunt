import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Payment } from '@/types/database';

export interface RazorpayOrderInit {
  key_id: string;
  razorpay_order_id: string;
  amount_paise: number;
  currency: 'INR';
  restaurant_name: string;
  description: string;
}

interface RazorpayCheckoutResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: 'INR';
  name: string;
  description: string;
  order_id: string;
  theme?: { color?: string };
  method?: { upi?: boolean; card?: boolean; netbanking?: boolean; wallet?: boolean };
  handler: (response: RazorpayCheckoutResponse) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
    };
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function createRazorpayOrder(params: {
  qrToken: string;
  sessionId: string;
  sessionSecret: string;
}): Promise<RazorpayOrderInit> {
  const { data, error } = await supabase.functions.invoke<RazorpayOrderInit & { error?: string }>(
    'create-razorpay-order',
    {
      body: {
        qr_token: params.qrToken,
        session_id: params.sessionId,
        session_secret: params.sessionSecret,
      },
    },
  );
  if (error || !data || data.error) {
    throw new Error(data?.error || error?.message || 'Could not start Razorpay checkout.');
  }
  return data;
}

export async function verifyRazorpayPayment(params: {
  qrToken: string;
  sessionId: string;
  sessionSecret: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  method?: string;
}): Promise<{ verified: boolean }> {
  const { data, error } = await supabase.functions.invoke<{ verified?: boolean; error?: string }>(
    'verify-razorpay-payment',
    {
      body: {
        qr_token: params.qrToken,
        session_id: params.sessionId,
        session_secret: params.sessionSecret,
        razorpay_order_id: params.razorpayOrderId,
        razorpay_payment_id: params.razorpayPaymentId,
        razorpay_signature: params.razorpaySignature,
        method: params.method,
      },
    },
  );
  if (error || !data?.verified) {
    throw new Error(data?.error || error?.message || 'Signature verification failed.');
  }
  return { verified: true };
}

// Local Preview Mode simulator (used ONLY when VITE_SUPABASE_URL is not configured)
export function simulatePreviewRazorpayPayment(qrToken: string, method: 'upi' | 'gpay' | 'card') {
  if (isSupabaseConfigured) return;
  const key = `rqr_demo_table_${qrToken}`;
  const raw = localStorage.getItem(key);
  if (!raw) throw new Error('Demo session not found.');
  const state = JSON.parse(raw);
  const due = Math.max(0, state.session.total_paise - state.session.paid_paise);
  if (due <= 0) throw new Error('Tab is already paid.');

  const now = new Date().toISOString();
  const payment: Payment = {
    id: `demo-rzp-${Date.now().toString(36)}`,
    session_id: state.session.id,
    table_id: state.table.id,
    provider: 'razorpay',
    method,
    amount_paise: due,
    currency: 'INR',
    status: 'verified',
    razorpay_order_id: `order_test_${Date.now().toString(36)}`,
    razorpay_payment_id: `pay_test_${Math.random().toString(36).slice(2, 10)}`,
    recorded_by: null,
    verified_at: now,
    created_at: now,
    updated_at: now,
  };

  state.payments = [...(state.payments ?? []), payment];
  state.session.paid_paise += due;
  state.session.status = 'paid';
  state.session.paid_at = now;
  state.session.updated_at = now;
  for (const r of state.service_requests ?? []) {
    if (r.type === 'ask_bill' || r.type === 'cash_payment') {
      r.status = 'resolved';
      r.resolved_at = now;
    }
  }
  localStorage.setItem(key, JSON.stringify(state));

  const logKey = 'rqr_demo_verified_payments';
  const existingLog = JSON.parse(localStorage.getItem(logKey) || '[]') as Payment[];
  existingLog.push(payment);
  localStorage.setItem(logKey, JSON.stringify(existingLog));

  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel(`rqr-demo-sync-${qrToken}`);
    ch.postMessage({ type: 'tab_updated', at: Date.now() });
    ch.close();
    const staffCh = new BroadcastChannel('rqr-demo-staff-global');
    staffCh.postMessage({ type: 'staff_updated', at: Date.now() });
    staffCh.close();
  }
}
