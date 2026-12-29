import { day, errorText, money, qty, t, today } from '../i18n.js';
import { call, state } from '../store.js';
import { picture } from '../pictures.js';
import { ask, dialog, downloadCsv, emptyNote, field, form, h, pageHead, toast } from '../ui.js';
import { datePicker, presets } from './sales.js';

const short = (n) => (n >= 1e5 ? `₹${+(n / 1e5).toFixed(1)}L` : n >= 1e4 ? `₹${+(n / 1e3).toFixed(1)}K` : `₹${Math.round(n).toLocaleString('en-IN')}`);
function niceTop(max) {
  const step = 10 ** Math.floor(Math.log10(max || 1));
  return [1, 2, 4, 5, 10].map((m) => m * step).find((n) => n >= max) || max;
}

/** Sales per day, or per month when there are too many days to tell apart. */
function salesChart(days) {
  let bars = days.map((d) => ({ label: day(d.day), total: d.total, bills: d.bills }));
  if (days.length > 62) {
    const months = new Map();
    for (const d of days) {
      const m = months.get(d.day.slice(0, 7)) || { label: new Date(d.day).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }), total: 0, bills: 0 };
      m.total += d.total;
      m.bills += d.bills;
      months.set(d.day.slice(0, 7), m);
    }
    bars = [...months.values()];
  }
  const top = niceTop(Math.max(...bars.map((b) => b.total)));
  const every = Math.ceil(bars.length / 6);
  const tip = h('div.tip', { hidden: true });
  const show = (b, el) => {
    tip.replaceChildren(h('strong', money(b.total)), h('span', `${b.label} · ${b.bills} ${t('bills').toLowerCase()}`));
    tip.hidden = false;
    const x = el.offsetLeft + el.offsetWidth / 2;
    const room = el.parentElement.offsetWidth;
    tip.style.left = `${Math.min(room - tip.offsetWidth / 2, Math.max(tip.offsetWidth / 2, x))}px`;
  };
  const hide = () => { tip.hidden = true; };
  return h('figure.chart',
    h('div.plot', h('div.axis', { 'aria-hidden': 'true' }, [1, 0.5, 0].map((f) => h('span', short(top * f)))),
      h('div.columns', { onpointerleave: hide }, bars.map((b) => {
        const el = h('div.column', { tabIndex: 0, role: 'img', 'aria-label': `${b.label}: ${money(b.total)}`, onpointerenter: () => show(b, el), onfocus: () => show(b, el), onblur: hide },
          h('i', { style: { height: `${(b.total / top) * 100}%` } }));
        return el;
      }), tip)),
    h('div.x-axis', { 'aria-hidden': 'true' }, bars.map((b, i) => h('span', i % every === 0 ? b.label : ''))),
    h('details', h('summary', t('as_table')), h('table', h('thead', h('tr', h('th', t('date')), h('th', t('bills')), h('th', t('sales')))),
      h('tbody', bars.map((b) => h('tr', h('td', b.label), h('td', b.bills), h('td', money(b.total))))))));
}
const meter = (label, value, max, note) => h('div.meter', h('span', label, note && h('small', ` ${note}`)), h('span', money(value)), h('i', { style: { width: `${max ? Math.max(1, (value / max) * 100) : 0}%` } }));
const card = (title, ...children) => h('section.card', h('h2', title), children);

