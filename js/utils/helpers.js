/**
 * Kleine, zustandslose Hilfsfunktionen (Datum, IDs, HTML-Escaping, Beträge).
 * Enthält keine Geschäftslogik.
 */

export function uid(prefix = 'id') {
  if (globalThis.crypto?.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/* ---------- Beträge ---------- */

/** "12,50" | "12.50" | "1.234,56" → 1250 (Cent, Ganzzahl). Ungültig → NaN */
export function parseAmountToCents(input) {
  if (typeof input === 'number') return Math.round(input * 100);
  let s = String(input ?? '').trim().replace(/\s|€|\$|£/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replaceAll('.', '').replace(',', '.');
  else s = s.replaceAll(',', '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

export function centsToInputValue(cents) {
  return (cents / 100).toFixed(2);
}

/* ---------- Datum ---------- */
// Datumswerte werden als lokale Strings "YYYY-MM-DDTHH:mm" gespeichert.

const pad = (n) => String(n).padStart(2, '0');

export function toLocalDateTimeString(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function toLocalDateString(date = new Date()) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Akzeptiert "YYYY-MM-DD" (lokal, 00:00) oder "YYYY-MM-DDTHH:mm". */
export function parseLocalDate(value) {
  if (value instanceof Date) return new Date(value);
  if (typeof value === 'number') return new Date(value);
  const s = String(value ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(s);
}

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function endOfDay(date) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/** Woche beginnt am Montag. */
export function startOfWeek(date) {
  const d = startOfDay(date);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return d;
}

export function endOfWeek(date) {
  const d = startOfWeek(date);
  d.setDate(d.getDate() + 6);
  return endOfDay(d);
}

export function startOfMonth(date) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function endOfMonth(date) {
  const d = new Date(date);
  return endOfDay(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, max));
  return d;
}

export function daysInMonth(date) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function isSameDay(a, b) {
  return toLocalDateString(a) === toLocalDateString(b);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Fehler mit Übersetzungsschlüsseln, den Views anzeigen können. */
export class ValidationError extends Error {
  constructor(keys) {
    super(Array.isArray(keys) ? keys.join(', ') : String(keys));
    this.name = 'ValidationError';
    this.keys = Array.isArray(keys) ? keys : [keys];
  }
}
