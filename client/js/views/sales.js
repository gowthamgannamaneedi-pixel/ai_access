import { dateTime, errorText, money, t, today } from '../i18n.js';
import { billNumber, receipt, receiptActions } from '../receipt.js';
import { call, isOwner, off, on, refreshCustomers, refreshProducts, state, syncSales } from '../store.js';
import { ask, chips, dialog, downloadCsv, emptyNote, h, icon, pageHead, toast } from '../ui.js';

const shift = (date, days) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
export function presets() {
  const now = today();
  const month = now.slice(0, 8);
  const lastEnd = shift(`${month}01`, -1);
  return { today: [now, now], last_7: [shift(now, -6), now], this_month: [`${month}01`, now], last_month: [`${lastEnd.slice(0, 8)}01`, lastEnd] };
}
/** One row of dates, used by the history and the reports. */
export function datePicker(range, onChange) {
  const box = h('div.dates');
  const set = (from, to) => { range.from = from; range.to = to < from ? from : to; draw(); onChange(); };
  function draw() {
    const all = presets();
    const current = Object.keys(all).find((k) => all[k][0] === range.from && all[k][1] === range.to);
    const pick = (key) => h('input', { type: 'date', value: range[key], max: today(), 'aria-label': t(key), onchange: (e) => e.target.value && (key === 'from' ? set(e.target.value, range.to) : set(range.from > e.target.value ? e.target.value : range.from, e.target.value)) });
    box.replaceChildren(chips(Object.keys(all).map((k) => [k, t(k)]), current, (k) => set(...all[k]), t('date')), h('span.from-to', pick('from'), '–', pick('to')));
  }
  draw();
  return box;
}

const HOW = { cash: 'green', upi: 'violet', card: 'sky', credit: 'orange', split: 'teal', cancelled: 'slate' };
const wayOf = (s) => (s.status === 'cancelled' ? 'cancelled' : s.payments.length > 1 ? 'split' : s.payments[0]?.method || 'cash');
const how = (s) => h(`span.pic.${HOW[wayOf(s)]}`, icon(wayOf(s)));

export function salesView(root) {
  const range = { from: today(), to: today() };
  let sales = [];
  let turn = 0;
  const waiting = h('div');
  const list = h('div.rows');
  const sum = h('div.display');
  let timer;
  const search = h('input', { type: 'search', placeholder: t('search_bills'), 'aria-label': t('search_bills'), oninput: () => { clearTimeout(timer); timer = setTimeout(load, 250); } });

  const row = (s, note) => h(`div.row${s.status === 'cancelled' ? '.off' : ''}`, h('button.row-main', { type: 'button', onclick: () => openSale(s, load) }, how(s), h('strong', billNumber(s)),
    h('small', [dateTime(s.createdAt), s.orderLabel, s.customer?.name, s.cashier].filter(Boolean).join(' · ')), note),
  h('span.row-num', h('small', t(wayOf(s))), h('span', money(s.grandTotal))));

  function drawWaiting() {
    waiting.replaceChildren(state.pending.length ? h('section.waiting', h('header', h('h2', t('waiting', { n: state.pending.length })), h('button', { type: 'button', onclick: () => syncSales() }, t('try_again'))),
      h('div.rows', state.pending.map((s) => row(s.view, s.error && h('small.bad', s.error))))) : '');
  }
  async function load() {
    turn += 1;
    const mine = turn;
    list.classList.add('stale');
    try {
      const data = await call('GET', `/sales?${new URLSearchParams({ ...range, q: search.value })}`);
      if (mine !== turn) return;
      sales = data.sales;
      const good = sales.filter((s) => s.status !== 'cancelled');
      sum.replaceChildren(h('span', `${good.length} ${t('bills').toLowerCase()}`), h('strong', money(good.reduce((n, s) => n + Math.round(s.grandTotal * 100), 0) / 100)));
      list.replaceChildren(...(sales.length ? sales.map((s) => row(s)) : [emptyNote(t('no_bills'))]));
      if (data.more) list.append(h('p.empty', t('more_bills')));
    } catch (err) {
      if (mine !== turn) return;
      sales = [];
      sum.replaceChildren();
      list.replaceChildren(emptyNote(errorText(err)));
    } finally {
      if (mine === turn) list.classList.remove('stale');
    }
  }
  const exportCsv = () => sales.length && downloadCsv(`quickbill-${range.from}-${range.to}.csv`, [
    ['Bill', 'Date', 'Customer', 'Phone', 'Items', 'Subtotal', 'Discount', 'Taxable', 'CGST', 'SGST', 'Round off', 'Total', 'Payment', 'Status', 'Cashier'],
    ...sales.map((s) => [s.invoiceNo, new Date(s.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), s.customer?.name || '', s.customer?.phone || '', s.items.length, s.subtotal, s.discount,
      s.taxable, s.cgst, s.sgst, s.roundOff, s.grandTotal, s.payments.map((p) => `${p.method} ${p.amount}`).join(' + '), s.status, s.cashier])]);

  root.replaceChildren(pageHead(t('nav_sales'), h('button', { type: 'button', onclick: exportCsv }, t('download_csv'))), waiting, h('div.filters', datePicker(range, load), search), sum, list);
  drawWaiting();
  load();
  const changed = () => drawWaiting();
  on('status', changed);
  on('sent', load);
  return () => { clearTimeout(timer); turn += 1; off('status', changed); off('sent', load); };
}

function openSale(sale, onChange) {
  const cancel = isOwner() && !sale.waiting && sale.status !== 'cancelled' && h('button.danger', { type: 'button', onclick: async () => {
    const paid = sale.payments.filter((p) => p.method !== 'credit').reduce((n, p) => n + Math.round(p.amount * 100), 0) / 100;
    if (!(await ask(t('cancel_bill_q', { no: sale.invoiceNo, amount: money(paid) }), t('cancel_bill'), { no: t('keep_bill') }))) return;
    try {
      await call('POST', `/sales/${sale.id}/cancel`);
      box.close();
      toast(t('cancelled'), { kind: 'good' });
      refreshProducts().catch(() => {});
      refreshCustomers().catch(() => {});
      onChange();
    } catch (err) { toast(errorText(err), { kind: 'bad' }); }
  } }, t('cancel_bill'));
  const box = dialog(billNumber(sale), [sale.waiting && h('p.note', t('bill_offline')), receipt(sale)], { actions: [cancel, ...receiptActions(sale)] });
}
