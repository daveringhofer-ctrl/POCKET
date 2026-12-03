import { uid, toLocalDateTimeString } from '../utils/helpers.js';

/** Einzelner Sparbeitrag. Negativer Betrag = Entnahme. */
export class SavingsContribution {
  constructor({
    id = uid('contrib'),
    savingsGoalId = null,
    amount = 0,
    date = toLocalDateTimeString(),
    description = '',
    createdAt = Date.now(),
  } = {}) {
    this.id = id;
    this.savingsGoalId = savingsGoalId;
    this.amount = Math.round(Number(amount));
    this.date = date;
    this.description = String(description ?? '').trim();
    this.createdAt = createdAt;
  }

  validate() {
    const errors = [];
    if (!this.savingsGoalId) errors.push('validation.goalRequired');
    if (!Number.isInteger(this.amount) || this.amount === 0) errors.push('validation.amountNotZero');
    return errors;
  }

  toJSON() {
    return { ...this };
  }
}
