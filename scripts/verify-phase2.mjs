// Automated Phase 2 verification script for Edge Functions & Customer Flows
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

const fns = [
  '_shared/cors.ts',
  '_shared/supabaseAdmin.ts',
  '_shared/sessionAuth.ts',
  'join-table-session/index.ts',
  'get-table-tab/index.ts',
  'place-order/index.ts',
  'service-request/index.ts',
];

for (const fn of fns) {
  check(`Edge Function exists: ${fn}`, fs.existsSync(path.join(root, 'supabase/functions', fn)));
}

const placeOrder = fs.readFileSync(path.join(root, 'supabase/functions/place-order/index.ts'), 'utf8');
check('place-order validates table token + session secret', /validateTableAndSession/.test(placeOrder));
check('place-order loads authoritative price_paise from DB', /from\('menu_items'\)\s*\.select\([^)]*price_paise/s.test(placeOrder));
check('place-order never reads browser price/total', !/body\?\.(price|total|subtotal|unit_price)/i.test(placeOrder));
check('place-order uses client_request_id idempotency', /client_request_id/.test(placeOrder));
check('place-order broadcasts tab_updated', /broadcastTabUpdate/.test(placeOrder));

const sessionAuth = fs.readFileSync(path.join(root, 'supabase/functions/_shared/sessionAuth.ts'), 'utf8');
check('sessionAuth blocks closed sessions (SESSION_CLOSED / 409)', /SESSION_CLOSED/.test(sessionAuth) && /status:\s*409/.test(sessionAuth));
check('sessionAuth uses timingSafeEqual for session_secret', /timingSafeEqual/.test(sessionAuth));

const joinFn = fs.readFileSync(path.join(root, 'supabase/functions/join-table-session/index.ts'), 'utf8');
check('join-table-session excludes wifi_password from restaurant payload', !/wifi_password/.test(joinFn));
check('join-table-session handles unique active session race', /retry/.test(joinFn));

const srFn = fs.readFileSync(path.join(root, 'supabase/functions/service-request/index.ts'), 'utf8');
check('service-request has duplicate spam guard', /thirtySecondsAgo/.test(srFn));
check('service-request sets bill_requested on ask_bill', /bill_requested/.test(srFn));

// Check Customer screens exist
for (const page of [
  'src/components/customer/CustomerLayout.tsx',
  'src/components/customer/DishDetailSheet.tsx',
  'src/components/customer/CartDrawer.tsx',
  'src/pages/customer/CustomerHomePage.tsx',
  'src/pages/customer/CustomerMenuPage.tsx',
  'src/pages/customer/CustomerTabPage.tsx',
  'src/contexts/TableSessionContext.tsx',
  'src/lib/tableApi.ts',
]) {
  check(`Frontend file exists: ${page}`, fs.existsSync(path.join(root, page)));
}

const home = fs.readFileSync(path.join(root, 'src/pages/customer/CustomerHomePage.tsx'), 'utf8');
for (const btn of ['View Menu', 'Leave a Review', 'Connect to Wi-Fi', 'Play Games']) {
  check(`Customer Home has button: ${btn}`, home.includes(btn));
}

const tabPage = fs.readFileSync(path.join(root, 'src/pages/customer/CustomerTabPage.tsx'), 'utf8');
for (const label of ['Another phone', 'Add More', 'Call Waiter', 'Ask for Bill', 'Pay at Table']) {
  check(`Your Tab has feature: ${label}`, tabPage.includes(label));
}

// Verify zero service_role leaks in src/
const srcWalk = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(ts|tsx)$/.test(e.name)) srcWalk.push(f);
  }
}
walk(path.join(root, 'src'));
const bad = srcWalk.filter((f) => /SUPABASE_SERVICE_ROLE_KEY|service_role/i.test(fs.readFileSync(f, 'utf8')));
check('No service_role key in src/', bad.length === 0, bad.join(', '));

if (failed > 0) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll Phase 2 checks passed!');
