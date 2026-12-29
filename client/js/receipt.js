import { dateTime, money, qty, t } from './i18n.js';
import { state } from './store.js';
import { h, whatsapp } from './ui.js';

export const billNumber = (sale) => sale.invoiceNo || sale.offlineRef;

export function receipt(sale) {
  const { shop } = state;
  const row = (label, value, cls = '') => h(`div.r-row${cls}`, h('span', label), h('span', value));
  const taxed = sale.taxLines?.length > 0;
  return h('article.receipt',
    h('header', h('strong', shop.name), shop.address && h('p', shop.address), shop.phone && h('p', shop.phone), taxed && shop.gstin && h('p', `GSTIN ${shop.gstin}`)),
    h('div.r-meta', h('span', `${t(taxed && !sale.waiting ? 'tax_invoice' : 'bill')} ${billNumber(sale)}`), h('span', dateTime(sale.createdAt, 'numeric')),
      sale.orderLabel && h('span', sale.orderLabel), sale.customer && h('span', [sale.customer.name, sale.customer.phone].filter(Boolean).join(' · ')), h('span', `${t('cashier')}: ${sale.cashier || ''}`)),
    sale.status === 'cancelled' && h('p.r-cancelled', t('cancelled')),
    h('div.r-items', sale.items.map((i) => h('div.r-item', h('span', i.name), h('span', money(i.total ?? i.price * i.quantity)),
      h('small', `${qty(i.quantity)} ${i.unit || ''} × ${money(i.price)}${i.hsn ? ` · HSN ${i.hsn}` : ''}`)))),
    h('div.r-sums',
      (sale.discount > 0 || taxed || sale.roundOff !== 0) && row(t('subtotal'), money(sale.subtotal)),
      sale.discount > 0 && row(t('discount'), `−${money(sale.discount)}`),
      taxed && [row(t('taxable'), money(sale.taxable)),
        sale.taxLines.map((l) => [row(`CGST ${l.rate / 2}%`, money(l.cgst)), row(`SGST ${l.rate / 2}%`, money(l.sgst))])],
      Boolean(sale.roundOff) && row(t('round_off'), money(sale.roundOff)),
      row(t('total'), money(sale.grandTotal), '.r-total'),
      sale.payments.map((p) => row(t(p.method), money(p.amount)))),
    h('footer', shop.receiptNote || t('thanks')));
}

export function printReceipt(sale) {
  document.getElementById('print').replaceChildren(receipt(sale));
  window.print();
}
export function sendReceipt(sale) {
  whatsapp(sale.customer?.phone, [
    `*${state.shop.name}*`, `${t('bill')} ${billNumber(sale)} · ${dateTime(sale.createdAt, 'numeric')}`, '',
    ...sale.items.map((i) => `${i.name} × ${qty(i.quantity)}  ${money(i.total ?? i.price * i.quantity)}`), '',
    ...(sale.discount > 0 ? [`${t('discount')}: −${money(sale.discount)}`] : []),
    `*${t('total')}: ${money(sale.grandTotal)}*`, state.shop.receiptNote || t('thanks')].join('\n'));
}
export const receiptActions = (sale) => [
  h('button', { type: 'button', onclick: () => sendReceipt(sale) }, 'WhatsApp'),
  h('button', { type: 'button', onclick: () => printReceipt(sale) }, t('print')),
];
