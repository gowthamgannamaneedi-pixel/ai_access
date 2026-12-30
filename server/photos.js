// Photos of packaged goods from the open Open Food Facts family of databases (CC BY-SA, credited in the app).
// Dishes, clothes and the like come from Wikimedia Commons: see client/js/photos.js.
const FOOD = 'https://world.openfoodfacts.org';
const OTHERS = ['https://world.openbeautyfacts.org', 'https://world.openproductsfacts.org'];
const FIELDS = 'code,product_name,brands,image_front_small_url';
const PHOTO = /^https:\/\/images\.open(food|beauty|products)facts\.org\/images\/products\/[\w/.-]+\.200\.jpg$/;

async function getJson(fetch, url, ms) {
  const reply = await fetch(url, { headers: { 'User-Agent': 'QuickBill/2.0' }, signal: AbortSignal.timeout(ms) });
  return reply.ok ? reply.json() : {};
}
function view(p) {
  const title = String(p?.product_name || '').trim();
  const brand = String([p?.brands ?? ''].flat()[0] ?? '').split(',')[0].replace(/^\w\w:/, '').trim();
  const name = (brand && !title.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${title}` : title).trim().slice(0, 120);
  const thumb = PHOTO.test(p?.image_front_small_url) ? p.image_front_small_url : '';
  return { code: String(p?.code || ''), name, photo: thumb.replace('.200.jpg', '.400.jpg'), thumb };
}

/** What a barcode is, from whichever database knows it. */
export async function byBarcode(fetch, barcode) {
  if (!/^\d{8,14}$/.test(barcode)) return null;
  const found = await Promise.allSettled([FOOD, ...OTHERS].map(async (host) => view((await getJson(fetch, `${host}/api/v2/product/${barcode}.json?fields=${FIELDS}`, 5000)).product)));
  const known = found.map((f) => f.value).filter((v) => v?.name || v?.photo);
  return known.find((v) => v.photo) || known[0] || null;
}

/** Photos that may show this product: its own barcode first, then the closest names, Indian barcodes ahead of others. */
export async function findPhotos(fetch, { query, barcode }) {
  const plain = query.replace(/\d+([.,]\d+)?\s*(kg|g|gm|ml|l|ltr|pcs|pack)?\b/gi, ' ').replace(/\s+/g, ' ').trim() || query;
  const words = plain.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 1);
  const search = encodeURIComponent(plain);
  const [exact, ...lists] = await Promise.allSettled([
    byBarcode(fetch, barcode),
    getJson(fetch, `https://search.openfoodfacts.org/search?q=${search}&page_size=60&fields=${FIELDS}`, 6000).then((r) => r.hits),
    ...OTHERS.map((host) => getJson(fetch, `${host}/cgi/search.pl?search_terms=${search}&json=1&page_size=24&fields=${FIELDS}`, 6000).then((r) => r.products)),
  ]);
  const score = (p) => words.filter((w) => p.name.toLowerCase().includes(w)).length * 2 + (p.code.startsWith('890') ? 1 : 0);
  const close = lists.flatMap((l) => (Array.isArray(l.value) ? l.value : [])).map(view)
    .filter((p) => p.photo && score(p) >= 2).sort((a, b) => score(b) - score(a));
  const seen = new Set();
  return {
    reached: lists.some((l) => l.status === 'fulfilled'),
    photos: [exact.value, ...close].filter((p) => p?.photo && !seen.has(p.photo) && seen.add(p.photo)).slice(0, 12)
      .map(({ name, photo, thumb }) => ({ name, photo, thumb })),
  };
}
