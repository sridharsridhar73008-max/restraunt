// Automated Phase 1 static & security verification script
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const schemaPath = path.join(root, 'supabase/migrations/20261223000001_initial_schema.sql');
const rlsPath = path.join(root, 'supabase/migrations/20261223000002_rls_and_security.sql');
const seedPath = path.join(root, 'supabase/seed.sql');

const schemaSql = fs.readFileSync(schemaPath, 'utf8');
const rlsSql = fs.readFileSync(rlsPath, 'utf8');
const seedSql = fs.readFileSync(seedPath, 'utf8');

const requiredTables = [
  'restaurants_settings',
  'staff_profiles',
  'tables',
  'table_sessions',
  'categories',
  'menu_items',
  'orders',
  'order_items',
  'service_requests',
  'payments',
  'reviews',
  'quizzes',
  'questions',
  'game_rooms',
  'game_players',
  'bookings',
];

let failed = 0;
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`PASS  ${label}`);
  } else {
    console.error(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
    failed += 1;
  }
}

for (const table of requiredTables) {
  check(
    `Table public.${table} created`,
    new RegExp(`create table public\\.${table}\\b`, 'i').test(schemaSql),
  );
  check(
    `RLS enabled on public.${table}`,
    new RegExp(`alter table public\\.${table} enable row level security;`, 'i').test(rlsSql),
  );
}

const schemaSqlNoComments = schemaSql.replace(/--.*$/gm, '');
const rlsSqlNoComments = rlsSql.replace(/--.*$/gm, '');

// Security traps checks
check('No deprecated auth.role() usage', !/\bauth\.role\s*\(/i.test(rlsSqlNoComments));
check('No user_metadata auth checks', !/user_metadata/i.test(rlsSqlNoComments) && !/user_metadata/i.test(schemaSqlNoComments));
check('All auth.uid() calls wrapped in SELECT', !/(?<!select\s)auth\.uid\(\)/i.test(rlsSqlNoComments));
check('SECURITY DEFINER helpers live in private schema', !/create (?:or replace )?function public\.[\s\S]{0,200}security definer/i.test(schemaSql + rlsSql));
check('wifi_password excluded from anon grant', !/grant select\s*\([^)]*wifi_password/i.test(rlsSql));
check('questions table has zero anon grant', !/on public\.questions to anon/i.test(rlsSql));
check('tables table has zero anon grant', !/on public\.tables to anon/i.test(rlsSql));
check('table_sessions table has zero anon grant', !/on public\.table_sessions to anon/i.test(rlsSql));
check('orders table has zero anon grant', !/on public\.orders to anon/i.test(rlsSql));
check('payments table has zero anon grant', !/on public\.payments to anon/i.test(rlsSql));
check('bookings table has zero anon grant', !/on public\.bookings to anon/i.test(rlsSql));
check('No double booking unique partial index', /bookings_no_double_book_idx/i.test(schemaSql));
check('One active session per table unique partial index', /table_sessions_one_active_per_table_idx/i.test(schemaSql));
check('Razorpay verification guard on payments insert policy', /provider in \('cash', 'card_pos', 'upi_pos'\)/i.test(rlsSql));
check('Storage dish-photos bucket upsert policies (INSERT+SELECT+UPDATE)', /admin_upload_dish_photos/i.test(rlsSql) && /public_read_dish_photos/i.test(rlsSql) && /admin_update_dish_photos/i.test(rlsSql));

// Check seed counts
const seededTables = (seedSql.match(/^\s*\(\d+,\s*'Table \d+'/gm) || []).length;
check('Seed includes >= 12 tables', seededTables >= 12, `found ${seededTables}`);
const seededQuestions = (seedSql.match(/^\s*\(\d+,\s*'/gm) || []).length;
check('Seed includes >= 10 quiz questions', seededQuestions >= 10, `found ${seededQuestions}`);
check('Seed uses existing public/images assets', /\/images\/south-indian\.jpg/.test(seedSql) && /\/images\/north-indian\.jpg/.test(seedSql));

// Verify no secret keys leaked in src/
const srcFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) srcFiles.push(full);
  }
}
walk(path.join(root, 'src'));
const secretPattern = /(service_role|RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|rzp_live_)/i;
const leaked = srcFiles.filter((f) => secretPattern.test(fs.readFileSync(f, 'utf8')));
check('No server secrets referenced in src/', leaked.length === 0, leaked.join(', '));

// Ensure balanced parentheses roughly in SQL files
for (const [name, content] of [['initial_schema.sql', schemaSql], ['rls_and_security.sql', rlsSql], ['seed.sql', seedSql]]) {
  const stripped = content.replace(/--.*$/gm, '').replace(/'(?:''|[^'])*'/g, "''");
  const open = (stripped.match(/\(/g) || []).length;
  const close = (stripped.match(/\)/g) || []).length;
  check(`Balanced parentheses in ${name}`, open === close, `open=${open}, close=${close}`);
}

if (failed > 0) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll Phase 1 schema, RLS, security, and seed checks passed!');
