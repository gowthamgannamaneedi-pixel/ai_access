// What the shop pays for QuickBill: the card in Settings, the reminder, and what happens when the plan has ended.
import { PLANS, planState } from '../plans.js';
import { day, errorText, money, t, today } from '../i18n.js';
import { call, isOwner, setShop, state } from '../store.js';
import { chips, dialog, h, toast, whatsapp } from '../ui.js';
import { qrCode, upiLink } from './payment.js';

const price = (n) => money(n).replace(/\.00$/, '');
const now = () => planState(state.shop, today());
const long = (d) => day(d, 'numeric');
const toSettings = () => { location.hash = '#/settings'; };

function planText() {
  const { state: s, lastBill } = now();
  const { paidUntil } = state.shop;
  if (s === 'free') return h('p', t('plan_free'));
  const text = s === 'ended' ? t('err_PLAN_ENDED') : s === 'late' ? t('plan_late', { date: long(paidUntil), last: long(lastBill) }) : `${t(`plan_${state.shop.plan}`)} · ${t('plan_until', { date: long(paidUntil) })}`;
  return h(s === 'ok' ? 'p' : 'p.note', text);
}

export function planCard() {
  const card = h('section.card');
  let chosen = PLANS[state.shop.plan] ? state.shop.plan : 'yearly';
  let pay = null;
  let payments = [];
  function draw(problem) {
    const free = now().state === 'free';
    const amount = PLANS[chosen].price;
    const link = pay?.upiId && upiLink({ upiId: pay.upiId, name: 'QuickBill' }, amount);
    card.replaceChildren(h('div.plan', h('h2', t('plan_title')), planText(),
      !free && problem && h('p', problem),
      !free && pay && [chips(Object.entries(PLANS).map(([id, p]) => [id, `${t(`plan_${id}`)} ${price(p.price)}`]), chosen, (id) => { chosen = id; draw(); }, t('plan_title')),
        link ? [h('p', t('plan_pay', { amount: price(amount) })), qrCode(link), h('p.upi-id', pay.upiId), h('a.open-upi', { href: link }, t('open_upi'))] : h('p', t('plan_contact')),
        pay.phone && h('button', { type: 'button', onclick: () => whatsapp(pay.phone, `QuickBill: ${state.shop.name}, ${state.user.email}, ${chosen} ₹${amount}`) }, t('plan_tell'))],
      payments.length > 0 && h('div.rows', payments.map((p) => h('div.row', h('div.row-main', h('strong', t(`plan_${p.plan}`)), h('small', t('plan_until', { date: long(p.paidUntil) }))), h('span.row-num', price(p.amount)))))));
  }
  draw();
  call('GET', '/shop/plan').then(async (data) => { ({ pay, payments } = data); await setShop(data.shop); draw(); }, (err) => draw(errorText(err)));
  return card;
}

/** Said once when the app opens. Cashiers only hear it when billing is about to stop. */
export function remindPlan() {
  const { state: s, lastBill } = now();
  if (s === 'free' || s === 'ok' || (s === 'soon' && !isOwner())) return;
  const date = long(state.shop.paidUntil);
  toast(s === 'ended' ? t('err_PLAN_ENDED') : s === 'late' ? t('plan_late', { date, last: long(lastBill) }) : t('plan_soon', { date }),
    { kind: s === 'soon' ? '' : 'bad', ms: 12_000, ...(isOwner() && { action: t('plan_see'), onAction: toSettings }) });
}

/** True when the shop may make a bill. If not, says why. Asks the server first: the shop may have paid a minute ago. */
export async function mayBill() {
  if (now().state !== 'ended') return true;
  try { await setShop((await call('GET', '/auth/me')).shop); } catch { /* offline: what this device knows counts */ }
  if (!state.shop || now().state !== 'ended') return Boolean(state.shop);
  const box = dialog(t('plan_title'), [h('p', t('err_PLAN_ENDED')), !isOwner() && h('p', t('plan_ask_owner'))], {
    actions: isOwner() && h('button.main', { type: 'button', autofocus: true, onclick: () => { box.close(); toSettings(); } }, t('plan_see')),
  });
  return false;
}
