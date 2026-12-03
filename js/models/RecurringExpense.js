import { uid } from '../utils/helpers.js';

export const RecurrenceInterval = Object.freeze({
  WEEKLY: 'WEEKLY',
  MONTHLY: 'MONTHLY',
  QUARTERLY: 'QUARTERLY',
  YEARLY: 'YEARLY',
});

/** Wiederkehrende Fixkosten. In Version 1 nur für die Budgetplanung – keine automatische Buchung. */
export class RecurringExpense {
  constructor({
    id = uid('rec'),
    title = '',
    amount = 0,
    interval = RecurrenceInterval.MONTHLY,
    categoryId = null,
    dayOfMonth = 1,
    active = true,
    createdAt = Date.now(),
  } = {}) {
    this.id = id;
    this.title = String(title).trim();
    this.amount = Math.abs(Math.round(Number(amount)));
    this.interval = Object.values(RecurrenceInterval).includes(interval) ? interval : RecurrenceInterval.MONTHLY;
    this.categoryId = categoryId;
    this.dayOfMonth = Math.min(31, Math.max(1, Number(dayOfMonth) || 1));
    this.active = Boolean(active);
    this.createdAt = createdAt;
  }

  /** Auf einen Monat umgerechneter Betrag in Cent. */
  get monthlyAmount() {
    switch (this.interval) {
      case RecurrenceInterval.WEEKLY: return Math.round((this.amount * 52) / 12);
      case RecurrenceInterval.QUARTERLY: return Math.round(this.amount / 3);
      case RecurrenceInterval.YEARLY: return Math.round(this.amount / 12);
      default: return this.amount;
    }
  }

  validate() {
    const errors = [];
    if (!this.title) errors.push('validation.titleRequired');
    if (!Number.isInteger(this.amount) || this.amount <= 0) errors.push('validation.amountPositive');
    return errors;
  }

  toJSON() {
    return { ...this };
  }
}
