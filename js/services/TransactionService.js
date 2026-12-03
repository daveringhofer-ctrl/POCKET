import { Transaction, TransactionType } from '../models/Transaction.js';
import { Stores } from '../storage/StorageManager.js';
import { ValidationError, parseLocalDate } from '../utils/helpers.js';

/** Abrufen, Erstellen, Bearbeiten, Löschen und Filtern von Transaktionen. */
export class TransactionService {
  constructor(storage) {
    this.storage = storage;
  }

  static sortChronological(list) {
    return [...list].sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date) || a.createdAt - b.createdAt);
  }

  /**
   * @param {{type?, categoryId?, from?: Date, to?: Date, search?: string, order?: 'asc'|'desc', limit?: number}} filter
   */
  async getAll(filter = {}) {
    const { type, categoryId, from, to, search, order = 'desc', limit } = filter;
    let list = (await this.storage.getAll(Stores.TRANSACTIONS)).map((t) => new Transaction(t));

    if (type) list = list.filter((t) => t.type === type);
    if (categoryId) list = list.filter((t) => t.categoryId === categoryId);
    if (from) list = list.filter((t) => parseLocalDate(t.date) >= from);
    if (to) list = list.filter((t) => parseLocalDate(t.date) <= to);
    if (search) {
      const q = search.trim().toLowerCase();
      list = list.filter((t) => t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
    }

    list = TransactionService.sortChronological(list);
    if (order === 'desc') list.reverse();
    return limit ? list.slice(0, limit) : list;
  }

  async getById(id) {
    const data = await this.storage.get(Stores.TRANSACTIONS, id);
    return data ? new Transaction(data) : null;
  }

  async create(data) {
    const tx = new Transaction(data);
    const errors = tx.validate();
    if (errors.length) throw new ValidationError(errors);
    await this.storage.put(Stores.TRANSACTIONS, tx);
    return tx;
  }

  async update(id, changes) {
    const current = await this.getById(id);
    if (!current) throw new ValidationError('validation.notFound');
    const tx = new Transaction({ ...current.toJSON(), ...changes, id, createdAt: current.createdAt });
    const errors = tx.validate();
    if (errors.length) throw new ValidationError(errors);
    await this.storage.put(Stores.TRANSACTIONS, tx);
    return tx;
  }

  async delete(id) {
    return this.storage.delete(Stores.TRANSACTIONS, id);
  }

  /** Summen in Cent für einen Zeitraum. */
  static sum(list) {
    let income = 0;
    let expense = 0;
    for (const t of list) {
      if (t.type === TransactionType.INCOME) income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, net: income - expense };
  }
}
