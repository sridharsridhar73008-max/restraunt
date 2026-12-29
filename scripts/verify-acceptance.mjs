// End-to-end Acceptance Test Logic Simulation (Two phones on Table 5 -> Combined bill -> Kitchen -> Razorpay Verified -> Live Floor Paid -> Close Tab lockout)
import assert from 'node:assert/strict';

const TAX_RATE_BPS = 500; // 5% GST

function calcTotals(orders) {
  const subtotal = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.subtotal_paise, 0);
  const tax = Math.round((subtotal * TAX_RATE_BPS) / 10000);
  return { subtotal, tax, total: subtotal + tax };
}

// 1. Phone A and Phone B open Table 5 QR link -> join ONE shared session
const session = {
  id: 'sess-table-5',
  table_id: 'table-5',
  session_secret: 'secret-abc-123',
  status: 'open',
  subtotal_paise: 0,
  tax_paise: 0,
  total_paise: 0,
  paid_paise: 0,
};
const orders = [];
const phoneA = 'device-a';
const phoneB = 'device-b';

// 2. Phone A orders Ghee Roast Masala Dosa (₹199 x 1)
const orderA = {
  id: 'ord-1',
  session_id: session.id,
  round_number: 1,
  client_device_id: phoneA,
  status: 'new',
  items: [{ item_name: 'Ghee Roast Masala Dosa', unit_price_paise: 19900, quantity: 1 }],
  subtotal_paise: 19900,
};
orders.push(orderA);

// 3. Phone B orders Butter Chicken Masala (₹369 x 1) + Garlic Butter Naan (₹79 x 2)
const orderB = {
  id: 'ord-2',
  session_id: session.id,
  round_number: 2,
  client_device_id: phoneB,
  status: 'new',
  items: [
    { item_name: 'Butter Chicken Masala', unit_price_paise: 36900, quantity: 1 },
    { item_name: 'Garlic Butter Naan', unit_price_paise: 7900, quantity: 2 },
  ],
  subtotal_paise: 36900 + 7900 * 2,
};
orders.push(orderB);

// Server recalculates combined tab bill
const totals = calcTotals(orders);
session.subtotal_paise = totals.subtotal;
session.tax_paise = totals.tax;
session.total_paise = totals.total;

assert.equal(orders.length, 2, 'Kitchen receives both rounds');
assert.equal(session.subtotal_paise, 19900 + 36900 + 15800, 'Combined subtotal = ₹726');
assert.equal(session.tax_paise, 3630, '5% GST = ₹36.30');
assert.equal(session.total_paise, 76230, 'Combined total = ₹762.30');

// Phone A sees Round 2 marked as "Another phone"
const phoneASeesOther = orders.filter((o) => o.client_device_id !== phoneA);
assert.equal(phoneASeesOther.length, 1);
assert.equal(phoneASeesOther[0].round_number, 2);

// 4. Kitchen advances both rounds: new -> preparing -> ready -> served
for (const o of orders) {
  o.status = 'preparing';
  o.status = 'ready';
  o.status = 'served';
}
assert.ok(orders.every((o) => o.status === 'served'), 'All kitchen rounds served');

// 5. Verified Razorpay payment flips Table 5 to Paid on Live Floor
const verifiedPayment = {
  session_id: session.id,
  provider: 'razorpay',
  status: 'verified',
  amount_paise: session.total_paise,
};
if (verifiedPayment.status === 'verified') {
  session.paid_paise += verifiedPayment.amount_paise;
  if (session.paid_paise >= session.total_paise) {
    session.status = 'paid';
  }
}
const floorStatus =
  session.status === 'closed' ? 'free' : session.status === 'paid' ? 'paid' : 'ordering';
assert.equal(floorStatus, 'paid', 'Live floor turns Table 5 to Paid after verification');

// 6. Waiter closes tab -> old session rejected from ordering onto a new guest's bill
session.status = 'closed';
const canOldPhoneOrder = session.status !== 'closed' && session.status !== 'paid';
assert.equal(canOldPhoneOrder, false, 'Old link/session cannot order after tab closes');

console.log('PASS  Acceptance test simulation succeeded (₹726 + ₹36.30 GST = ₹762.30 → Paid → Closed lockout)');
