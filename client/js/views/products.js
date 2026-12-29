import { GST_RATES } from '../bill.js';
import { businessOf } from '../business.js';
import { day, money, qty, t, today } from '../i18n.js';
import { beep, openScanner } from '../scanner.js';
import { call, dropLocal, isOwner, off, on, putLocal, state } from '../store.js';
import { OPEN_FACTS, findPhotosFor, fromFile, fromWeb, pickPhoto } from '../photos.js';
import { picture } from '../pictures.js';
import { ask, chips, dialog, emptyNote, field, form, h, icon, pageHead, toast } from '../ui.js';

const SOON = 30;
const daysTo = (d) => Math.round((Date.parse(d) - Date.parse(today())) / 86_400_000);
const isLow = (p) => p.trackStock && p.stock <= p.minStock;
const isExpiring = (p) => Boolean(p.expiryDate) && daysTo(p.expiryDate) <= SOON;

export function productsView(root) {
  const biz = businessOf(state.shop);
  const searchText = t(biz.stock ? 'search_products' : 'search_items');
  let filter = 'all';
  const search = h('input', { type: 'search', placeholder: searchText, 'aria-label': searchText, oninput: () => draw() });
  const filters = h('div');
  const list = h('div.rows');
  const owner = isOwner();
  const bare = () => state.products.filter((p) => !p.imageUrl);
  const finder = h('button', { type: 'button', onclick: () => findPhotosFor(bare()) });

  function draw() {
    const count = (test) => state.products.filter(test).length;
    // Nothing to filter on a menu, where nothing is counted.
    filters.replaceChildren(count((p) => p.trackStock) ? chips([['all', `${t('all')} ${state.products.length}`], ['low', `${t('low_stock')} ${count(isLow)}`], ['expiring', `${t('expiring')} ${count(isExpiring)}`]],
      filter, (f) => { filter = f; draw(); }, t(biz.items)) : '');
    finder.hidden = !bare().length;
    finder.replaceChildren(icon('search'), t('find_photos', { n: bare().length }));
    const q = search.value.trim().toLowerCase();
    const found = state.products
      .filter((p) => (filter === 'low' ? isLow(p) : filter === 'expiring' ? isExpiring(p) : true))
      .filter((p) => !q || `${p.name} ${p.barcode} ${p.sku} ${p.category}`.toLowerCase().includes(q));
    if (filter === 'expiring') found.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    if (!state.products.length) {
      list.replaceChildren(emptyNote(t(owner ? 'no_products' : 'ask_owner_products'), owner && h('button.main', { type: 'button', onclick: () => openProduct() }, t(biz.add))));
      return;
    }
    list.replaceChildren(...found.slice(0, 400).map((p) => h('div.row',
      h(owner ? 'button.row-main' : 'div.row-main', owner ? { type: 'button', onclick: () => openProduct(p) } : {}, picture(p), h('strong', p.name),
        h('small', p.category, h('span.extra', [p.barcode, p.gstRate ? `GST ${p.gstRate}%` : ''].filter(Boolean).map((x) => ` · ${x}`).join(''))),
        isExpiring(p) && h(`small.${daysTo(p.expiryDate) < 0 ? 'bad' : 'warn'}`, daysTo(p.expiryDate) < 0 ? `${t('expired')} · ${day(p.expiryDate)}` : t('expires_on', { d: day(p.expiryDate) }))),
      h('span.row-num', money(p.price), !p.trackStock && p.unit !== 'pcs' && h('small', `/ ${p.unit}`)),
      p.trackStock && h(owner ? 'button.stock' : 'span.stock', { ...(owner && { type: 'button', title: t('change_stock'), 'aria-label': `${t('change_stock')}: ${p.name}, ${qty(p.stock)} ${p.unit}`, onclick: () => openStock(p) }),
        class: `stock${p.stock <= 0 ? ' bad' : isLow(p) ? ' warn' : ''}` }, `${qty(p.stock)} ${p.unit}`))));
    if (!found.length) list.replaceChildren(h('p.empty', t(q ? 'no_match' : 'all_good')));
  }
  root.replaceChildren(pageHead(t(biz.items), owner && finder, owner && h('button.main', { type: 'button', onclick: () => openProduct() }, icon('plus'), t(biz.add))), h('div.filters', search, filters), list);
  draw();
  on('products', draw);
  return () => off('products', draw);
}

function openStock(p) {
  let sign = 1;
  const input = h('input.big', { name: 'n', type: 'text', inputMode: 'decimal', required: true, autofocus: true, autocomplete: 'off', oninput: () => show() });
  const after = h('div.outcome', { role: 'status' });
  const pick = h('div');
  const change = () => sign * Number(input.value.replace(',', '.'));
  function show() {
    pick.replaceChildren(chips([[1, t('stock_add')], [-1, t('stock_take')]], sign, (s) => { sign = s; show(); }, t('change_stock')));
    const n = change();
    after.replaceChildren(h('span', t(n ? 'stock_after' : 'stock_now')), h('strong', `${qty(p.stock + (n || 0))} ${p.unit}`));
  }
  const box = dialog(p.name, form({}, [pick, field(`${t('change_stock')} (${p.unit})`, input), after], t('save'), async () => {
    if (!change()) return input.focus();
    putLocal('products', (await call('POST', `/products/${p.id}/stock`, { change: change() })).product);
    box.close();
    return toast(t('saved'), { kind: 'good' });
  }));
  show();
}

