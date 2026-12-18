const dt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const tm = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
const dd = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
export const fmtDateTime = (v) => (v ? dt.format(new Date(v)) : '');
export const fmtTime = (v) => (v ? tm.format(new Date(v)) : '');
export const fmtDate = (v) => (v ? dd.format(new Date(v)) : '');
export const fmtWindow = (s, e) => {
  const a = new Date(s), b = new Date(e);
  return a.toDateString() === b.toDateString() ? `${fmtDate(a)}, ${fmtTime(a)} to ${fmtTime(b)}` : `${fmtDateTime(a)} to ${fmtDateTime(b)}`;
};
export function fmtCountdown(ms) {
  if (ms <= 0) return '0s';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}
// <input type="datetime-local"> <-> ISO
export const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const fromLocalInput = (v) => new Date(v).toISOString();
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
