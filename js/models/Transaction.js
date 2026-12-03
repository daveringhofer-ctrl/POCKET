import { uid, toLocalDateTimeString } from '../utils/helpers.js';

export const TransactionType = Object.freeze({
  INCOME: 'INCOME',
  EXPENSE: 'EXPENSE',
});

/**
 * Einzelne Einnahme oder Ausgabe.
 * amount wird immer positiv in Cent gespeichert – der Typ bestimmt das Vorzeichen.
 */
export class Transaction {
  constructor({
    id = uid('tx'),
    title = '',
    amount = 0,
    type = TransactionType.EXPENSE,
    categoryId = null,
    date = toLocalDateTimeString(),
    description = '',
    recurringExpenseId = null, // Verknüpfung zu einer Fixkostenposition (verhindert Doppelabzug im Budget)
    createdAt = Date.now(),
  } = {}) {
    this.id = id;
    this.title = String(title).trim();
    this.amount = Math.abs(Math.round(Number(amount)));
    this.type = type;
    this.categoryId = categoryId;
    this.date = date;
    this.description = String(description ?? '').trim();
    this.recurringExpenseId = recurringExpenseId || null;
    this.createdAt = createdAt;
  }

  get isIncome() {
    return this.type === TransactionType.INCOME;
  }

  get isExpense() {
    return this.type === TransactionType.EXPENSE;
  }

  /** Betrag mit Vorzeichen in Cent. */
  get signedAmount() {
    return this.isIncome ? this.amount : -this.amount;
  }

  validate() {
    const errors = [];
    if (!this.title) errors.push('validation.titleRequired');
    if (!Number.isInteger(this.amount) || this.amount <= 0) errors.push('validation.amountPositive');
    if (!Object.values(TransactionType).includes(this.type)) errors.push('validation.typeInvalid');
    if (!this.categoryId) errors.push('validation.categoryRequired');
    if (!this.date || Number.isNaN(new Date(this.date).getTime())) errors.push('validation.dateInvalid');
    return errors;
  }

  toJSON() {
    return {
      id: this.id,
      title: this.title,
      amount: this.amount,
      type: this.type,
      categoryId: this.categoryId,
      date: this.date,
      description: this.description,
      recurringExpenseId: this.recurringExpenseId,
      createdAt: this.createdAt,
    };
  }
}
