import { TransactionService } from './TransactionService.js';
import { parseLocalDate, endOfDay } from '../utils/helpers.js';

/**
 * Kontostand = Anfangsbestand + Einnahmen − Ausgaben.
 * Der Kontostand wird immer berechnet und nie als eigene Zahl gespeichert.
 */
export class BalanceService {
  constructor(transactionService, settingsService) {
    this.transactions = transactionService;
    this.settings = settingsService;
  }

  async getInitialBalance() {
    return (await this.settings.getSettings()).initialBalance;
  }

  async getBalance() {
    // Zukünftig datierte Buchungen zählen erst ab ihrem Datum.
    return this.getBalanceAtDate(new Date());
  }

  /** Kontostand inklusive aller Buchungen bis einschließlich date. */
  async getBalanceAtDate(date, { inclusiveDay = false } = {}) {
    const limit = inclusiveDay ? endOfDay(date) : new Date(date);
    const [initial, list] = await Promise.all([this.getInitialBalance(), this.transactions.getAll({ order: 'asc' })]);
    let balance = initial;
    for (const t of list) {
      if (parseLocalDate(t.date) > limit) break;
      balance += t.signedAmount;
    }
    return balance;
  }

  async getTotals(from = null, to = null) {
    const list = await this.transactions.getAll({ from, to });
    return TransactionService.sum(list);
  }
}
