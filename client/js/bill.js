// Bill arithmetic shared by the browser and the server, so both always agree.
// Everything is added up in whole paise; rupees only appear at the edges.

export const GST_RATES = [0, 3, 5, 12, 18, 28, 40];

export class BillError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// toFixed first: 1.005 * 100 is 100.49999999999999 in floating point.
export const toPaise = (rupees) => Math.round(Number((Number(rupees) * 100).toFixed(4)));
const toRupees = (paise) => paise / 100;

/** Splits `amount` paise over `weights` so the parts add up exactly. */
function allocate(amount, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  if (!amount || !total) return weights.map(() => 0);
  const exact = weights.map((w) => (amount * w) / total);
  const parts = exact.map(Math.floor);
  let left = amount - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left <= 0) break;
    parts[i] += 1;
    left -= 1;
  }
  return parts;
}

/**
 * @param {{items: {price:number, quantity:number, gstRate?:number}[], discount?:number,
 *          chargeGst?:boolean, pricesIncludeTax?:boolean, roundToRupee?:boolean}} input
 */
export function computeBill({ items, discount = 0, chargeGst = true, pricesIncludeTax = true, roundToRupee = true }) {
  const gross = items.map((item) => {
    const price = Number(item.price);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(price) || price < 0) throw new BillError('BAD_PRICE', 'Every item needs a valid price.');
    if (!Number.isFinite(quantity) || quantity <= 0) throw new BillError('BAD_QUANTITY', 'Every item needs a quantity above zero.');
    return Math.round(Number((toPaise(price) * quantity).toFixed(4)));
  });
  const subtotal = gross.reduce((a, b) => a + b, 0);

  const discountPaise = toPaise(discount || 0);
  if (!Number.isFinite(discountPaise) || discountPaise < 0) throw new BillError('BAD_DISCOUNT', 'The discount must be zero or more.');
  if (discountPaise > subtotal) throw new BillError('BAD_DISCOUNT', 'The discount is more than the bill.');

  const shares = allocate(discountPaise, gross);
  const byRate = new Map();
  let taxable = 0;
  let halfTax = 0;

  const lines = items.map((item, i) => {
    const net = gross[i] - shares[i];
    const rate = chargeGst ? Number(item.gstRate || 0) : 0;
    // Work out one half and double it: CGST and SGST must be equal.
    const half = pricesIncludeTax
      ? Math.round((net * rate) / 2 / (100 + rate))
      : Math.round((net * rate) / 200);
    const lineTaxable = pricesIncludeTax ? net - 2 * half : net;
    taxable += lineTaxable;
    halfTax += half;
    if (rate > 0) {
      const row = byRate.get(rate) || { rate, taxable: 0, half: 0 };
      row.taxable += lineTaxable;
      row.half += half;
      byRate.set(rate, row);
    }
    return { gross: toRupees(gross[i]), discount: toRupees(shares[i]), taxable: toRupees(lineTaxable), tax: toRupees(2 * half) };
  });

  const exactTotal = taxable + 2 * halfTax;
  const grand = roundToRupee ? Math.round(exactTotal / 100) * 100 : exactTotal;

  return {
    lines,
    subtotal: toRupees(subtotal),
    discount: toRupees(discountPaise),
    taxable: toRupees(taxable),
    cgst: toRupees(halfTax),
    sgst: toRupees(halfTax),
    tax: toRupees(2 * halfTax),
    roundOff: toRupees(grand - exactTotal),
    grandTotal: toRupees(grand),
    taxLines: [...byRate.values()]
      .sort((a, b) => a.rate - b.rate)
      .map((r) => ({ rate: r.rate, taxable: toRupees(r.taxable), cgst: toRupees(r.half), sgst: toRupees(r.half) })),
  };
}

export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'credit'];

export function checkPayments(payments, grandTotal) {
  if (!Array.isArray(payments)) throw new BillError('BAD_PAYMENT', 'Choose how the customer is paying.');
  const clean = payments.map((p) => ({ method: String(p?.method), amount: toPaise(p?.amount) }));
  for (const p of clean) {
    if (!PAYMENT_METHODS.includes(p.method)) throw new BillError('BAD_PAYMENT', 'Unknown payment method.');
    if (!Number.isFinite(p.amount) || p.amount < 0) throw new BillError('BAD_PAYMENT', 'Payment amounts must be zero or more.');
  }
  if (clean.reduce((sum, p) => sum + p.amount, 0) !== toPaise(grandTotal)) {
    throw new BillError('PAYMENT_MISMATCH', 'The payments do not add up to the bill total.');
  }
  return clean.filter((p) => p.amount > 0).map((p) => ({ method: p.method, amount: toRupees(p.amount) }));
}
