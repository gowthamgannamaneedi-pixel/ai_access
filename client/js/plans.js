// What shops pay for QuickBill. Shared by the browser and the server. Dates are Indian days, such as 2027-01-31.
export const PLANS = { monthly: { months: 1, price: 249 }, yearly: { months: 12, price: 1999 }, years3: { months: 36, price: 4999 } };
export const TRIAL_DAYS = 14;
/** After the last day a shop can go on billing this long, so nobody is stopped in the middle of a busy day. */
export const GRACE_DAYS = 3;

const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (date, n) => iso(Date.parse(date) + n * DAY);
/** 31 January and a month is the last day of February. */
export function addMonths(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}
/** The new last day after a payment. Days that are left, also of the trial, are kept. */
export function extend(paidUntil, months, today) {
  const yesterday = addDays(today, -1);
  return addMonths(paidUntil && paidUntil > yesterday ? paidUntil : yesterday, months);
}
/** state: free (no end), ok, soon (ends in a few days), late (the extra days) or ended (no new bills). */
export function planState({ plan, paidUntil }, today) {
  if (!paidUntil) return { state: 'free' };
  const left = Math.round((Date.parse(paidUntil) - Date.parse(today)) / DAY);
  const state = left < -GRACE_DAYS ? 'ended' : left < 0 ? 'late' : left <= (plan === 'trial' ? 4 : 7) ? 'soon' : 'ok';
  return { state, left, lastBill: addDays(paidUntil, GRACE_DAYS) };
}
