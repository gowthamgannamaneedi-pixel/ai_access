// The admin portal: one person looking after all the shops. In English only.
import { api } from './api.js';
import { dateTime, day, errorText, money, t, today } from './i18n.js';
import { PLANS, extend, planState } from './plans.js';
import { face } from './pictures.js';
import { ask, businessPicker, chips, dialog, field, form, h, icon, pageHead, toast } from './ui.js';

const root = document.getElementById('app');
const call = (method, path, body) => api(method, `/admin${path}`, body);
const input = (name, type, props) => h('input', { name, type, required: true, autocomplete: 'off', ...props });
const fail = (err) => toast(errorText(err), { kind: 'bad' });
const plural = (n, word) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`;
const PLAN_NAMES = { free: 'Free of charge', trial: 'Free trial', monthly: '1 month', yearly: '1 year', years3: '3 years' };
const planOf = (s) => planState(s, today()).state;
const long = (d) => day(d, 'numeric');
const FILTERS = { all: ['All', () => true], due: ['To renew', (s) => s.active && ['soon', 'late', 'ended'].includes(planOf(s))], trial: ['On trial', (s) => s.active && s.plan === 'trial'], quiet: ['No bills in 30 days', (s) => s.active && !s.bills], paused: ['Paused', (s) => !s.active] };
const ACTIONS = { shop_added: 'Shop added', shop_paused: 'Shop paused', shop_resumed: 'Shop resumed', password_reset: 'Owner password reset', signup_opened: 'Sign-up opened', signup_closed: 'Sign-up closed', payment_added: 'Payment added', plan_changed: 'Plan changed', pay_changed: 'Payment details changed' };

function signIn() {
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  root.className = 'signed-out';
  root.replaceChildren(h('main.welcome',
    h('section.brand', h('img', { src: '/assets/logo.svg', alt: '', width: 72, height: 72 }), h('h1', 'QuickBill admin'), h('p', 'All shops in one place.')),
    h('section.door', h('h2', 'Sign in'), form({ autocomplete: 'on' }, [
      field('Email', input('email', 'email', { autocomplete: 'username', autocapitalize: 'none' })),
      field('Password', input('password', 'password', { autocomplete: 'current-password' }))],
    'Sign in', async (fields) => open((await call('POST', '/login', fields)).admin)), h('a', { href: '/' }, 'Go to the shop sign-in'))));
}

/** Shown once: the server only keeps a scrambled copy. */
function showPassword(title, { email, password }) {
  const box = dialog(title, h('div.secret', h('p', 'Give these to the owner. The password is shown only now.'),
    h('dl', h('dt', 'Email'), h('dd', email), h('dt', 'Temporary password'), h('dd', h('code', password))),
    h('p', 'They sign in with it and choose their own under Settings.')), {
    actions: [h('button', { type: 'button', onclick: async () => {
      try { await navigator.clipboard.writeText(`${email}\n${password}`); toast('Copied', { kind: 'good' }); } catch { toast('Copying is blocked here. Select the text instead.', { kind: 'bad' }); }
    } }, 'Copy'), h('button.main', { type: 'button', autofocus: true, onclick: () => box.close() }, 'Done')],
  });
}

function open(admin) {
  let shops = [];
  let signup = {};
  let pay = {};
  let filter = 'all';
  const figures = h('div.figures');
  const search = h('input', { type: 'search', placeholder: 'Shop, owner or email', 'aria-label': 'Search shops', oninput: () => drawShops() });
  const filters = h('div');
  const list = h('div.rows');
  const joining = h('section.card');
  const paying = h('section.card');
  const history = h('section.card');

  function drawShops() {
    filters.replaceChildren(chips(Object.entries(FILTERS).map(([id, [label, test]]) => [id, `${label} ${shops.filter(test).length}`]), filter, (id) => { filter = id; drawShops(); }, 'Show'));
    const q = search.value.trim().toLowerCase();
    const found = shops.filter(FILTERS[filter][1]).filter((s) => !q || [s.name, ...s.owners.flatMap((o) => [o.name, o.email])].join(' ').toLowerCase().includes(q));
    list.replaceChildren(...found.map((s) => h(`div.row${s.active ? '' : '.paused'}`,
      h('button.row-main', { type: 'button', onclick: () => openShop(s) }, face(s.name), h('strong', s.name),
        h('small', s.owners[0]?.email || 'No owner yet', h('span.extra', ` · ${t(`biz_${s.businessType}`)} · ${plural(s.products, 'product')}`)),
        !s.active ? h('small.bad', 'Paused') : { soon: h('small.warn', `Ends ${s.paidUntil && long(s.paidUntil)}`), late: h('small.bad', 'Plan ended, extra days'), ended: h('small.bad', 'Plan ended') }[planOf(s)]),
      h('span.row-num', money(s.total), h('small', s.bills ? plural(s.bills, 'bill') : 'No bills')))));
    if (!found.length) list.replaceChildren(h('p.empty', shops.length ? 'No shop matches.' : 'No shops yet.'));
  }
  function draw() {
    const sum = (key) => shops.reduce((n, s) => n + s[key], 0);
    figures.replaceChildren(...[['Sales, last 30 days', money(sum('total'))], ['Bills, last 30 days', sum('bills').toLocaleString('en-IN')], ['Shops', shops.length], ['Shops that billed', shops.filter((s) => s.bills).length]]
      .map(([label, value]) => h('div', h('span', label), h('strong', value))));
    drawShops();
    joining.replaceChildren(h('h2', 'New shops'), h('p', signup.locked ? 'Sign-up is switched off on the server (ALLOW_SIGNUP). You can still add shops here.'
      : signup.open ? 'Anybody can open a new shop from the sign-in page.' : 'Only you can add shops. The sign-in page refuses new ones.'),
    !signup.locked && h('button', { type: 'button', onclick: async () => {
      try { await call('PUT', '/signup', { open: !signup.open }); load(); } catch (err) { fail(err); }
    } }, signup.open ? 'Stop sign-up' : 'Allow sign-up'));
  }
  function drawPaying() {
    paying.replaceChildren(h('h2', 'Getting paid'), h('p', 'Shops see this in their Settings when they pay for a plan. When the money has arrived, open the shop here and add the payment.'),
      form({}, [field('Your UPI ID', h('input', { name: 'upiId', value: pay.upiId || '', maxLength: 100, autocapitalize: 'none', autocomplete: 'off', placeholder: 'name@bank' })),
        field('Your WhatsApp number', h('input', { name: 'phone', type: 'tel', value: pay.phone || '', maxLength: 20, autocomplete: 'off' }), { optional: true })],
      'Save', async (fields) => { await call('PUT', '/pay', fields); toast('Saved', { kind: 'good' }); load(); }));
  }
  async function load() {
    try {
      const [data, { log }] = await Promise.all([call('GET', '/shops'), call('GET', '/log')]);
      ({ shops, signup, pay } = data);
      draw();
      drawPaying();
      history.replaceChildren(h('h2', 'What admins did'), log.length ? h('div.rows', log.map((l) => h('div.row', h('div.row-main', h('strong', [ACTIONS[l.action] || l.action, l.shop].filter(Boolean).join(': ')),
        h('small', [dateTime(l.at), l.admin, l.detail].filter(Boolean).join(' · ')))))) : h('p', 'Nothing yet.'));
    } catch (err) { if (err.code !== 'SIGNED_OUT') fail(err); }
  }

  function addShop() {
    const box = dialog('Add a shop', form({}, [
      field('Kind of business', businessPicker()), field('Shop name', input('shopName', 'text', { maxLength: 80, autofocus: true })), field('Owner’s name', input('name', 'text', { maxLength: 80 })),
      field('Owner’s email', input('email', 'email', { autocapitalize: 'none' }), { hint: 'They sign in with it. You get a temporary password to pass on.' })],
    'Add shop', async (fields) => {
      const made = await call('POST', '/shops', fields);
      box.close();
      showPassword('Shop added', made);
      load();
    }));
  }
  function openShop(s) {
    const fact = (label, value) => h('div.sum', h('span', label), h('span', value));
    const pause = async () => {
      if (s.active && !(await ask(`Everybody at ${s.name} is signed out and cannot bill until you resume it. Nothing is deleted.`, 'Pause shop', { no: 'Cancel' }))) return;
      try { await call('PATCH', `/shops/${s.id}`, { active: !s.active }); box.close(); toast(s.active ? 'Shop paused' : 'Shop resumed', { kind: 'good' }); load(); } catch (err) { fail(err); }
    };
    const reset = async (owner) => {
      if (!(await ask(`${owner.email} gets a new temporary password and is signed out everywhere.`, 'Reset password', { no: 'Cancel' }))) return;
      try { showPassword('New password', await call('POST', `/owners/${owner.id}/password`)); load(); } catch (err) { fail(err); }
    };
    const payments = h('div.rows');
    call('GET', `/shops/${s.id}/payments`).then(({ payments: list }) => payments.replaceChildren(...list.map((p) => h('div.row', h('div.row-main', h('strong', `Paid for ${PLAN_NAMES[p.plan]}`), h('small', [dateTime(p.at, 'numeric'), p.note].filter(Boolean).join(' · '))), h('span.row-num', money(p.amount))))), fail);
    const addPayment = () => {
      box.close();
      const until = h('p');
      const amount = input('amount', 'text', { inputMode: 'decimal' });
      const pick = h('select', { name: 'plan', onchange: () => show() }, Object.entries(PLANS).map(([id, p]) => h('option', { value: id, selected: id === 'yearly' }, `${PLAN_NAMES[id]} (${money(p.price)})`)));
      const show = () => { amount.value = PLANS[pick.value].price; until.textContent = `The shop can bill until ${long(extend(s.paidUntil, PLANS[pick.value].months, today()))}.`; };
      show();
      const pays = dialog(`Payment from ${s.name}`, form({}, [field('Plan', pick), field('Amount received', amount), field('Note', h('input', { name: 'note', maxLength: 120, autocomplete: 'off', placeholder: 'UPI number, for example' }), { optional: true }), until],
        'Add payment', async (fields) => { await call('POST', `/shops/${s.id}/payments`, fields); pays.close(); toast('Payment added', { kind: 'good' }); load(); }));
    };
    const changePlan = () => {
      box.close();
      const save = async (paidUntil) => { await call('PUT', `/shops/${s.id}/plan`, { paidUntil }); edit.close(); toast('Saved', { kind: 'good' }); load(); };
      const edit = dialog(`Last day for ${s.name}`, form({}, [field('Last day', input('paidUntil', 'date', { value: s.paidUntil || extend(null, 1, today()) }), { hint: 'To give extra days or put a mistake right. This does not add a payment.' })],
        'Save', (fields) => save(fields.paidUntil), { extra: s.paidUntil && h('button', { type: 'button', onclick: () => save(null).catch(fail) }, 'Free, no last day') }));
    };
    const box = dialog(s.name, h('div', !s.active && h('p.note', 'This shop is paused.'),
      fact('Plan', PLAN_NAMES[s.plan]), s.paidUntil && fact('Last day', long(s.paidUntil)),
      h('div.buttons', h('button.main', { type: 'button', onclick: addPayment }, 'Add payment'), h('button', { type: 'button', onclick: changePlan }, 'Change last day')), payments,
      fact('Sales, last 30 days', money(s.total)), fact('Bills, last 30 days', s.bills), fact('Last bill', s.lastBill ? dateTime(s.lastBill) : 'None yet'),
      fact('Business', t(`biz_${s.businessType}`)), fact('Products', s.products), fact('Cashiers', s.cashiers), fact('Joined', dateTime(s.createdAt, 'numeric')),
      h('div.rows', s.owners.map((o) => h('div.row', h('div.row-main', face(o.name), h('strong', o.name), h('small', o.email)), h('button', { type: 'button', onclick: () => reset(o) }, 'Reset password'))))), {
      actions: h(`button.${s.active ? 'danger' : 'main'}`, { type: 'button', onclick: pause }, s.active ? 'Pause shop' : 'Resume shop'),
    });
  }
  function newPassword() {
    const box = dialog('Your password', form({}, [h('input', { type: 'email', value: admin.email, autocomplete: 'username', hidden: true }),
      field('Current password', input('current', 'password', { autocomplete: 'current-password' })), field('New password', input('next', 'password', { minLength: 8, autocomplete: 'new-password' }), { hint: 'At least 8 characters' })],
    'Save', async (fields) => { await call('POST', '/password', fields); box.close(); toast('Saved', { kind: 'good' }); }));
  }

  root.className = 'admin';
  root.replaceChildren(h('main', pageHead('QuickBill admin', h('button.main', { type: 'button', onclick: addShop }, icon('plus'), 'Add shop')),
    figures, h('div.filters', search, filters), list, h('div.report', paying, joining, history),
    h('div.sign-out', h('span', admin.email), h('div.buttons', h('button', { type: 'button', onclick: newPassword }, 'Change password'),
      h('button', { type: 'button', onclick: async () => { await call('POST', '/logout').catch(() => {}); signIn(); } }, 'Sign out')))));
  load();
}

window.addEventListener('qb:signed-out', signIn);
try { open((await call('GET', '/me')).admin); } catch (err) {
  signIn();
  if (err.code !== 'SIGNED_OUT') fail(err);
}
