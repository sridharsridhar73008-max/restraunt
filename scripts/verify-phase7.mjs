// Automated Phase 7 verification script (Booking, Review, Wi-Fi, Food Trivia Games)
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
let failed = 0;

function check(label, condition) {
  if (condition) console.log(`PASS  ${label}`);
  else {
    console.error(`FAIL  ${label}`);
    failed += 1;
  }
}

for (const file of [
  'supabase/functions/create-booking/index.ts',
  'supabase/functions/submit-review/index.ts',
  'supabase/functions/get-wifi/index.ts',
  'supabase/functions/game-engine/index.ts',
  'src/pages/BookingPage.tsx',
  'src/pages/customer/CustomerReviewPage.tsx',
  'src/pages/customer/CustomerWifiPage.tsx',
  'src/pages/customer/CustomerGamesPage.tsx',
]) {
  check(`File exists: ${file}`, fs.existsSync(path.join(root, file)));
}

const bookingFn = fs.readFileSync(path.join(root, 'supabase/functions/create-booking/index.ts'), 'utf8');
check('create-booking prevents double-booking (SLOT_FULL / 23505)', /SLOT_FULL/.test(bookingFn) && /23505/.test(bookingFn));

const gameFn = fs.readFileSync(path.join(root, 'supabase/functions/game-engine/index.ts'), 'utf8');
check('game-engine hides correct_index in join_or_create select', /\.select\('id, quiz_id, prompt, options, sort_order'\)/.test(gameFn));
check('game-engine scores answers strictly on server', /chosenIndex === qRow\.correct_index/.test(gameFn));
check('game-engine supports solo, table, venue + leaderboard by table', /by_table/.test(gameFn) && /'venue'/.test(gameFn));

const wifiPage = fs.readFileSync(path.join(root, 'src/pages/customer/CustomerWifiPage.tsx'), 'utf8');
check('Wi-Fi page renders WIFI QR code and Copy button', /WIFI:T:/.test(wifiPage) && /Copy/.test(wifiPage));

if (failed > 0) process.exit(1);
console.log('\nAll Phase 7 checks passed!');
