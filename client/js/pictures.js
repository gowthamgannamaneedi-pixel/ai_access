// Drawn pictures for products without a photo, so the shelf can be read by shape and colour in any language.
import { h } from './ui.js';

const o = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
// [colour, main shape, dark parts, white parts, dark parts on top]
const DRAWN = {
  milk: ['sky', 'M13 18h22v24a2 2 0 0 1-2 2H15a2 2 0 0 1-2-2z', 'M13 18l4-8h14l4 8zM17 5h14v5H17z', 'M13 28c6-4 12 4 22-1v9H13z'],
  bowl: ['sky', 'M5 23h38a19 18 0 0 1-12 17H17A19 18 0 0 1 5 23z', 'M17 40h14v4H17z', 'M9 23a15 10 0 0 1 30 0z'],
  butter: ['gold', 'M5 22h28v15H5z', 'M33 22l10-9v15l-10 9z', 'M5 22l10-9h28l-10 9z'],
  cup: ['brown', 'M7 17h27v13a11 11 0 0 1-11 11h-5A11 11 0 0 1 7 30z', 'M34 20h3a6 6 0 0 1 0 12h-3v-4h3a2 2 0 0 0 0-4h-3zM14 5h3v7h-3zM22 5h3v7h-3z', 'M11 20h19v4H11z'],
  sack: ['gold', 'M13 15h22c5 8 7 15 5 25a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4c-2-10 0-17 5-25zM16 4h16l-3 7H19z', 'M14 11h20v4H14z', o(24, 30, 9), 'M24 23c4 4 4 10 0 14-4-4-4-10 0-14z'],
  oil: ['orange', 'M18 11h12l6 9v20a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V20z', 'M19 4h10v6H19z', 'M12 24h24v14H12z', 'M24 25c3 4 5 5 5 7a5 5 0 0 1-10 0c0-2 2-3 5-7z'],
  biscuit: ['brown', o(24, 24, 18), o(17, 18, 2.4) + o(28, 15, 2.4) + o(33, 25, 2.4) + o(23, 26, 2.4) + o(15, 29, 2.4) + o(27, 34, 2.4)],
  chips: ['red', 'M11 9h26l-2 6 2 18-2 7H13l-2-7 2-18z', 'M10 5h28v5H10zM11 39h26v5H11z', o(24, 25, 9), 'M17 26c4-6 10-6 14 0-4 4-10 4-14 0z'],
  noodles: ['red', 'M5 26h38a19 18 0 0 1-12 16H17A19 18 0 0 1 5 26z', 'M29 24L40 4l4 2-11 19z', 'M9 26c0-10 8-10 8 0zM18 26c0-13 9-13 9 0zM28 26c0-9 8-9 8 0z'],
  soap: ['pink', 'M7 24a7 7 0 0 1 7-7h20a7 7 0 0 1 7 7v9a7 7 0 0 1-7 7H14a7 7 0 0 1-7-7z', o(14, 10, 3) + o(23, 7, 2.2) + o(32, 9, 4), 'M17 24h14a4.5 4.5 0 0 1 0 9H17a4.5 4.5 0 0 1 0-9z'],
  tube: ['teal', 'M9 11h30l-6 25H15z', 'M7 5h34v6H7zM17 36h14v8H17z', 'M13 17h22l-2 8H15z'],
  wash: ['violet', 'M10 15h28v27a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2z', 'M10 15l4-9h20l4 9z', o(24, 29, 9), o(21, 31, 3) + o(27, 27, 2.4)],
  bread: ['brown', 'M7 18a9 8 0 0 1 9-9h16a9 8 0 0 1 9 9c0 3-1 5-3 6v14a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V24c-2-1-3-3-3-6z', '', 'M16 16h3v9h-3zM23 16h3v9h-3zM30 16h3v9h-3z'],
  egg: ['orange', 'M24 5c8 0 15 12 15 22a15 15 0 0 1-30 0C9 17 16 5 24 5z', '', 'M16 24c0-6 3-11 6-12 1 0 1 1 0 3-2 3-3 6-3 10 0 3-3 3-3-1z'],
  carrot: ['green', 'M31 17c4 4 2 10-2 14L11 44c-4 1-8-3-7-7l13-18c4-4 10-6 14-2z', 'M28 18c0-6 2-11 6-14 1 3 1 5 0 8 3-2 6-2 10-1-3 6-8 9-14 9z', 'M15 26l5 4-1 2-6-4zM21 20l5 4-1 2-6-4z'],
  apple: ['green', 'M24 15c4-4 16-4 16 9 0 10-7 20-12 20-2 0-3-1-4-1s-2 1-4 1C15 44 8 34 8 24 8 11 20 11 24 15z', 'M24 13c0-5 3-9 10-9 0 6-4 9-10 9z', 'M13 24c0-4 2-7 5-7 1 0 1 1 0 2-2 2-2 4-2 7 0 2-3 1-3-2z'],
  soda: ['red', 'M20 12h8c0 6 7 8 7 15v14a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3V27c0-7 7-9 7-15z', 'M19 4h10v6H19z', 'M13 27h22v9H13z'],
  jar: ['orange', 'M12 16h24a3 3 0 0 1 3 3v21a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V19a3 3 0 0 1 3-3z', 'M11 6h26v8H11z', 'M13 23h22v14H13z', 'M17 32c6 0 9-2 11-7 4 6-4 12-11 7z'],
  medicine: ['teal', 'M12 16h24a3 3 0 0 1 3 3v21a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V19a3 3 0 0 1 3-3z', 'M13 6h22v8H13z', 'M13 22h22v16H13z', 'M22 24h4v4h4v4h-4v4h-4v-4h-4v-4h4z'],
  pencil: ['violet', 'M10 30L30 10l8 8-20 20z', 'M10 30l8 8-12 4zM32 8l3-3a3 3 0 0 1 4 0l4 4a3 3 0 0 1 0 4l-3 3z', 'M13 31L31 13l2 2-18 18z'],
  dish: ['orange', 'M6 33a18 18 0 0 1 36 0z', 'M3 35h42v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z' + o(24, 12, 3), 'M11 30a13 13 0 0 1 9-10l1 2.4a11 11 0 0 0-7 7.6z'],
  burger: ['gold', 'M7 21a17 14 0 0 1 34 0zM7 36h34v1a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6z', 'M6 30h36v5H6z', 'M5 23h38v3l-6 4-5-3-5 3-5-3-5 3-5-3-7 3z'],
  pizza: ['red', 'M7 15a44 44 0 0 1 34 0L24 45z', 'M5 14a46 46 0 0 1 38 0l-2-6a44 44 0 0 0-34 0z', o(19, 21, 3) + o(29, 21, 3) + o(24, 32, 3)],
  shirt: ['violet', 'M16 6L4 13l5 10 5-3v23h20V20l5 3 5-10-12-7a8 7 0 0 1-16 0z', '', 'M18 26h12v3H18zM18 32h8v3h-8z'],
  shoe: ['brown', 'M6 16c4 3 8 3 12 0l8 9c4 3 16 3 17 11H6z', 'M4 36h40v6H4z', 'M20 24l5-3 1.5 2-5 3zM24 28l5-3 1.5 2-5 3z'],
  plug: ['sky', 'M14 4h20a3 3 0 0 1 3 3v34a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z', 'M20 39h8v2h-8z', 'M14 9h20v27H14z', 'M26 12l-9 12h6l-2 9 9-12h-6z'],
  scissors: ['pink', o(13, 36, 8) + o(35, 36, 8), 'M10 4l20 27-5 3L9 8zM38 4L18 31l5 3L39 8z', o(13, 37, 3.4) + o(35, 37, 3.4)],
  tool: ['teal', 'M33 4a12 12 0 0 0-11 16L6 36a4.5 4.5 0 0 0 6.4 6.4L28 26A12 12 0 0 0 43 11l-7 7-5-1-1-5 7-7a12 12 0 0 0-4-1z', '', o(10.5, 38, 1.8)],
  bag: ['slate', 'M10 16h28l3 26a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', 'M15 16v-3a9 9 0 0 1 18 0v3h-4v-3a5 5 0 0 0-10 0v3z', 'M16 24h3a5 5 0 0 0 10 0h3a8 8 0 0 1-16 0z'],
};
// The first match wins, so "butter biscuits" is a biscuit and "tea powder" is tea.
const KNOWN = [
  ['bowl', 'ice ?creams?|kulfi|falooda|raita'], ['cup', 'chai\\b|filter coffee'], ['soap', 'soap'], ['burger', 'burger|sandwich|vada ?pav'], ['pizza', 'pizza'],
  ['dish', '(idli|idly)(?! *(rava|rice|batter))|dosa(?! *(rava|rice|batter))|vada\\b|upma|biri?yani|thali|meals?\\b|curry(?! *(lea|powder))|naan|roti\\b|chapati|paratha|parotta|poori\\b|samosa|pakora|fried rice|manchuria|tandoori|kebab|tikka|chicken|mutton|starters?\\b|main course|tiffins?\\b|gulab jamun|butter masala|దోశ|ఇడ్లీ|బిర్యానీ|डोसा|इडली|बिरयानी|தோசை|இட்லி|பிரியாணி'],
  ['biscuit', 'biscuit|cookie|rusk|బిస్కెట్|बिस्कु|பிஸ்க'], ['noodles', 'noodle|pasta|maggi|vermicelli|semiya'], ['chips', 'chips|kurkure|namkeen|mixture|bhujia|snack|popcorn|chocolate|candy|sweet'],
  ['tube', 'toothpaste|toothbrush|colgate|cream|tube'], ['wash', 'washing|detergent|surf|cleaner|dishwash|phenyl|bleach'], ['soap', 'soap|shampoo|handwash|beauty|personal|సబ్బు|साबुन|சோப்'],
  ['oil', 'oil|ghee|నూనె|तेल|घी|எண்ணெய்'], ['cup', 'tea|coffee|horlicks|boost|bournvita|టీ|చాయ్|चाय|டீ|காபி'], ['bowl', 'curd|yogh?urt|dahi|lassi|పెరుగు|दही|தயிர்'],
  ['butter', 'butter|cheese|paneer|వెన్న|मक्खन|पनीर'], ['milk', 'milk|dairy|doodh|పాల|दूध|பால்'], ['bread', 'bread|bun|cake|bakery|pav'], ['egg', 'eggs?\\b|గుడ్|अंड|முட்டை'],
  ['jar', 'masala|spice|chilli|chili|turmeric|pepper|jeera|pickle|sauce|jam|honey|కారం|मसाला|மசாலா'],
  ['sack', 'rice|dal|flour|atta|wheat|rava|suji|sugar|salt|grain|pulses?|maida|besan|బియ్యం|పప్పు|चावल|दाल|आटा|அரிசி|பருப்பு'],
  ['apple', 'fruit|apple|banana|mango|orange|grape'], ['carrot', 'vegetable|onion|potato|tomato|carrot|brinjal|coriander|కూరగాయ|सब्ज़ी|காய்கறி'],
  ['soda', 'drink|juice|cola|coke|pepsi|sprite|water|soda|beverage'], ['medicine', 'medicine|tablet|syrup|pharma|balm|bandage'],
  ['shirt', 't-?shirts?|shirts?\\b|jeans|trousers?|pants?\\b|kurtas?|kurtis?|sarees?|saris?\\b|dress(es)?\\b|lungis?|dupatta|frocks?|jackets?|clothes|clothing|(men|women|kids).?s? ?wear|చీర|साड़ी|கமீஸ்'], ['shoe', 'shoes?\\b|sandals?\\b|slippers?|chappals?|footwear|socks?\\b'],
  ['scissors', 'hair|shav(e|ing)\\b|beard|facial|threading|manicure|pedicure|spa\\b|salon|massage|waxing|bridal|make-?up|mehn?di|skin\\b'],
  ['plug', 'mobiles?\\b|phones?\\b|smartphone|chargers?|cables?\\b|earphones?|headphones?|earbuds|bulbs?\\b|led\\b|batter(y|ies)|adapters?|laptops?|electronics?|electricals?|sim\\b|power ?bank'],
  ['tool', 'repairs?|servic(e|es|ing)\\b|install(ation)?\\b|plumbing|plumber|electrician|consult(ation|ing)?\\b|labou?r|fitting|hardware|tools?\\b|hammer|screws?\\b|paint'],
  ['pencil', 'pen\\b|pencil|notebook|book|paper|stationery|eraser'], ['wash', 'home|household'],
].map(([kind, words]) => [kind, new RegExp(`(^|[^a-z])(${words})`, 'i')]);
const COLOURS = ['sky', 'gold', 'green', 'violet', 'pink', 'teal', 'orange', 'slate'];
const anyColour = (text) => COLOURS[[...text].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % COLOURS.length];
export const kindOf = (text) => KNOWN.find(([, words]) => words.test(text))?.[0];

