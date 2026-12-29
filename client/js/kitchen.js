// The ticket for the kitchen: only what it has not heard yet, in big letters and without prices.
import * as cart from './cart.js';
import { dateTime, qty, t } from './i18n.js';
import { syncOpen } from './open-bills.js';
import { state } from './store.js';
import { dialog, h, toast } from './ui.js';
import { orderTitle } from './views/board.js';

export const ticketTitle = () => (cart.order() ? orderTitle(cart.order()) : t('counter'));
export const kitchenTicket = (title, told) => h('article.receipt.ticket', h('header', h('strong', title)),
  h('div.r-meta', h('span', dateTime(new Date())), h('span', state.user.name)),
  told.map((l) => h(`div.t-item${l.quantity < 0 ? '.gone' : ''}`, h('b', qty(Math.abs(l.quantity))), h('span', l.quantity < 0 && h('em', `${t('cancelled')}: `), l.product.name, l.product.unit !== 'pcs' && ` (${l.product.unit})`, l.note && h('small', l.note)))));
export function printTicket(title, told) {
  document.getElementById('print').replaceChildren(kitchenTicket(title, told));
  window.print();
}

export async function sendToKitchen() {
  // First hear what the other devices already sent, so nothing is cooked twice.
  if (cart.order() && state.online) await syncOpen().catch(() => {});
  const told = cart.forKitchen();
  const id = cart.clientId();
  const title = ticketTitle();
  if (!told.length) { toast(t('kitchen_has_all')); return; }
  const sent = () => {
    box.close();
    if (cart.clientId() === id) cart.kitchenKnows(told);
  };
  const box = dialog(t('kitchen_ticket'), kitchenTicket(title, told), { actions: [
    h('button', { type: 'button', onclick: sent }, t('told_kitchen')),
    h('button.main', { type: 'button', autofocus: true, onclick: () => { sent(); printTicket(title, told); } }, t('print'))] });
}
