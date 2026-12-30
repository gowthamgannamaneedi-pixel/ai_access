import qrcode from '../../vendor/qrcode.js';
import * as cart from '../cart.js';
import { toPaise } from '../bill.js';
import { businessOf } from '../business.js';
import { errorText, money, qty, t } from '../i18n.js';
import { printTicket, ticketTitle } from '../kitchen.js';
import { syncOpen } from '../open-bills.js';
import { receipt, receiptActions } from '../receipt.js';
import { refreshProducts, sendSale, state } from '../store.js';
import { ask, chips, dialog, field, h, icon, toast } from '../ui.js';
import { orderTitle } from './board.js';
import { pickCustomer } from './customers.js';

export function qrCode(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (qr.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n + 8} ${n + 8}`);
  svg.setAttribute('class', 'qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'UPI QR');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}
export const upiLink = (shop, amount) =>
  `upi://pay?pa=${encodeURIComponent(shop.upiId).replace('%40', '@')}&pn=${encodeURIComponent(shop.name)}&am=${amount.toFixed(2)}&cu=INR`;

/** What the device needs to keep if the bill has to wait for the internet. */
function offlineCopy(request, bill, lines, who) {
  const createdAt = new Date().toISOString();
  const offlineRef = `OFF-${request.clientId.slice(0, 6).toUpperCase()}`;
  const items = lines.map(({ product: p, quantity }, i) => ({
    productId: p.id, name: p.name, price: p.price, gstRate: p.gstRate, quantity, unit: p.unit, hsn: p.hsn, total: bill.lines[i].gross,
  }));
  return {
    createdAt, offlineRef, items, rules: cart.rules(),
    view: { ...bill, clientId: request.clientId, offlineRef, createdAt, items, payments: request.payments.filter((p) => p.amount > 0), status: 'completed',
      customer: who && { name: who.name, phone: who.phone }, cashier: state.user.name, orderLabel: request.orderLabel, waiting: true },
  };
}

export function openPayment(onDone) {
  const bill = cart.total();
  const total = bill.grandTotal;
  const id = cart.clientId();
  let method = 'cash';
  let received = '';
  const parts = { cash: '', upi: '', card: '', credit: '' };
  let busy = false;
  const body = h('div.payment');
  const error = h('p.error', { role: 'alert', hidden: true });
  const finish = h('button.main.pay', { type: 'button', onclick: () => save(false) }, t('finish_bill'));
  const box = dialog(t('take_payment'), [body, error], { actions: finish });

  const amounts = () => (method === 'split'
    ? Object.entries(parts).map(([m, v]) => ({ method: m, amount: Number(v) || 0 })).filter((p) => p.amount > 0)
    : [{ method, amount: total }]);
  const credit = () => amounts().find((p) => p.method === 'credit')?.amount || 0;
  const splitLeft = () => (toPaise(total) - amounts().reduce((s, p) => s + toPaise(p.amount), 0)) / 100;

  function check() {
    const change = received === '' ? null : (toPaise(Number(received) || 0) - toPaise(total)) / 100;
    const line = body.querySelector('.outcome');
    if (method === 'cash' && line) {
      line.className = `outcome${change < 0 ? ' short' : ''}`;
      line.replaceChildren(change === null ? '' : h('span', t(change < 0 ? 'short_by' : 'change')), change === null ? '' : h('strong', money(Math.abs(change))));
    }
    if (method === 'split' && line) {
      const left = splitLeft();
      line.className = `outcome${left ? ' short' : ''}`;
      line.replaceChildren(h('span', t('remaining')), h('strong', money(left)));
      body.querySelector('.pay-later-slot').replaceChildren(credit() > 0 ? whoPays() : '');
    }
    finish.disabled = busy || (method === 'cash' && change !== null && change < 0) || (method === 'split' && splitLeft() !== 0) || (credit() > 0 && !cart.customer());
  }
  function whoPays() {
    const who = cart.customer();
    return h('div.pay-later', who ? h('p', t('credit_after', { name: who.name, amount: money(who.balance + credit()) })) : h('p', t('credit_who')),
      h('button', { type: 'button', onclick: () => pickCustomer((c) => { cart.setCustomer(c?.id ?? null); draw(); }, who) }, who ? who.name : t('add_customer')));
  }
  function draw() {
    error.hidden = true;
    const panel = {
      cash: () => {
        const input = h('input.big', { type: 'text', inputMode: 'decimal', value: received, placeholder: total.toFixed(2), oninput: (e) => { received = e.target.value.replace(',', '.'); check(); } });
        const notes = [...new Set([total, ...[10, 50, 100, 500, 2000].map((n) => Math.ceil(total / n) * n)])].filter((n) => n > 0).slice(0, 5);
        return [field(t('cash_received'), input), h('div.notes', notes.map((n) => h('button', { type: 'button', onclick: () => { received = String(n); input.value = received; check(); } }, money(n).replace(/\.00$/, '')))), h('div.outcome', { role: 'status' })];
      },
      upi: () => (state.shop.upiId ? [qrCode(upiLink(state.shop, total)), h('p.upi-id', state.shop.upiId), h('p', t('upi_scan'))] : h('p', t('upi_missing'))),
      card: () => '',
      credit: whoPays,
      split: () => [['cash', 'upi', 'card', 'credit'].map((m) => field(t(m), h('input', { type: 'text', inputMode: 'decimal', value: parts[m], placeholder: '0',
        onfocus: (e) => { if (!e.target.value && splitLeft() > 0) { parts[m] = String(splitLeft()); e.target.value = parts[m]; } e.target.select(); check(); },
        oninput: (e) => { parts[m] = e.target.value.replace(',', '.'); check(); } }))),
      h('div.pay-later-slot'), h('div.outcome', { role: 'status' })],
    }[method]();
    body.replaceChildren(h('div.display', h('span', t('total')), h('strong', money(total))),
      chips(['cash', 'upi', 'card', 'credit', 'split'].map((m) => [m, t(m), icon(m)]), method, (m) => { method = m; draw(); }, t('take_payment'), '.methods'), h('div.panel', panel));
    check();
  }

  async function save(sellAnyway) {
    if (busy) return;
    busy = true;
    check();
    if (cart.order() && state.online) await syncOpen().catch(() => {});
    if (cart.clientId() !== id || toPaise(cart.total().grandTotal) !== toPaise(total)) {
      box.close();
      toast(t('err_BILL_CHANGED'), { kind: 'bad', ms: 8000 });
      return;
    }
    const order = cart.order();
    const kitchen = businessOf(state.shop).tables ? { title: ticketTitle(), told: cart.forKitchen() } : null;
    const lines = cart.lines();
    const who = cart.customer();
    const request = {
      clientId: id, items: lines.map(({ product, quantity }) => ({ productId: product.id, quantity })), discount: bill.discount,
      expectedTotal: total, payments: total ? amounts() : [], customerId: who?.id ?? null, sellAnyway,
      orderLabel: order && order.kind !== 'held' ? orderTitle(order).slice(0, 60) : '', ...(order?.version && { openVersion: order.version }),
    };
    try {
      const sale = await sendSale(request, offlineCopy(request, bill, lines, who));
      cart.done(id);
      box.close();
      showSaved(sale, onDone, kitchen);
    } catch (err) {
      busy = false;
      if (err.code === 'OUT_OF_STOCK') {
        if (await ask(t('not_enough', { list: err.short.map((s) => `${s.name} (${qty(s.stock)})`).join(', ') }), t('sell_anyway'), { danger: false })) save(true);
        else check();
      } else if (err.code === 'BILL_CHANGED') {
        await syncOpen().catch(() => {});
        box.close();
        toast(errorText(err), { kind: 'bad', ms: 8000 });
      } else if (err.code === 'PRICE_CHANGED' || err.code === 'PRODUCT_GONE') {
        await refreshProducts().catch(() => {});
        box.close();
        toast(errorText(err), { kind: 'bad', ms: 8000 });
      } else {
        error.textContent = errorText(err);
        error.hidden = false;
        check();
      }
    }
  }
  draw();
}

function showSaved(sale, onDone, kitchen) {
  const box = dialog(t('bill_saved'), [sale.waiting && h('p.note', t('bill_offline')), receipt(sale)], {
    onclose: onDone,
    actions: [kitchen?.told.length > 0 && h('button', { type: 'button', onclick: () => printTicket(kitchen.title, kitchen.told) }, icon('kitchen'), t('kitchen_ticket')), ...receiptActions(sale), h('button.main', { type: 'button', autofocus: true, onclick: () => box.close() }, t('new_bill'))],
  });
}