function drawing(kind) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  DRAWN[kind].slice(1).forEach((d, i) => {
    if (!d) return;
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', ['p-main', 'p-dark', 'p-white', 'p-dark'][i]);
    svg.append(path);
  });
  return svg;
}
export const pictogram = (kind, cls = '') => h(`span.pic.${DRAWN[kind][0]}${cls}`, drawing(kind));

/** The product's photo, or a drawing that fits its name or category. */
export function picture({ name = '', category = '', imageUrl } = {}, cls = '') {
  const kind = kindOf(name) || kindOf(category) || 'bag';
  const el = h(`span.pic.${kind === 'bag' ? anyColour(category || name) : DRAWN[kind][0]}${cls}`, drawing(kind));
  if (imageUrl) {
    // Photos fill their frame, except long ones (toothpaste, bottles) that would lose their name.
    const fit = ({ target: { naturalWidth: w, naturalHeight: ht, classList } }) => classList.toggle('whole', w / ht < 0.7 || w / ht > 1.8);
    el.append(h('img', { alt: '', loading: 'lazy', onload: fit, onerror: (e) => e.target.remove(), src: imageUrl }));
  }
  return el;
}
/** A person's first letter on their own colour. */
export const face = (name) => h(`span.pic.face.${anyColour(name)}`, { 'aria-hidden': 'true' }, [...name.trim()][0]?.toUpperCase() || '?');
