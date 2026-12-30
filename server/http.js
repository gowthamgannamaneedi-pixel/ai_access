import { BillError } from '../client/js/bill.js';

export class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message);
    Object.assign(this, { status, code, extra });
  }
}
export const bad = (message, code = 'INVALID') => new HttpError(400, code, message);
export const notFound = (what) => new HttpError(404, 'NOT_FOUND', `${what} not found.`);

export function text(value, label, { max = 120, required = false } = {}) {
  if (value !== undefined && value !== null && typeof value !== 'string') throw bad(`${label} must be text.`);
  const clean = (value ?? '').trim();
  if (required && !clean) throw bad(`${label} is required.`);
  if (clean.length > max) throw bad(`${label} is too long (${max} characters at most).`);
  return clean;
}

export function number(value, label, { min = 0, max = 9_999_999, decimals = 2, fallback } = {}) {
  if ((value === undefined || value === null || value === '') && fallback !== undefined) return fallback;
  const n = typeof value === 'boolean' || value === '' || value === null ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw bad(`${label} must be a number from ${min} to ${max}.`);
  return Number(n.toFixed(decimals));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v) => typeof v === 'string' && UUID.test(v);
export function uuid(value, what) {
  if (!isUuid(value)) throw notFound(what);
  return value;
}

export function phone(value) {
  const digits = text(value, 'Phone', { max: 20 }).replace(/[\s()-]/g, '').replace(/^(\+91|0)(?=\d{10}$)/, '');
  if (digits && !/^\+?\d{7,15}$/.test(digits)) throw bad('That phone number does not look right.');
  return digits;
}

const UPI = /^[\w.-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;
export function upi(value) {
  const id = text(value, 'UPI ID', { max: 100 });
  if (id && !UPI.test(id)) throw bad('That UPI ID is not valid. It looks like shopname@bank.');
  return id;
}

export function date(value, label, fallback) {
  if (!value && fallback !== undefined) return fallback;
  const ok = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
    && new Date(value).toISOString().startsWith(value);
  if (!ok) throw bad(`${label} must be a date.`);
  return value;
}

/** Shops keep Indian time, whatever the server's clock is set to. */
export const today = (at = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(at);

export function range(query) {
  const to = date(query.to, 'End date', today());
  const from = date(query.from, 'Start date', to);
  if (from > to) throw bad('The start date is after the end date.');
  return { from, to };
}
// Both ends included, using whole Indian days.
export const IN_RANGE = (column, a, b) =>
  `${column} >= ($${a}::date)::timestamp AT TIME ZONE 'Asia/Kolkata' AND ${column} < ($${b}::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'`;

export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ code: err.code, message: err.message, ...err.extra });
  if (err instanceof BillError) return res.status(400).json({ code: err.code, message: err.message });
  if (err.type === 'entity.too.large') return res.status(413).json({ code: 'TOO_LARGE', message: 'That is too large to save.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ code: 'INVALID', message: 'The request could not be read.' });
  console.error(`[error] ${req.method} ${req.path}:`, err);
  return res.status(500).json({ code: 'SERVER', message: 'Something went wrong on the server. Nothing was saved. Try again.' });
}
