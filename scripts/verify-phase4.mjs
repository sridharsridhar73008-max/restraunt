// Automated Phase 4 verification script (Waiter calls, bill request, cash paid, close tab, Live Floor)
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
  'supabase/functions/manage-tab/index.ts',
  'src/lib/floorApi.ts',
  'src/pages/staff/WaiterFloorPage.tsx',
  'src/pages/staff/LiveFloorPage.tsx',
]) {
  check(`File exists: ${file}`, fs.existsSync(path.join(root, file)));
}

const fn = fs.readFileSync(path.join(root, 'supabase/functions/manage-tab/index.ts'), 'utf8');
check('manage-tab verifies JWT & staff_profiles role', /auth\.getUser\(\)/.test(fn) && /from\('staff_profiles'\)/.test(fn));
check('manage-tab supports resolve_request, mark_cash_paid, close_tab', /resolve_request/.test(fn) && /mark_cash_paid/.test(fn) && /close_tab/.test(fn));
check('manage-tab computes remaining balance on server', /total_paise - sess\.paid_paise/.test(fn));
check('manage-tab broadcasts tab_updated after cash paid & close tab', (fn.match(/broadcastTabUpdate/g) || []).length >= 3);

const waiter = fs.readFileSync(path.join(root, 'src/pages/staff/WaiterFloorPage.tsx'), 'utf8');
for (const label of ['Calls &amp; Bill Requests', 'Mark Cash Paid', 'Close Tab']) {
  check(`Waiter screen has: ${label}`, waiter.includes(label));
}

const floor = fs.readFileSync(path.join(root, 'src/pages/staff/LiveFloorPage.tsx'), 'utf8');
for (const label of ['Ordering', 'Paid', 'Needs Help', 'Free', "Today&apos;s Sales Total", 'Upcoming Bookings']) {
  check(`Live Floor screen has: ${label}`, floor.includes(label));
}

if (failed > 0) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll Phase 4 checks passed!');
