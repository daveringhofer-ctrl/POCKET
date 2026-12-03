import { TransactionType } from '../models/Transaction.js';
import { TransactionService } from './TransactionService.js';
import {
  parseLocalDate, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth,
  addDays, addMonths,
} from '../utils/helpers.js';

export const Periods = Object.freeze(['1D', '1W', '1M', '3M', '6M', '1Y', 'ALL']);

/**
 * Liefert Daten für Finanzgraphen und Diagramme.
 * Der Kontostandsverlauf startet beim Anfangsbestand und verarbeitet alle Buchungen chronologisch.
 */
export class StatisticsService {
  constructor(transactionService, balanceService, savingsService) {
    this.transactions = transactionService;
    this.balance = balanceService;
    this.savings = savingsService;
  }

  /* ---------- Zeiträume ---------- */

  async getPeriodRange(period, now = new Date()) {
    const to = new Date(now);
    let from;
    switch (period) {
      case '1D': from = startOfDay(now); break;
      case '1W': from = startOfDay(addDays(now, -6)); break;
      case '1M': from = startOfDay(addDays(addMonths(now, -1), 1)); break;
      case '3M': from = startOfDay(addMonths(now, -3)); break;
      case '6M': from = startOfDay(addMonths(now, -6)); break;
      case '1Y': from = startOfDay(addMonths(now, -12)); break;
      default: {
        const all = await this.transactions.getAll({ order: 'asc' });
        const first = all.length ? parseLocalDate(all[0].date) : addDays(now, -29);
        from = startOfDay(first < now ? first : addDays(now, -29));
        if ((to - from) / 864e5 < 7) from = startOfDay(addDays(now, -6));
      }
    }
    const days = (to - from) / 864e5;
    const balanceGranularity = period === '1D' ? 'event' : days > 400 ? 'week' : 'day';
    const flowGranularity = period === '1D' ? 'hour'
      : days <= 45 ? 'day'
      : days <= 200 ? 'week'
      : 'month';
    return { from, to, balanceGranularity, flowGranularity };
  }

  static buildBuckets(from, to, granularity) {
    const buckets = [];
    let cursor;
    const next = {
      hour: (d) => { const n = new Date(d); n.setHours(n.getHours() + 1, 0, 0, 0); return n; },
      day: (d) => startOfDay(addDays(d, 1)),
      week: (d) => startOfWeek(addDays(d, 7)),
      month: (d) => startOfMonth(addMonths(startOfMonth(d), 1)),
    }[granularity];
    const start = {
      hour: (d) => { const n = new Date(d); n.setMinutes(0, 0, 0); return n; },
      day: startOfDay,
      week: startOfWeek,
      month: startOfMonth,
    }[granularity];
    const end = {
      hour: (d) => { const n = new Date(d); n.setMinutes(59, 59, 999); return n; },
      day: endOfDay,
      week: endOfWeek,
      month: endOfMonth,
    }[granularity];

    cursor = start(from);
    let guard = 0;
    while (cursor <= to && guard++ < 5000) {
      buckets.push({ start: cursor < from ? new Date(from) : new Date(cursor), end: end(cursor) > to ? new Date(to) : end(cursor) });
      cursor = next(cursor);
    }
    return buckets;
  }

  /* ---------- Kontostandsverlauf ---------- */

  /**
   * @returns {{points: {date: Date, value: number, change: number}[], startValue, endValue, change, changePercent, from, to}}
   */
  async getBalanceHistory(period = '1M', now = new Date()) {
    const { from, to, balanceGranularity } = await this.getPeriodRange(period, now);
    const [initial, all] = await Promise.all([
      this.balance.getInitialBalance(),
      this.transactions.getAll({ order: 'asc' }),
    ]);

    let i = 0;
    let running = initial;
    while (i < all.length && parseLocalDate(all[i].date) < from) running += all[i++].signedAmount;
    const startValue = running;
    const points = [];

    if (balanceGranularity === 'event') {
      points.push({ date: new Date(from), value: running });
      while (i < all.length && parseLocalDate(all[i].date) <= to) {
        running += all[i].signedAmount;
        points.push({ date: parseLocalDate(all[i].date), value: running, transactionId: all[i].id });
        i++;
      }
      points.push({ date: new Date(to), value: running });
    } else {
      points.push({ date: new Date(from), value: running });
      for (const bucket of StatisticsService.buildBuckets(from, to, balanceGranularity)) {
        while (i < all.length && parseLocalDate(all[i].date) <= bucket.end) running += all[i++].signedAmount;
        points.push({ date: bucket.end, value: running });
      }
    }

    points.forEach((p, idx) => { p.change = idx === 0 ? 0 : p.value - points[idx - 1].value; });
    const endValue = running;
    return {
      points,
      startValue,
      endValue,
      change: endValue - startValue,
      changePercent: startValue !== 0 ? (endValue - startValue) / Math.abs(startValue) : null,
      from,
      to,
    };
  }

