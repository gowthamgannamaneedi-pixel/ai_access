import { BUSINESS } from './business.js';
import { t } from './i18n.js';

/** h('button.main', { onclick }, 'Save'): text is always text, so names from the database cannot run as code. */
export function h(selector, props, ...children) {
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props) || props === null) { children.unshift(props); props = {}; }
  const [tag, ...classes] = selector.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key in el && !key.startsWith('aria') && key !== 'list' && key !== 'role') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
  return el;
}

const PATHS = {
  sell: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  products: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
  customers: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 010 7M18 15c2.5.7 4 2.5 4 6',
  sales: 'M12 21a9 9 0 100-18 9 9 0 00-9 9M3 5v7h7M12 7v5l3 3',
  reports: 'M4 20V11M10 20V4M16 20v-7M21 20H3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  scan: 'M3 8V5a2 2 0 012-2h3M16 3h3a2 2 0 012 2v3M21 16v3a2 2 0 01-2 2h-3M8 21H5a2 2 0 01-2-2v-3M8 8v8M12 8v8M16 8v8',
  mic: 'M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM5 11a7 7 0 0014 0M12 18v3',
  cash: 'M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 9v.01M18 15v.01',
  upi: 'M8 3h8a2 2 0 012 2v14a2 2 0 01-2 2H8a2 2 0 01-2-2V5a2 2 0 012-2zM9.5 10l2 2 3.5-4M11 18h2',
  card: 'M4 5h16a1 1 0 011 1v12a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1zM3 10h18M7 15h4',
  credit: 'M5 3h12a2 2 0 012 2v16H7a2 2 0 01-2-2zM5 19a2 2 0 012-2h12M9 8h6M9 12h4',
  split: 'M12 21v-8M12 13L5 5M12 13l7-8M5 10V5h5M14 5h5v5',
  cancelled: 'M12 21a9 9 0 100-18 9 9 0 000 18zM6 6l12 12',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l5 5', camera: 'M4 7h4l2-3h4l2 3h4v13H4zM12 17a4 4 0 100-8 4 4 0 000 8z',
  tables: 'M3 9h18M6 9v11M18 9v11M8 5h8', held: 'M9 5v14M15 5v14', takeaway: 'M6 8h12l1 13H5zM9 8V6a3 3 0 016 0v2',
  delivery: 'M3 6h11v10H3zM14 9h4l3 4v3h-7M7 20a2 2 0 100-4 2 2 0 000 4zM17 20a2 2 0 100-4 2 2 0 000 4z',
  kitchen: 'M7 14v6h10v-6M7 14a4 4 0 01-1.5-7.7A5 5 0 0112 3a5 5 0 016.5 3.3A4 4 0 0117 14zM7 17h10',
  close: 'M6 6l12 12M18 6L6 18', minus: 'M5 12h14', plus: 'M5 12h14M12 5v14', back: 'M15 5l-7 7 7 7',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

export function toast(message, { kind = '', action, onAction, ms = 4000 } = {}) {
  const el = h(`div.toast${kind && `.${kind}`}`, h('span', message), action && h('button', { type: 'button', onclick: () => { el.remove(); onAction(); } }, action));
  const host = document.getElementById('toasts');
  while (host.children.length > 2) host.firstChild.remove();
  host.append(el);
  // Dialogs sit above everything else on the page, so the messages have to join them there.
  if (host.showPopover) { host.popover = 'manual'; if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); }
  setTimeout(() => { el.remove(); if (!host.children.length && host.matches(':popover-open')) host.hidePopover(); }, ms);
}

export function dialog(title, body, { actions, onclose, wide } = {}) {
  const el = h(`dialog${wide ? '.wide' : ''}`, { 'aria-label': title },
    h('header', h('h2', title), h('button.quiet.square', { type: 'button', 'aria-label': t('close'), onclick: () => el.close() }, icon('close'))),
    h('div.body', body), actions && h('footer', actions));
  el.addEventListener('close', () => { el.remove(); onclose?.(); });
  // A press that starts and ends on the backdrop closes it; selecting text and slipping off does not.
  let onBackdrop = false;
  el.addEventListener('pointerdown', (e) => { onBackdrop = e.target === el; });
  el.addEventListener('click', (e) => { if (e.target === el && onBackdrop) el.close(); });
  document.body.append(el);
  el.showModal();
  return el;
}
/** Asks before something that matters. Resolves to true or false. */
export function ask(question, yes, { danger = true, no = t('cancel') } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const el = dialog(yes, h('p', question), {
      onclose: () => resolve(answer),
      actions: [h('button', { type: 'button', autofocus: true, onclick: () => el.close() }, no),
        h(`button.${danger ? 'danger' : 'main'}`, { type: 'button', onclick: () => { answer = true; el.close(); } }, yes)],
    });
  });
}

/** A labelled form control. `hint` is read out together with the label. */
export function field(label, control, { hint, optional } = {}) {
  return h('label.field', h('span', label, optional && h('small', ` (${t('optional')})`)), control, hint && h('small', hint));
}
/** Runs a form's work once at a time and shows what went wrong next to the button. */
export function form(props, children, submitLabel, work, { extra } = {}) {
  const error = h('p.error', { role: 'alert', hidden: true });
  const button = h('button.main', { type: 'submit' }, submitLabel);
  return h('form', {
    ...props,
    onsubmit: async (e) => {
      e.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      error.hidden = true;
      try {
        await work(Object.fromEntries(new FormData(e.target)));
      } catch (err) {
        const { errorText } = await import('./i18n.js');
        if (!err.message || err instanceof TypeError) console.error(err);
        error.textContent = errorText(err);
        error.hidden = false;
      } finally {
        button.disabled = false;
      }
    },
  }, children, error, h('div.form-end', extra, button));
}

export const businessPicker = (value, onchange) => h('select', { name: 'businessType', required: true, onchange: (e) => onchange?.(e.target.value) },
  !value && h('option', { value: '' }, t('choose')), Object.keys(BUSINESS).map((k) => h('option', { value: k, selected: k === value }, t(`biz_${k}`))));

export const pageHead = (title, ...tools) => h('header.page-head', h('h1', title), h('div.tools', tools));
export const emptyNote = (text, action) => h('div.empty', h('p', text), action);
export function chips(options, value, pick, label, cls = '') {
  return h(`div.chips${cls}`, { role: 'group', 'aria-label': label }, options.map(([id, text, image]) =>
    h('button', { type: 'button', 'aria-pressed': String(id === value), onclick: () => pick(id) }, image, h('span', text))));
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export function downloadCsv(name, rows) {
  const cell = (v) => {
    // Spreadsheets run text that starts like a formula. A leading ' stops that.
    const text = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v ?? '');
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  download(name, `\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
}
export const whatsapp = (phone, text) => {
  const digits = (phone || '').replace(/\D/g, '');
  window.open(`https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
};