export function reportsView(root) {
  const [from, to] = presets().last_7;
  const range = { from, to };
  let turn = 0;
  const body = h('div.report', h('p.empty', t('loading')));
  const stock = h('div.report');

  async function load() {
    turn += 1;
    const mine = turn;
    body.classList.add('stale');
    try {
      const query = new URLSearchParams(range);
      const [r, { expenses }] = await Promise.all([call('GET', `/reports?${query}`), call('GET', `/expenses?${query}`)]);
      if (mine === turn) body.replaceChildren(...draw(r, expenses));
    } catch (err) {
      if (mine === turn) body.replaceChildren(emptyNote(errorText(err)));
    } finally {
      if (mine === turn) body.classList.remove('stale');
    }
  }
  async function loadStock() {
    const data = await call('GET', '/reports/stock').catch(() => null);
    if (!data) return;
    const rows = (list, note) => (list.length ? h('div.rows', list.map((p) => h('div.row', h('div.row-main', picture(state.products.find((x) => x.id === p.id) || p), h('strong', p.name), h('small', note(p))), h('span.row-num', `${qty(p.stock)} ${p.unit}`)))) : h('p.empty', t('all_good')));
    stock.replaceChildren(
      card(t('reorder'), rows(data.reorder, (p) => (p.daysLeft === null ? t('low_stock') : t('days_left', { n: p.daysLeft })))),
      card(t('not_selling'), rows(data.idle, (p) => `${t('idle_for', { n: p.idleDays })} · ${money(p.value)}`)));
  }
  function draw(r, expenses) {
    const line = (label, value, cls = '') => h(`div.sum${cls}`, h('span', label), h('span', money(value)));
    const most = Math.max(0, ...r.topProducts.map((p) => p.total));
    const paid = r.methods.reduce((n, m) => n + m.amount, 0);
    return [
      h('div.figures', [[t('sales'), money(r.total)], [t('bills'), r.bills], [t('profit'), money(r.profit)], [t('total_due'), money(r.dues.total)]].map(([label, value]) => h('div', h('span', label), h('strong', value)))),
      h('section.card.span', h('h2', t('sales_by_day')), r.total ? salesChart(r.days) : h('p.empty', t('no_sales_yet'))),
      h('div.stack', card(t('profit_sum'), line(t('sales_no_gst'), r.netSales), line(t('goods_cost'), -r.cost), line(t('expenses'), -r.expenses), line(t('profit'), r.profit, '.strong'),
        r.billsWithoutCost > 0 && h('small', t('no_cost_note', { n: r.billsWithoutCost }))),
      card(t('how_paid'), r.methods.length ? ['cash', 'upi', 'card', 'credit'].map((m) => [m, r.methods.find((x) => x.method === m)?.amount || 0]).filter(([, n]) => n > 0).map(([m, n]) => meter(t(m), n, paid, `${Math.round((n / paid) * 100)}%`)) : h('p.empty', t('no_sales_yet'))),
      card(t('best_sellers'), r.topProducts.length ? r.topProducts.map((p) => meter(p.name, p.total, most, `×${qty(p.quantity)}`)) : h('p.empty', t('no_sales_yet'))),
      card(t('gst_report'), r.gst.length ? [h('table', h('thead', h('tr', [t('rate'), t('taxable'), 'CGST', 'SGST'].map((x) => h('th', x)))),
        h('tbody', r.gst.map((g) => h('tr', h('td', `${g.rate}%`), h('td', money(g.taxable)), h('td', money(g.cgst)), h('td', money(g.sgst)))))),
      h('button', { type: 'button', onclick: () => downloadCsv(`gst-${r.from}-${r.to}.csv`, [['Rate %', 'Taxable value', 'CGST', 'SGST'], ...r.gst.map((g) => [g.rate, g.taxable, g.cgst, g.sgst])]) }, t('download_csv'))]
        : h('p.empty', t(state.shop.gstin ? 'no_sales_yet' : 'gst_off'))),
      h('section.card', h('header', h('h2', t('expenses')), h('button', { type: 'button', onclick: addExpense }, t('add_expense'))),
        expenses.length ? h('div.rows', expenses.map((e) => h('div.row', h('button.row-main', { type: 'button', 'aria-label': `${t('delete')}: ${e.title}`, onclick: () => removeExpense(e) }, h('strong', e.title), h('small', `${day(e.date)} · ${t('delete')}`)), h('span.row-num', money(e.amount))))) : h('p.empty', t('all_good')))),
    ];
  }
  function addExpense() {
    const box = dialog(t('add_expense'), form({}, [field(t('what_for'), h('input', { name: 'title', required: true, maxLength: 120, autofocus: true })),
      h('div.pair', field(t('amount'), h('input', { name: 'amount', type: 'text', inputMode: 'decimal', required: true, placeholder: '₹' })), field(t('date'), h('input', { name: 'date', type: 'date', value: today(), max: today() })))],
    t('save'), async (values) => {
      await call('POST', '/expenses', { ...values, amount: values.amount.replace(',', '.') });
      box.close();
      load();
    }));
  }
  async function removeExpense(e) {
    if (!(await ask(t('delete_expense_q', { name: e.title }), t('delete')))) return;
    try { await call('DELETE', `/expenses/${e.id}`); load(); } catch (err) { toast(errorText(err), { kind: 'bad' }); }
  }

  root.replaceChildren(pageHead(t('nav_reports')), h('div.filters', datePicker(range, load)), body, stock);
  load();
  loadStock();
  return () => { turn += 1; };
}
