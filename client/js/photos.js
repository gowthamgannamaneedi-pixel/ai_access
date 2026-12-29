// Finding a photo for a product, or using one from this device.
import { businessOf } from './business.js';
import { errorText, t } from './i18n.js';
import { call, putLocal, state } from './store.js';
import { picture } from './pictures.js';
import { dialog, h, icon, toast } from './ui.js';

export const OPEN_FACTS = 'Open Food Facts, CC BY-SA';
// Free licences only, and never "no commercial use".
const FREE = /^(CC0|Public domain|CC BY(-SA)? \d)/i;
/**
 * Dishes, clothes, services: Wikimedia Commons. Asked from here, because each address may only ask so often
 * and all shops share the server's.
 */
async function fromCommons(q) {
  if (!q) return [];
  const common = { action: 'query', prop: 'imageinfo',
    iiprop: 'url|extmetadata', iiurlwidth: 330, iiextmetadatafilter: 'LicenseShortName|Artist', format: 'json', origin: '*' };
  const ask = async (how) => {
    const reply = await fetch(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ ...common, ...how })}`, { credentials: 'omit', signal: AbortSignal.timeout(8000) });
    const data = reply.ok ? await reply.json() : { error: true };
    if (data.error) throw new Error('busy');
    return data;
  };
  const byName = { generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 16 };
  // The search is often too busy for a moment. The category of that name needs no search.
  const data = await ask(byName).catch(() => new Promise((resolve) => { setTimeout(resolve, 1500); }).then(() => ask(byName)))
    .catch(() => ask({ generator: 'categorymembers', gcmtitle: `Category:${q[0].toUpperCase()}${q.slice(1).toLowerCase()}`, gcmtype: 'file', gcmlimit: 16 }));
  const pages = Object.values(data.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  return pages.flatMap(({ title, imageinfo: [info] = [] }) => {
    const licence = info?.extmetadata?.LicenseShortName?.value || '';
    if (!FREE.test(licence) || !/^https:\/\/\w+\.wikimedia\.org\//.test(info.thumburl)) return [];
    // The author comes as HTML. Parsed this way nothing in it runs or loads.
    const by = new DOMParser().parseFromString(info.extmetadata.Artist?.value || '', 'text/html').body.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
    return [{ name: title.replace(/^File:|\.\w+$/g, ''), photo: info.thumburl, thumb: info.thumburl, credit: /^(CC0|Public)/i.test(licence) ? '' : `${by || 'Wikimedia Commons'}, ${licence}` }];
  });
}
/** Both sources, the likelier one first. */
async function search(q, barcode) {
  const facts = call('GET', `/products/photos?${new URLSearchParams({ q, barcode })}`).then((r) => r.photos.map((p) => ({ ...p, credit: OPEN_FACTS })));
  const { packaged } = businessOf(state.shop);
  const found = await Promise.allSettled(packaged ? [facts, fromCommons(q)] : [fromCommons(q), facts]);
  if (found.every((f) => f.reason)) throw found.find((f) => f.reason.code)?.reason || found[0].reason;
  const [first, second] = found.map((f) => f.value || []);
  return [...first.slice(0, 12), ...second.slice(0, Math.max(4, 12 - first.length))];
}

const SIDE = 320; // Plenty for a tile on a sharp screen, and about 25 kB.
function shrink(source, width, height) {
  const scale = Math.min(1, SIDE / Math.max(width, height));
  const canvas = h('canvas', { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) });
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}
export async function fromFile(file) {
  const bitmap = await createImageBitmap(file);
  return shrink(bitmap, bitmap.width, bitmap.height);
}
/** Copies a photo from the web, so the shop still has it offline. */
export async function fromWeb(url) {
  const img = h('img', { crossOrigin: 'anonymous', src: url });
  await img.decode();
  return shrink(img, img.naturalWidth, img.naturalHeight);
}

/** A search box and the photos it finds. onPick gets a small copy of the chosen one. */
function photoSearch(product, onPick) {
  let turn = 0;
  const box = h('input', { type: 'search', value: product.name || '', maxLength: 120, 'aria-label': t('search'), placeholder: t('product_name') });
  const grid = h('div.photo-grid', { 'aria-live': 'polite' });
  const choose = async (photo, button) => {
    grid.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    button.classList.add('chosen');
    try {
      await onPick(await fromWeb(photo.photo), photo.credit);
    } catch (err) {
      toast(err.code || err.offline ? errorText(err) : t('photo_failed'), { kind: 'bad' });
      grid.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      button.classList.remove('chosen');
    }
  };
  async function look() {
    const mine = turn += 1;
    grid.replaceChildren(h('p.empty', t('loading')));
    let note = 'photo_none';
    const photos = await search(box.value.trim(), product.barcode || '').catch((err) => { note = err.code ? errorText(err) : 'photo_failed'; return []; });
    if (mine !== turn) return;
    grid.replaceChildren(...photos.map((p) => {
      const button = h('button', { type: 'button', 'aria-label': p.name, onclick: () => choose(p, button) }, h('img', { src: p.thumb, alt: '', onerror: () => button.remove() }), h('span', p.name, p.credit && h('small', p.credit)));
      return button;
    }));
    if (!photos.length) grid.append(h('p.empty', t(note)));
  }
  look();
  return [h('form.search', { onsubmit: (e) => { e.preventDefault(); look(); } }, box, h('button.square', { type: 'submit', 'aria-label': t('search') }, icon('search'))),
    h('p.photo-hint', t('photo_which')), grid, h('small.photo-credit', t('photo_credit'))];
}

export function pickPhoto(product, onPick) {
  const box = dialog(t('find_photo'), h('div.photos', photoSearch(product, (url, credit) => { onPick(url, credit); box.close(); })), { wide: true });
}

/** Goes through products one after another: tap a photo, or skip. */
export function findPhotosFor(products) {
  let at = 0;
  const body = h('div.photos');
  const skip = h('button', { type: 'button', onclick: () => next() }, t('skip'));
  const box = dialog(t('find_photo'), body, { wide: true, actions: skip });
  function next() {
    at += 1;
    if (at < products.length) { show(); return; }
    box.close();
    toast(t('photos_done'), { kind: 'good' });
  }
  function show() {
    const p = products[at];
    body.replaceChildren(h('div.photo-now', picture(p), h('strong', p.name), h('span', `${at + 1} / ${products.length}`)),
      ...photoSearch(p, async (imageUrl, imageCredit) => {
        putLocal('products', (await call('PUT', `/products/${p.id}`, { ...p, imageUrl, imageCredit })).product);
        if (box.open) next();
      }));
    body.parentElement.scrollTop = 0;
  }
  show();
}