  async getBalanceAtDate(date) {
    return this.balance.getBalanceAtDate(date);
  }

  /* ---------- Einnahmen/Ausgaben je Zeitabschnitt ---------- */

  async #getFlowHistory(type, period, now) {
    const { from, to, flowGranularity } = await this.getPeriodRange(period, now);
    const list = await this.transactions.getAll({ type, from, to, order: 'asc' });
    const buckets = StatisticsService.buildBuckets(from, to, flowGranularity);
    return {
      granularity: flowGranularity,
      points: buckets.map((b) => ({
        date: b.start,
        end: b.end,
        value: list.filter((t) => { const d = parseLocalDate(t.date); return d >= b.start && d <= b.end; })
          .reduce((s, t) => s + t.amount, 0),
      })),
    };
  }

  getIncomeHistory(period = '1M', now = new Date()) {
    return this.#getFlowHistory(TransactionType.INCOME, period, now);
  }

  getExpenseHistory(period = '1M', now = new Date()) {
    return this.#getFlowHistory(TransactionType.EXPENSE, period, now);
  }

  /** Kumulierter Sparstand aller Sparziele. */
  async getSavingsHistory(period = '1M', now = new Date()) {
    const { from, to, balanceGranularity } = await this.getPeriodRange(period, now);
    const contributions = (await this.savings.getContributions())
      .sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date));
    const granularity = balanceGranularity === 'event' ? 'hour' : balanceGranularity;
    let i = 0;
    let total = 0;
    const points = [];
    for (const bucket of StatisticsService.buildBuckets(from, to, granularity)) {
      while (i < contributions.length && parseLocalDate(contributions[i].date) <= bucket.end) total += contributions[i++].amount;
      points.push({ date: bucket.end, value: total });
    }
    return { points };
  }

  /** Monatlicher Überschuss/Fehlbetrag der letzten count Monate. */
  async getMonthlySurplusHistory(count = 6, now = new Date()) {
    const result = [];
    for (let k = count - 1; k >= 0; k--) {
      const month = addMonths(startOfMonth(now), -k);
      const list = await this.transactions.getAll({ from: startOfMonth(month), to: endOfMonth(month) });
      const { income, expense, net } = TransactionService.sum(list);
      result.push({ date: month, income, expense, net });
    }
    return result;
  }

  /* ---------- Kategorien ---------- */

  async #byCategory(type, from, to) {
    const list = await this.transactions.getAll({ type, from, to });
    const totals = new Map();
    for (const t of list) totals.set(t.categoryId, (totals.get(t.categoryId) ?? 0) + t.amount);
    const sum = [...totals.values()].reduce((a, b) => a + b, 0);
    return [...totals.entries()]
      .map(([categoryId, amount]) => ({ categoryId, amount, share: sum ? amount / sum : 0, count: list.filter((t) => t.categoryId === categoryId).length }))
      .sort((a, b) => b.amount - a.amount);
  }

  getExpensesByCategory(from, to) {
    return this.#byCategory(TransactionType.EXPENSE, from, to);
  }

  getIncomeByCategory(from, to) {
    return this.#byCategory(TransactionType.INCOME, from, to);
  }

  /** Ausgaben einer Kategorie pro Monat (Entwicklung einzelner Ausgabenbereiche). */
  async getCategoryTrend(categoryId, count = 6, now = new Date()) {
    const result = [];
    for (let k = count - 1; k >= 0; k--) {
      const month = addMonths(startOfMonth(now), -k);
      const list = await this.transactions.getAll({ categoryId, from: startOfMonth(month), to: endOfMonth(month) });
      result.push({ date: month, value: list.reduce((s, t) => s + t.amount, 0) });
    }
    return result;
  }
}
