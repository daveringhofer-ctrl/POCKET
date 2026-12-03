import { uid } from '../utils/helpers.js';
import { TransactionType } from './Transaction.js';

/**
 * Transaktionskategorie.
 * nameKey: Übersetzungsschlüssel für vorgegebene Kategorien (wird bei Umbenennung entfernt).
 */
export class Category {
  constructor({
    id = uid('cat'),
    name = '',
    nameKey = null,
    type = TransactionType.EXPENSE,
    icon = '🏷️',
    color = '#22c55e',
    archived = false,
    isDefault = false,
    isFallback = false, // Ersatzkategorie ("Sonstiges")
    createdAt = Date.now(),
  } = {}) {
    this.id = id;
    this.name = String(name).trim();
    this.nameKey = nameKey;
    this.type = type;
    this.icon = icon;
    this.color = color;
    this.archived = Boolean(archived);
    this.isDefault = Boolean(isDefault);
    this.isFallback = Boolean(isFallback);
    this.createdAt = createdAt;
  }

  validate() {
    const errors = [];
    if (!this.name && !this.nameKey) errors.push('validation.nameRequired');
    if (!Object.values(TransactionType).includes(this.type)) errors.push('validation.typeInvalid');
    return errors;
  }

  toJSON() {
    return { ...this };
  }
}
