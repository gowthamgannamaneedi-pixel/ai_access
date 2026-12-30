import { errorText, LANGUAGES, language, money, setLanguage, t } from './i18n.js';
import { PLANS, TRIAL_DAYS } from './plans.js';
import { businessOf } from './business.js';
import { loadCart } from './cart.js';
import { openBills, syncOpen } from './open-bills.js';
import { call, forgetSession, isOwner, on, refreshCustomers, refreshProducts, restoreSession, signIn, state, syncSales } from './store.js';
import { pictogram } from './pictures.js';
import { ask, businessPicker, field, form, h, icon, toast } from './ui.js';
import { sellView } from './views/sell.js';
import { productsView } from './views/products.js';
import { customersView } from './views/customers.js';
import { salesView } from './views/sales.js';
import { reportsView } from './views/reports.js';
import { settingsView } from './views/settings.js';
import { remindPlan } from './views/plan.js';

const root = document.getElementById('app');
const VIEWS = { sell: sellView, products: productsView, customers: customersView, sales: salesView, reports: reportsView, settings: settingsView };
const allowed = () => Object.keys(VIEWS).filter((name) => name !== 'reports' || isOwner());
let leave = null;
let main = null;

// --- Signing in ---
export const languagePicker = (after) => h('select', { 'aria-label': t('language'), onchange: (e) => { setLanguage(e.target.value); after(); } },
  LANGUAGES.map(([code, name]) => h('option', { value: code, selected: code === language() }, name)));

function showSignIn(newShop = false) {
  leave?.();
  leave = null;
  main = null;
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  const password = (autocomplete) => h('input', { name: 'password', type: 'password', required: true, minLength: newShop ? 8 : 0, autocomplete });
  const email = field(t('email'), h('input', { name: 'email', type: 'email', required: true, autocomplete: 'username', autocapitalize: 'none' }));
  const switchTo = h('button.link', { type: 'button', onclick: () => showSignIn(!newShop) }, t(newShop ? 'have_account' : 'new_shop'));
  root.className = 'signed-out';
  root.replaceChildren(h('main.welcome',
    h('section.brand', h('img', { src: '/assets/logo.svg', alt: '', width: 72, height: 72 }), h('h1', 'QuickBill'), h('p', t('tagline')),
      h('div.window', ['sack', 'dish', 'shirt', 'medicine', 'scissors', 'plug', 'apple', 'burger', 'shoe', 'cup', 'tool', 'pencil'].map((k) => pictogram(k)))),
    h('section.door', h('h2', t(newShop ? 'new_shop' : 'sign_in')),
      form({ autocomplete: 'on' }, newShop
        ? [field(t('business_type'), businessPicker()), field(t('shop_name'), h('input', { name: 'shopName', required: true, maxLength: 80, autocomplete: 'organization' })),
          field(t('your_name'), h('input', { name: 'name', required: true, maxLength: 80, autocomplete: 'name' })), email,
          field(t('password'), password('new-password'), { hint: t('password_hint') }),
          h('p.offer', t('trial_offer', { days: TRIAL_DAYS, month: money(PLANS.monthly.price).replace(/\.00$/, ''), year: money(PLANS.yearly.price).replace(/\.00$/, '') }))]
        : [email, field(t('password'), password('current-password'))],
      t(newShop ? 'new_shop' : 'sign_in'), async (fields) => {
        await signIn(newShop ? '/auth/register' : '/auth/login', fields);
        enter();
      }), switchTo, !newShop && h('a', { href: '/admin' }, t('admin_sign_in'))),
    h('div.welcome-language', languagePicker(() => showSignIn(newShop)))));
}

export async function signOut() {
  if (state.pending.length && !(await ask(t('pending_sign_out', { n: state.pending.length }), t('sign_out'), { danger: false }))) return;
  await call('POST', '/auth/logout').catch(() => {});
  await forgetSession();
  showSignIn();
}

// --- The signed-in app ---
const statusLine = h('button.status', { type: 'button', onclick: () => (state.pending.length ? syncSales() : toast(t('offline_hint'))) });
function showStatus() {
  const n = state.pending.length;
  statusLine.hidden = state.online && !n;
  statusLine.classList.toggle('offline', !state.online);
  statusLine.replaceChildren(h('span.dot'), h('span', [!state.online && t('offline'), n && t('waiting', { n })].filter(Boolean).join(' · ')));
}

const navName = (name) => t(name === 'products' ? businessOf(state.shop).items : `nav_${name}`);
export function drawShell() {
  main = h('main');
  root.className = 'signed-in';
  root.replaceChildren(
    h('nav', { 'aria-label': 'QuickBill' }, h('div.shop', { title: state.shop.name }, h('img', { src: '/assets/logo.svg', alt: '', width: 40, height: 40 }), h('span', state.shop.name)),
      allowed().map((name) => h('a', { href: `#/${name}`, 'data-view': name }, icon(name), h('span', navName(name)))), statusLine),
    main);
  showStatus();
  route();
}
function route() {
  if (!main) return;
  const wanted = location.hash.slice(2);
  const name = allowed().includes(wanted) ? wanted : 'sell';
  leave?.();
  root.querySelectorAll('nav a').forEach((a) => (a.dataset.view === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  main.className = `view-${name}`;
  document.title = `${navName(name)} · ${state.shop.name}`;
  leave = VIEWS[name](main) || null;
}
async function enter() {
  loadCart();
  drawShell();
  remindPlan();
  const results = await Promise.allSettled([refreshProducts(), refreshCustomers()]);
  const failed = results.find((r) => r.reason && !r.reason.offline && r.reason.status !== 401);
  if (failed) toast(errorText(failed.reason), { kind: 'bad' });
  syncSales();
}
// Tables are shared by everybody who serves, so those devices look often.
const look = () => { if (main && !document.hidden) syncOpen().catch(() => {}); };
setInterval(() => main && businessOf(state.shop).tables && look(), 8000);

window.addEventListener('hashchange', route);
window.addEventListener('online', () => { syncSales(); if (state.user) refreshProducts().catch(() => {}); });
window.addEventListener('offline', () => { state.online = false; showStatus(); });
window.addEventListener('qb:signed-out', async () => {
  if (!main) return;
  main = null;
  await forgetSession();
  showSignIn();
  toast(t('err_SIGNED_OUT'));
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && main) { refreshProducts().catch(() => {}); look(); } });
setInterval(() => {
  if (!main || document.hidden) return;
  if (openBills().length) look();
  if (state.pending.some((s) => !s.error)) syncSales();
  else if (!state.online) refreshProducts().catch(() => {});
}, 20_000);
on('status', showStatus);
on('sent', look);
on('sent', (e) => toast(t('sent', { n: e.detail }), { kind: 'good' }));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
navigator.storage?.persist?.().catch(() => {});

if (await restoreSession()) enter();
else showSignIn();
