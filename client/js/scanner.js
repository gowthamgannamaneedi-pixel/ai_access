import { t } from './i18n.js';
import { dialog, h } from './ui.js';

let library;
const loadLibrary = () => (library ??= new Promise((resolve, reject) => {
  document.head.append(h('script', { src: '/vendor/html5-qrcode.min.js', onload: resolve, onerror: () => { library = undefined; reject(new Error('scanner')); } }));
}));

let audio;
export function beep() {
  try {
    audio ??= new AudioContext();
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 1250;
    volume.gain.value = 0.06;
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(audio.currentTime + 0.07);
  } catch { /* A silent scan is still a scan. */ }
}

/** Keeps scanning until it is closed. `onCode` may return true to close it at once. */
export async function openScanner(onCode) {
  let camera = null;
  let closed = false;
  const last = h('p.scan-last', { role: 'status' });
  const stop = async () => { try { await camera?.stop(); camera?.clear(); } catch { /* It had not started. */ } };
  const box = dialog(t('scan_title'), [h('div.camera', { id: 'camera' }), last], { onclose: () => { closed = true; stop(); } });
  try {
    await loadLibrary();
    if (closed) return;
    camera = new window.Html5Qrcode('camera', { verbose: false, experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
    let previous = '';
    let at = 0;
    await camera.start({ facingMode: 'environment' }, { fps: 12, qrbox: (w, height) => ({ width: Math.round(w * 0.85), height: Math.round(height * 0.5) }) }, (code) => {
      const now = Date.now();
      // The camera sees one barcode many times a second.
      if (closed || (code === previous && now - at < 1800)) { if (code === previous) at = now; return; }
      previous = code;
      at = now;
      const result = onCode(code);
      if (result === true) box.close();
      else if (typeof result === 'string') last.textContent = result;
    }, () => {});
    if (closed) stop();
  } catch {
    if (!closed) box.querySelector('.camera').replaceChildren(h('p', t('camera_blocked')));
  }
}
