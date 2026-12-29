// Automated Phase 5 verification script (Razorpay test mode + server signature & webhook verification)
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
let failed = 0;

function check(label, condition, detail = '') {
  if (condition) console.log(`PASS  ${label}`);
  else {
    console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    failed += 1;
  }
}

for (const file of [
  'supabase/functions/_shared/crypto.ts',
  'supabase/functions/create-razorpay-order/index.ts',
  'supabase/functions/verify-razorpay-payment/index.ts',
  'supabase/functions/razorpay-webhook/index.ts',
  'src/lib/razorpay.ts',
  'src/pages/customer/CustomerPayPage.tsx',
]) {
  check(`File exists: ${file}`, fs.existsSync(path.join(root, file)));
}

const createOrder = fs.readFileSync(path.join(root, 'supabase/functions/create-razorpay-order/index.ts'), 'utf8');
check('create-razorpay-order computes amount strictly from DB', /session\.total_paise - session\.paid_paise/.test(createOrder));
check('create-razorpay-order never trusts browser amount', !/body\?\.(amount|total)/i.test(createOrder));
const createOrderNoComments = createOrder.replace(/\/\/.*$/gm, '');
const lastResponseBlock = createOrderNoComments.slice(createOrderNoComments.lastIndexOf('return jsonResponse('));
check('create-razorpay-order never returns RAZORPAY_KEY_SECRET', !/keySecret/.test(lastResponseBlock));

const verifyFn = fs.readFileSync(path.join(root, 'supabase/functions/verify-razorpay-payment/index.ts'), 'utf8');
check('verify-razorpay-payment verifies HMAC-SHA256 signature', /hmacSha256Hex/.test(verifyFn) && /timingSafeEqualHex/.test(verifyFn));
check('verify-razorpay-payment verifies order belongs to session', /paymentRow\.session_id !== auth\.data\.session\.id/.test(verifyFn));

const webhookFn = fs.readFileSync(path.join(root, 'supabase/functions/razorpay-webhook/index.ts'), 'utf8');
check('razorpay-webhook reads raw body for signature verification', /req\.text\(\)/.test(webhookFn));
check('razorpay-webhook verifies x-razorpay-signature', /x-razorpay-signature/.test(webhookFn) && /timingSafeEqualHex/.test(webhookFn));
check('razorpay-webhook enforces idempotency with webhook_event_id', /webhook_event_id/.test(webhookFn));

const payPage = fs.readFileSync(path.join(root, 'src/pages/customer/CustomerPayPage.tsx'), 'utf8');
for (const label of ['Online', 'Offline', 'Pay Online', 'Pay Cash to Waiter', 'Not now', 'Payment Verified!']) {
  check(`Customer Pay page has: ${label}`, payPage.includes(label));
}

// Verify no secret leaked into src/
const clientRzp = fs.readFileSync(path.join(root, 'src/lib/razorpay.ts'), 'utf8');
check('No RAZORPAY_KEY_SECRET in src/lib/razorpay.ts', !/RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET/.test(clientRzp));

if (failed > 0) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll Phase 5 checks passed!');
