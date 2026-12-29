// Automated Phase 3 verification script (Orders & Kitchen + Realtime + Sound Alert)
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
  'supabase/functions/update-order-status/index.ts',
  'src/lib/sound.ts',
  'src/lib/staffApi.ts',
  'src/pages/staff/OrdersPage.tsx',
  'src/pages/staff/KitchenPage.tsx',
]) {
  check(`File exists: ${file}`, fs.existsSync(path.join(root, file)));
}

const edgeFn = fs.readFileSync(path.join(root, 'supabase/functions/update-order-status/index.ts'), 'utf8');
check('update-order-status verifies JWT via auth.getUser()', /auth\.getUser\(\)/.test(edgeFn));
check('update-order-status checks role in public.staff_profiles', /from\('staff_profiles'\)/.test(edgeFn));
const edgeFnNoComments = edgeFn.replace(/\/\/.*$/gm, '');
check('update-order-status never trusts user_metadata', !/user_metadata/i.test(edgeFnNoComments));
check('update-order-status broadcasts tab_updated to customers', /broadcastTabUpdate/.test(edgeFn));
check('update-order-status restricts cancel to admin/counter', /cancelled[\s\S]*\['admin', 'counter'\]/.test(edgeFn));

const staffApi = fs.readFileSync(path.join(root, 'src/lib/staffApi.ts'), 'utf8');
check('staffApi subscribes to Supabase Realtime postgres_changes', /postgres_changes/.test(staffApi));
check('staffApi invokes update-order-status Edge Function', /functions\.invoke[\s\S]*update-order-status/.test(staffApi));

const ordersPage = fs.readFileSync(path.join(root, 'src/pages/staff/OrdersPage.tsx'), 'utf8');
check('Orders screen has Accept Order button', /Accept Order/.test(ordersPage));
check('Orders screen has sound alert chime + mute toggle', /playOrderAlertChime/.test(ordersPage) && /Alert On/.test(ordersPage));

const kitchenPage = fs.readFileSync(path.join(root, 'src/pages/staff/KitchenPage.tsx'), 'utf8');
for (const label of ['New', 'Preparing', 'Ready', 'Served', 'Start Preparing', 'Mark Ready', 'Mark Served']) {
  check(`Kitchen screen has stage/button: ${label}`, kitchenPage.includes(label));
}

const authCtx = fs.readFileSync(path.join(root, 'src/contexts/AuthContext.tsx'), 'utf8');
check('Preview staff login is strictly disabled when Supabase is configured', /signInPreviewRole[\s\S]{0,160}if \(isSupabaseConfigured\) return;/.test(authCtx));

if (failed > 0) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll Phase 3 checks passed!');
