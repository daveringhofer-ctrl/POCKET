import { uid } from '../utils/helpers.js';

export const SavingsGoalStatus = Object.freeze({
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  REACHED: 'REACHED',
});

/** Individuelles Sparziel. Der Sparstand wird NICHT hier gespeichert, sondern aus Beiträgen berechnet. */
export class SavingsGoal {
  constructor({
    id = uid('goal'),
    name = '',
    imageId = null,
    targetAmount = 0,
    targetDate = null,
    description = '',
    color = '#22c55e',
    createdAt = Date.now(),
    status = SavingsGoalStatus.ACTIVE,
  } = {}) {
    this.id = id;
    this.name = String(name).trim();
    this.imageId = imageId;
    this.targetAmount = Math.abs(Math.round(Number(targetAmount)));
    this.targetDate = targetDate || null;
    this.description = String(description ?? '').trim();
    this.color = color;
    this.createdAt = createdAt;
    this.status = Object.values(SavingsGoalStatus).includes(status) ? status : SavingsGoalStatus.ACTIVE;
  }

  validate() {
    const errors = [];
    if (!this.name) errors.push('validation.nameRequired');
    if (!Number.isInteger(this.targetAmount) || this.targetAmount <= 0) errors.push('validation.amountPositive');
    return errors;
  }

  toJSON() {
    return { ...this };
  }
}