export function openProduct(p = null, { barcode = '', name = '', photo = '', photoCredit = '', onSaved } = {}) {
  const biz = businessOf(state.shop);
  let imageCredit = p?.imageCredit || photoCredit;
  let imageUrl = p?.imageUrl || photo;
  const input = (key, props) => h('input', { name: key, autocomplete: 'off', value: p?.[key] ?? '', ...props });
  const decimal = (key, props) => input(key, { type: 'text', inputMode: 'decimal', ...props });
  const code = input('barcode', { value: p?.barcode || barcode, inputMode: 'numeric', maxLength: 40 });
  const title = input('name', { value: p?.name || name, required: true, maxLength: 120, autofocus: !name });
  const listId = `cats-${Date.now()}`;
  const own = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    try { use(await fromFile(file)); } catch { toast(t('photo_failed'), { kind: 'bad' }); }
  } });
  const preview = h('div.photo-field');
  const use = (url, credit = '') => { imageUrl = url; imageCredit = credit; drawPicture(); };
  const drawPicture = () => preview.replaceChildren(picture({ name: title.value, category: p?.category, imageUrl }, '.photo'), h('div',
    h('button', { type: 'button', onclick: () => pickPhoto({ name: title.value, barcode: code.value }, use) }, icon('search'), t('find_photo')),
    h('button', { type: 'button', onclick: () => own.click() }, icon('camera'), t('own_photo')),
    imageUrl && h('button.link', { type: 'button', onclick: () => use('') }, t('remove_picture')), imageUrl && imageCredit && h('small', imageCredit)), own);
  drawPicture();

  const remove = p && h('button.danger', { type: 'button', onclick: async () => {
    if (!(await ask(t('delete_product_q', { name: p.name }), t('delete')))) return;
    try {
      await call('DELETE', `/products/${p.id}`);
      dropLocal('products', p.id);
      box.close();
    } catch (err) { toast(err.offline ? t('need_internet') : err.message, { kind: 'bad' }); }
  } }, t('delete'));

  const counted = h('div.pair', !p && field(t('stock'), decimal('stock', { value: '', placeholder: '0' })), field(t('min_stock'), decimal('minStock', { value: p?.minStock ?? 5 })));
  const tick = h('input', { type: 'checkbox', name: 'trackStock', checked: p?.trackStock ?? biz.stock, onchange: () => { counted.hidden = !tick.checked; } });
  counted.hidden = !tick.checked;
  const unit = p?.unit || (biz.stock ? 'pcs' : biz.units[1]);
  const units = [...new Set([...biz.units, unit])];

  const box = dialog(p ? t('edit_item') : t(biz.add), form({}, [
    preview, field(t('name'), title),
    h('div.pair', field(t('price'), decimal('price', { required: true, placeholder: '₹', autofocus: Boolean(name) })), field(t('cost'), decimal('costPrice', { placeholder: '₹', value: p?.costPrice || '' }), { optional: true })),
    (biz.stock || p?.barcode || barcode) && h('div.with-button', field(t('barcode'), code, { optional: true }), h('button.square', { type: 'button', 'aria-label': t('scan'), onclick: () => openScanner((c) => { code.value = c; beep(); return true; }) }, icon('scan'))),
    h('div.pair', field(t('unit'), h('select', { name: 'unit' }, units.map((u) => h('option', { value: u, selected: u === unit }, u)))), field(t('category'), h('span', input('category', { list: listId, maxLength: 40, placeholder: 'General' }), h('datalist', { id: listId }, [...new Set(state.products.map((x) => x.category))].map((c) => h('option', { value: c })))))),
    h('label.tick', tick, h('span', t('count_stock'))), counted,
    (biz.stock || p?.expiryDate) && field(t('expiry'), input('expiryDate', { type: 'date' }), { optional: true }),
    h('div.pair', field(t('gst'), h('select', { name: 'gstRate' }, GST_RATES.map((r) => h('option', { value: r, selected: r === (p?.gstRate ?? 0) }, `${r}%`)))), field(biz.stock ? 'HSN' : 'SAC / HSN', input('hsn', { inputMode: 'numeric', maxLength: 8 }), { optional: true })),
    !state.shop.gstin && h('small', t('gst_off')),
  ], t('save'), async (values) => {
    for (const key of ['price', 'costPrice', 'stock', 'minStock']) if (values[key]) values[key] = values[key].trim().replace(',', '.');
    const { product } = await call(p ? 'PUT' : 'POST', p ? `/products/${p.id}` : '/products', { ...values, imageUrl, imageCredit, trackStock: tick.checked });
    putLocal('products', product);
    box.close();
    toast(t('saved'), { kind: 'good' });
    onSaved?.(product);
  }, { extra: remove }));
}

/** A barcode nobody has seen: the owner can add the product on the spot. */
export async function addByBarcode(code, onSaved) {
  if (!isOwner() || !state.online) {
    toast(t('unknown_barcode', { code }), { kind: 'bad' });
    return;
  }
  toast(t('unknown_barcode', { code }));
  const known = await call('GET', `/products/lookup/${encodeURIComponent(code)}`).catch(() => ({}));
  const photo = known.photo ? await fromWeb(known.photo).catch(() => '') : '';
  openProduct(null, { barcode: code, name: known.name || '', photo, photoCredit: photo && OPEN_FACTS, onSaved });
}
