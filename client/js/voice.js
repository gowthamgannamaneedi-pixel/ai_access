// "2 milk and one bread" becomes two lines on the bill. Speech is turned into text by the browser.
import { language } from './i18n.js';

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = Boolean(Recognition);
const NUMBERS = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, half: 0.5,
  एक: 1, दो: 2, तीन: 3, चार: 4, पांच: 5, पाँच: 5, ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, ஒன்று: 1, ஒரு: 1, இரண்டு: 2, மூன்று: 3, நான்கு: 4, ஐந்து: 5,
  uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5 };
const FILLER = new Set(['add', 'please', 'of', 'the', 'packet', 'packets', 'pack', 'packs', 'to', 'bill', 'cart', 'de']);

const words = (s) => s.toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}.]+/u).filter(Boolean);
const same = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));

export function understand(speech, products) {
  const found = [];
  const missed = [];
  for (const part of speech.split(/,|\band\b|\by\b|और|మరియు|மற்றும்/iu)) {
    let quantity = 1;
    const wanted = [];
    for (const word of words(part)) {
      if (/^\d+(\.\d+)?$/.test(word) && !wanted.length) quantity = Number(word);
      else if (NUMBERS[word] && !wanted.length) quantity = NUMBERS[word];
      else if (!FILLER.has(word)) wanted.push(word);
    }
    if (!wanted.length) continue;
    let best = null;
    for (const product of products) {
      const name = words(product.name);
      const hits = wanted.filter((w) => name.some((n) => same(n, w))).length;
      // All spoken words must match. Of several matches, the shortest name is the closest.
      if (hits === wanted.length && (!best || name.length < best.length)) best = { product, length: name.length };
    }
    if (best && quantity > 0) found.push({ product: best.product, quantity });
    else missed.push(wanted.join(' '));
  }
  return { found, missed };
}

export function listen() {
  return new Promise((resolve, reject) => {
    const ear = new Recognition();
    ear.lang = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN', ta: 'ta-IN', es: 'es-ES' }[language()];
    let heard = '';
    ear.onresult = (e) => { heard = e.results[0][0].transcript; };
    ear.onerror = (e) => (e.error === 'no-speech' || e.error === 'aborted' ? resolve('') : reject(new Error(e.error)));
    ear.onend = () => resolve(heard);
    ear.start();
  });
}
