import { dateTime, errorText, money, t } from '../i18n.js';
import { call, off, on, putLocal, refreshCustomers, state } from '../store.js';
import { face } from '../pictures.js';
import { chips, dialog, emptyNote, field, form, h, icon, pageHead, toast, whatsapp } from '../ui.js';

const find = (q) => state.customers.filter((c) => !q || `${c.name} ${c.phone}`.toLowerCase().includes(q.trim().toLowerCase()));
const owes = (c) => (c.balance > 0 ? h('span.row-num.bad', h('small', t('owes')), money(c.balance))
  : c.balance < 0 ? h('span.row-num', h('small', t('you_owe')), money(-c.balance)) : h('span.row-num', h('small', t('settled'))));

function editCustomer(c, onSaved, typed = '') {
  const isPhone = /^[+\d\s]+$/.test(typed);
  const box = dialog(c ? c.name : t('add_customer'), form({}, [
    field(t('name'), h('input', { name: 'name', required: true, maxLength: 80, autofocus: true, autocomplete: 'off', value: c?.name ?? (isPhone ? '' : typed) })),
    field(t('phone'), h('input', { name: 'phone', type: 'tel', maxLength: 20, autocomplete: 'off', value: c?.phone ?? (isPhone ? typed : '') }), { optional: true }),
  ], t('save'), async (values) => {
    const { customer } = await call(c ? 'PUT' : 'POST', c ? `/customers/${c.id}` : '/customers', values);
    putLocal('customers', customer);
    box.close();
    onSaved?.(customer);
  }));
}

/** Choose somebody for a bill, or add them. */
export function pickCustomer(onPick, chosen = null) {
  const list = h('div.rows');
  const done = (c) => { box.close(); onPick(c); };
  const search = h('input', { type: 'search', placeholder: t('search_customers'), 'aria-label': t('search_customers'), autofocus: true, oninput: () => draw() });
  function draw() {
    list.replaceChildren(...find(search.value).slice(0, 50).map((c) => h('div.row', h('button.row-main', { type: 'button', onclick: () => done(c) }, face(c.name), h('strong', c.name), h('small', c.phone)), owes(c))));
  }
  const box = dialog(t('customer'), [search, list], {
    actions: [chosen && h('button', { type: 'button', onclick: () => done(null) }, t('remove_customer')), h('button.main', { type: 'button', onclick: () => editCustomer(null, done, search.value) }, icon('plus'), t('add_customer'))],
  });
  draw();
}

function receivePayment(c, onSaved) {
  let method = 'cash';
  const pick = h('div');
  const show = () => pick.replaceChildren(chips(['cash', 'upi', 'card'].map((m) => [m, t(m)]), method, (m) => { method = m; show(); }, t('receive_payment')));
  show();
  const box = dialog(t('receive_payment'), form({}, [h('div.due', h('span', `${c.name} · ${t('owes')}`), h('strong', money(c.balance))),
    field(t('amount'), h('input.big', { name: 'amount', type: 'text', inputMode: 'decimal', required: true, autofocus: true, autocomplete: 'off', value: c.balance, onfocus: (e) => e.target.select() })), pick],
  t('save'), async ({ amount }) => {
    const { customer } = await call('POST', `/customers/${c.id}/payments`, { amount: amount.replace(',', '.'), method });
    putLocal('customers', customer);
    box.close();
    toast(t('saved'), { kind: 'good' });
    onSaved(customer);
  }));
}

async function openCustomer(c) {
  const body = h('div', h('p.empty', t('loading')));
  const box = dialog(c.name, body);
  try {
    const { customer, entries } = await call('GET', `/customers/${c.id}`);
    putLocal('customers', customer);
    const again = (next) => { box.close(); openCustomer(next); };
    body.replaceChildren(
      h('div.due', h('span', customer.phone, ' ', t(customer.balance < 0 ? 'you_owe' : customer.balance ? 'owes' : 'settled')), h('strong', money(Math.abs(customer.balance)))),
      h('div.buttons', customer.balance > 0 && h('button.main', { type: 'button', onclick: () => receivePayment(customer, again) }, t('receive_payment')),
        customer.balance > 0 && customer.phone && h('button', { type: 'button', onclick: () => whatsapp(customer.phone, t('remind_text', { name: customer.name, shop: state.shop.name, amount: money(customer.balance) })) }, t('remind')),
        h('button', { type: 'button', onclick: () => editCustomer(customer, again) }, t('edit'))),
      h('div.rows', entries.map((e) => h('div.row', h('div.row-main', h('strong', t(`led_${e.kind}`)), h('small', [dateTime(e.createdAt), e.invoiceNo, e.method && t(e.method)].filter(Boolean).join(' · '))),
        h(`span.row-num${e.kind === 'credit' ? '.bad' : '.good'}`, `${e.kind === 'credit' ? '+' : '−'}${money(e.amount)}`)))));
  } catch (err) {
    body.replaceChildren(h('p.empty', errorText(err)));
  }
}

export function customersView(root) {
  const search = h('input', { type: 'search', placeholder: t('search_customers'), 'aria-label': t('search_customers'), oninput: () => draw() });
  const list = h('div.rows');
  const due = h('div.display');
  function draw() {
    const total = state.customers.reduce((sum, c) => sum + Math.max(0, Math.round(c.balance * 100)), 0) / 100;
    due.replaceChildren(h('span', t('total_due')), h('strong', money(total)));
    const found = find(search.value);
    list.replaceChildren(...found.slice(0, 400).map((c) => h('div.row', h('button.row-main', { type: 'button', onclick: () => openCustomer(c) }, face(c.name), h('strong', c.name), h('small', c.phone)), owes(c))));
    if (!found.length) list.replaceChildren(emptyNote(t(search.value ? 'not_heard' : 'no_customers', { q: search.value })));
  }
  root.replaceChildren(pageHead(t('nav_customers'), h('button.main', { type: 'button', onclick: () => editCustomer() }, icon('plus'), t('add_customer'))), due, h('div.filters', search), list);
  draw();
  on('customers', draw);
  refreshCustomers().catch(() => {});
  return () => off('customers', draw);
}
