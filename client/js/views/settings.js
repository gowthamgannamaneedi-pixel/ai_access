import { BUSINESS } from '../business.js';
import { errorText, t, today } from '../i18n.js';
import { drawShell, languagePicker, signOut } from '../main.js';
import { businessPicker } from '../ui.js';
import { call, isOwner, setShop, state } from '../store.js';
import { face } from '../pictures.js';
import { chips, dialog, download, field, form, h, pageHead, toast } from '../ui.js';
import { planCard } from './plan.js';

const card = (title, ...children) => h('section.card', h('h2', title), children);
const good = () => toast(t('saved'), { kind: 'good' });

function shopForm() {
  const s = state.shop;
  const input = (name, props) => h('input', { name, value: s[name] ?? '', autocomplete: 'off', ...props });
  const tick = (name, label) => h('label.tick', h('input', { type: 'checkbox', name, checked: s[name] }), h('span', label));
  const tables = field(t('tables'), input('tables', { maxLength: 300, placeholder: '1-10' }), { hint: t('tables_hint') });
  const type = businessPicker(s.businessType, (v) => {
    tables.hidden = !BUSINESS[v].tables;
    const box = tables.querySelector('input');
    if (BUSINESS[v].tables && !box.value) box.value = '1-10';
  });
  tables.hidden = !BUSINESS[s.businessType]?.tables;
  return form({}, [
    field(t('business_type'), type), tables, field(t('shop_name'), input('name', { required: true, maxLength: 80 })), field(t('address'), input('address', { maxLength: 200 }), { optional: true }),
    h('div.pair', field(t('phone'), input('phone', { type: 'tel', maxLength: 20 }), { optional: true }), field(t('prefix'), input('invoicePrefix', { required: true, maxLength: 4, pattern: '[A-Za-z0-9]+' }))),
    field('GSTIN', input('gstin', { maxLength: 15, autocapitalize: 'characters' }), { optional: true, hint: t('gstin_hint') }), tick('pricesIncludeTax', t('prices_include')),
    field(t('upi_id'), input('upiId', { maxLength: 100, autocapitalize: 'none', placeholder: 'shop@bank' }), { optional: true, hint: t('upi_hint') }),
    field(t('receipt_note'), input('receiptNote', { maxLength: 160, placeholder: t('thanks') }), { optional: true }), tick('roundToRupee', t('round_rupee')),
  ], t('save'), async (v) => {
    const { shop } = await call('PUT', '/shop', { ...v, pricesIncludeTax: 'pricesIncludeTax' in v, roundToRupee: 'roundToRupee' in v });
    await setShop(shop);
    drawShell();
    good();
  });
}

function staffCard() {
  const list = h('div.rows');
  async function load() {
    try {
      const { staff } = await call('GET', '/shop/staff');
      list.replaceChildren(...staff.map((p) => h(`div.row${p.active ? '' : '.off'}`, h('div.row-main', face(p.name), h('strong', p.name), h('small', `${p.email} · ${t(p.active ? (p.role === 'owner' ? 'owner' : 'cashier') : 'switched_off')}`)),
        p.role === 'cashier' && h('div.buttons', h('button', { type: 'button', onclick: () => newPassword(p) }, t('new_password')),
          h('button', { type: 'button', onclick: () => change(p, { active: !p.active }) }, t(p.active ? 'switch_off' : 'switch_on'))))));
    } catch (err) { list.replaceChildren(h('p.empty', errorText(err))); }
  }
  async function change(p, body) {
    try { await call('PATCH', `/shop/staff/${p.id}`, body); good(); load(); } catch (err) { toast(errorText(err), { kind: 'bad' }); }
  }
  const secret = () => field(t('password'), h('input', { name: 'password', type: 'password', required: true, minLength: 8, autocomplete: 'new-password' }), { hint: t('password_hint') });
  function newPassword(p) {
    const box = dialog(p.name, form({}, [secret()], t('save'), async (v) => { await call('PATCH', `/shop/staff/${p.id}`, v); box.close(); good(); }));
  }
  function add() {
    const box = dialog(t('add_staff'), form({}, [field(t('name'), h('input', { name: 'name', required: true, maxLength: 80, autofocus: true, autocomplete: 'off' })),
      field(t('email'), h('input', { name: 'email', type: 'email', required: true, autocomplete: 'off' })), secret()], t('save'), async (v) => { await call('POST', '/shop/staff', v); box.close(); good(); load(); }));
  }
  load();
  return card(t('staff'), h('p', t('staff_hint')), list, h('button', { type: 'button', onclick: add }, t('add_staff')));
}

function themePicker() {
  const box = h('div');
  const draw = () => box.replaceChildren(chips(['auto', 'light', 'dark'].map((v) => [v, t(`theme_${v}`)]), localStorage.getItem('qb_theme') || 'auto', (v) => {
    localStorage.setItem('qb_theme', v);
    if (v === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = v;
    draw();
  }, t('theme')));
  draw();
  return box;
}

export function settingsView(root) {
  const backup = h('button', { type: 'button', onclick: async () => {
    backup.disabled = true;
    try { download(`quickbill-backup-${today()}.json`, JSON.stringify(await call('GET', '/shop/backup')), 'application/json'); } catch (err) { toast(errorText(err), { kind: 'bad' }); } finally { backup.disabled = false; }
  } }, t('backup_get'));
  root.replaceChildren(pageHead(t('nav_settings')), h('div.settings',
    isOwner() && card(t('shop_details'), shopForm()),
    h('div',
      isOwner() && planCard(),
      card(t('this_device'), field(t('language'), languagePicker(drawShell)), h('div.field', h('span', t('theme')), themePicker())),
      isOwner() && staffCard(),
      isOwner() && card(t('backup'), h('p', t('backup_hint')), backup),
      card(t('your_password'), form({}, [h('input', { type: 'email', value: state.user.email, autocomplete: 'username', hidden: true }),
        field(t('current_password'), h('input', { name: 'current', type: 'password', required: true, autocomplete: 'current-password' })),
        field(t('new_password'), h('input', { name: 'next', type: 'password', required: true, minLength: 8, autocomplete: 'new-password' }), { hint: t('password_hint') })],
      t('save'), async (v) => { await call('POST', '/auth/password', v); good(); root.querySelectorAll('input[type=password]').forEach((i) => { i.value = ''; }); })),
      h('div.sign-out', h('span', `${state.user.name} · ${state.user.email}`), h('button', { type: 'button', onclick: signOut }, t('sign_out'))))));
}
