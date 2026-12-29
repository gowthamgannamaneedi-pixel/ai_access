import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GST_RATES, checkPayments, computeBill, toPaise } from '../client/js/bill.js';

const item = (price, quantity = 1, gstRate = 0) => ({ price, quantity, gstRate });
const exact = { roundToRupee: false };

test('GST is taken out of prices that include it', () => {
  const b = computeBill({ items: [item(105, 1, 5)], ...exact });
  assert.deepEqual([b.taxable, b.cgst, b.sgst, b.grandTotal], [100, 2.5, 2.5, 105]);
});
test('GST is added on top when prices do not include it', () => {
  const b = computeBill({ items: [item(100, 2, 18)], pricesIncludeTax: false, ...exact });
  assert.deepEqual([b.taxable, b.cgst, b.sgst, b.grandTotal], [200, 18, 18, 236]);
});
test('a shop without a GSTIN charges no GST', () => {
  const b = computeBill({ items: [item(118, 1, 18)], chargeGst: false });
  assert.deepEqual([b.tax, b.taxable, b.grandTotal, b.taxLines.length], [0, 118, 118, 0]);
});
test('a discount lowers the taxable value and is shared over the lines', () => {
  const b = computeBill({ items: [item(100, 1, 18), item(50, 1, 5), item(50)], discount: 20, ...exact });
  assert.deepEqual(b.lines.map((l) => l.discount), [10, 5, 5]);
  assert.equal(b.grandTotal, 180);
  assert.equal(toPaise(b.taxLines[1].taxable), toPaise(90 - 2 * 6.86));
});
test('rounding to the rupee is shown as its own amount', () => {
  const b = computeBill({ items: [item(10.4)] });
  assert.deepEqual([b.grandTotal, b.roundOff], [10, -0.4]);
  assert.deepEqual([computeBill({ items: [item(10.5)] }).grandTotal], [11]);
});
test('loose goods and awkward decimals', () => {
  assert.equal(computeBill({ items: [item(60, 0.25)], ...exact }).grandTotal, 15);
  assert.equal(computeBill({ items: [item(0.1), item(0.2)], ...exact }).grandTotal, 0.3);
  assert.equal(toPaise(1.005), 101);
});
test('bad input is refused', () => {
  for (const [input, code] of [
    [{ items: [item(-1)] }, 'BAD_PRICE'], [{ items: [item(1, 0)] }, 'BAD_QUANTITY'], [{ items: [item(1, NaN)] }, 'BAD_QUANTITY'],
    [{ items: [item(10)], discount: 11 }, 'BAD_DISCOUNT'], [{ items: [item(10)], discount: -1 }, 'BAD_DISCOUNT'], [{ items: [item(10)], discount: 'x' }, 'BAD_DISCOUNT'],
  ]) assert.throws(() => computeBill(input), { code });
});
test('payments must add up exactly', () => {
  assert.deepEqual(checkPayments([{ method: 'cash', amount: 0.1 }, { method: 'upi', amount: 0.2 }, { method: 'card', amount: 0 }], 0.3).length, 2);
  assert.throws(() => checkPayments([{ method: 'cash', amount: 9 }], 10), { code: 'PAYMENT_MISMATCH' });
  assert.throws(() => checkPayments([{ method: 'cash', amount: 20 }, { method: 'upi', amount: -10 }], 10), { code: 'BAD_PAYMENT' });
  assert.throws(() => checkPayments([{ method: 'cheque', amount: 10 }], 10), { code: 'BAD_PAYMENT' });
});
test('5,000 random bills: every part adds up to the total', () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 5000; i += 1) {
    const items = Array.from({ length: 1 + random(8) }, () => item(random(100000) / 100, (1 + random(5000)) / 1000, GST_RATES[random(GST_RATES.length)]));
    const max = computeBill({ items }).subtotal;
    const b = computeBill({ items, discount: random(Math.round(max * 100) + 1) / 100, pricesIncludeTax: random(2) === 0, roundToRupee: random(2) === 0 });
    const p = toPaise;
    assert.equal(p(b.taxable) + p(b.cgst) + p(b.sgst) + p(b.roundOff), p(b.grandTotal));
    assert.equal(b.lines.reduce((s, l) => s + p(l.taxable) + p(l.tax), 0), p(b.taxable) + p(b.tax));
    assert.equal(b.lines.reduce((s, l) => s + p(l.discount), 0), p(b.discount));
    assert.equal(b.taxLines.reduce((s, l) => s + p(l.cgst), 0), p(b.cgst));
    assert.ok(b.grandTotal >= 0 && Math.abs(b.roundOff) <= 0.5);
  }
});
