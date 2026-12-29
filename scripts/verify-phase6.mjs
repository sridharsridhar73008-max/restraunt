// Automated Phase 6 verification script (Admin panel)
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
  'src/lib/adminApi.ts',
  'src/pages/staff/AdminPage.tsx',
  'src/pages/staff/admin/MenuAdminTab.tsx',
  'src/pages/staff/admin/TablesAdminTab.tsx',
  'src/pages/staff/admin/SettingsAdminTab.tsx',
  'src/pages/staff/admin/OperationsAdminTab.tsx',
]) {
  check(`File exists: ${file}`, fs.existsSync(path.join(root, file)));
}

const adminApi = fs.readFileSync(path.join(root, 'src/lib/adminApi.ts'), 'utf8');
check('Dish photo upload targets dish-photos Storage bucket', /from\('dish-photos'\)/.test(adminApi));
check('QR token rotation supported', /rotateTableQrToken/.test(adminApi));

const tablesTab = fs.readFileSync(path.join(root, 'src/pages/staff/admin/TablesAdminTab.tsx'), 'utf8');
check('Tables tab generates downloadable QR PNGs', /QRCode\.toDataURL/.test(tablesTab) && /download =/.test(tablesTab));

const salesTab = fs.readFileSync(path.join(root, 'src/pages/staff/admin/OperationsAdminTab.tsx'), 'utf8');
check('Sales report exports CSV', /Export CSV/.test(salesTab) && /text\/csv/.test(salesTab));

if (failed > 0) process.exit(1);
console.log('\nAll Phase 6 checks passed!');
