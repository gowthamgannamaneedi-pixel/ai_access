// All bills that are open at once: tables, takeaways, deliveries, and bills put aside.
import * as cart from '../cart.js';
import { businessOf, tableNames } from '../business.js';
import { money, t } from '../i18n.js';
import { openBills, syncOpen } from '../open-bills.js';
import { state } from '../store.js';
import { dialog, field, form, h, icon } from '../ui.js';

// "Table 4", but just "Roof 1".
export const orderTitle = ({ kind, label }) => (kind === 'table' && !/^\d/.test(label) ? label : t(`${kind}_n`, { n: label }));
export const nextNumber = (kind) => String(1 + Math.max(0, ...openBills().filter((b) => b.kind === kind).map((b) => Number(b.label) || 0)));
const inUse = (bill) => bill.lines.length > 0;
const short = (n) => money(n).replace(/\.00$/, '');
function since(at) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60_000));
  return minutes < 60 ? t('minutes', { n: minutes }) : t('hours', { n: Math.floor(minutes / 60), m: minutes % 60 });
}
const unsent = (bill) => bill.lines.some((l) => l.quantity !== (l.sent || 0));

function delivery(done) {
  const box = dialog(t('delivery'), form({}, [field(t('delivery_who'), h('input', { name: 'label', required: true, maxLength: 40, autofocus: true, autocomplete: 'off' }))], t('open_bill'), async ({ label }) => {
    box.close();
    cart.newOrder('delivery', label.trim() || nextNumber('delivery'));
    done();
  }));
}

/** Draws the board into `box`. `done` runs once a bill is chosen. */
export function drawBoard(box, done) {
  const { tables } = businessOf(state.shop);
  const bills = openBills().filter(inUse);
  const pick = (fn) => () => { fn(); done(); };
  const card = (title, bill, onclick, mark) => h(`button.spot${bill ? '.busy' : ''}`, { type: 'button', onclick }, mark && icon(mark), h('strong', title),
    bill ? h('span', short(cart.totalOf(bill).grandTotal)) : h('span', t('free')),
    bill && h('small', since(bill.createdAt), tables && unsent(bill) && h('b', ` · ${t('kitchen_waits')}`)));
  const section = (title, cards, tool) => (cards.length || tool) && h('section.spots-section', h('header', h('h2', title), tool), cards.length > 0 && h('div.spots', cards));
  const of = (kind) => bills.filter((b) => b.kind === kind).map((b) => card(kind === 'table' ? b.label : orderTitle(b), b, pick(() => cart.openOrder(b)), kind === 'table' ? null : kind));
  const start = (kind, onclick) => h('button', { type: 'button', onclick }, icon('plus'), t(kind));

  const names = tableNames(state.shop.tables);
  const extra = bills.filter((b) => b.kind === 'table' && !names.includes(b.label)).map((b) => b.label);
  const held = of('held');
  box.replaceChildren(...[
    tables && section(t('tables'), [...names, ...extra].map((name) => card(name, bills.find((b) => b.kind === 'table' && b.label === name), pick(() => cart.openTable(name))))),
    tables && section(t('away'), [...of('takeaway'), ...of('delivery')], h('div.tools',
      h('button', { type: 'button', onclick: pick(cart.toCounter) }, icon('sell'), t('counter'), cart.counterLines() > 0 && ` · ${t('items', { n: cart.counterLines() })}`),
      start('takeaway', pick(() => cart.newOrder('takeaway', nextNumber('takeaway')))), start('delivery', () => delivery(done)))),
    (held.length > 0 || !tables) && section(t('held_bills'), held),
    !tables && !held.length && h('p.empty', t('no_held')),
  ].filter(Boolean));
}

export function openBoard(done) {
  const body = h('div.board');
  const draw = () => drawBoard(body, () => { box.close(); done(); });
  draw();
  const box = dialog(t('held_bills'), body, { wide: true });
  syncOpen().then(() => box.open && draw()).catch(() => {});
}

export function moveTable() {
  const busy = openBills().filter((b) => b.kind === 'table').map((b) => b.label);
  const free = tableNames(state.shop.tables).filter((n) => !busy.includes(n));
  const box = dialog(t('move_to'), h('div.spots', free.map((n) => h('button.spot', { type: 'button', onclick: () => { cart.move(n); box.close(); } }, h('strong', n), h('span', t('free'))))));
}
