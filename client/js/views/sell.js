import * as cart from '../cart.js';
import { businessOf } from '../business.js';
import { money, qty, t } from '../i18n.js';
import { sendToKitchen } from '../kitchen.js';
import { openBills, syncOpen } from '../open-bills.js';
import { beep, openScanner } from '../scanner.js';
import { isOwner, off, on, state } from '../store.js';
import { pictogram, picture } from '../pictures.js';
import { ask, chips, dialog, field, form, h, icon, toast } from '../ui.js';
import { canListen, listen, understand } from '../voice.js';
import { drawBoard, moveTable, nextNumber, openBoard, orderTitle } from './board.js';
import { pickCustomer } from './customers.js';
import { openPayment } from './payment.js';
import { mayBill } from './plan.js';
import { addByBarcode, openProduct } from './products.js';

const MOST_TILES = 150;
const digitsOnly = (s) => /^\d{6,}$/.test(s);

export function sellView(root) {
  const biz = businessOf(state.shop);
  // A restaurant starts from its tables, everybody else from the goods.
  let choosing = biz.tables && !cart.order() && !cart.counterLines();
  let category = null;
  const board = h('section.board');
  const title = h('h1.shelf-name');
  const others = h('button.others', { type: 'button', onclick: () => (biz.tables ? toBoard() : openBoard(() => {})) });
  const searchText = t(biz.stock ? 'search_products' : 'search_items');
  const search = h('input', { type: 'search', placeholder: searchText, 'aria-label': searchText, autocomplete: 'off', enterKeyHint: 'done' });
  const categories = h('div');
  const grid = h('div.tiles');
  const slip = h('aside.bill', { 'aria-label': t('this_bill') });
  const peek = h('button.peek', { type: 'button', onclick: () => root.classList.add('bill-open') });

  // --- Products ---
  const matches = () => {
    const q = search.value.trim().toLowerCase();
    return state.products.filter((p) => (q ? `${p.name} ${p.barcode} ${p.sku} ${p.category}`.toLowerCase().includes(q) : !category || p.category === category));
  };
  // Kept between drawings, so photos do not blink.
  const photos = new Map();
  function photoOf(p) {
    const key = [p.id, p.name, p.category, p.imageUrl].join('|');
    if (!photos.has(key)) photos.set(key, picture(p));
    return photos.get(key);
  }
  function drawTiles() {
    const names = [...new Set(state.products.map((p) => p.category))].sort();
    if (category && !names.includes(category)) category = null;
    categories.replaceChildren(names.length > 1 ? chips([[null, t('all'), pictogram('bag', '.small')], ...names.map((n) => [n, n, picture({ category: n }, '.small')])], search.value ? undefined : category,
      (c) => { category = c; search.value = ''; drawTiles(); }, t('category'), '.shelves') : '');
    if (!state.products.length) {
      grid.replaceChildren(h('div.empty', h('p', t(isOwner() ? 'no_products' : 'ask_owner_products')),
        isOwner() && h('button.main', { type: 'button', onclick: () => openProduct() }, t(biz.add))));
      return;
    }
    const found = matches();
    grid.replaceChildren(...found.slice(0, MOST_TILES).map((p) => {
      const n = cart.inBill(p.id);
      const low = p.trackStock && p.stock <= p.minStock;
      const more = () => { cart.add(p.id); beep(); };
      // The whole card adds one: the first button is stretched over it.
      return h(`div.tile${n ? '.chosen' : ''}`, photoOf(p), h('span.tile-name', p.name),
        low && h(`small.tile-stock${p.stock <= 0 ? '.out' : ''}`, p.stock <= 0 ? t('out_of_stock') : t('left', { n: qty(p.stock) })),
        h('div.tile-end', h('span.tile-price', money(p.price).replace(/\.00$/, ''), p.unit !== 'pcs' && h('small', `/ ${p.unit}`)),
          h('span.tile-buy', n > 0 && [h('button.less', { type: 'button', 'data-key': `t-${p.id}`, 'aria-label': `${p.name} −1`, onclick: () => cart.add(p.id, -Math.min(1, cart.inBill(p.id))) }, icon('minus')), h('b', qty(n))],
          h('button.more', { type: 'button', 'data-key': `t+${p.id}`, 'aria-label': `${t('add')}: ${p.name}`, onclick: more }, n ? icon('plus') : t('add')))));
    }));
    if (!found.length) grid.append(h('p.empty', t('no_match')));
  }

  function byBarcode(code) {
    const product = state.products.find((p) => p.barcode && p.barcode === code);
    if (!product) return null;
    cart.add(product.id);
    beep();
    return product;
  }
  function enter() {
    const text = search.value.trim();
    if (!text) return;
    if (!byBarcode(text)) {
      if (digitsOnly(text)) {
        addByBarcode(text, (p) => cart.add(p.id));
      } else {
        const [first] = matches();
        if (!first) return;
        cart.add(first.id);
        beep();
      }
    }
    search.value = '';
    drawTiles();
  }
  search.addEventListener('input', drawTiles);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } });

  const scan = () => openScanner((code) => {
    const product = byBarcode(code);
    if (product) return `${product.name} ×${qty(cart.inBill(product.id))}`;
    addByBarcode(code, (p) => cart.add(p.id));
    return true;
  });
  const mic = canListen && h('button.square', { type: 'button', 'aria-label': t('speak'), title: t('speak'), onclick: async () => {
    mic.classList.add('live');
    toast(t('listening'));
    try {
      const { found, missed } = understand(await listen(), state.products);
      found.forEach(({ product, quantity }) => cart.add(product.id, quantity));
      if (found.length) toast(found.map((f) => `${f.product.name} ×${qty(f.quantity)}`).join(', '), { kind: 'good' });
      if (missed.length) toast(t('not_heard', { q: missed.join(', ') }), { kind: 'bad' });
    } catch (err) {
      toast(err.message === 'network' ? t('need_internet') : `${t('speak')}: ${err.message}`, { kind: 'bad' });
    } finally {
      mic.classList.remove('live');
    }
  } }, icon('mic'));

  // --- The bill ---
  // Drawing replaces the buttons. Doing that during a press would lose the click, and doing it while
  // someone types would lose the text, so it waits for both.
  let pressed = false;
  let writing = false;
  let stale = false;
  let timer = 0;
  const settle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (stale && !pressed && !writing) { stale = false; draw(); } });
  };
  const redraw = () => { stale = true; settle(); };
  const press = (e) => { pressed = e.type === 'mousedown'; settle(); };
  const typed = {
    onfocus: (e) => e.target.select(),
    onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    oninput: () => { writing = true; },
    onblur: () => { writing = false; settle(); },
  };
  async function empty() {
    if (cart.order()) {
      if (cart.lines().length && !(await ask(t('close_order_q', { name: orderTitle(cart.order()) }), t('close_order'), { no: t('keep_bill') }))) return;
      cart.closeOrder();
      finished();
      return;
    }
    const undo = cart.clearCart();
    toast(t('cleared'), { action: t('undo'), onAction: undo });
  }
  function hold() {
    cart.hold(cart.customer()?.name || nextNumber('held'));
    root.classList.remove('bill-open');
    toast(t('bill_held'), { kind: 'good' });
  }
  function editNote({ product, note }) {
    const box = dialog(product.name, form({}, [field(t('note'), h('input', { name: 'note', value: note || '', maxLength: 80, autofocus: true, autocomplete: 'off', placeholder: t('note_example') }))], t('save'), async (v) => { box.close(); cart.setNote(product.id, v.note); }));
  }
  function drawTitle() {
    const order = cart.order();
    title.textContent = order ? orderTitle(order) : biz.tables ? t('counter') : state.shop.name;
    const held = openBills().filter((b) => b.lines.length).length;
    others.hidden = !biz.tables && !held;
    others.replaceChildren(icon(biz.tables ? 'tables' : 'held'), h('span', biz.tables ? t('tables') : `${t('held_bills')} ${held}`));
  }
  function drawBill() {
    const order = cart.order();
    const kitchen = biz.tables ? cart.forKitchen().length : 0;
    const lines = cart.lines();
    const bill = cart.total();
    const who = cart.customer();
    const count = lines.length;
    const row = (label, value) => h('div.sum', h('span', label), h('span', value));
    const was = slip.querySelector('.lines');
    const [scrolled, before] = [was?.scrollTop ?? 0, was?.querySelectorAll('.line').length ?? 0];
    // Put together again from scratch: with a few dozen lines that is quick, and never out of step.
    slip.replaceChildren(h('div.paper',
      h('header', h('button.quiet.square.sheet-close', { type: 'button', 'aria-label': t('close'), onclick: () => root.classList.remove('bill-open') }, icon('back')),
        h('h2', order ? orderTitle(order) : t('this_bill')),
        order?.kind === 'table' && h('button.link', { type: 'button', onclick: moveTable }, t('move')),
        !order && count > 0 && h('button.link', { type: 'button', onclick: hold }, t('hold')),
        (count > 0 || order) && h('button.link', { type: 'button', onclick: empty }, t(order ? 'close' : 'clear_bill'))),
      h('button.who', { type: 'button', 'data-key': 'who', onclick: () => pickCustomer((c) => cart.setCustomer(c?.id ?? null), who) }, icon('customers'),
        who ? h('span', who.name, who.balance > 0 && h('small', ` ${t('owes')} ${money(who.balance)}`)) : h('span', t('add_customer'))),
      h('div.lines', !count && h('div.empty', pictogram('bag', '.large'), h('p', t(biz.stock ? 'bill_empty' : 'bill_empty_items'))), lines.map(({ product, quantity, note }) => h('div.line', picture(product),
        biz.tables ? h('button.line-name', { type: 'button', 'data-key': `n${product.id}`, onclick: () => editNote({ product, note }) }, product.name, h('small', note || `+ ${t('note')}`))
          : h('span.line-name', product.name, h('small', money(product.price))),
        h('span.stepper', h('button', { type: 'button', 'data-key': `-${product.id}`, 'aria-label': `${product.name} −1`, onclick: () => cart.add(product.id, -Math.min(1, cart.inBill(product.id))) }, icon('minus')),
          h('input', { type: 'text', inputMode: 'decimal', value: String(quantity), 'data-key': product.id, 'aria-label': `${product.name}, ${product.unit}`,
            ...typed,
            onchange: (e) => { const n = Number(e.target.value.replace(',', '.')); if (Number.isFinite(n)) cart.setQuantity(product.id, n); else redraw(); } }),
          h('button', { type: 'button', 'data-key': `+${product.id}`, 'aria-label': `${product.name} +1`, onclick: () => cart.add(product.id) }, icon('plus'))),
        h('span.line-total', money(Math.round(product.price * 100 * quantity) / 100)))))),
      h('div.till',
        count > 0 && [(bill.discount > 0 || bill.tax > 0 || bill.roundOff !== 0) && row(t('subtotal'), money(bill.subtotal)),
          h('label.sum', h('span', t('discount')), h('input', { type: 'text', inputMode: 'decimal', value: cart.discount() || '', placeholder: '0', 'data-key': 'discount',
            ...typed, onchange: (e) => cart.setDiscount(e.target.value.replace(',', '.')) })),
          bill.tax > 0 && row(t(state.shop.pricesIncludeTax ? 'gst_included' : 'gst'), money(bill.tax)),
          bill.roundOff !== 0 && row(t('round_off'), money(bill.roundOff))],
        h('div.grand', h('span', t('total')), h('strong', money(bill.grandTotal))),
        kitchen > 0 && h('button.to-kitchen', { type: 'button', 'data-key': 'kitchen', onclick: () => sendToKitchen() }, icon('kitchen'), t('to_kitchen', { n: kitchen })),
        h('button.main.pay', { type: 'button', 'data-key': 'pay', disabled: !count, onclick: pay, 'aria-keyshortcuts': 'F9' }, t('take_payment'))));
    slip.querySelector('.lines').scrollTop = count > before ? 1e6 : scrolled;
    peek.hidden = !count;
    peek.replaceChildren(h('span.peek-sum', h('small', t('items', { n: count })), h('strong', money(bill.grandTotal))), h('span.peek-go', t('view_bill')));
  }
  function finished() {
    root.classList.remove('bill-open');
    if (biz.tables) toBoard();
    else if (matchMedia('(pointer: fine)').matches) search.focus();
  }
  async function pay() {
    if (!cart.lines().length || document.querySelector('dialog[open]') || !(await mayBill())) return;
    // Somebody may have added to this bill on another device a moment ago.
    if (cart.order() && state.online) await syncOpen().catch(() => {});
    if (cart.lines().length && !document.querySelector('dialog[open]')) openPayment(finished);
  }
  function toBoard() { cart.toCounter(); choosing = true; search.value = ''; draw(); }
  const draw = () => {
    root.classList.toggle('on-board', choosing);
    if (choosing) { drawBoard(board, () => { choosing = false; draw(); }); peek.hidden = true; return; }
    const focused = document.activeElement?.dataset?.key;
    drawTitle();
    drawTiles();
    drawBill();
    if (focused) root.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus();
  };

  // A barcode reader types like a keyboard, so typing anywhere lands in the search box.
  const keys = (e) => {
    if (choosing || document.querySelector('dialog[open]')) return;
    if (e.key === 'F9') { e.preventDefault(); document.activeElement?.blur(); pay(); return; }
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName);
    if (!typing && e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) search.focus();
  };

  root.replaceChildren(h('section.shelf', h('div.band', h('div.shelf-top', title, others), h('div.search', search, biz.stock && h('button.square', { type: 'button', 'aria-label': t('scan'), title: t('scan'), onclick: scan }, icon('scan')), mic)), categories, grid), slip, peek,
    h('div.board-page', h('header.page-head', h('h1', state.shop.name)), board));
  draw();
  document.addEventListener('keydown', keys);
  ['mousedown', 'mouseup', 'dragend'].forEach((type) => window.addEventListener(type, press, true));
  const unwatch = cart.watchCart((why) => {
    if (why === 'closed') { toast(t('err_BILL_CLOSED')); if (biz.tables) choosing = true; }
    redraw();
  });
  const clock = setInterval(() => choosing && redraw(), 30_000);
  syncOpen().catch(() => {});
  on('customers', redraw);
  if (!choosing && matchMedia('(pointer: fine)').matches) search.focus();
  return () => {
    clearTimeout(timer);
    clearInterval(clock);
    document.removeEventListener('keydown', keys);
    ['mousedown', 'mouseup', 'dragend'].forEach((type) => window.removeEventListener(type, press, true));
    unwatch();
    off('customers', redraw);
    root.classList.remove('bill-open', 'on-board');
  };
}
